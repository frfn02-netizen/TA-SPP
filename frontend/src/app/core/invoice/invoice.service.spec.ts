import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';
import { Tagihan } from '../tagihan/tagihan.model';
import { TagihanService } from '../tagihan/tagihan.service';
import { InvoicePdfService } from './invoice-pdf.service';
import { InvoiceService } from './invoice.service';
import { InvoiceData, InvoiceFile } from './invoice.model';

const tagihan: Tagihan = {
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
};

const file: InvoiceFile = {
  blob: new Blob(['%PDF-'], { type: 'application/pdf' }),
  fileName: 'invoice-SPP-42-2025-09.pdf',
};

interface SetupOptions {
  getById?: () => Observable<Tagihan>;
  buildPdf?: (data: InvoiceData) => Promise<InvoiceFile>;
}

function setup(options: SetupOptions = {}): InvoiceService {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: TagihanService,
        useValue: { getById: options.getById ?? (() => of(tagihan)) },
      },
      {
        provide: InvoicePdfService,
        useValue: {
          buildPdf: options.buildPdf ?? (() => Promise.resolve(file)),
        },
      },
    ],
  });
  return TestBed.inject(InvoiceService);
}

describe('InvoiceService', () => {
  it('builds an invoice for any bill status', async () => {
    const service = setup();
    const outcome = await firstValueFrom(service.generate(42));

    expect(outcome.status).toBe('ok');
    if (outcome.status === 'ok') {
      expect(outcome.fileName).toBe(file.fileName);
      expect(outcome.blob).toBe(file.blob);
    }
  });

  it('reports a fetch error without throwing', async () => {
    const service = setup({
      getById: () => throwError(() => new HttpErrorResponse({ status: 404 })),
    });
    const outcome = await firstValueFrom(service.generate(42));

    expect(outcome.status).toBe('error');
    if (outcome.status === 'error') {
      expect(outcome.message).toContain('tidak ditemukan');
    }
  });

  it('reports a PDF build failure with an Indonesian message', async () => {
    const service = setup({
      buildPdf: () => Promise.reject(new Error('render failed')),
    });
    const outcome = await firstValueFrom(service.generate(42));

    expect(outcome.status).toBe('error');
    if (outcome.status === 'error') {
      expect(outcome.message).toContain('Invoice PDF tidak dapat dibuat');
    }
  });
});
