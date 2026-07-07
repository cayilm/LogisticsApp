import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma, ShipmentStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';
import { paginated } from '../../common/dto/pagination.dto';
import { MapsService } from '../maps/maps.service';
import { PdfService } from '../pdf/pdf.service';
import {
  DeliverShipmentDto,
  ShipmentQueryDto,
  UpsertShipmentDto,
} from './dto';

@Injectable()
export class ShipmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly maps: MapsService,
    private readonly pdf: PdfService,
  ) {}

  private readonly detailInclude = {
    courier: true,
    orders: {
      orderBy: { sequence: 'asc' as const },
      include: {
        order: {
          include: {
            customer: true,
            items: { include: { product: true } },
          },
        },
      },
    },
  } satisfies Prisma.ShipmentInclude;

  private async getOrThrow(id: string) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id },
      include: this.detailInclude,
    });
    if (!shipment) throw new NotFoundException('Sevkiyat bulunamadı.');
    return shipment;
  }

  private assertNotStarted(status: ShipmentStatus) {
    if (status === ShipmentStatus.STARTED) {
      throw new ConflictException('Sevkiyat başladı; artık düzenlenemez.');
    }
    if (status === ShipmentStatus.COMPLETED) {
      throw new ConflictException('Sevkiyat teslim edildi; artık düzenlenemez.');
    }
  }

  async findAll(query: ShipmentQueryDto) {
    const where: Prisma.ShipmentWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.courierId) where.courierId = query.courierId;
    if (query.q) {
      where.courier = { fullName: { contains: query.q, mode: 'insensitive' } };
    }
    if (query.start || query.end) {
      where.shipmentDate = {};
      if (query.start) where.shipmentDate.gte = new Date(query.start);
      if (query.end) where.shipmentDate.lte = new Date(query.end);
    }

    const dir = query.sortDir ?? 'desc';
    let orderBy: Prisma.ShipmentOrderByWithRelationInput;
    switch (query.sortBy) {
      case 'created':
        orderBy = { createdAt: dir };
        break;
      case 'courier':
        orderBy = { courier: { fullName: dir } };
        break;
      case 'status':
        orderBy = { status: dir };
        break;
      default:
        orderBy = { shipmentDate: dir };
    }

    const [rows, total] = await Promise.all([
      this.prisma.shipment.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy,
        include: {
          courier: true,
          _count: { select: { orders: true } },
          orders: {
            select: {
              order: {
                select: {
                  vatRate: true,
                  items: { select: { quantity: true, unitPrice: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.shipment.count({ where }),
    ]);

    // Her sevkiyat için toplam ücreti (KDV dahil) hesapla ve ekle.
    const data = rows.map((s) => {
      let totalAmount = 0;
      for (const so of s.orders) {
        const sub = so.order.items.reduce(
          (acc, it) => acc + it.quantity * Number(it.unitPrice),
          0,
        );
        totalAmount += sub * (1 + Number(so.order.vatRate) / 100);
      }
      const { orders: _orders, ...rest } = s;
      return { ...rest, totalAmount: Math.round(totalAmount * 100) / 100 };
    });

    return paginated(data, total, query.page, query.limit);
  }

  findOne(id: string) {
    return this.getOrThrow(id);
  }

  /**
   * Tarih aralığındaki tüm PENDING siparişler. Zaten bir sevkiyata bağlı
   * olanlar (shipmentOrder mevcut) hariç tutulur.
   */
  availableOrders(start: string, end: string) {
    return this.prisma.order.findMany({
      where: {
        status: OrderStatus.PENDING,
        orderDate: { gte: new Date(start), lte: new Date(end) },
        shipmentOrder: null,
      },
      orderBy: { orderDate: 'asc' },
      include: { customer: true, items: { include: { product: true } } },
    });
  }

  private async linkOrders(
    tx: Prisma.TransactionClient,
    shipmentId: string,
    orders: UpsertShipmentDto['orders'],
  ) {
    for (const ref of orders) {
      // UNIQUE(orderId) — sipariş başka sevkiyatta ise hata.
      const existing = await tx.shipmentOrder.findUnique({
        where: { orderId: ref.orderId },
      });
      if (existing && existing.shipmentId !== shipmentId) {
        throw new ConflictException(
          'Bir sipariş yalnızca tek sevkiyatta olabilir.',
        );
      }
      await tx.shipmentOrder.create({
        data: {
          shipmentId,
          orderId: ref.orderId,
          sequence: ref.sequence,
        },
      });
    }
  }

  async create(dto: UpsertShipmentDto) {
    return this.prisma.$transaction(async (tx) => {
      const shipment = await tx.shipment.create({
        data: {
          courierId: dto.courierId,
          shipmentDate: new Date(dto.shipmentDate),
          dateRangeStart: new Date(dto.dateRangeStart),
          dateRangeEnd: new Date(dto.dateRangeEnd),
          note: dto.note,
        },
      });
      await this.linkOrders(tx, shipment.id, dto.orders);
      return tx.shipment.findUniqueOrThrow({
        where: { id: shipment.id },
        include: this.detailInclude,
      });
    });
  }

  async update(id: string, dto: UpsertShipmentDto) {
    const shipment = await this.getOrThrow(id);
    this.assertNotStarted(shipment.status);

    return this.prisma.$transaction(async (tx) => {
      // Mevcut bağları temizle (siparişler serbest kalır).
      await tx.shipmentOrder.deleteMany({ where: { shipmentId: id } });
      await tx.shipment.update({
        where: { id },
        data: {
          courierId: dto.courierId,
          shipmentDate: new Date(dto.shipmentDate),
          dateRangeStart: new Date(dto.dateRangeStart),
          dateRangeEnd: new Date(dto.dateRangeEnd),
          note: dto.note,
        },
      });
      await this.linkOrders(tx, id, dto.orders);
      return tx.shipment.findUniqueOrThrow({
        where: { id },
        include: this.detailInclude,
      });
    });
  }

  async remove(id: string) {
    const shipment = await this.getOrThrow(id);
    this.assertNotStarted(shipment.status);
    // REPORT_CREATED ise bağlı siparişleri PENDING'e döndür.
    return this.prisma.$transaction(async (tx) => {
      if (shipment.status === ShipmentStatus.REPORT_CREATED) {
        const orderIds = shipment.orders.map((o) => o.orderId);
        await tx.order.updateMany({
          where: { id: { in: orderIds } },
          data: { status: OrderStatus.PENDING },
        });
      }
      await tx.shipment.delete({ where: { id } });
      return { success: true };
    });
  }

  /** Ücretsiz Google Maps paylaşım linki üretir ve kaydeder. */
  async buildRoute(id: string) {
    const shipment = await this.getOrThrow(id);
    // Duraklar sequence sırasında. Koordinat yoksa müşterinin Maps linkinden çöz.
    const stops: { latitude: number; longitude: number }[] = [];
    const missing: string[] = [];

    for (const so of shipment.orders) {
      const c = so.order.customer;
      let lat = c.latitude != null ? Number(c.latitude) : null;
      let lng = c.longitude != null ? Number(c.longitude) : null;

      if ((lat == null || lng == null) && c.mapsUrl) {
        const resolved = await this.maps.resolveUrl(c.mapsUrl);
        if (resolved.latitude != null && resolved.longitude != null) {
          lat = resolved.latitude;
          lng = resolved.longitude;
          // Çözülen koordinatı müşteriye kaydet (bir dahaki sefere hazır).
          await this.prisma.customer.update({
            where: { id: c.id },
            data: { latitude: lat, longitude: lng },
          });
        }
      }

      if (lat != null && lng != null) {
        stops.push({ latitude: lat, longitude: lng });
      } else {
        missing.push(c.name);
      }
    }

    if (stops.length === 0) {
      throw new BadRequestException(
        'Konumu tanımlı müşteri bulunmadığı için rota oluşturulamadı.',
      );
    }
    if (missing.length > 0) {
      throw new BadRequestException(
        `Şu müşterilerin konumu çözülemedi, rotaya eklenemedi: ${missing.join(
          ', ',
        )}. Müşteri kaydında geçerli bir Google Maps linki girin.`,
      );
    }
    const routeUrl = this.maps.buildRouteUrl(stops);
    return this.prisma.shipment.update({
      where: { id },
      data: { routeUrl },
      include: this.detailInclude,
    });
  }

  /** REPORT_CREATED: rapor oluştur, siparişleri IN_SHIPMENT yap. */
  async createReport(id: string) {
    const shipment = await this.getOrThrow(id);
    if (shipment.status !== ShipmentStatus.DRAFT) {
      throw new ConflictException(
        'Yalnızca taslak sevkiyat için rapor oluşturulabilir.',
      );
    }
    const orderIds = shipment.orders.map((o) => o.orderId);
    return this.prisma.$transaction(async (tx) => {
      await tx.order.updateMany({
        where: { id: { in: orderIds } },
        data: { status: OrderStatus.IN_SHIPMENT },
      });
      return tx.shipment.update({
        where: { id },
        data: {
          status: ShipmentStatus.REPORT_CREATED,
          reportCreatedAt: new Date(),
        },
        include: this.detailInclude,
      });
    });
  }

  /** Geri alma: REPORT_CREATED → DRAFT, siparişler PENDING. */
  async unreport(id: string) {
    const shipment = await this.getOrThrow(id);
    if (shipment.status !== ShipmentStatus.REPORT_CREATED) {
      throw new ConflictException(
        'Yalnızca raporu oluşturulmuş sevkiyat geri alınabilir.',
      );
    }
    const orderIds = shipment.orders.map((o) => o.orderId);
    return this.prisma.$transaction(async (tx) => {
      await tx.order.updateMany({
        where: { id: { in: orderIds } },
        data: { status: OrderStatus.PENDING },
      });
      return tx.shipment.update({
        where: { id },
        data: { status: ShipmentStatus.DRAFT, reportCreatedAt: null },
        include: this.detailInclude,
      });
    });
  }

  /** STARTED: kilitler. Rapor oluşturulmuş olmalı. */
  async start(id: string) {
    const shipment = await this.getOrThrow(id);
    if (shipment.status !== ShipmentStatus.REPORT_CREATED) {
      throw new ConflictException(
        'Sevkiyatı başlatmak için önce rapor oluşturulmalıdır.',
      );
    }
    return this.prisma.shipment.update({
      where: { id },
      data: { status: ShipmentStatus.STARTED, startedAt: new Date() },
      include: this.detailInclude,
    });
  }

  /**
   * Teslimat/onaylama: geri bildirim (iade/eksik) yazılır ve bağlı TÜM
   * siparişler DELIVERED yapılır — atomik transaction.
   */
  async deliver(id: string, dto: DeliverShipmentDto) {
    const shipment = await this.getOrThrow(id);
    if (
      shipment.status !== ShipmentStatus.REPORT_CREATED &&
      shipment.status !== ShipmentStatus.STARTED
    ) {
      throw new ConflictException(
        'Teslimat için sevkiyat raporu oluşturulmuş veya başlatılmış olmalıdır.',
      );
    }
    const orderIds = shipment.orders.map((o) => o.orderId);

    return this.prisma.$transaction(async (tx) => {
      for (const f of dto.feedback ?? []) {
        await tx.orderItem.update({
          where: { id: f.itemId },
          data: {
            deliveredQuantity: f.deliveredQuantity,
            returnedQuantity: f.returnedQuantity,
            feedbackNote: f.feedbackNote,
          },
        });
      }
      await tx.order.updateMany({
        where: { id: { in: orderIds } },
        data: { status: OrderStatus.DELIVERED },
      });
      // Sevkiyat teslim edilerek kapanır.
      return tx.shipment.update({
        where: { id },
        data: { status: ShipmentStatus.COMPLETED },
        include: this.detailInclude,
      });
    });
  }

  async exportPdf(id: string): Promise<Buffer> {
    const shipment = await this.getOrThrow(id);
    return this.pdf.generateShipmentList({
      shipmentId: shipment.id,
      courierName: shipment.courier.fullName,
      shipmentDate: shipment.shipmentDate,
      dateRangeStart: shipment.dateRangeStart,
      dateRangeEnd: shipment.dateRangeEnd,
      note: shipment.note,
      stops: shipment.orders.map((so) => ({
        sequence: so.sequence,
        customerName: so.order.customer.name,
        addressText: so.order.customer.addressText,
        latitude:
          so.order.customer.latitude != null
            ? Number(so.order.customer.latitude)
            : null,
        longitude:
          so.order.customer.longitude != null
            ? Number(so.order.customer.longitude)
            : null,
        products: so.order.items.map((it) => ({
          name: it.product.name,
          quantity: it.quantity,
        })),
      })),
    });
  }
}
