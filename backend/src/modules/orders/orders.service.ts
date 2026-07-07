import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FileType, OrderStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma.service';
import { paginated } from '../../common/dto/pagination.dto';
import { FilesService } from '../files/files.service';
import { PdfService } from '../pdf/pdf.service';
import { ItemsFeedbackDto, OrderQueryDto, UpsertOrderDto } from './dto';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly pdf: PdfService,
  ) {}

  private readonly detailInclude = {
    customer: true,
    items: { include: { product: true } },
    invoiceFile: true,
    deliveryNotes: { include: { file: true } },
  } satisfies Prisma.OrderInclude;

  /** Yalnızca PENDING siparişler düzenlenebilir (sevkiyattaki ve teslim edilenler hariç). */
  private async assertEditable(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });
    if (!order) throw new NotFoundException('Sipariş bulunamadı.');
    if (order.status === OrderStatus.IN_SHIPMENT) {
      throw new ConflictException('Sevkiyata çıkmış sipariş düzenlenemez.');
    }
    if (order.status === OrderStatus.DELIVERED) {
      throw new ConflictException(
        'Teslim edilen sipariş düzenlenemez; yalnızca silinebilir.',
      );
    }
    return order;
  }

  /** Silme kuralı: sevkiyattaki sipariş silinemez; teslim edilen silinebilir. */
  private async assertDeletable(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });
    if (!order) throw new NotFoundException('Sipariş bulunamadı.');
    if (order.status === OrderStatus.IN_SHIPMENT) {
      throw new ConflictException('Sevkiyata çıkmış sipariş silinemez.');
    }
    return order;
  }

  async findAll(query: OrderQueryDto) {
    const where: Prisma.OrderWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.customerId) where.customerId = query.customerId;
    if (query.q) {
      where.customer = {
        name: { contains: query.q, mode: 'insensitive' },
      };
    }
    if (query.start || query.end) {
      where.orderDate = {};
      if (query.start) where.orderDate.gte = new Date(query.start);
      if (query.end) where.orderDate.lte = new Date(query.end);
    }

    const dir = query.sortDir ?? 'desc';
    let orderBy: Prisma.OrderOrderByWithRelationInput;
    switch (query.sortBy) {
      case 'orderDate':
        orderBy = { orderDate: dir };
        break;
      case 'customer':
        orderBy = { customer: { name: dir } };
        break;
      case 'status':
        orderBy = { status: dir };
        break;
      default:
        // Varsayılan: en son eklenen üstte (yeni sipariş her zaman görünür).
        orderBy = { createdAt: dir };
    }

    const [data, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy,
        include: this.detailInclude,
      }),
      this.prisma.order.count({ where }),
    ]);
    return paginated(data, total, query.page, query.limit);
  }

  findOne(id: string) {
    return this.prisma.order.findUniqueOrThrow({
      where: { id },
      include: this.detailInclude,
    });
  }

  /** Kalemler için güncel ürün fiyatlarını anlık görüntü olarak alır. */
  private async buildItems(items: UpsertOrderDto['items']) {
    const productIds = [...new Set(items.map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, price: true },
    });
    const priceById = new Map(products.map((p) => [p.id, p.price]));
    return items.map((it) => ({
      productId: it.productId,
      quantity: it.quantity,
      unitPrice: priceById.get(it.productId) ?? 0,
    }));
  }

  async create(dto: UpsertOrderDto) {
    const items = await this.buildItems(dto.items);
    return this.prisma.order.create({
      data: {
        customerId: dto.customerId,
        orderDate: new Date(dto.orderDate),
        vatRate: dto.vatRate ?? 20,
        notes: dto.notes,
        items: { create: items },
      },
      include: this.detailInclude,
    });
  }

  async update(id: string, dto: UpsertOrderDto) {
    await this.assertEditable(id);
    const items = await this.buildItems(dto.items);
    // Kalemleri baştan yazarız (sil + oluştur) — düzenlemede güncel fiyatla yeniden anlık görüntü.
    return this.prisma.$transaction(async (tx) => {
      await tx.orderItem.deleteMany({ where: { orderId: id } });
      return tx.order.update({
        where: { id },
        data: {
          customerId: dto.customerId,
          orderDate: new Date(dto.orderDate),
          vatRate: dto.vatRate ?? 20,
          notes: dto.notes,
          items: { create: items },
        },
        include: this.detailInclude,
      });
    });
  }

  async remove(id: string) {
    await this.assertDeletable(id);
    return this.prisma.order.delete({ where: { id } });
  }

  async addDeliveryNotes(id: string, files: Express.Multer.File[]) {
    await this.prisma.order.findUniqueOrThrow({ where: { id } });
    const created: Prisma.OrderDeliveryNoteGetPayload<{
      include: { file: true };
    }>[] = [];
    for (const f of files) {
      const file = await this.files.store(f, FileType.DELIVERY_NOTE_PHOTO);
      const note = await this.prisma.orderDeliveryNote.create({
        data: { orderId: id, fileId: file.id },
        include: { file: true },
      });
      created.push(note);
    }
    return created;
  }

  async removeDeliveryNote(orderId: string, fileId: string) {
    const note = await this.prisma.orderDeliveryNote.findFirst({
      where: { orderId, fileId },
    });
    if (!note) throw new NotFoundException('İrsaliye fotoğrafı bulunamadı.');
    await this.prisma.orderDeliveryNote.delete({ where: { id: note.id } });
    await this.files.delete(fileId);
    return { success: true };
  }

  async setInvoice(id: string, file: Express.Multer.File) {
    const order = await this.prisma.order.findUniqueOrThrow({ where: { id } });
    const stored = await this.files.store(file, FileType.INVOICE_PDF);
    // Eski fatura varsa temizle.
    if (order.invoiceFileId) {
      await this.files.delete(order.invoiceFileId).catch(() => undefined);
    }
    return this.prisma.order.update({
      where: { id },
      data: { invoiceFileId: stored.id },
      include: this.detailInclude,
    });
  }

  async getInvoiceUrl(id: string) {
    const order = await this.prisma.order.findUniqueOrThrow({ where: { id } });
    if (!order.invoiceFileId) {
      throw new NotFoundException('Bu siparişe ait fatura bulunmuyor.');
    }
    const url = await this.files.getSignedUrl(order.invoiceFileId);
    return { url };
  }

  /** Teslimat geri bildirimi (iade/eksik) — ileriye dönük düzenlenebilir. */
  async updateItemsFeedback(id: string, dto: ItemsFeedbackDto) {
    await this.prisma.order.findUniqueOrThrow({ where: { id } });
    return this.prisma.$transaction(
      dto.items.map((f) =>
        this.prisma.orderItem.update({
          where: { id: f.itemId },
          data: {
            deliveredQuantity: f.deliveredQuantity,
            returnedQuantity: f.returnedQuantity,
            feedbackNote: f.feedbackNote,
          },
        }),
      ),
    );
  }

  async generateDocumentPdf(id: string): Promise<Buffer> {
    const order = await this.prisma.order.findUniqueOrThrow({
      where: { id },
      include: { customer: true, items: { include: { product: true } } },
    });
    return this.pdf.generateOrderDocument({
      orderId: order.id,
      customerName: order.customer.name,
      orderDate: order.orderDate,
      vatRate: Number(order.vatRate),
      items: order.items.map((it) => ({
        productName: it.product.name,
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
      })),
    });
  }
}
