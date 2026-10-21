import { TestBed } from '@angular/core/testing';
import { InvoiceData } from './invoice.model';
import { InvoicePdfService } from './invoice-pdf.service';

function makeData(overrides: Partial<InvoiceData> = {}): InvoiceData {
  return {
    invoiceNumber: '#42',
    billId: 42,
    status: 'BELUM_LUNAS',
    studentName: 'Budi Santoso',
    studentNisn: '1234567890',
    studentClass: 'X RPL',
    periodMonth: 9,
    periodYear: 2025,
    academicYear: '2025/2026',
    semester: 'Ganjil',
    description: 'SPP September',
    amount: 150000,
    dueDate: '2025-09-10',
    issuedAt: '2025-09-01T02:00:00.000Z',
    generatedAt: '2025-09-02T00:00:00.000Z',
    ...overrides,
  };
}

describe('InvoicePdfService', () => {
  let service: InvoicePdfService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(InvoicePdfService);
  });

  it('produces an A4 portrait PDF with a safe file name', async () => {
    const file = await service.buildPdf(makeData());

    expect(file.fileName).toBe('invoice-SPP-42-2025-09.pdf');
    expect(file.blob.size).toBeGreaterThan(0);

    const buffer = await file.blob.arrayBuffer();
    expect(new TextDecoder().decode(buffer.slice(0, 5))).toBe('%PDF-');

    const source = new TextDecoder().decode(buffer);
    const pages = source.match(/\/Type\s*\/Page\b/g) ?? [];
    expect(pages.length).toBe(1);

    const mediaBox = source.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
    expect(mediaBox).not.toBeNull();
    if (mediaBox) {
      const width = Number(mediaBox[1]);
      const height = Number(mediaBox[2]);
      // A4 portrait sekitar 595.28 x 841.89 pt.
      expect(width).toBeGreaterThan(590);
      expect(width).toBeLessThan(600);
      expect(height).toBeGreaterThan(835);
      expect(height).toBeLessThan(850);
    }
  });

  it('renders invoice labels, status and total', async () => {
    const file = await service.buildPdf(makeData());
    const source = new TextDecoder().decode(await file.blob.arrayBuffer());

    expect(source).toContain('INVOICE');
    expect(source).toContain('DITAGIHKAN KEPADA');
    expect(source).toContain('Nomor Tagihan');
    expect(source).toContain('Tanggal Terbit');
    expect(source).toContain('Jatuh Tempo');
    expect(source).toContain('RINCIAN TAGIHAN');
    expect(source).toContain('TOTAL TAGIHAN');
    expect(source).toContain('INFORMASI PEMBAYARAN');
    expect(source).toContain('BELUM LUNAS');
    expect(source).toContain('Rp 150.000');
  });

  it('marks a paid invoice as LUNAS without receipt details', async () => {
    const file = await service.buildPdf(makeData({ status: 'LUNAS', description: null }));
    const source = new TextDecoder().decode(await file.blob.arrayBuffer());

    expect(source).toContain('LUNAS');
    expect(source).toContain('telah dibayar');
    expect(source).toContain('struk pembayaran');
    expect(source).not.toContain('BUKTI PEMBAYARAN SPP');
    expect(source).not.toContain('Tanggal Pembayaran');
  });

  it('keeps one page with a long student name and a large amount', async () => {
    const file = await service.buildPdf(
      makeData({
        studentName: 'Muhammad Rizky Pratama Putra Wijaya Kusumawardhana Saputra',
        description:
          'SPP bulan September termasuk kegiatan praktik, administrasi, dan perlengkapan sekolah',
        amount: 1234567890,
      }),
    );
    const source = new TextDecoder().decode(await file.blob.arrayBuffer());

    const pages = source.match(/\/Type\s*\/Page\b/g) ?? [];
    expect(pages.length).toBe(1);
    expect(source).toContain('Rp 1.234.567.890');
  });

  it('does not throw when optional identity fields are absent', async () => {
    const file = await service.buildPdf(
      makeData({
        studentName: null,
        studentNisn: null,
        studentClass: null,
        academicYear: null,
        semester: null,
        description: null,
        issuedAt: null,
      }),
    );

    expect(file.blob.size).toBeGreaterThan(0);
  });
});
