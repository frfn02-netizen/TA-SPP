import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular';
import { Observable, Subject, of, throwError } from 'rxjs';
import { DashboardStats } from '../../core/dashboard/dashboard.model';
import { DashboardService } from '../../core/dashboard/dashboard.service';
import { InvoiceService } from '../../core/invoice/invoice.service';
import { Tagihan } from '../../core/tagihan/tagihan.model';
import { TagihanService } from '../../core/tagihan/tagihan.service';
import { TahunAjaran } from '../../core/tahun-ajaran/tahun-ajaran.model';
import { TahunAjaranService } from '../../core/tahun-ajaran/tahun-ajaran.service';
import { Transaksi } from '../../core/transaksi/transaksi.model';
import { TransaksiService } from '../../core/transaksi/transaksi.service';
import { APP_ICONS } from '../../shared/ui/app-icon/app-icon';
import { DashboardPage } from './dashboard-page';

const sample: DashboardStats = {
  totalSiswa: 3,
  totalTagihan: 4,
  totalLunas: 1,
  totalBelumLunas: 3,
  totalTransaksi: 1,
  totalPendapatan: 250000,
};

const bill: Tagihan = {
  id: 1,
  siswa_id: 1,
  tahun_ajaran_id: 1,
  bulan: 9,
  tahun: 2025,
  nominal: '150000.00',
  jatuh_tempo: '2025-09-10',
  status: 'BELUM_LUNAS',
  keterangan: null,
  created_at: '2025-09-01T00:00:00.000Z',
  updated_at: '2025-09-01T00:00:00.000Z',
  nisn: '1234567890',
  nama: 'Budi',
  tingkat: 'X',
  jurusan: 'RPL',
};

const paidBill: Tagihan = {
  ...bill,
  id: 2,
  siswa_id: 2,
  bulan: 8,
  status: 'LUNAS',
  nominal: '100000.00',
  nisn: '0987654321',
  nama: 'Ani',
  tingkat: 'XI',
  jurusan: 'TKJ',
};

const transaction: Transaksi = {
  id: 1,
  tagihan_id: 1,
  order_id: 'SPP-20250910-ABCDEF',
  gross_amount: '150000.00',
  transaction_status: 'SETTLEMENT',
  payment_type: 'qris',
  snap_token: null,
  payment_url: null,
  transaction_time: '2025-09-10T08:00:00.000Z',
  settlement_time: null,
  paid_at: null,
  midtrans_response: null,
  created_at: '2025-09-10T08:00:00.000Z',
  updated_at: '2025-09-10T08:00:00.000Z',
  nama: 'Budi',
  nisn: '1234567890',
  bulan: 9,
  tahun: 2025,
};

const academicYear: TahunAjaran = {
  id: 1,
  nama: '2025/2026',
  semester: 'GANJIL',
  aktif: true,
};

interface SetupOptions {
  getStats?: () => Observable<DashboardStats>;
  getBills?: () => Observable<Tagihan[]>;
  getTransactions?: () => Observable<Transaksi[]>;
  getAcademicYears?: () => Observable<TahunAjaran[]>;
  downloadInvoice?: () => void;
}

function setup(options: SetupOptions = {}): ComponentFixture<DashboardPage> {
  TestBed.configureTestingModule({
    imports: [DashboardPage],
    providers: [
      provideRouter([]),
      {
        provide: DashboardService,
        useValue: { getStats: options.getStats ?? (() => of(sample)) },
      },
      {
        provide: TagihanService,
        useValue: { getList: options.getBills ?? (() => of([bill, paidBill])) },
      },
      {
        provide: TransaksiService,
        useValue: { getList: options.getTransactions ?? (() => of([transaction])) },
      },
      {
        provide: TahunAjaranService,
        useValue: {
          getList: options.getAcademicYears ?? (() => of([academicYear])),
        },
      },
      {
        provide: InvoiceService,
        useValue: {
          generate: () =>
            of({
              status: 'ok',
              blob: new Blob(['invoice'], { type: 'application/pdf' }),
              fileName: 'invoice-SPP-1-2025-09.pdf',
            }),
          download: options.downloadInvoice ?? (() => undefined),
        },
      },
      {
        provide: LUCIDE_ICONS,
        multi: true,
        useValue: new LucideIconProvider(APP_ICONS),
      },
    ],
  });

  return TestBed.createComponent(DashboardPage);
}

function textOf(fixture: ComponentFixture<DashboardPage>): string {
  return (fixture.nativeElement as HTMLElement).textContent ?? '';
}

describe('DashboardPage', () => {
  it('renders a compact header with the active academic year and actions', () => {
    const fixture = setup();
    fixture.detectChanges();

    const text = textOf(fixture);
    expect(text).toContain('TA 2025/2026 · Ganjil');
    expect(text).toContain('Buat Tagihan Massal');
    expect(text).toContain('Buat Tagihan');
    expect(text).not.toContain('Ringkasan administrasi pembayaran SPP.');
  });

  it('renders only the three financial summary cards', () => {
    const fixture = setup();
    fixture.detectChanges();

    const text = textOf(fixture);
    expect(text).toContain('Total Pemasukan');
    expect(text).toContain('Tunggakan Belum Lunas');
    expect(text).toContain('Tingkat Pelunasan');
    expect(text).toContain('Rp 250.000');
    expect(text).toContain('1 transaksi settlement');
    expect(text).toContain('Rp 150.000');
    expect(text).toContain('1 tagihan belum dibayar');
    expect(text).toContain('25%');
    expect(text).toContain('1 dari 4 tagihan lunas');
    expect(text).not.toContain('Siswa Terdaftar');
  });

  it('exposes the payment progress as an accessible progress bar', () => {
    const fixture = setup();
    fixture.detectChanges();

    const bar = (fixture.nativeElement as HTMLElement).querySelector('[role="progressbar"]');
    expect(bar).not.toBeNull();
    expect(bar?.getAttribute('aria-valuenow')).toBe('25');
    expect(bar?.getAttribute('aria-label')).toBe('25 persen tagihan lunas');
  });

  it('lists unpaid bills in a ledger table without letter avatars', () => {
    const fixture = setup();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const text = element.textContent ?? '';
    expect(text).toContain('Tagihan Belum Lunas');
    expect(text).toContain('Budi');
    expect(text).toContain('1234567890');
    expect(text).toContain('X RPL');
    expect(text).not.toContain('Ani');

    const headers = [...element.querySelectorAll('thead th')].map((th) => th.textContent?.trim());
    expect(headers).toEqual(['Siswa', 'Periode', 'Nominal', 'Status', 'Invoice']);
  });

  it('lists recent QRIS transactions with settlement status', () => {
    const fixture = setup();
    fixture.detectChanges();

    const text = textOf(fixture);
    expect(text).toContain('Transaksi Terbaru');
    expect(text).toContain('SPP-20250910-ABCDEF');
    expect(text).toContain('Settlement');
    expect(text).not.toContain('Status Tagihan');
    expect(text).not.toContain('Sebaran Tagihan per Kelas');
  });

  it('offers an invoice download action for an unpaid bill', () => {
    const fixture = setup();
    fixture.detectChanges();

    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-label^="Unduh invoice"]',
    );
    expect(button).not.toBeNull();
  });

  it('downloads the invoice and reports the result', () => {
    const download = vi.fn();
    const fixture = setup({ downloadInvoice: download });
    fixture.detectChanges();

    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-label^="Unduh invoice"]',
    ) as HTMLButtonElement;
    button.click();
    fixture.detectChanges();

    expect(download).toHaveBeenCalledTimes(1);
    expect(textOf(fixture)).toContain('Invoice PDF berhasil dibuat dan diunduh');
  });

  it('shows a loading skeleton before the data arrives', () => {
    const subject = new Subject<DashboardStats>();
    const fixture = setup({ getStats: () => subject.asObservable() });
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Memuat data dashboard');

    subject.next(sample);
    subject.complete();
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Rp 250.000');
  });

  it('shows an Indonesian error state with a retry action when the request fails', () => {
    const error = new HttpErrorResponse({ status: 500, statusText: 'Server Error' });
    const fixture = setup({ getStats: () => throwError(() => error) });
    fixture.detectChanges();

    const text = textOf(fixture);
    expect(text).toContain('Data dashboard tidak dapat dimuat');
    expect(text).toContain('Muat ulang');
    expect(text).not.toContain('Total Pemasukan');
  });

  it('keeps the main metrics and names the source when a secondary list fails', () => {
    const fixture = setup({ getBills: () => throwError(() => new Error('offline')) });
    fixture.detectChanges();

    const text = textOf(fixture);
    expect(text).toContain('Sebagian data tidak dapat dimuat: Tagihan');
    expect(text).toContain('Data tagihan tidak dapat dimuat');
    expect(text).toContain('Rp 250.000');
  });

  it('lists every failed source in a single warning', () => {
    const fixture = setup({
      getBills: () => throwError(() => new Error('offline')),
      getTransactions: () => throwError(() => new Error('offline')),
      getAcademicYears: () => throwError(() => new Error('offline')),
    });
    fixture.detectChanges();

    expect(textOf(fixture)).toContain(
      'Sebagian data tidak dapat dimuat: Tagihan, Transaksi, dan Tahun ajaran.',
    );
  });

  it('shows an honest fallback when no academic year is active', () => {
    const fixture = setup({ getAcademicYears: () => of([]) });
    fixture.detectChanges();

    expect(textOf(fixture)).toContain('Tahun ajaran belum diatur');
  });

  it('reports when there are no unpaid bills left', () => {
    const fixture = setup({ getBills: () => of([paidBill]) });
    fixture.detectChanges();

    const text = textOf(fixture);
    expect(text).toContain('Semua tagihan sudah lunas');
    expect(text).not.toContain('Ani');
  });

  it('shows honest empty notes when there are no records yet', () => {
    const empty: DashboardStats = {
      totalSiswa: 0,
      totalTagihan: 0,
      totalLunas: 0,
      totalBelumLunas: 0,
      totalTransaksi: 0,
      totalPendapatan: 0,
    };
    const fixture = setup({
      getStats: () => of(empty),
      getBills: () => of([]),
      getTransactions: () => of([]),
    });
    fixture.detectChanges();

    const text = textOf(fixture);
    expect(text).toContain('Belum ada tagihan yang tercatat');
    expect(text).toContain('Belum ada transaksi QRIS');
  });
});
