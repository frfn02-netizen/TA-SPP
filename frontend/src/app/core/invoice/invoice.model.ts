import { BillStatus } from '../../shared/util/status';

export interface InvoiceData {
  invoiceNumber: string;
  billId: number;
  status: BillStatus;
  studentName: string | null;
  studentNisn: string | null;
  studentClass: string | null;
  periodMonth: number;
  periodYear: number;
  academicYear: string | null;
  semester: string | null;
  description: string | null;
  amount: number;
  dueDate: string;
  issuedAt: string | null;
  generatedAt: string;
}

export interface InvoiceFile {
  blob: Blob;
  fileName: string;
}

export type InvoiceOutcome =
  ({ status: 'ok' } & InvoiceFile) | { status: 'error'; message: string };
