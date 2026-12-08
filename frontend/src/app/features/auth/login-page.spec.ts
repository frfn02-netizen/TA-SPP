import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AppUser } from '../../core/models/user.model';
import { AuthService } from '../../core/auth/auth.service';
import { APP_ICONS } from '../../shared/ui/app-icon/app-icon';
import { LoginPage } from './login-page';

const adminUser: AppUser = { id: 1, username: 'admin', role: 'ADMIN' };
const studentUser: AppUser = { id: 2, username: '20260001', role: 'SISWA' };

const iconProvider = {
  provide: LUCIDE_ICONS,
  multi: true,
  useValue: new LucideIconProvider(APP_ICONS),
};

function createAuth(login: () => Observable<AppUser>) {
  return {
    login,
    isAuthenticated: () => false,
    isAdmin: () => false,
    isStudent: () => false,
  };
}

function setup(user: AppUser): {
  fixture: ComponentFixture<LoginPage>;
  navigate: ReturnType<typeof vi.spyOn>;
} {
  TestBed.configureTestingModule({
    imports: [LoginPage],
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: createAuth(() => of(user)) },
      iconProvider,
    ],
  });

  const fixture = TestBed.createComponent(LoginPage);
  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

  fixture.componentInstance.form.patchValue({
    username: 'user',
    password: 'secret',
  });

  return { fixture, navigate };
}

function render(login: () => Observable<AppUser>): ComponentFixture<LoginPage> {
  TestBed.configureTestingModule({
    imports: [LoginPage],
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: createAuth(login) },
      iconProvider,
    ],
  });

  const fixture = TestBed.createComponent(LoginPage);
  fixture.detectChanges();
  return fixture;
}

function element(fixture: ComponentFixture<LoginPage>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

describe('LoginPage redirects', () => {
  it('sends an admin to /admin/dashboard after login', () => {
    const { fixture, navigate } = setup(adminUser);
    fixture.componentInstance.submit();

    expect(navigate).toHaveBeenCalledWith('/admin/dashboard');
  });

  it('sends a student to /siswa after login', () => {
    const { fixture, navigate } = setup(studentUser);
    fixture.componentInstance.submit();

    expect(navigate).toHaveBeenCalledWith('/siswa');
  });

  it('does not navigate when the form is invalid', () => {
    const { fixture, navigate } = setup(adminUser);
    fixture.componentInstance.form.reset({ username: '', password: '' });
    fixture.componentInstance.submit();

    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('LoginPage view', () => {
  it('renders the split-card brand panel and the form heading', () => {
    const fixture = render(() => of(adminUser));
    const host = element(fixture);

    expect(host.textContent).toContain('SMK NEGERI 1 DLANGGU');
    expect(host.textContent).toContain('Portal Keuangan & SPP');
    expect(host.textContent).toContain('Administrasi Pembayaran SPP');
    expect(host.textContent).toContain('Masukkan username administrator atau NISN siswa.');
    expect(host.textContent).toContain('Tata Usaha · SMK Negeri 1 Dlanggu');
    expect(host.textContent).toContain('Kendala akses akun?');
    expect(host.textContent).not.toContain('Pembayaran QRIS Real-Time');
    expect(host.querySelector('h1')?.textContent?.trim()).toBe('Masuk');
    expect(host.querySelector('img')?.getAttribute('src')).toContain('/assets/');
  });

  it('falls back to an icon when the school logo fails to load', () => {
    const fixture = render(() => of(adminUser));
    const logo = element(fixture).querySelector('img') as HTMLImageElement;

    logo.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(element(fixture).querySelector('img')).toBeNull();
  });

  it('toggles password visibility with an accessible button', () => {
    const fixture = render(() => of(adminUser));
    const host = element(fixture);
    const input = host.querySelector('#password') as HTMLInputElement;
    const toggle = host.querySelector(
      'button[aria-label="Tampilkan kata sandi"]',
    ) as HTMLButtonElement;

    expect(input.type).toBe('password');
    expect(input.autocomplete).toBe('current-password');

    toggle.click();
    fixture.detectChanges();

    expect(input.type).toBe('text');
    expect(toggle.getAttribute('aria-label')).toBe('Sembunyikan kata sandi');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
  });

  it('shows a server error in an alert without removing the form', () => {
    const fixture = render(() =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 401,
            error: { message: 'Username atau kata sandi salah.' },
          }),
      ),
    );
    const host = element(fixture);

    fixture.componentInstance.form.patchValue({ username: 'admin', password: 'salah123' });
    fixture.componentInstance.submit();
    fixture.detectChanges();

    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Username atau kata sandi salah.');
    expect(host.querySelector('#username')).not.toBeNull();
    expect(host.querySelector('#password')).not.toBeNull();
  });
});
