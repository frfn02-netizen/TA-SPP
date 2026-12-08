import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../core/http/http-error.util';
import { InvoiceService } from '../../core/invoice/invoice.service';
import { Tagihan } from '../../core/tagihan/tagihan.model';
import { TagihanService } from '../../core/tagihan/tagihan.service';
import { formatDate, formatRupiahFrom } from '../../shared/util/format';
import { periodLabel } from '../../shared/util/months';
import { BillStatus, billStatusLabel, billStatusTone } from '../../shared/util/status';
import { AppIcon } from '../../shared/ui/app-icon/app-icon';
import { InlineAlert } from '../../shared/ui/inline-alert/inline-alert';
import { PageHeader } from '../../shared/ui/page-header/page-header';
import { StatePanel } from '../../shared/ui/state-panel/state-panel';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';
import { TableSkeleton } from '../../shared/ui/table-skeleton/table-skeleton';

type StatusFilter = 'ALL' | BillStatus;

interface TagihanNotice {
  tone: 'success' | 'error';
  message: string;
}

@Component({
  selector: 'app-student-tagihan-page',
  imports: [RouterLink, PageHeader, TableSkeleton, StatePanel, StatusBadge, InlineAlert, AppIcon],
  templateUrl: './student-tagihan-page.html',
})
export class StudentTagihanPage {
  private readonly tagihanService = inject(TagihanService);
  private readonly invoiceService = inject(InvoiceService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly tagihanState = signal<Tagihan[]>([]);
  private readonly loadingState = signal(true);
  private readonly errorState = signal<string | null>(null);
  private readonly filterState = signal<StatusFilter>('ALL');
  private readonly invoiceBusyState = signal<number | null>(null);
  private readonly noticeState = signal<TagihanNotice | null>(null);

  readonly tagihan = this.tagihanState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly filter = this.filterState.asReadonly();
  readonly invoiceBusy = this.invoiceBusyState.asReadonly();
  readonly notice = this.noticeState.asReadonly();

  readonly filters: Array<{ value: StatusFilter; label: string }> = [
    { value: 'ALL', label: 'Semua' },
    { value: 'BELUM_LUNAS', label: 'Belum Lunas' },
    { value: 'LUNAS', label: 'Lunas' },
  ];

  readonly filtered = computed(() => {
    const filter = this.filterState();
    if (filter === 'ALL') {
      return this.tagihanState();
    }
    return this.tagihanState().filter((item) => item.status === filter);
  });

  protected readonly formatRupiah = formatRupiahFrom;
  protected readonly formatDate = formatDate;
  protected readonly periodLabel = periodLabel;
  protected readonly statusLabel = billStatusLabel;
  protected readonly statusTone = billStatusTone;

  constructor() {
    this.load();
  }

  load(): void {
    this.loadingState.set(true);
    this.errorState.set(null);

    this.tagihanService
      .getList()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.tagihanState.set(list);
          this.loadingState.set(false);
        },
        error: (error: unknown) => {
          this.tagihanState.set([]);
          this.errorState.set(apiErrorMessage(error, 'Data tagihan tidak dapat dimuat.'));
          this.loadingState.set(false);
        },
      });
  }

  setFilter(value: StatusFilter): void {
    this.filterState.set(value);
  }

  downloadInvoice(item: Tagihan): void {
    if (this.invoiceBusyState() !== null) {
      return;
    }

    this.noticeState.set(null);
    this.invoiceBusyState.set(item.id);

    this.invoiceService
      .generate(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((outcome) => {
        this.invoiceBusyState.set(null);

        if (outcome.status === 'ok') {
          this.invoiceService.download({
            blob: outcome.blob,
            fileName: outcome.fileName,
          });
          this.noticeState.set({
            tone: 'success',
            message: 'Invoice PDF berhasil dibuat dan diunduh.',
          });
        } else {
          this.noticeState.set({ tone: 'error', message: outcome.message });
        }
      });
  }

  dismissNotice(): void {
    this.noticeState.set(null);
  }

  semesterLabel(semester: string | null | undefined): string {
    if (semester === 'GANJIL') {
      return 'Ganjil';
    }
    if (semester === 'GENAP') {
      return 'Genap';
    }
    return '-';
  }
}
