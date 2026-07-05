import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FileType } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../common/prisma.service';
import { StorageService } from './storage.service';

const BUCKET_DELIVERY_NOTES =
  process.env.SUPABASE_STORAGE_BUCKET_DELIVERY_NOTES ?? 'delivery-notes';
const BUCKET_INVOICES =
  process.env.SUPABASE_STORAGE_BUCKET_INVOICES ?? 'invoices';

const MAX_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const ALLOWED_IMAGE = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_PDF = ['application/pdf'];

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private validate(file: Express.Multer.File, allowed: string[]) {
    if (!file) {
      throw new BadRequestException('Dosya bulunamadı.');
    }
    if (file.size > MAX_SIZE_BYTES) {
      throw new BadRequestException('Dosya boyutu en fazla 15 MB olabilir.');
    }
    if (!allowed.includes(file.mimetype)) {
      throw new BadRequestException(
        `Desteklenmeyen dosya türü: ${file.mimetype}`,
      );
    }
  }

  /** İrsaliye fotoğrafı veya fatura PDF'ini Storage'a yazar, DB kaydı oluşturur. */
  async store(file: Express.Multer.File, fileType: FileType) {
    const isInvoice = fileType === FileType.INVOICE_PDF;
    this.validate(file, isInvoice ? ALLOWED_PDF : ALLOWED_IMAGE);

    const bucket = isInvoice ? BUCKET_INVOICES : BUCKET_DELIVERY_NOTES;
    const ext = file.originalname.split('.').pop() ?? 'bin';
    const storagePath = `${new Date().getFullYear()}/${randomUUID()}.${ext}`;

    await this.storage.upload(bucket, storagePath, file.buffer, file.mimetype);

    return this.prisma.file.create({
      data: {
        bucket,
        storagePath,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: BigInt(file.size),
        fileType,
      },
    });
  }

  async getSignedUrl(fileId: string): Promise<string> {
    const file = await this.prisma.file.findUnique({ where: { id: fileId } });
    if (!file) {
      throw new NotFoundException('Dosya bulunamadı.');
    }
    return this.storage.createSignedUrl(file.bucket, file.storagePath);
  }

  async delete(fileId: string) {
    const file = await this.prisma.file.findUnique({ where: { id: fileId } });
    if (!file) {
      throw new NotFoundException('Dosya bulunamadı.');
    }
    await this.storage.remove(file.bucket, file.storagePath);
    await this.prisma.file.delete({ where: { id: fileId } });
  }
}
