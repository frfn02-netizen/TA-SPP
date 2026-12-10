import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular';
import { Observable, Subject, of, throwError } from 'rxjs';
import { DashboardStats } from '../../core/dashboard/dashboard.model';
import { DashboardService } from '../../core/dashboard/dashboard.service';
import { InvoiceData, InvoiceFile } from '../../core/invoice/invoice.model';
import { InvoicePdfService } from '../../core/invoice/invoice-pdf.service';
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
  tahun_ajaran: '2025/2026',
  semester: 'GANJIL',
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

const invoiceFile: InvoiceFile = {
  blob: new Blob(['invoice'], { type: 'application/pdf' }),
  fileName: 'invoice-SPP-1-2025-08.pdf',
};

interface SetupOptions {
  getStats?: () => Observable<DashboardStats>;
  getBills?: () => Observable<Tagihan[]>;
  getTransactions?: () => Observable<Transaksi[]>;
  getAcademicYears?: () => Observable<TahunAjaran[]>;
  getStudents?: () => Observable<SiswaListItem[]>;
  getClasses?: () => Observable<Kelas[]>;
  buildPdf?: (data: InvoiceData) => Promise<InvoiceFile>;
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
        provide: InvoicePdfService,
        useValue: { buildPdf: options.buildPdf ?? (() => Promise.resolve(invoiceFile)) },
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

function rowsOf(fixture: ComponentFixture<DashboardPage>): HTMLButtonElement[] {
  return [
    ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('[data-bill-id]'),
  ];
}

function buttonByText(fixture: ComponentFixture<DashboardPage>, label: string): HTMLButtonElement {
  return [
    ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
  ].find((button) => button.textContent?.includes(label)) as HTMLButtonElement;
}

describe('DashboardPage', () => {
  beforeAll(() => {
    URL.createObjectURL = () => 'blob:invoice';
    URL.revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });

  it('renders a compact header with the active academic year and actions', () => {
    const fixture = setup();
    fixture.detectChanges();

    const text = textOf(fixture);
    expect(text).toContain('Dashboard');
    expect(text).toContain('TA 2025/2026 · Ganjil');
    expect(text).toContain('Buat Tagihan Massal');
    expect(text).toContain('Buat Tagihan');
    expect(text).not.toContain('Ringkasan administrasi pembayaran SPP.');
  });

  it('renders a flat metric strip from real bills and transactions', () => {
    const fixture = setup();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const text = normalizedTextOf(fixture);

    expect(text).toContain('Total Pemasukan Lunas');
    expect(text).toContain('Rp 250.000');
    expect(text).toContain('1 transaksi settlement');

    expect(text).toContain('Piutang Belum Lunas');
    expect(text).toContain('Rp 750.000');
    expect(text).toContain('3 tagihan');
    expect(text).toContain('1 terlambat');

    expect(text).toContain('Total Target Tagihan');
    expect(text).toContain('Rp 1.000.000');
    expect(text).toContain('4 tagihan terdaftar');

    expect(text).toContain('Rasio Pelunasan');
    expect(text).toContain('25%');
    expect(text).toContain('1 dari 4 tagihan lunas');

    const bar = element.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute('aria-valuenow')).toBe('25');
    expect(bar?.getAttribute('aria-label')).toContain('25%');
  });

  it('selects the first overdue bill by default and fills the inspector', () => {
    const fixture = setup();
    fixture.detectChanges();

    const rows = rowsOf(fixture);
    expect(rows).toHaveLength(4);
    expect(rows[0].getAttribute('aria-pressed')).toBe('true');
    expect(rows[0].textContent).toContain('Budi');
    expect(rows[0].textContent).toContain('Terlambat');

    const text = normalizedTextOf(fixture);
    expect(text).toContain('Tagihan Agustus 2025');
    expect(text).toContain('NISN');
    expect(text).toContain('1234567890');
    expect(text).toContain('X RPL');
    expect(text).toContain('TA 2025/2026 · Ganjil');
    expect(text).toContain('Belum Lunas');
    expect(text).toContain('Terlambat');
    expect(text).toContain('SPP-20250911-PENDING');
    expect(text).toContain('Menunggu');
    expect(text).toContain('Unduh Invoice PDF');
    expect(text).toContain('Buka di Tagihan');
  });

  it('updates the inspector when another row is selected', () => {
    const fixture = setup();
    fixture.detectChanges();

    const paidRow = rowsOf(fixture).find((row) => row.dataset['billId'] === '2');
    expect(paidRow).toBeDefined();
    paidRow?.click();
    fixture.detectChanges();

    expect(paidRow?.getAttribute('aria-pressed')).toBe('true');

    const text = normalizedTextOf(fixture);
    expect(text).toContain('Tagihan Juli 2025');
    expect(text).toContain('Ani');
    expect(text).toContain('NISN');
    expect(text).toContain('0987654321');
    expect(text).toContain('XI TKJ');
    expect(text).toContain('Lunas');
    expect(text).toContain('SPP-20250910-ABCDEF');
    expect(text).toContain('Settlement');
  });

  it('filters the master list by search query and status pills', () => {
    const fixture = setup();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const search = host.querySelector('input[type="search"]') as HTMLInputElement;
    search.value = 'Ani';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    let rows = rowsOf(fixture);
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Ani');

    search.value = '';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    buttonByText(fixture, 'Terlambat').click();
    fixture.detectChanges();
    rows = rowsOf(fixture);
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Budi');

    buttonByText(fixture, 'Lunas').click();
    fixture.detectChanges();
    rows = rowsOf(fixture);
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Ani');
  });

  it('builds the invoice PDF for the selected bill and reports the result', async () => {
    let captured: InvoiceData | null = null;
    const buildPdf = vi.fn((data: InvoiceData) => {
      captured = data;
      return Promise.resolve(invoiceFile);
    });
    const fixture = setup({ buildPdf });
    fixture.detectChanges();

    buttonByText(fixture, 'Unduh Invoice PDF').click();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();

    expect(buildPdf).toHaveBeenCalledTimes(1);
    expect(captured).toMatchObject({ billId: 1, amount: 250000 });
    expect(normalizedTextOf(fixture)).toContain('Invoice PDF berhasil dibuat dan diunduh');
  });

  it('shows a concise note when the selected bill has no QRIS attempt', () => {
    const fixture = setup();
    fixture.detectChanges();

    const upcomingRow = rowsOf(fixture).find((row) => row.dataset['billId'] === '3');
    upcomingRow?.click();
    fixture.detectChanges();

    expect(normalizedTextOf(fixture)).toContain(
      'Belum ada percobaan pembayaran QRIS untuk tagihan ini.',
    );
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

  it('keeps the header usable and names the source when the bill list fails', () => {
    const fixture = setup({ getBills: () => throwError(() => new Error('offline')) });
    fixture.detectChanges();

    const text = normalizedTextOf(fixture);
    expect(text).toContain('Sebagian data tidak dapat dimuat: Tagihan');
    expect(text).toContain('Data tagihan tidak dapat dimuat');
    expect(text).toContain('Tidak tersedia');
  });

  it('shows an honest empty state when no bills exist', () => {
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

    const text = normalizedTextOf(fixture);
    expect(text).toContain('Belum ada tagihan terdaftar');
    expect(text).toContain('Belum ada tagihan dipilih');
    expect(rowsOf(fixture)).toHaveLength(0);
  });
});
