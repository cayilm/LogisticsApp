import { Injectable } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';

interface Range {
  start?: string;
  end?: string;
}

@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService) {}

  private dateFilter(range: Range) {
    if (!range.start && !range.end) return undefined;
    const f: { gte?: Date; lte?: Date } = {};
    if (range.start) f.gte = new Date(range.start);
    if (range.end) f.lte = new Date(range.end);
    return f;
  }

  async summary(range: Range) {
    const orderDate = this.dateFilter(range);
    const where = orderDate ? { orderDate } : {};

    const [
      totalOrders,
      pending,
      inShipment,
      delivered,
      totalShipments,
      totalCustomers,
      totalCouriers,
    ] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.count({ where: { ...where, status: OrderStatus.PENDING } }),
      this.prisma.order.count({
        where: { ...where, status: OrderStatus.IN_SHIPMENT },
      }),
      this.prisma.order.count({
        where: { ...where, status: OrderStatus.DELIVERED },
      }),
      this.prisma.shipment.count(),
      this.prisma.customer.count(),
      this.prisma.courier.count(),
    ]);

    const revenue = await this.calculateRevenue(range);

    return {
      totalOrders,
      pending,
      inShipment,
      delivered,
      totalShipments,
      totalCustomers,
      totalCouriers,
      revenue,
    };
  }

  /** Ürün bazında satış adedi (teslim edilen siparişler, iadeler düşülerek). */
  async productSales(range: Range) {
    const orderDate = this.dateFilter(range);
    const items = await this.prisma.orderItem.findMany({
      where: {
        order: {
          status: OrderStatus.DELIVERED,
          ...(orderDate ? { orderDate } : {}),
        },
      },
      select: {
        quantity: true,
        returnedQuantity: true,
        product: { select: { id: true, name: true, price: true } },
      },
    });
    const map = new Map<
      string,
      { productId: string; productName: string; soldQuantity: number; revenue: number }
    >();
    for (const it of items) {
      const net = Math.max(0, it.quantity - (it.returnedQuantity ?? 0));
      const cur = map.get(it.product.id) ?? {
        productId: it.product.id,
        productName: it.product.name,
        soldQuantity: 0,
        revenue: 0,
      };
      cur.soldQuantity += net;
      cur.revenue += net * Number(it.product.price);
      map.set(it.product.id, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.soldQuantity - a.soldQuantity);
  }

  /**
   * Ciro: yalnızca DELIVERED siparişlerden. İade edilen adetler düşülür.
   * satır = (quantity - returned) * price; KDV eklenir.
   */
  private async calculateRevenue(range: Range): Promise<number> {
    const orderDate = this.dateFilter(range);
    const orders = await this.prisma.order.findMany({
      where: { status: OrderStatus.DELIVERED, ...(orderDate ? { orderDate } : {}) },
      include: { items: { include: { product: true } } },
    });
    let total = 0;
    for (const o of orders) {
      let subtotal = 0;
      for (const it of o.items) {
        const effectiveQty = it.quantity - (it.returnedQuantity ?? 0);
        subtotal += Math.max(0, effectiveQty) * Number(it.product.price);
      }
      total += subtotal * (1 + Number(o.vatRate) / 100);
    }
    return Math.round(total * 100) / 100;
  }

  async statusDistribution(range: Range) {
    const orderDate = this.dateFilter(range);
    const grouped = await this.prisma.order.groupBy({
      by: ['status'],
      where: orderDate ? { orderDate } : {},
      _count: { _all: true },
    });
    return grouped.map((g) => ({ status: g.status, count: g._count._all }));
  }

  async ordersTimeseries(range: Range, granularity: 'day' | 'month') {
    const orderDate = this.dateFilter(range);
    const orders = await this.prisma.order.findMany({
      where: orderDate ? { orderDate } : {},
      select: { orderDate: true },
      orderBy: { orderDate: 'asc' },
    });
    const bucket = new Map<string, number>();
    for (const o of orders) {
      const d = o.orderDate;
      const key =
        granularity === 'month'
          ? `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
          : d.toISOString().slice(0, 10);
      bucket.set(key, (bucket.get(key) ?? 0) + 1);
    }
    return Array.from(bucket.entries()).map(([period, count]) => ({
      period,
      count,
    }));
  }

  async quality(range: Range) {
    const orderDate = this.dateFilter(range);
    const items = await this.prisma.orderItem.findMany({
      where: orderDate ? { order: { orderDate } } : {},
      select: { quantity: true, returnedQuantity: true },
    });
    const totalQty = items.reduce((s, i) => s + i.quantity, 0);
    const returnedQty = items.reduce(
      (s, i) => s + (i.returnedQuantity ?? 0),
      0,
    );
    return {
      totalQuantity: totalQty,
      returnedQuantity: returnedQty,
      returnRate: totalQty > 0 ? returnedQty / totalQty : 0,
    };
  }

  async topCustomers(range: Range, limit: number) {
    const orderDate = this.dateFilter(range);
    const grouped = await this.prisma.order.groupBy({
      by: ['customerId'],
      where: orderDate ? { orderDate } : {},
      _count: { _all: true },
      orderBy: { _count: { customerId: 'desc' } },
      take: limit,
    });
    const customers = await this.prisma.customer.findMany({
      where: { id: { in: grouped.map((g) => g.customerId) } },
    });
    const nameById = new Map(customers.map((c) => [c.id, c.name]));
    return grouped.map((g) => ({
      customerId: g.customerId,
      customerName: nameById.get(g.customerId) ?? '—',
      orderCount: g._count._all,
    }));
  }

  async courierPerformance(range: Range) {
    // STARTED veya rapor oluşturulmuş sevkiyatlar üzerinden teslim sayısı.
    const shipments = await this.prisma.shipment.findMany({
      include: { courier: true, _count: { select: { orders: true } } },
    });
    const byCourier = new Map<
      string,
      { courierName: string; deliveredOrders: number; shipments: number }
    >();
    for (const s of shipments) {
      const cur = byCourier.get(s.courierId) ?? {
        courierName: s.courier.fullName,
        deliveredOrders: 0,
        shipments: 0,
      };
      cur.shipments += 1;
      cur.deliveredOrders += s._count.orders;
      byCourier.set(s.courierId, cur);
    }
    return Array.from(byCourier.entries()).map(([courierId, v]) => ({
      courierId,
      ...v,
    }));
  }
}
