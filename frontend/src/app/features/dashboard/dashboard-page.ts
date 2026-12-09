import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import { DashboardStats } from '../../core/dashboard/dashboard.model';
import { DashboardService } from '../../core/dashboard/dashboard.service';
import { apiErrorMessage } from '../../core/http/http-error.util';
import { InvoiceService } from '../../core/invoice/invoice.service';
import { Kelas } from '../../core/kelas/kelas.model';
import { KelasService } from '../../core/kelas/kelas.service';
import { toNumber } from '../../core/pdf/document-format';
import { SiswaListItem } from '../../core/siswa/siswa.model';
import { SiswaService } from '../../core/siswa/siswa.service';
import { Tagihan } from '../../core/tagihan/tagihan.model';
import { TagihanService } from '../../core/tagihan/tagihan.service';
import { TahunAjaran } from '../../core/tahun-ajaran/tahun-ajaran.model';
import { TahunAjaranService } from '../../core/tahun-ajaran/tahun-ajaran.service';
import { Transaksi } from '../../core/transaksi/transaksi.model';
import { TransaksiService } from '../../core/transaksi/transaksi.service';
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatRupiahFrom,
} from '../../shared/util/format';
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

const RECENT_TRANSACTION_LIMIT = 8;

type WorkspaceTab = 'tagihan' | 'transaksi' | 'kelas';

interface LoadedList<T> {
  data: T[];
  failed: boolean;
}

interface SourceFailure {
  label: string;
}

interface PaymentBreakdown {
  total: number;
  paid: number;
  pending: number;
  remaining: number;
  paidCount: number;
  pendingCount: number;
  remainingCount: number;
  pendingAvailable: boolean;
}

interface ClassRecap {
  label: string;
  studentCount: number | null;
  totalBills: number;
  paidBills: number;
  unpaidBills: number;
  collected: number;
  totalValue: number;
  percent: number;
}

interface ClassPriority {
  label: string;
  unpaidCount: number;
  unpaidAmount: number;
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

function startOfToday(): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today.getTime();
}

function dueTime(value: string | null | undefined): number {
  if (!value) {
    return Number.POSITIVE_INFINITY;
  }
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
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
  private readonly siswaService = inject(SiswaService);
  private readonly kelasService = inject(KelasService);
  private readonly invoiceService = inject(InvoiceService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly statsState = signal<DashboardStats | null>(null);
  private readonly tagihanState = signal<Tagihan[]>([]);
  private readonly transaksiState = signal<Transaksi[]>([]);
  private readonly tahunAjaranState = signal<TahunAjaran[]>([]);
  private readonly siswaState = signal<SiswaListItem[]>([]);
  private readonly kelasState = signal<Kelas[]>([]);
  private readonly loadingState = signal(true);
  private readonly errorState = signal<string | null>(null);
  private readonly failuresState = signal<SourceFailure[]>([]);
  private readonly workspaceTabState = signal<WorkspaceTab>('tagihan');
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
  readonly workspaceTab = this.workspaceTabState.asReadonly();

  /** Tautan "Lihat semua" mengikuti data yang sedang dibuka. */
  readonly workspaceLink = computed(() => {
    switch (this.workspaceTabState()) {
      case 'transaksi':
        return '/admin/transaksi';
      case 'kelas':
        return '/admin/kelas';
      default:
        return '/admin/tagihan';
    }
  });

  readonly failures = computed(() => this.failuresState().map((failure) => failure.label));

  readonly warningMessage = computed(() => {
    const labels = this.failures();
    if (labels.length === 0) {
      return '';
    }
    return `Sebagian data tidak dapat dimuat: ${joinLabels(labels)}. Angka lain tetap ditampilkan.`;
  });

  readonly billsFailed = computed(() => this.hasFailure('Tagihan'));
  readonly transactionsFailed = computed(() => this.hasFailure('Transaksi'));
  readonly tahunAjaranFailed = computed(() => this.hasFailure('Tahun ajaran'));
  readonly studentsFailed = computed(() => this.hasFailure('Siswa'));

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

  /** Tagihan belum lunas, diurutkan dari jatuh tempo paling mendesak. */
  readonly unpaidBills = computed(() =>
    this.tagihanState()
      .filter((bill) => bill.status === 'BELUM_LUNAS')
      .sort((a, b) => dueTime(a.jatuh_tempo) - dueTime(b.jatuh_tempo)),
  );

  readonly overdueCount = computed(
    () => this.unpaidBills().filter((bill) => this.isOverdue(bill)).length,
  );

  readonly totalBillCount = computed(() => {
    const bills = this.tagihanState();
    if (!this.billsFailed() && bills.length > 0) {
      return bills.length;
    }
    return this.statsState()?.totalTagihan ?? 0;
  });

  readonly totalBillValue = computed<number | null>(() => {
    if (this.billsFailed()) {
      return null;
    }
    const bills = this.tagihanState();
    if (bills.length === 0) {
      return (this.statsState()?.totalTagihan ?? 0) === 0 ? 0 : null;
    }
    return bills.reduce((total, bill) => total + toNumber(bill.nominal), 0);
  });

  readonly billsUnavailable = computed(() => this.billsFailed() || this.totalBillValue() === null);

  readonly paidBillCount = computed(() => {
    const bills = this.tagihanState();
    if (!this.billsFailed() && bills.length > 0) {
      return bills.filter((bill) => bill.status === 'LUNAS').length;
    }
    return this.statsState()?.totalLunas ?? 0;
  });

  readonly paidBillValue = computed<number | null>(() => {
    if (this.billsUnavailable()) {
      return null;
    }
    return this.tagihanState()
      .filter((bill) => bill.status === 'LUNAS')
      .reduce((total, bill) => total + toNumber(bill.nominal), 0);
  });

  readonly outstandingAmount = computed<number | null>(() => {
    if (this.billsUnavailable()) {
      return null;
    }
    return this.tagihanState()
      .filter((bill) => bill.status === 'BELUM_LUNAS')
      .reduce((total, bill) => total + toNumber(bill.nominal), 0);
  });

  readonly outstandingBillCount = computed(() => {
    const bills = this.tagihanState();
    if (!this.billsFailed() && bills.length > 0) {
      return bills.filter((bill) => bill.status === 'BELUM_LUNAS').length;
    }
    return this.statsState()?.totalBelumLunas ?? 0;
  });

  readonly settledIncome = computed(() => this.statsState()?.totalPendapatan ?? 0);

  readonly collectionPercent = computed<number | null>(() => {
    const total = this.totalBillValue();
    if (total === null || total <= 0) {
      return null;
    }
    return Math.round((this.settledIncome() / total) * 100);
  });

  readonly collectionPercentLabel = computed(() => {
    const percent = this.collectionPercent();
    if (percent === null) {
      return null;
    }
    return percent > 100 ? 'melebihi total tagihan' : `${percent}% terkumpul`;
  });

  private readonly pendingTransactions = computed(() => {
    if (this.transactionsFailed()) {
      return [];
    }
    const unpaidIds = new Set(this.unpaidBills().map((bill) => bill.id));
    const latestByBill = new Map<number, Transaksi>();

    for (const transaction of this.transaksiState()) {
      if (transaction.transaction_status !== 'PENDING' || !unpaidIds.has(transaction.tagihan_id)) {
        continue;
      }
      const current = latestByBill.get(transaction.tagihan_id);
      if (
        !current ||
        this.timeOf(transaction.transaction_time ?? transaction.created_at) >
          this.timeOf(current.transaction_time ?? current.created_at)
      ) {
        latestByBill.set(transaction.tagihan_id, transaction);
      }
    }

    return [...latestByBill.values()];
  });

  readonly pendingQrisAmount = computed<number | null>(() => {
    if (this.transactionsFailed()) {
      return null;
    }
    return this.pendingTransactions().reduce(
      (total, transaction) => total + toNumber(transaction.gross_amount),
      0,
    );
  });

  readonly paymentBreakdown = computed<PaymentBreakdown | null>(() => {
    const total = this.totalBillValue();
    if (total === null) {
      return null;
    }

    const paid = this.paidBillValue() ?? 0;
    const pendingRaw = this.pendingQrisAmount();
    const pendingAvailable = pendingRaw !== null;
    const pending = pendingAvailable
      ? Math.min(Math.max(pendingRaw, 0), Math.max(total - paid, 0))
      : 0;
    const unpaidCount = this.unpaidBills().length;
    const pendingCount = this.pendingTransactions().length;

    return {
      total,
      paid,
      pending,
      remaining: Math.max(total - paid - pending, 0),
      paidCount: this.paidBillCount(),
      pendingCount,
      remainingCount: Math.max(unpaidCount - pendingCount, 0),
      pendingAvailable,
    };
  });

  readonly paidShare = computed(() => {
    const breakdown = this.paymentBreakdown();
    return breakdown && breakdown.total > 0
      ? Math.min(100, (breakdown.paid / breakdown.total) * 100)
      : 0;
  });

  readonly pendingShare = computed(() => {
    const breakdown = this.paymentBreakdown();
    return breakdown && breakdown.total > 0 && breakdown.pendingAvailable
      ? Math.min(100, (breakdown.pending / breakdown.total) * 100)
      : 0;
  });

  readonly paymentBreakdownLabel = computed(() => {
    const breakdown = this.paymentBreakdown();
    if (!breakdown) {
      return 'Rincian tagihan tidak tersedia';
    }
    const parts = [`Tagihan lunas ${formatRupiahFrom(breakdown.paid)}`];
    if (breakdown.pendingAvailable) {
      parts.push(`Menunggu QRIS ${formatRupiahFrom(breakdown.pending)}`);
    }
    parts.push(`Belum dibayar ${formatRupiahFrom(breakdown.remaining)}`);
    return parts.join(', ');
  });

  private readonly studentById = computed(
    () => new Map(this.siswaState().map((student) => [student.id, student])),
  );

  private readonly kelasById = computed(
    () => new Map(this.kelasState().map((kelas) => [kelas.id, kelas])),
  );

  /** Rekap seluruh kelas dari siswa dan tagihan yang tersedia. */
  readonly classRecaps = computed<ClassRecap[]>(() => {
    if (this.billsUnavailable()) {
      return [];
    }

    const rows = new Map<string, Omit<ClassRecap, 'percent'>>();
    const ensure = (label: string): Omit<ClassRecap, 'percent'> => {
      const existing = rows.get(label);
      if (existing) {
        return existing;
      }
      const created: Omit<ClassRecap, 'percent'> = {
        label,
        studentCount: this.studentsFailed() ? null : 0,
        totalBills: 0,
        paidBills: 0,
        unpaidBills: 0,
        collected: 0,
        totalValue: 0,
      };
      rows.set(label, created);
      return created;
    };

    if (!this.studentsFailed()) {
      for (const student of this.siswaState()) {
        const row = ensure(this.classLabelForStudent(student));
        row.studentCount = (row.studentCount ?? 0) + 1;
      }
    }

    for (const bill of this.tagihanState()) {
      const row = ensure(this.classLabelForBill(bill));
      const amount = toNumber(bill.nominal);
      row.totalBills += 1;
      row.totalValue += amount;
      if (bill.status === 'LUNAS') {
        row.paidBills += 1;
        row.collected += amount;
      } else {
        row.unpaidBills += 1;
      }
    }

    return [...rows.values()]
      .map((row) => ({
        ...row,
        percent: row.totalValue > 0 ? Math.round((row.collected / row.totalValue) * 100) : 0,
      }))
      .sort((a, b) => b.unpaidBills - a.unpaidBills || a.label.localeCompare(b.label));
  });

  /** Kelas dengan nominal tunggakan terbesar menjadi prioritas penagihan. */
  readonly priorityClass = computed<ClassPriority | null>(() => {
    if (this.billsUnavailable()) {
      return null;
    }

    const groups = new Map<string, ClassPriority>();
    for (const bill of this.unpaidBills()) {
      const label = this.classLabelForBill(bill);
      const entry = groups.get(label) ?? { label, unpaidCount: 0, unpaidAmount: 0 };
      entry.unpaidCount += 1;
      entry.unpaidAmount += toNumber(bill.nominal);
      groups.set(label, entry);
    }

    return (
      [...groups.values()].sort(
        (a, b) =>
          b.unpaidAmount - a.unpaidAmount ||
          b.unpaidCount - a.unpaidCount ||
          a.label.localeCompare(b.label),
      )[0] ?? null
    );
  });

  readonly recentTransactions = computed(() =>
    [...this.transaksiState()]
      .sort(
        (a, b) =>
          this.timeOf(b.transaction_time ?? b.created_at) -
          this.timeOf(a.transaction_time ?? a.created_at),
      )
      .slice(0, RECENT_TRANSACTION_LIMIT),
  );

  protected readonly formatNumber = formatNumber;
  protected readonly formatRupiah = formatRupiahFrom;
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;
  protected readonly periodLabel = periodLabel;
  protected readonly billLabel = billStatusLabel;
  protected readonly billTone = billStatusTone;
  protected readonly transactionTone = transactionStatusTone;

  /** Label kelas dari tagihan, dengan data siswa sebagai cadangan. */
  protected classLabelForBill(bill: Tagihan): string {
    const student = this.studentById().get(bill.siswa_id);
    return this.classLabelFor(
      bill.kelas_id ?? student?.kelas_id,
      bill.tingkat ?? student?.tingkat,
      bill.jurusan ?? student?.jurusan,
    );
  }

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
      siswa: this.loadList(this.siswaService.getList()),
      kelas: this.loadList(this.kelasService.getList()),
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
          if (result.siswa.failed) {
            failures.push({ label: 'Siswa' });
          }
          if (result.kelas.failed) {
            failures.push({ label: 'Kelas' });
          }

          this.statsState.set(result.stats);
          this.tagihanState.set(result.tagihan.data);
          this.transaksiState.set(result.transaksi.data);
          this.tahunAjaranState.set(result.tahunAjaran.data);
          this.siswaState.set(result.siswa.data);
          this.kelasState.set(result.kelas.data);
          this.failuresState.set(failures);
          this.loadingState.set(false);
        },
        error: (error: unknown) => {
          this.statsState.set(null);
          this.tagihanState.set([]);
          this.transaksiState.set([]);
          this.tahunAjaranState.set([]);
          this.siswaState.set([]);
          this.kelasState.set([]);
          this.failuresState.set([]);
          this.errorState.set(apiErrorMessage(error, 'Data dashboard tidak dapat dimuat.'));
          this.loadingState.set(false);
        },
      });
  }

  setWorkspaceTab(tab: WorkspaceTab): void {
    this.workspaceTabState.set(tab);
  }

  isOverdue(item: Tagihan): boolean {
    if (item.status !== 'BELUM_LUNAS' || !item.jatuh_tempo) {
      return false;
    }
    const due = new Date(item.jatuh_tempo).getTime();
    return Number.isFinite(due) && due < startOfToday();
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

  private classLabelForStudent(student: SiswaListItem): string {
    return this.classLabelFor(student.kelas_id, student.tingkat, student.jurusan);
  }

  private classLabelFor(
    kelasId: number | null | undefined,
    tingkat: string | null | undefined,
    jurusan: string | null | undefined,
  ): string {
    if (kelasId != null) {
      const kelas = this.kelasById().get(kelasId);
      if (kelas) {
        return `${kelas.tingkat} ${kelas.jurusan}`;
      }
    }
    if (tingkat && jurusan) {
      return `${tingkat} ${jurusan}`;
    }
    return 'Kelas belum diatur';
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
