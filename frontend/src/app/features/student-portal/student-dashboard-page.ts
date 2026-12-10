import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { apiErrorMessage } from '../../core/http/http-error.util';
import { InvoiceService } from '../../core/invoice/invoice.service';
import { ReceiptService } from '../../core/receipt/receipt.service';
import { Tagihan } from '../../core/tagihan/tagihan.model';
import { TagihanService } from '../../core/tagihan/tagihan.service';
import { Transaksi } from '../../core/transaksi/transaksi.model';
import { TransaksiService } from '../../core/transaksi/transaksi.service';
import { formatDate, formatDateTime, formatRupiahFrom } from '../../shared/util/format';
import { periodLabel } from '../../shared/util/months';
import { transactionStatusTone } from '../../shared/util/status';
import { AppIcon } from '../../shared/ui/app-icon/app-icon';
import { InlineAlert } from '../../shared/ui/inline-alert/inline-alert';
import { StatePanel } from '../../shared/ui/state-panel/state-panel';
import { StatusBadge } from '../../shared/ui/status-badge/status-badge';

interface StudentProfile {
  nama: string | null;
  nisn: string | null;
  tingkat: string | null;
  jurusan: string | null;
}

interface DashboardNotice {
  tone: 'success' | 'error';
  message: string;
}

type ActivityTab = 'tagihan' | 'transaksi';

@Component({
  selector: 'app-student-dashboard-page',
  imports: [RouterLink, StatePanel, StatusBadge, InlineAlert, AppIcon],
  templateUrl: './student-dashboard-page.html',
})
export class StudentDashboardPage {
  private readonly tagihanService = inject(TagihanService);
  private readonly transaksiService = inject(TransaksiService);
  private readonly invoiceService = inject(InvoiceService);
  private readonly receiptService = inject(ReceiptService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly tagihanState = signal<Tagihan[]>([]);
  private readonly transaksiState = signal<Transaksi[]>([]);
  private readonly profileState = signal<StudentProfile | null>(null);
  private readonly loadingState = signal(true);
  private readonly errorState = signal<string | null>(null);
  private readonly noticeState = signal<DashboardNotice | null>(null);
  private readonly invoiceBusyState = signal<number | null>(null);
  private readonly receiptBusyState = signal<number | null>(null);

  readonly tagihan = this.tagihanState.asReadonly();
  readonly transaksi = this.transaksiState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly notice = this.noticeState.asReadonly();
  readonly invoiceBusy = this.invoiceBusyState.asReadonly();
  readonly receiptBusy = this.receiptBusyState.asReadonly();

  readonly unpaid = computed(() =>
    this.tagihanState().filter((item) => item.status === 'BELUM_LUNAS'),
  );
  readonly paidCount = computed(
    () => this.tagihanState().filter((item) => item.status === 'LUNAS').length,
  );
  readonly unpaidTotal = computed(() =>
    this.unpaid().reduce((sum, item) => sum + Number(item.nominal ?? 0), 0),
  );
  readonly sortedUnpaid = computed(() =>
    [...this.unpaid()].sort((a, b) => this.dueTime(a) - this.dueTime(b)),
  );
  readonly nextUnpaid = computed(() => this.sortedUnpaid()[0] ?? null);
  readonly sortedTransactions = computed(() =>
    [...this.transaksiState()].sort(
      (a, b) =>
        this.timeOf(b.transaction_time ?? b.created_at) -
        this.timeOf(a.transaction_time ?? a.created_at),
    ),
  );

  readonly activeTab = signal<ActivityTab>('tagihan');
  readonly activityLink = computed(() =>
    this.activeTab() === 'tagihan' ? '/siswa/tagihan' : '/siswa/riwayat',
  );
  readonly activityLinkLabel = computed(() =>
    this.activeTab() === 'tagihan' ? 'Lihat semua tagihan' : 'Lihat semua riwayat',
  );

  /** Tagihan yang sedang menunggu pembayaran, agar CTA berubah jadi "Lanjutkan QRIS". */
  private readonly pendingBillIds = computed(
    () =>
      new Set(
        this.transaksiState()
          .filter((item) => item.transaction_status === 'PENDING')
          .map((item) => item.tagihan_id),
      ),
  );

  readonly name = computed(() => this.profileState()?.nama ?? null);
  readonly nisn = computed(() => this.profileState()?.nisn ?? null);
  readonly greeting = computed(() => (this.name() ? `Halo, ${this.name()}` : 'Selamat datang'));
  readonly className = computed(() => {
    const profile = this.profileState();
    if (!profile?.tingkat || !profile?.jurusan) {
      return null;
    }
    return `${profile.tingkat} ${profile.jurusan}`;
  });
  readonly academicPeriod = computed(() => {
    const latest = [...this.tagihanState()]
      .filter((item) => item.tahun_ajaran)
      .sort((a, b) => b.tahun - a.tahun || b.bulan - a.bulan)[0];

    if (!latest?.tahun_ajaran) {
      return null;
    }

    const semester =
      latest.semester === 'GANJIL' ? 'Ganjil' : latest.semester === 'GENAP' ? 'Genap' : null;

    return semester ? `TA ${latest.tahun_ajaran} · ${semester}` : `TA ${latest.tahun_ajaran}`;
  });

  protected readonly formatRupiah = formatRupiahFrom;
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;
  protected readonly periodLabel = periodLabel;
  protected readonly transactionTone = transactionStatusTone;

  constructor() {
    this.load();
  }

  load(): void {
    this.loadingState.set(true);
    this.errorState.set(null);

    forkJoin({
      tagihan: this.tagihanService.getList(),
      transaksi: this.transaksiService.getList(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ tagihan, transaksi }) => {
          this.tagihanState.set(tagihan);
          this.transaksiState.set(transaksi);
          this.loadingState.set(false);
          this.loadProfile(tagihan, transaksi);
        },
        error: (error: unknown) => {
          this.tagihanState.set([]);
          this.transaksiState.set([]);
          this.errorState.set(apiErrorMessage(error, 'Data tagihan tidak dapat dimuat.'));
          this.loadingState.set(false);
        },
      });
  }

  isPending(billId: number): boolean {
    return this.pendingBillIds().has(billId);
  }

  setActiveTab(tab: ActivityTab): void {
    this.activeTab.set(tab);
  }

  /** Label status transaksi versi ringkas untuk daftar portal siswa. */
  transactionBadgeLabel(status: Transaksi['transaction_status']): string {
    switch (status) {
      case 'SETTLEMENT':
        return 'Settlement';
      case 'PENDING':
        return 'Menunggu Pembayaran';
      case 'EXPIRE':
        return 'Kedaluwarsa';
      case 'CANCEL':
        return 'Dibatalkan';
      case 'DENY':
        return 'Ditolak';
    }
  }

  canDownloadReceipt(item: Transaksi): boolean {
    return item.transaction_status === 'SETTLEMENT';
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

  downloadReceipt(item: Transaksi): void {
    if (this.receiptBusyState() !== null) {
      return;
    }

    this.noticeState.set(null);
    this.receiptBusyState.set(item.id);

    this.receiptService
      .generate(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((outcome) => {
        this.receiptBusyState.set(null);

        if (outcome.status === 'ok') {
          this.receiptService.download({
            blob: outcome.blob,
            fileName: outcome.fileName,
          });
          this.noticeState.set({
            tone: 'success',
            message: 'Kwitansi PDF berhasil dibuat dan diunduh.',
          });
        } else if (outcome.status === 'ineligible') {
          this.noticeState.set({ tone: 'error', message: outcome.reason });
        } else {
          this.noticeState.set({ tone: 'error', message: outcome.message });
        }
      });
  }

  dismissNotice(): void {
    this.noticeState.set(null);
  }

  semesterName(semester: string | null | undefined): string | null {
    if (semester === 'GANJIL') {
      return 'Semester Ganjil';
    }
    if (semester === 'GENAP') {
      return 'Semester Genap';
    }
    return null;
  }

  private loadProfile(tagihan: Tagihan[], transaksi: Transaksi[]): void {
    const first = tagihan[0];
    if (!first) {
      const firstTransaction = transaksi[0];
      this.profileState.set(
        firstTransaction
          ? {
              nama: firstTransaction.nama ?? null,
              nisn: firstTransaction.nisn ?? null,
              tingkat: null,
              jurusan: null,
            }
          : null,
      );
      return;
    }

    this.profileState.set({
      nama: first.nama ?? null,
      nisn: first.nisn ?? null,
      tingkat: first.tingkat ?? null,
      jurusan: first.jurusan ?? null,
    });

    this.tagihanService
      .getById(first.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) =>
          this.profileState.set({
            nama: detail.nama ?? null,
            nisn: detail.nisn ?? null,
            tingkat: detail.tingkat ?? null,
            jurusan: detail.jurusan ?? null,
          }),
        error: () => {
          // Keep the list-level identity if the detail request fails.
        },
      });
  }

  private dueTime(item: Tagihan): number {
    if (!item.jatuh_tempo) {
      return Number.POSITIVE_INFINITY;
    }
    const time = new Date(item.jatuh_tempo).getTime();
    return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
  }

  private timeOf(value: string | null | undefined): number {
    if (!value) {
      return 0;
    }
    const time = new Date(value).getTime();
    return Number.isNaN(time) ? 0 : time;
  }
}
