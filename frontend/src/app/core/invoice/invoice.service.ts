import { Injectable, inject } from '@angular/core';
import { Observable, catchError, from, map, of, switchMap } from 'rxjs';
import { Tagihan } from '../tagihan/tagihan.model';
import { TagihanService } from '../tagihan/tagihan.service';
import { InvoiceFile, InvoiceOutcome } from './invoice.model';
import { InvoicePdfService } from './invoice-pdf.service';
import { buildInvoiceData, mapInvoiceFetchError } from './invoice.util';

@Injectable({ providedIn: 'root' })
export class InvoiceService {
  private readonly tagihanService = inject(TagihanService);
  private readonly pdfService = inject(InvoicePdfService);

  /**
   * Mengambil tagihan terbaru (akses mengikuti aturan backend), lalu
   * menyusun invoice. Invoice tersedia untuk semua status tagihan karena
   * dokumen ini merepresentasikan kewajiban, bukan pembayaran.
   */
  generate(tagihanId: number): Observable<InvoiceOutcome> {
    return this.tagihanService.getById(tagihanId).pipe(
      switchMap((tagihan) => this.build(tagihan)),
      catchError((error) =>
        of<InvoiceOutcome>({
          status: 'error',
          message: mapInvoiceFetchError(error),
        }),
      ),
    );
  }

  download(file: InvoiceFile): void {
    const url = URL.createObjectURL(file.blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = file.fileName;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  private build(tagihan: Tagihan): Observable<InvoiceOutcome> {
    return from(this.pdfService.buildPdf(buildInvoiceData(tagihan))).pipe(
      map((file): InvoiceOutcome => ({
        status: 'ok',
        blob: file.blob,
        fileName: file.fileName,
      })),
      catchError(() =>
        of<InvoiceOutcome>({
          status: 'error',
          message: 'Invoice PDF tidak dapat dibuat. Silakan coba lagi.',
        }),
      ),
    );
  }
}
