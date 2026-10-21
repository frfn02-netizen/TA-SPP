import { HttpErrorResponse } from '@angular/common/http';
import { classLabel, semesterLabel, toNumber } from '../pdf/document-format';
import { Tagihan } from '../tagihan/tagihan.model';
import { InvoiceData } from './invoice.model';

const INVOICE_TZ = 'Asia/Jakarta';
const invoiceDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  timeZone: INVOICE_TZ,
});

export function formatInvoiceDate(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return invoiceDateFormatter.format(date);
}

export function buildInvoiceData(tagihan: Tagihan, now: Date = new Date()): InvoiceData {
  return {
    invoiceNumber: `#${tagihan.id}`,
    billId: tagihan.id,
    status: tagihan.status,
    studentName: tagihan.nama ?? null,
    studentNisn: tagihan.nisn ?? null,
    studentClass: classLabel(tagihan),
    periodMonth: tagihan.bulan,
    periodYear: tagihan.tahun,
    academicYear: tagihan.tahun_ajaran ?? null,
    semester: semesterLabel(tagihan.semester),
    description: tagihan.keterangan ?? null,
    amount: toNumber(tagihan.nominal),
    dueDate: tagihan.jatuh_tempo,
    issuedAt: tagihan.created_at || null,
    generatedAt: now.toISOString(),
  };
}

export function invoiceFileName(data: InvoiceData): string {
  const month = String(data.periodMonth).padStart(2, '0');
  return `invoice-SPP-${data.billId}-${data.periodYear}-${month}.pdf`;
}

export function mapInvoiceFetchError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 401) {
      return 'Sesi Anda berakhir. Silakan masuk kembali untuk mengunduh invoice.';
    }
    if (error.status === 403) {
      return 'Anda tidak memiliki akses ke tagihan ini.';
    }
    if (error.status === 404) {
      return 'Tagihan tidak ditemukan.';
    }
  }
  return 'Data tagihan tidak dapat dimuat untuk membuat invoice.';
}
