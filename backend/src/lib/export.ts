import * as XLSX from 'xlsx';
import PDFDocument from 'pdfkit';

export interface RsvpExportRow {
  sira: number;
  adSoyad: string;
  ogrenciNo: string;
  bolum: string;
  telefon: string;
  takim: string;
  durum: string;
  not: string;
}

export function buildEventExcelBuffer(eventTitle: string, rows: RsvpExportRow[]): Buffer {
  const worksheet = XLSX.utils.json_to_sheet(
    rows.map((r) => ({
      'Sıra': r.sira,
      'Ad Soyad': r.adSoyad,
      'Öğrenci No': r.ogrenciNo,
      'Bölüm': r.bolum,
      'Telefon': r.telefon,
      'Takım': r.takim,
      'Katılım': r.durum,
      'Not': r.not,
      'İmza / Yoklama': '',
    }))
  );
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'KatilimciListesi');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export function buildEventPdfBuffer(
  eventTitle: string,
  eventDate: string,
  location: string,
  rows: RsvpExportRow[]
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(16).fillColor('#1D4ED8').text('MCBU Proje ve Inovasyon Kulubu', { align: 'center' });
    doc.fontSize(13).fillColor('#09090B').text(`${eventTitle} — Katilimci & Yoklama Listesi`, { align: 'center' });
    doc.fontSize(10).fillColor('#475569').text(`Tarih: ${eventDate}   |   Konum: ${location}`, { align: 'center' });
    doc.moveDown(1.2);

    doc.fontSize(9).fillColor('#09090B');
    doc.text('#   Ad Soyad                     Ogrenci No     Takim                Telefon           Imza');
    doc.moveTo(40, doc.y + 3).lineTo(555, doc.y + 3).stroke('#CBD5E1');
    doc.moveDown(0.5);

    rows.forEach((r) => {
      const line = `${String(r.sira).padEnd(3)} ${r.adSoyad.slice(0, 26).padEnd(28)} ${r.ogrenciNo.slice(0, 13).padEnd(14)} ${r.takim.slice(0, 18).padEnd(20)} ${r.telefon.slice(0, 15).padEnd(17)} ______`;
      doc.text(line);
      doc.moveDown(0.35);
    });

    doc.end();
  });
}
