import { Injectable } from '@nestjs/common';
import { existsSync } from 'fs';
import { join } from 'path';
import PDFDocument from 'pdfkit';

interface OrderPdfItem {
  productName: string;
  quantity: number;
  unitPrice: number;
}

export interface OrderPdfData {
  orderId: string;
  customerName: string;
  orderDate: Date;
  vatRate: number;
  items: OrderPdfItem[];
}

export interface ShipmentPdfStop {
  sequence: number;
  customerName: string;
  addressText?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  products: { name: string; quantity: number }[];
}

export interface ShipmentPdfData {
  shipmentId: string;
  courierName: string;
  shipmentDate: Date;
  dateRangeStart: Date;
  dateRangeEnd: Date;
  note?: string | null;
  stops: ShipmentPdfStop[];
}

const money = (n: number) =>
  new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2 }).format(n) + ' TL';
const dateTr = (d: Date) => new Intl.DateTimeFormat('tr-TR').format(d);

// Renkler
const NAVY = '#0f172a';
const BLUE = '#2563eb';
const GRAY = '#64748b';
const LIGHT = '#f1f5f9';
const BORDER = '#e2e8f0';

const FONT_DIR = join(process.cwd(), 'assets', 'fonts');
const REGULAR = join(FONT_DIR, 'Roboto-Regular.ttf');
const BOLD = join(FONT_DIR, 'Roboto-Bold.ttf');

@Injectable()
export class PdfService {
  private readonly hasFonts = existsSync(REGULAR) && existsSync(BOLD);

  private buildDoc(): PDFKit.PDFDocument {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    if (this.hasFonts) {
      doc.registerFont('tr', REGULAR);
      doc.registerFont('tr-bold', BOLD);
      doc.font('tr');
    }
    return doc;
  }

  private f(doc: PDFKit.PDFDocument, bold = false) {
    if (this.hasFonts) doc.font(bold ? 'tr-bold' : 'tr');
    else doc.font(bold ? 'Helvetica-Bold' : 'Helvetica');
    return doc;
  }

  private toBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      doc.on('data', (c) => chunks.push(c as Buffer));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.end();
    });
  }

  /** Üst başlık bandı (marka + belge başlığı + no). */
  private header(doc: PDFKit.PDFDocument, title: string, docNo: string) {
    const x = doc.page.margins.left;
    const w = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    doc.rect(x, 40, w, 56).fill(NAVY);
    this.f(doc, true).fillColor('#ffffff').fontSize(16).text('LOJİSTİK YÖNETİM', x + 16, 54);
    this.f(doc).fillColor('#cbd5e1').fontSize(9).text('Dağıtım & Teslimat', x + 16, 74);
    this.f(doc, true).fillColor('#ffffff').fontSize(15).text(title, x, 58, {
      width: w - 16,
      align: 'right',
    });
    this.f(doc).fillColor('#cbd5e1').fontSize(8).text(`No: ${docNo}`, x, 78, {
      width: w - 16,
      align: 'right',
    });
    doc.fillColor(NAVY).y = 112;
    doc.x = x;
  }

  /** Etiket-değer meta satırları. */
  private metaRows(doc: PDFKit.PDFDocument, rows: [string, string][]) {
    const x = doc.page.margins.left;
    rows.forEach(([k, v]) => {
      const y = doc.y;
      this.f(doc, true).fillColor(GRAY).fontSize(9).text(k.toUpperCase(), x, y, { width: 120 });
      this.f(doc).fillColor(NAVY).fontSize(11).text(v, x + 130, y - 1);
      doc.moveDown(0.4);
    });
    doc.moveDown(0.6);
  }

  private footer(doc: PDFKit.PDFDocument) {
    const x = doc.page.margins.left;
    const w = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const y = doc.page.height - 56;
    doc.moveTo(x, y).lineTo(x + w, y).strokeColor(BORDER).stroke();
    this.f(doc)
      .fillColor(GRAY)
      .fontSize(8)
      .text(`Oluşturulma: ${new Date().toLocaleString('tr-TR')}`, x, y + 8, {
        width: w,
        align: 'center',
      });
  }

  // ---- Sipariş Dökümü ----
  async generateOrderDocument(data: OrderPdfData): Promise<Buffer> {
    const doc = this.buildDoc();
    this.header(doc, 'SİPARİŞ DÖKÜMÜ', data.orderId.slice(0, 8).toUpperCase());
    this.metaRows(doc, [
      ['Müşteri', data.customerName],
      ['Sipariş Tarihi', dateTr(data.orderDate)],
    ]);

    // Tablo başlıkları
    const cols = [
      { label: 'ÜRÜN', w: 240, align: 'left' as const },
      { label: 'ADET', w: 60, align: 'right' as const },
      { label: 'BİRİM FİYAT', w: 100, align: 'right' as const },
      { label: 'TUTAR', w: 99, align: 'right' as const },
    ];
    this.tableHead(doc, cols);

    let subtotal = 0;
    data.items.forEach((it, i) => {
      const lineTotal = it.quantity * it.unitPrice;
      subtotal += lineTotal;
      this.tableRow(doc, cols, i, [
        it.productName,
        String(it.quantity),
        money(it.unitPrice),
        money(lineTotal),
      ]);
    });

    const vat = (subtotal * data.vatRate) / 100;
    const grand = subtotal + vat;
    doc.moveDown(1);
    this.totalsBox(doc, [
      ['Ara Toplam', money(subtotal)],
      [`KDV (%${data.vatRate})`, money(vat)],
      ['GENEL TOPLAM', money(grand)],
    ]);

    this.footer(doc);
    return this.toBuffer(doc);
  }

  // ---- Sevkiyat Listesi ----
  async generateShipmentList(data: ShipmentPdfData): Promise<Buffer> {
    const doc = this.buildDoc();
    this.header(doc, 'SEVKİYAT LİSTESİ', data.shipmentId.slice(0, 8).toUpperCase());
    this.metaRows(doc, [
      ['Sevkiyat Günü', dateTr(data.shipmentDate)],
      ['Kurye', data.courierName],
      ['Sipariş Aralığı', `${dateTr(data.dateRangeStart)} – ${dateTr(data.dateRangeEnd)}`],
      ['Durak Sayısı', String(data.stops.length)],
      ...(data.note ? ([['Not', data.note]] as [string, string][]) : []),
    ]);

    data.stops
      .sort((a, b) => a.sequence - b.sequence)
      .forEach((stop) => {
        const x = doc.page.margins.left;
        const w = doc.page.width - doc.page.margins.left - doc.page.margins.right;
        if (doc.y > doc.page.height - 120) doc.addPage();
        const top = doc.y;
        // Durak başlığı
        doc.roundedRect(x, top, w, 24, 4).fill(LIGHT);
        doc.circle(x + 15, top + 12, 9).fill(BLUE);
        this.f(doc, true).fillColor('#ffffff').fontSize(10).text(String(stop.sequence), x + 11, top + 7);
        this.f(doc, true).fillColor(NAVY).fontSize(11).text(stop.customerName, x + 32, top + 6, {
          width: w - 40,
        });
        doc.y = top + 30;
        if (stop.addressText) {
          this.f(doc).fillColor(GRAY).fontSize(9).text(`Adres: ${stop.addressText}`, x + 32);
        }
        if (stop.latitude != null && stop.longitude != null) {
          this.f(doc).fillColor(GRAY).fontSize(9).text(
            `Konum: ${stop.latitude}, ${stop.longitude}`,
            x + 32,
          );
        }
        stop.products.forEach((p) => {
          this.f(doc).fillColor(NAVY).fontSize(10).text(`• ${p.name} — ${p.quantity} adet`, x + 32);
        });
        doc.moveDown(0.8);
      });

    this.footer(doc);
    return this.toBuffer(doc);
  }

  // ---- Tablo yardımcıları ----
  private tableHead(
    doc: PDFKit.PDFDocument,
    cols: { label: string; w: number; align: 'left' | 'right' }[],
  ) {
    const x = doc.page.margins.left;
    const y = doc.y;
    const w = cols.reduce((s, c) => s + c.w, 0);
    doc.rect(x, y, w, 22).fill(BLUE);
    let cx = x + 8;
    cols.forEach((c) => {
      this.f(doc, true).fillColor('#ffffff').fontSize(9).text(c.label, cx, y + 7, {
        width: c.w - 16,
        align: c.align,
      });
      cx += c.w;
    });
    doc.y = y + 22;
  }

  private tableRow(
    doc: PDFKit.PDFDocument,
    cols: { label: string; w: number; align: 'left' | 'right' }[],
    idx: number,
    values: string[],
  ) {
    const x = doc.page.margins.left;
    const y = doc.y;
    const w = cols.reduce((s, c) => s + c.w, 0);
    if (idx % 2 === 1) doc.rect(x, y, w, 20).fill(LIGHT);
    let cx = x + 8;
    cols.forEach((c, i) => {
      this.f(doc).fillColor(NAVY).fontSize(10).text(values[i], cx, y + 5, {
        width: c.w - 16,
        align: c.align,
      });
      cx += c.w;
    });
    doc.moveTo(x, y + 20).lineTo(x + w, y + 20).strokeColor(BORDER).stroke();
    doc.y = y + 20;
  }

  private totalsBox(doc: PDFKit.PDFDocument, rows: [string, string][]) {
    const w = 240;
    const x = doc.page.width - doc.page.margins.right - w;
    rows.forEach(([k, v], i) => {
      const y = doc.y;
      const isTotal = i === rows.length - 1;
      if (isTotal) doc.rect(x, y, w, 24).fill(NAVY);
      this.f(doc, isTotal)
        .fillColor(isTotal ? '#ffffff' : GRAY)
        .fontSize(isTotal ? 12 : 10)
        .text(k, x + 10, y + (isTotal ? 6 : 2), { width: w / 2 });
      this.f(doc, isTotal)
        .fillColor(isTotal ? '#ffffff' : NAVY)
        .fontSize(isTotal ? 12 : 10)
        .text(v, x + w / 2, y + (isTotal ? 6 : 2), { width: w / 2 - 10, align: 'right' });
      doc.y = y + (isTotal ? 26 : 18);
    });
  }
}
