import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular';
import { Observable, Subject, of, throwError } from 'rxjs';
import { DashboardStats } from '../../core/dashboard/dashboard.model';
import { DashboardService } from '../../core/dashboard/dashboard.service';
import { InvoiceService } from '../../core/invoice/invoice.service';
import { Kelas } from '../../core/kelas/kelas.model';
import { KelasService } from '../../core/kelas/kelas.service';
import { SiswaListItem } from '../../core/siswa/siswa.model';
import { SiswaService } from '../../core/siswa/siswa.service';
import { Tagihan } from '../../core/tagihan/tagihan.model';
import { TagihanService } from '../../core/tagihan/tagihan.service';
import { TahunAjaran } from '../../core/tahun-ajaran/tahun-ajaran.model';
import { TahunAjaranService } from '../../core/tahun-ajaran/tahun-ajaran.service';
import { Transaksi } from '../../core/transaksi/transaksi.model';
import { TransaksiService } from '../../core/transaksi/transaksi.service';
import { APP_ICONS } from '../../shared/ui/app-icon/app-icon';
import { DashboardPage } from './dashboard-page';

const sample: DashboardStats = {
  totalSiswa: 4,
  totalTagihan: 4,
  totalLunas: 1,
  totalBelumLunas: 3,
  totalTransaksi: 2,
  totalPendapatan: 250000,
};

const billMeta = {
  tahun_ajaran_id: 1,
  keterangan: null,
  created_at: '2025-08-01T00:00:00.000Z',
  updated_at: '2025-08-01T00:00:00.000Z',
};

const overdueBill: Tagihan = {
  ...billMeta,
  id: 1,
  siswa_id: 1,
  bulan: 8,
  tahun: 2025,
  nominal: '250000.00',
  jatuh_tempo: '2020-08-10',
  status: 'BELUM_LUNAS',
  nisn: '1234567890',
  nama: 'Budi',
  kelas_id: 1,
  tingkat: 'X',
  jurusan: 'RPL',
};

const upcomingBill: Tagihan = {
  ...billMeta,
  id: 3,
  siswa_id: 3,
  bulan: 1,
  tahun: 2099,
  nominal: '250000.00',
  jatuh_tempo: '2099-01-10',
  status: 'BELUM_LUNAS',
  nisn: '1122334455',
  nama: 'Citra',
  kelas_id: 1,
  tingkat: 'X',
  jurusan: 'RPL',
};

const laterBill: Tagihan = {
  ...billMeta,
  id: 4,
  siswa_id: 4,
  bulan: 2,
  tahun: 2099,
  nominal: '250000.00',
  jatuh_tempo: '2099-02-10',
  status: 'BELUM_LUNAS',
  nisn: '5566778899',
  nama: 'Dedi',
  kelas_id: 3,
  tingkat: 'XII',
  jurusan: 'AKL',
};

const paidBill: Tagihan = {
  ...billMeta,
  id: 2,
  siswa_id: 2,
  bulan: 7,
  tahun: 2025,
  nominal: '250000.00',
  jatuh_tempo: '2025-07-10',
  status: 'LUNAS',
  nisn: '0987654321',
  nama: 'Ani',
  kelas_id: 2,
  tingkat: 'XI',
  jurusan: 'TKJ',
};

const bills: Tagihan[] = [overdueBill, upcomingBill, laterBill, paidBill];

const students: SiswaListItem[] = [
  {
    id: 1,
    nisn: '1234567890',
    nama: 'Budi',
    jenis_kelamin: 'L',
    alamat: 'Jl. Melati 1',
    no_hp: '081200000001',
    username: '1234567890',
    kelas_id: 1,
    tingkat: 'X',
    jurusan: 'RPL',
  },
  {
    id: 2,
    nisn: '0987654321',
    nama: 'Ani',
    jenis_kelamin: 'P',
    alamat: 'Jl. Melati 2',
    no_hp: '081200000002',
    username: '0987654321',
    kelas_id: 2,
    tingkat: 'XI',
    jurusan: 'TKJ',
  },
  {
    id: 3,
    nisn: '1122334455',
    nama: 'Citra',
    jenis_kelamin: 'P',
    alamat: 'Jl. Melati 3',
    no_hp: '081200000003',
    username: '1122334455',
    kelas_id: 1,
    tingkat: 'X',
    jurusan: 'RPL',
  },
  {
    id: 4,
    nisn: '5566778899',
    nama: 'Dedi',
    jenis_kelamin: 'L',
    alamat: 'Jl. Melati 4',
    no_hp: '081200000004',
    username: '5566778899',
    kelas_id: 3,
    tingkat: 'XII',
    jurusan: 'AKL',
  },
];

const classes: Kelas[] = [
  { id: 1, tingkat: 'X', jurusan: 'RPL', created_at: '', updated_at: '' },
  { id: 2, tingkat: 'XI', jurusan: 'TKJ', created_at: '', updated_at: '' },
  { id: 3, tingkat: 'XII', jurusan: 'AKL', created_at: '', updated_at: '' },
];

const settlement: Transaksi = {
  id: 1,
  tagihan_id: 2,
  order_id: 'SPP-20250910-ABCDEF',
  gross_amount: '250000.00',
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
  nama: 'Ani',
  nisn: '0987654321',
  bulan: 7,
  tahun: 2025,
};

const pending: Transaksi = {
  id: 2,
  tagihan_id: 1,
  order_id: 'SPP-20250911-PENDING',
  gross_amount: '250000.00',
  transaction_status: 'PENDING',
  payment_type: 'qris',
  snap_token: null,
  payment_url: null,
  transaction_time: '2025-09-11T09:00:00.000Z',
  settlement_time: null,
  paid_at: null,
  midtrans_response: null,
  created_at: '2025-09-11T09:00:00.000Z',
  updated_at: '2025-09-11T09:00:00.000Z',
  nama: 'Budi',
  nisn: '1234567890',
  bulan: 8,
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
  getStudents?: () => Observable<SiswaListItem[]>;
  getClasses?: () => Observable<Kelas[]>;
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
        useValue: { getList: options.getBills ?? (() => of(bills)) },
      },
      {
        provide: TransaksiService,
        useValue: {
          getList: options.getTransactions ?? (() => of([settlement, pending])),
        },
      },
      {
        provide: TahunAjaranService,
        useValue: {
          getList: options.getAcademicYears ?? (() => of([academicYear])),
        },
      },
      {
        provide: SiswaService,
        useValue: { getList: options.getStudents ?? (() => of(students)) },
      },
      {
        provide: KelasService,
        useValue: { getList: options.getClasses ?? (() => of(classes)) },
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

function normalizedTextOf(fixture: ComponentFixture<DashboardPage>): string {
  return textOf(fixture).replace(/\s+/g, ' ').trim();
}

function tab(fixture: ComponentFixture<DashboardPage>, id: string): HTMLButtonElement {
  return (fixture.nativeElement as HTMLElement).querySelector(id) as HTMLButtonElement;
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

  it('renders the treasury hero with settled income, total bills, and a segmented legend', () => {
    const fixture = setup();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const text = normalizedTextOf(fixture);

    expect(text).toContain('Realisasi Penerimaan SPP');
    expect(text).toContain('Total Pemasukan Lunas');
    expect(text).toContain('Rp 250.000');
    expect(text).toContain('Rp 1.000.000');
    expect(text).toContain('25% terkumpul');
    expect(text).toContain('Tagihan lunas');
    expect(text).toContain('Menunggu QRIS');
    expect(text).toContain('Belum dibayar');

    const bar = element.querySelector('#collection-bar');
    expect(bar?.getAttribute('role')).toBe('img');
    expect(bar?.getAttribute('aria-label')).toContain('Tagihan lunas Rp 250.000');
    expect(bar?.getAttribute('aria-label')).toContain('Menunggu QRIS Rp 250.000');
    expect(bar?.getAttribute('aria-label')).toContain('Belum dibayar Rp 500.000');
  });

  it('highlights receivables and the priority class for collection', () => {
    const fixture = setup();
    fixture.detectChanges();

    const text = normalizedTextOf(fixture);
    expect(text).toContain('Piutang Belum Lunas');
    expect(text).toContain('Rp 750.000');
    expect(text).toContain('3 tagihan belum lunas');
    expect(text).toContain('1 terlambat');
    expect(text).toContain('Prioritas Penagihan Kelas');
    expect(text).toContain('X RPL');
    expect(text).toContain('2 tagihan belum lunas');
    expect(text).toContain('Rp 500.000');
  });

  it('opens the unpaid bill ledger by default with due dates and overdue markers', () => {
    const fixture = setup();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const text = normalizedTextOf(fixture);

    expect(tab(fixture, '#workspace-tab-tagihan').getAttribute('aria-selected')).toBe('true');
    expect(text).toContain('Tagihan Belum Lunas (3)');
    expect(text).toContain('Lihat semua');
    expect(text).not.toContain('Ruang kerja operasional');
    expect(fixture.componentInstance.workspaceLink()).toBe('/admin/tagihan');
    expect(text).toContain('Budi');
    expect(text).toContain('X RPL');
    expect(text).toContain('Terlambat');
    expect(text).not.toContain('Ani');

    const headers = [...element.querySelectorAll('thead th')].map((th) => th.textContent?.trim());
    expect(headers).toEqual(['Siswa', 'Periode', 'Jatuh Tempo', 'Nominal', 'Aksi']);
  });

  it('switches to the QRIS activity tab with a full transaction table', () => {
    const fixture = setup();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    tab(fixture, '#workspace-tab-transaksi').click();
    fixture.detectChanges();

    expect(tab(fixture, '#workspace-tab-transaksi').getAttribute('aria-selected')).toBe('true');
    expect(tab(fixture, '#workspace-tab-tagihan').getAttribute('aria-selected')).toBe('false');
    expect(fixture.componentInstance.workspaceLink()).toBe('/admin/transaksi');

    const headers = [...element.querySelectorAll('thead th')].map((th) => th.textContent?.trim());
    expect(headers).toEqual([
      'Order ID',
      'Siswa',
      'Periode',
      'Waktu Transaksi',
      'Nominal',
      'Status',
    ]);

    const text = normalizedTextOf(fixture);
    expect(text).toContain('SPP-20250910-ABCDEF');
    expect(text).toContain('SPP-20250911-PENDING');
    expect(text).toContain('Settlement');
    expect(text).toContain('Menunggu');
  });

  it('switches to the class recap tab with students, collected values, and progress', () => {
    const fixture = setup();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    tab(fixture, '#workspace-tab-kelas').click();
    fixture.detectChanges();

    expect(tab(fixture, '#workspace-tab-kelas').getAttribute('aria-selected')).toBe('true');
    expect(fixture.componentInstance.workspaceLink()).toBe('/admin/kelas');

    const headers = [...element.querySelectorAll('thead th')].map((th) => th.textContent?.trim());
    expect(headers).toEqual([
      'Kelas',
      'Jumlah Siswa',
      'Tagihan Lunas',
      'Belum Lunas',
      'Nominal Terkumpul',
      'Progres',
    ]);

    const text = normalizedTextOf(fixture);
    expect(text).toContain('X RPL');
    expect(text).toContain('XI TKJ');
    expect(text).toContain('XII AKL');
    expect(text).toContain('Rp 250.000');
    expect(text).toContain('100%');

    const bars = [...element.querySelectorAll('#workspace-panel-kelas table [role="progressbar"]')];
    expect(bars).toHaveLength(3);
    const labels = bars.map((bar) => bar.getAttribute('aria-label'));
    expect(labels).toContain('XI TKJ 100 persen terkumpul');
    expect(labels).toContain('X RPL 0 persen terkumpul');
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
    expect(normalizedTextOf(fixture)).toContain('Invoice PDF berhasil dibuat dan diunduh');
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
    expect(text).not.toContain('Total Pemasukan Lunas');
  });

  it('keeps the main metrics and names the source when the bill list fails', () => {
    const fixture = setup({ getBills: () => throwError(() => new Error('offline')) });
    fixture.detectChanges();

    const text = normalizedTextOf(fixture);
    expect(text).toContain('Sebagian data tidak dapat dimuat: Tagihan');
    expect(text).toContain('Rp 250.000');
    expect(text).toContain('Data tagihan tidak dapat dimuat');
    expect(text).toContain('Rincian tagihan belum dapat dimuat');
  });

  it('lists every failed source in a single warning', () => {
    const fixture = setup({
      getBills: () => throwError(() => new Error('offline')),
      getTransactions: () => throwError(() => new Error('offline')),
      getAcademicYears: () => throwError(() => new Error('offline')),
      getStudents: () => throwError(() => new Error('offline')),
      getClasses: () => throwError(() => new Error('offline')),
    });
    fixture.detectChanges();

    expect(normalizedTextOf(fixture)).toContain(
      'Sebagian data tidak dapat dimuat: Tagihan, Transaksi, Tahun ajaran, Siswa, dan Kelas.',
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

    const text = normalizedTextOf(fixture);
    expect(text).toContain('Semua tagihan sudah lunas');
    expect(text).not.toContain('Ani');
  });

  it('shows honest empty notes in every workspace tab when there are no records', () => {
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
      getStudents: () => of([]),
      getClasses: () => of([]),
    });
    fixture.detectChanges();

    let text = normalizedTextOf(fixture);
    expect(text).toContain('Belum ada tagihan terdaftar');
    expect(text).toContain('Belum ada tagihan yang tercatat');

    tab(fixture, '#workspace-tab-transaksi').click();
    fixture.detectChanges();
    text = normalizedTextOf(fixture);
    expect(text).toContain('Belum ada transaksi QRIS');

    tab(fixture, '#workspace-tab-kelas').click();
    fixture.detectChanges();
    text = normalizedTextOf(fixture);
    expect(text).toContain('Belum ada data kelas');
  });

  it('keeps the class recap usable when student data fails', () => {
    const fixture = setup({ getStudents: () => throwError(() => new Error('offline')) });
    fixture.detectChanges();

    tab(fixture, '#workspace-tab-kelas').click();
    fixture.detectChanges();

    const text = normalizedTextOf(fixture);
    expect(text).toContain('Jumlah siswa tidak tersedia');
    expect(text).toContain('X RPL');
    expect(text).toContain('Sebagian data tidak dapat dimuat: Siswa');
  });
});
