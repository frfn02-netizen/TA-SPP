import { Tagihan } from '../tagihan/tagihan.model';
import {
  buildInvoiceData,
  formatInvoiceDate,
  invoiceFileName,
  mapInvoiceFetchError,
} from './invoice.util';
import { HttpErrorResponse } from '@angular/common/http';

function makeTagihan(overrides: Partial<Tagihan> = {}): Tagihan {
  return {
    id: 42,
    siswa_id: 1,
    tahun_ajaran_id: 1,
    bulan: 9,
    tahun: 2025,
    nominal: '150000.00',
    jatuh_tempo: '2025-09-10',
    status: 'BELUM_LUNAS',
    keterangan: 'SPP September',
    created_at: '2025-09-01T02:00:00.000Z',
    updated_at: '2025-09-01T02:00:00.000Z',
    nisn: '1234567890',
    nama: 'Budi Santoso',
    tingkat: 'X',
    jurusan: 'RPL',
    tahun_ajaran: '2025/2026',
    semester: 'GANJIL',
    ...overrides,
  };
}

describe('buildInvoiceData', () => {
  it('maps the bill into invoice data without inventing identifiers', () => {
    const data = buildInvoiceData(makeTagihan(), new Date('2025-09-02T00:00:00Z'));

    expect(data.invoiceNumber).toBe('#42');
    expect(data.billId).toBe(42);
    expect(data.status).toBe('BELUM_LUNAS');
    expect(data.studentName).toBe('Budi Santoso');
    expect(data.studentNisn).toBe('1234567890');
    expect(data.studentClass).toBe('X RPL');
    expect(data.periodMonth).toBe(9);
    expect(data.periodYear).toBe(2025);
    expect(data.academicYear).toBe('2025/2026');
    expect(data.semester).toBe('Ganjil');
    expect(data.amount).toBe(150000);
    expect(data.dueDate).toBe('2025-09-10');
    expect(data.issuedAt).toBe('2025-09-01T02:00:00.000Z');
    expect(data.generatedAt).toBe('2025-09-02T00:00:00.000Z');
  });

  it('keeps long student names and descriptions intact', () => {
    const longName = 'Muhammad Rizky Pratama Putra Wijaya Kusumawardhana';
    const longDescription =
      'SPP bulan September termasuk kegiatan praktik dan administrasi sekolah';
    const data = buildInvoiceData(makeTagihan({ nama: longName, keterangan: longDescription }));

    expect(data.studentName).toBe(longName);
    expect(data.description).toBe(longDescription);
  });

  it('handles missing optional fields without fabricating values', () => {
    const data = buildInvoiceData(
      makeTagihan({
        nama: undefined,
        nisn: undefined,
        tingkat: undefined,
        jurusan: undefined,
        tahun_ajaran: undefined,
        semester: undefined,
        keterangan: null,
        created_at: '',
      }),
    );

    expect(data.studentName).toBeNull();
    expect(data.studentNisn).toBeNull();
    expect(data.studentClass).toBeNull();
    expect(data.academicYear).toBeNull();
    expect(data.semester).toBeNull();
    expect(data.description).toBeNull();
    expect(data.issuedAt).toBeNull();
  });
});

describe('formatInvoiceDate', () => {
  it('formats a date-only value as an Indonesian long date', () => {
    expect(formatInvoiceDate('2025-09-10')).toBe('10 September 2025');
  });

  it('formats a timestamp in WIB', () => {
    expect(formatInvoiceDate('2025-09-10T08:00:00.000Z')).toBe('10 September 2025');
  });

  it('returns an empty string for missing or invalid values', () => {
    expect(formatInvoiceDate(null)).toBe('');
    expect(formatInvoiceDate('')).toBe('');
    expect(formatInvoiceDate('not-a-date')).toBe('');
  });
});

describe('invoiceFileName', () => {
  it('builds a deterministic PDF name from the bill id and period', () => {
    const data = buildInvoiceData(makeTagihan());
    expect(invoiceFileName(data)).toBe('invoice-SPP-42-2025-09.pdf');
  });
});

describe('mapInvoiceFetchError', () => {
  it('maps access and missing-data statuses', () => {
    expect(mapInvoiceFetchError(new HttpErrorResponse({ status: 401 }))).toContain(
      'Sesi Anda berakhir',
    );
    expect(mapInvoiceFetchError(new HttpErrorResponse({ status: 403 }))).toContain(
      'tidak memiliki akses',
    );
    expect(mapInvoiceFetchError(new HttpErrorResponse({ status: 404 }))).toContain(
      'tidak ditemukan',
    );
  });

  it('falls back to a generic Indonesian message', () => {
    expect(mapInvoiceFetchError(new Error('boom'))).toBe(
      'Data tagihan tidak dapat dimuat untuk membuat invoice.',
    );
  });
});
