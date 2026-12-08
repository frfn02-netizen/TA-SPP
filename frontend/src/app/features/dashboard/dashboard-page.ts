import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import { DashboardStats } from '../../core/dashboard/dashboard.model';
import { DashboardService } from '../../core/dashboard/dashboard.service';
import { apiErrorMessage } from '../../core/http/http-error.util';
import { InvoiceService } from '../../core/invoice/invoice.service';
import { classLabel, toNumber } from '../../core/pdf/document-format';
import { Tagihan } from '../../core/tagihan/tagihan.model';
import { TagihanService } from '../../core/tagihan/tagihan.service';
import { TahunAjaran } from '../../core/tahun-ajaran/tahun-ajaran.model';
import { TahunAjaranService } from '../../core/tahun-ajaran/tahun-ajaran.service';
import { Transaksi } from '../../core/transaksi/transaksi.model';
import { TransaksiService } from '../../core/transaksi/transaksi.service';
import { formatNumber, formatRupiahFrom } from '../../shared/util/format';
import { periodLabel } from '../../shared/util/months';
import {
  TransactionStatus,
  billStatusLabel,
  billStatusTone,
  transactionStatusTone,
} from '../../shared/util/status';
import { AppIcon } from '../../shared/ui/app-icon/app-icon';
import { InlineAlert } from '../../shared/ui/inline-alert/inline-alert';
import { StatePanel } from '../../shared/ui/state-panel/state-panel';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';

const RECENT_LIMIT = 5;

interface LoadedList<T> {
  data: T[];
  failed: boolean;
}

interface SourceFailure {
  label: string;
}

function joinLabels(labels: string[]): string {
  if (labels.length === 0) {
    return '';
  }
  if (labels.length === 1) {
    return labels[0];
  }
  if (labels.length === 2) {
    return `${labels[0]} dan ${labels[1]}`;
  }
  return `${labels.slice(0, -1).join(', ')}, dan ${labels[labels.length - 1]}`;
}

@Component({
  selector: 'app-dashboard-page',
  imports: [RouterLink, StatusBadge, AppIcon, InlineAlert, StatePanel],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
})
export class DashboardPage {
  private readonly dashboardService = inject(DashboardService);
  private readonly tagihanService = inject(TagihanService);
  private readonly transaksiService = inject(TransaksiService);
  private readonly tahunAjaranService = inject(TahunAjaranService);
  private readonly invoiceService = inject(InvoiceService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly statsState = signal<DashboardStats | null>(null);
  private readonly tagihanState = signal<Tagihan[]>([]);
  private readonly transaksiState = signal<Transaksi[]>([]);
  private readonly tahunAjaranState = signal<TahunAjaran[]>([]);
  private readonly loadingState = signal(true);
  private readonly errorState = signal<string | null>(null);
  private readonly failuresState = signal<SourceFailure[]>([]);
  private readonly invoiceDownloadState = signal<number | null>(null);
  private readonly invoiceNoticeState = signal<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  readonly stats = this.statsState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly downloadingInvoice = this.invoiceDownloadState.asReadonly();
  readonly invoiceNotice = this.invoiceNoticeState.asReadonly();

  readonly failures = computed(() => this.failuresState().map((failure) => failure.label));

  readonly warningMessage = computed(() => {
    const labels = this.failures();
    if (labels.length === 0) {
      return '';
    }
    return `Sebagian data tidak dapat dimuat: ${joinLabels(labels)}. Angka lain tetap ditampilkan.`;
  });

  readonly paidPercent = computed(() => {
    const stats = this.statsState();
    if (!stats || stats.totalTagihan === 0) {
      return 0;
    }
    return Math.round((stats.totalLunas / stats.totalTagihan) * 100);
  });

  readonly billsFailed = computed(() => this.hasFailure('Tagihan'));
  readonly transactionsFailed = computed(() => this.hasFailure('Transaksi'));
  readonly tahunAjaranFailed = computed(() => this.hasFailure('Tahun ajaran'));

  readonly hasBills = computed(() => this.tagihanState().length > 0);

  readonly academicYearLabel = computed(() => {
    const year = this.tahunAjaranState().find((item) => Boolean(item.aktif));
    if (year) {
      const semester = year.semester === 'GANJIL' ? 'Ganjil' : 'Genap';
      return `TA ${year.nama} · ${semester}`;
    }
    if (this.tahunAjaranFailed()) {
      return 'Tahun ajaran tidak tersedia';
    }
    return 'Tahun ajaran belum diatur';
  });

  readonly isAcademicYearActive = computed(() =>
    this.tahunAjaranState().some((item) => Boolean(item.aktif)),
  );

  readonly settledTransactionCount = computed(
    () =>
      this.transaksiState().filter((transaction) => transaction.transaction_status === 'SETTLEMENT')
        .length,
  );

  readonly outstandingAmount = computed<number | null>(() => {
    if (this.billsFailed()) {
      return null;
    }
    return this.tagihanState()
      .filter((bill) => bill.status === 'BELUM_LUNAS')
      .reduce((total, bill) => total + toNumber(bill.nominal), 0);
  });

  readonly outstandingBillCount = computed(() => {
    if (!this.billsFailed()) {
      return this.tagihanState().filter((bill) => bill.status === 'BELUM_LUNAS').length;
    }
    return this.statsState()?.totalBelumLunas ?? 0;
  });

  readonly unpaidBills = computed(() =>
    this.tagihanState()
      .filter((bill) => bill.status === 'BELUM_LUNAS')
      .sort((a, b) => this.timeOf(b.created_at) - this.timeOf(a.created_at))
      .slice(0, RECENT_LIMIT),
  );

  readonly recentTransactions = computed(() =>
    [...this.transaksiState()]
      .sort(
        (a, b) =>
          this.timeOf(b.transaction_time ?? b.created_at) -
          this.timeOf(a.transaction_time ?? a.created_at),
      )
      .slice(0, RECENT_LIMIT),
  );

  protected readonly formatNumber = formatNumber;
  protected readonly formatRupiah = formatRupiahFrom;
  protected readonly periodLabel = periodLabel;
  protected readonly classLabel = classLabel;
  protected readonly billLabel = billStatusLabel;
  protected readonly billTone = billStatusTone;
  protected readonly transactionTone = transactionStatusTone;

  /** Compact ledger labels; the transaksi page keeps the full status copy. */
  protected transactionBadgeLabel(status: TransactionStatus): string {
    switch (status) {
      case 'SETTLEMENT':
        return 'Settlement';
      case 'PENDING':
        return 'Menunggu';
      case 'EXPIRE':
        return 'Kedaluwarsa';
      case 'CANCEL':
        return 'Dibatalkan';
      case 'DENY':
        return 'Ditolak';
    }
  }

  constructor() {
    this.load();
  }

  load(): void {
    this.loadingState.set(true);
    this.errorState.set(null);

    forkJoin({
      stats: this.dashboardService.getStats(),
      tagihan: this.loadList(this.tagihanService.getList()),
      transaksi: this.loadList(this.transaksiService.getList()),
      tahunAjaran: this.loadList(this.tahunAjaranService.getList()),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          const failures: SourceFailure[] = [];
          if (result.tagihan.failed) {
            failures.push({ label: 'Tagihan' });
          }
          if (result.transaksi.failed) {
            failures.push({ label: 'Transaksi' });
          }
          if (result.tahunAjaran.failed) {
            failures.push({ label: 'Tahun ajaran' });
          }

          this.statsState.set(result.stats);
          this.tagihanState.set(result.tagihan.data);
          this.transaksiState.set(result.transaksi.data);
          this.tahunAjaranState.set(result.tahunAjaran.data);
          this.failuresState.set(failures);
          this.loadingState.set(false);
        },
        error: (error: unknown) => {
          this.statsState.set(null);
          this.tagihanState.set([]);
          this.transaksiState.set([]);
          this.tahunAjaranState.set([]);
          this.failuresState.set([]);
          this.errorState.set(apiErrorMessage(error, 'Data dashboard tidak dapat dimuat.'));
          this.loadingState.set(false);
        },
      });
  }

  downloadInvoice(item: Tagihan): void {
    if (this.invoiceDownloadState() !== null) {
      return;
    }

    this.invoiceNoticeState.set(null);
    this.invoiceDownloadState.set(item.id);

    this.invoiceService
      .generate(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((outcome) => {
        this.invoiceDownloadState.set(null);

        if (outcome.status === 'ok') {
          this.invoiceService.download({
            blob: outcome.blob,
            fileName: outcome.fileName,
          });
          this.invoiceNoticeState.set({
            tone: 'success',
            message: 'Invoice PDF berhasil dibuat dan diunduh.',
          });
        } else {
          this.invoiceNoticeState.set({
            tone: 'error',
            message: outcome.message,
          });
        }
      });
  }

  dismissInvoiceNotice(): void {
    this.invoiceNoticeState.set(null);
  }

  private loadList<T>(source: Observable<T[]>): Observable<LoadedList<T>> {
    return source.pipe(
      map((data): LoadedList<T> => ({ data, failed: false })),
      catchError(() => of<LoadedList<T>>({ data: [], failed: true })),
    );
  }

  private hasFailure(label: string): boolean {
    return this.failuresState().some((failure) => failure.label === label);
  }

  private timeOf(value: string | null | undefined): number {
    if (!value) {
      return 0;
    }
    const time = new Date(value).getTime();
    return Number.isNaN(time) ? 0 : time;
  }
}
