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

  /** Sevkiyata çıkmış (IN_SHIPMENT) siparişler düzenlenemez. */
  private async assertEditable(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });
    if (!order) throw new NotFoundException('Sipariş bulunamadı.');
    if (order.status === OrderStatus.IN_SHIPMENT) {
      throw new ConflictException(
        'Sevkiyata çıkmış sipariş düzenlenemez.',
      );
    }
    return order;
  }

  async findAll(query: OrderQueryDto) {
    const where: Prisma.OrderWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.customerId) where.customerId = query.customerId;
    if (query.start || query.end) {
      where.orderDate = {};
      if (query.start) where.orderDate.gte = new Date(query.start);
      if (query.end) where.orderDate.lte = new Date(query.end);
    }
    const [data, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip: query.skip,
        take: query.limit,
        orderBy: { orderDate: 'desc' },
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

  create(dto: UpsertOrderDto) {
    return this.prisma.order.create({
      data: {
        customerId: dto.customerId,
        orderDate: new Date(dto.orderDate),
        vatRate: dto.vatRate ?? 20,
        notes: dto.notes,
        items: {
          create: dto.items.map((it) => ({
            productId: it.productId,
            quantity: it.quantity,
          })),
        },
      },
      include: this.detailInclude,
    });
  }

  async update(id: string, dto: UpsertOrderDto) {
    await this.assertEditable(id);
    // Kalemleri baştan yazarız (sil + oluştur) — tutarlı ve basit.
    return this.prisma.$transaction(async (tx) => {
      await tx.orderItem.deleteMany({ where: { orderId: id } });
      return tx.order.update({
        where: { id },
        data: {
          customerId: dto.customerId,
          orderDate: new Date(dto.orderDate),
          vatRate: dto.vatRate ?? 20,
          notes: dto.notes,
          items: {
            create: dto.items.map((it) => ({
              productId: it.productId,
              quantity: it.quantity,
            })),
          },
        },
        include: this.detailInclude,
      });
    });
  }

  async remove(id: string) {
    await this.assertEditable(id);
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
        unitPrice: Number(it.product.price),
      })),
    });
  }
}
