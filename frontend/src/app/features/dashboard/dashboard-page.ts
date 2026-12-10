import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import { DashboardStats } from '../../core/dashboard/dashboard.model';
import { DashboardService } from '../../core/dashboard/dashboard.service';
import { apiErrorMessage } from '../../core/http/http-error.util';
import { InvoicePdfService } from '../../core/invoice/invoice-pdf.service';
import { InvoiceFile } from '../../core/invoice/invoice.model';
import { buildInvoiceData } from '../../core/invoice/invoice.util';
import { Kelas } from '../../core/kelas/kelas.model';
import { KelasService } from '../../core/kelas/kelas.service';
import { semesterLabel, toNumber } from '../../core/pdf/document-format';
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
  formatRupiah,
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

type BillFilter = 'semua' | 'terlambat' | 'lunas';

interface FilterOption {
  value: BillFilter;
  label: string;
}

interface LoadedList<T> {
  data: T[];
  failed: boolean;
}

interface SourceFailure {
  label: string;
}

interface BillRow {
  bill: Tagihan;
  studentName: string;
  nisn: string;
  classLabel: string;
  period: string;
  dueDate: string;
  amount: number;
  overdueDays: number | null;
}

const DAY_MS = 86_400_000;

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

const percentFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 1,
});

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
  private readonly invoicePdfService = inject(InvoicePdfService);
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
  private readonly invoiceBusyState = signal<number | null>(null);
  private readonly noticeState = signal<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  readonly selectedTagihanId = signal<number | null>(null);
  readonly activeFilter = signal<BillFilter>('semua');
  readonly searchQuery = signal('');

  readonly stats = this.statsState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly invoiceBusy = this.invoiceBusyState.asReadonly();
  readonly notice = this.noticeState.asReadonly();

  protected readonly filters: FilterOption[] = [
    { value: 'semua', label: 'Semua' },
    { value: 'terlambat', label: 'Terlambat' },
    { value: 'lunas', label: 'Lunas' },
  ];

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
  readonly studentsFailed = computed(() => this.hasFailure('Siswa'));

  readonly academicYearLabel = computed(() => {
    const year = this.tahunAjaranState().find((item) => Boolean(item.aktif));
    if (year) {
      const semester = year.semester === 'GANJIL' ? 'Ganjil' : 'Genap';
      return `TA ${year.nama} · ${semester}`;
    }
    if (this.hasFailure('Tahun ajaran')) {
      return 'Tahun ajaran tidak tersedia';
    }
    return 'Tahun ajaran belum diatur';
  });

  private readonly studentById = computed(
    () => new Map(this.siswaState().map((student) => [student.id, student])),
  );

  private readonly kelasById = computed(
    () => new Map(this.kelasState().map((kelas) => [kelas.id, kelas])),
  );

  /** Baris tagihan yang sudah dilengkapi identitas siswa, periode, dan status keterlambatan. */
  readonly billRows = computed<BillRow[]>(() =>
    [...this.tagihanState()]
      .sort((a, b) => {
        const aUnpaid = a.status === 'BELUM_LUNAS' ? 0 : 1;
        const bUnpaid = b.status === 'BELUM_LUNAS' ? 0 : 1;
        return aUnpaid - bUnpaid || dueTime(a.jatuh_tempo) - dueTime(b.jatuh_tempo) || a.id - b.id;
      })
      .map((bill) => {
        const student = this.studentById().get(bill.siswa_id);
        return {
          bill,
          studentName: bill.nama ?? student?.nama ?? 'Siswa',
          nisn: bill.nisn ?? student?.nisn ?? '-',
          classLabel: this.classLabelForBill(bill),
          period: periodLabel(bill.bulan, bill.tahun),
          dueDate: formatDate(bill.jatuh_tempo),
          amount: toNumber(bill.nominal),
          overdueDays: this.overdueDays(bill),
        };
      }),
  );

  readonly filteredRows = computed<BillRow[]>(() => {
    const filter = this.activeFilter();
    const query = this.searchQuery().trim().toLowerCase();

    return this.billRows().filter((row) => {
      if (filter === 'terlambat' && row.overdueDays === null) {
        return false;
      }
      if (filter === 'lunas' && row.bill.status !== 'LUNAS') {
        return false;
      }
      if (!query) {
        return true;
      }
      const haystack = [
        row.studentName,
        row.nisn,
        row.classLabel,
        row.period,
        row.bill.tahun_ajaran ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  });

  readonly selectedRow = computed<BillRow | null>(() => {
    const id = this.selectedTagihanId();
    if (id === null) {
      return null;
    }
    return this.billRows().find((row) => row.bill.id === id) ?? null;
  });

  readonly selectedTransactions = computed<Transaksi[]>(() => {
    const selected = this.selectedRow();
    if (!selected) {
      return [];
    }
    return this.transaksiState()
      .filter((transaction) => transaction.tagihan_id === selected.bill.id)
      .sort(
        (a, b) =>
          this.timeOf(b.transaction_time ?? b.created_at) -
          this.timeOf(a.transaction_time ?? a.created_at),
      );
  });

  readonly unpaidBills = computed(() =>
    this.tagihanState().filter((bill) => bill.status === 'BELUM_LUNAS'),
  );

  readonly paidBills = computed(() =>
    this.tagihanState().filter((bill) => bill.status === 'LUNAS'),
  );

  readonly overdueCount = computed(
    () => this.unpaidBills().filter((bill) => this.overdueDays(bill) !== null).length,
  );

  readonly totalBillCount = computed(() => {
    if (!this.billsFailed()) {
      return this.tagihanState().length;
    }
    return this.statsState()?.totalTagihan ?? 0;
  });

  readonly totalBillValue = computed<number | null>(() => {
    if (this.billsFailed()) {
      return null;
    }
    return this.tagihanState().reduce((total, bill) => total + toNumber(bill.nominal), 0);
  });

  readonly outstandingAmount = computed<number | null>(() => {
    if (this.billsFailed()) {
      return null;
    }
    return this.unpaidBills().reduce((total, bill) => total + toNumber(bill.nominal), 0);
  });

  readonly outstandingCount = computed(() =>
    this.billsFailed() ? (this.statsState()?.totalBelumLunas ?? 0) : this.unpaidBills().length,
  );

  readonly paidCount = computed(() =>
    this.billsFailed() ? (this.statsState()?.totalLunas ?? 0) : this.paidBills().length,
  );

  readonly settledTransactions = computed(() =>
    this.transaksiState().filter((transaction) => transaction.transaction_status === 'SETTLEMENT'),
  );

  readonly settledIncome = computed(() => {
    if (this.transactionsFailed()) {
      return this.statsState()?.totalPendapatan ?? 0;
    }
    return this.settledTransactions().reduce(
      (total, transaction) => total + toNumber(transaction.gross_amount),
      0,
    );
  });

  readonly settledCount = computed(() =>
    this.transactionsFailed()
      ? (this.statsState()?.totalTransaksi ?? 0)
      : this.settledTransactions().length,
  );

  readonly paidPercent = computed(() => {
    const total = this.totalBillCount();
    if (total <= 0) {
      return 0;
    }
    return Math.min(100, (this.paidCount() / total) * 100);
  });

  readonly paidPercentLabel = computed(() => `${percentFormatter.format(this.paidPercent())}%`);

  readonly paidPercentRounded = computed(() => Math.round(this.paidPercent()));

  protected readonly formatNumber = formatNumber;
  protected readonly formatRupiah = formatRupiah;
  protected readonly formatRupiahFrom = formatRupiahFrom;
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;
  protected readonly periodLabel = periodLabel;
  protected readonly billLabel = billStatusLabel;
  protected readonly billTone = billStatusTone;
  protected readonly transactionTone = transactionStatusTone;

  constructor() {
    this.load();
  }

  load(): void {
    this.loadingState.set(true);
    this.errorState.set(null);
    this.noticeState.set(null);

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
          this.selectDefaultBill(result.tagihan.data);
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

  setFilter(filter: BillFilter): void {
    this.activeFilter.set(filter);
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    this.searchQuery.set(value);
  }

  selectBill(id: number): void {
    this.selectedTagihanId.set(id);
  }

  isOverdue(item: Tagihan): boolean {
    return this.overdueDays(item) !== null;
  }

  academicMeta(item: Tagihan): string {
    const year = item.tahun_ajaran ? `TA ${item.tahun_ajaran}` : 'Tahun ajaran belum diatur';
    const semester = semesterLabel(item.semester);
    return semester ? `${year} · ${semester}` : year;
  }

  /** Label status transaksi versi ringkas untuk inspector dashboard. */
  transactionBadgeLabel(status: TransactionStatus): string {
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

  downloadInvoice(item: Tagihan): void {
    if (this.invoiceBusyState() !== null) {
      return;
    }

    this.noticeState.set(null);
    this.invoiceBusyState.set(item.id);

    this.invoicePdfService
      .buildPdf(buildInvoiceData(item))
      .then((file) => {
        this.invoiceBusyState.set(null);
        this.downloadFile(file);
        this.noticeState.set({
          tone: 'success',
          message: 'Invoice PDF berhasil dibuat dan diunduh.',
        });
      })
      .catch(() => {
        this.invoiceBusyState.set(null);
        this.noticeState.set({
          tone: 'error',
          message: 'Invoice PDF tidak dapat dibuat. Silakan coba lagi.',
        });
      });
  }

  dismissNotice(): void {
    this.noticeState.set(null);
  }

  private selectDefaultBill(bills: Tagihan[]): void {
    const current = this.selectedTagihanId();
    if (current !== null && bills.some((bill) => bill.id === current)) {
      return;
    }

    const overdue = bills.find(
      (bill) => bill.status === 'BELUM_LUNAS' && this.overdueDays(bill) !== null,
    );
    const unpaid = bills.find((bill) => bill.status === 'BELUM_LUNAS');
    this.selectedTagihanId.set((overdue ?? unpaid ?? bills[0])?.id ?? null);
  }

  private overdueDays(item: Tagihan): number | null {
    if (item.status !== 'BELUM_LUNAS' || !item.jatuh_tempo) {
      return null;
    }
    const dueStart = new Date(item.jatuh_tempo);
    if (Number.isNaN(dueStart.getTime())) {
      return null;
    }
    dueStart.setHours(0, 0, 0, 0);
    const days = Math.floor((startOfToday() - dueStart.getTime()) / DAY_MS);
    return days > 0 ? days : null;
  }

  private classLabelForBill(bill: Tagihan): string {
    const student = this.studentById().get(bill.siswa_id);
    const kelasId = bill.kelas_id ?? student?.kelas_id;
    if (kelasId != null) {
      const kelas = this.kelasById().get(kelasId);
      if (kelas) {
        return `${kelas.tingkat} ${kelas.jurusan}`;
      }
    }
    const tingkat = bill.tingkat ?? student?.tingkat;
    const jurusan = bill.jurusan ?? student?.jurusan;
    if (tingkat && jurusan) {
      return `${tingkat} ${jurusan}`;
    }
    return 'Kelas belum diatur';
  }

  private downloadFile(file: InvoiceFile): void {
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
