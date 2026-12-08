import { Component, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular';
import { APP_ICONS } from '../app-icon/app-icon';
import { Select, SelectOption } from './select';

const options: SelectOption<number>[] = [
  { value: 1, label: 'Budi', sublabel: '1234567890' },
  { value: 2, label: 'Ani', sublabel: '0987654321' },
  { value: 3, label: 'Citra', sublabel: '1122334455' },
];

function configure(imports: Type<unknown>[] = [Select]): void {
  TestBed.configureTestingModule({
    imports,
    providers: [
      {
        provide: LUCIDE_ICONS,
        multi: true,
        useValue: new LucideIconProvider(APP_ICONS),
      },
    ],
  });
}

function createSelect(): ComponentFixture<Select<number>> {
  configure();
  const fixture = TestBed.createComponent(Select) as ComponentFixture<Select<number>>;
  fixture.componentRef.setInput('options', options);
  fixture.detectChanges();
  return fixture;
}

function trigger(fixture: ComponentFixture<Select<number>>): HTMLButtonElement {
  return (fixture.nativeElement as HTMLElement).querySelector('button') as HTMLButtonElement;
}

function optionElements(fixture: ComponentFixture<Select<number>>): HTMLElement[] {
  return [
    ...((fixture.nativeElement as HTMLElement).querySelectorAll('[role="option"]') ?? []),
  ] as HTMLElement[];
}

describe('Select', () => {
  it('shows the placeholder and the selected label', () => {
    const fixture = createSelect();
    fixture.componentRef.setInput('placeholder', 'Pilih siswa');
    fixture.detectChanges();
    expect(trigger(fixture).textContent).toContain('Pilih siswa');

    fixture.componentRef.setInput('value', 2);
    fixture.detectChanges();
    expect(trigger(fixture).textContent).toContain('Ani');
    expect(trigger(fixture).getAttribute('aria-expanded')).toBe('false');
  });

  it('applies the requested id to the trigger, not the host', () => {
    const fixture = createSelect();
    fixture.componentRef.setInput('selectId', 'siswa-field');
    fixture.detectChanges();

    expect(trigger(fixture).id).toBe('siswa-field');
    expect((fixture.nativeElement as HTMLElement).id).not.toBe('siswa-field');
  });

  it('opens the listbox and selects an option', () => {
    const fixture = createSelect();
    const changed = vi.fn();
    fixture.componentInstance.value.subscribe(changed);

    trigger(fixture).click();
    fixture.detectChanges();

    expect(trigger(fixture).getAttribute('aria-expanded')).toBe('true');
    expect(optionElements(fixture)).toHaveLength(3);

    optionElements(fixture)[2].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe(3);
    expect(changed).toHaveBeenCalledWith(3);
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="listbox"]')).toBeNull();
  });

  it('highlights the selected option when the menu opens', () => {
    const fixture = createSelect();
    fixture.componentRef.setInput('value', 3);
    fixture.detectChanges();

    trigger(fixture).click();
    fixture.detectChanges();

    expect(fixture.componentInstance.activeIndex()).toBe(2);
  });

  it('toggles closed when the trigger is clicked a second time', () => {
    const fixture = createSelect();
    const button = trigger(fixture);

    button.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.isOpen()).toBe(true);

    button.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.isOpen()).toBe(false);
  });

  it('closes when a pointerdown happens outside the component', () => {
    const fixture = createSelect();

    trigger(fixture).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.isOpen()).toBe(true);

    document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    fixture.detectChanges();

    expect(fixture.componentInstance.isOpen()).toBe(false);
  });

  it('filters options by label and sublabel when searchable', () => {
    const fixture = createSelect();
    fixture.componentRef.setInput('searchable', true);
    fixture.detectChanges();

    trigger(fixture).click();
    fixture.detectChanges();

    const search = (fixture.nativeElement as HTMLElement).querySelector(
      'input[type="text"]',
    ) as HTMLInputElement;
    expect(search).not.toBeNull();

    search.value = '0987';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const visible = optionElements(fixture);
    expect(visible).toHaveLength(1);
    expect(visible[0].textContent).toContain('Ani');
  });

  it('shows an honest empty state when the search has no matches', () => {
    const fixture = createSelect();
    fixture.componentRef.setInput('searchable', true);
    fixture.detectChanges();

    trigger(fixture).click();
    fixture.detectChanges();

    const search = (fixture.nativeElement as HTMLElement).querySelector(
      'input[type="text"]',
    ) as HTMLInputElement;
    search.value = 'tidak ada';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(optionElements(fixture)).toHaveLength(0);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Tidak ada hasil');
  });

  it('supports arrow keys and Enter to pick an option', () => {
    const fixture = createSelect();

    trigger(fixture).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    fixture.detectChanges();
    trigger(fixture).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    fixture.detectChanges();

    expect(fixture.componentInstance.activeIndex()).toBe(1);

    trigger(fixture).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe(2);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Ani');
  });

  it('closes on Escape without bubbling the key to the document', () => {
    const fixture = createSelect();
    const documentKeydown = vi.fn();
    document.addEventListener('keydown', documentKeydown);

    const button = trigger(fixture);
    button.click();
    fixture.detectChanges();

    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(fixture.componentInstance.isOpen()).toBe(false);
    expect(documentKeydown).not.toHaveBeenCalled();

    document.removeEventListener('keydown', documentKeydown);
  });
});

@Component({
  imports: [Select, ReactiveFormsModule],
  template: `
    <app-select
      selectId="form-select"
      [formControl]="control"
      [options]="options"
      placeholder="Pilih siswa"
    />
  `,
})
class FormHost {
  readonly control = new FormControl<number | null>(2);
  readonly options = options;
}

describe('Select with Reactive Forms', () => {
  function setup(): ComponentFixture<FormHost> {
    configure([FormHost]);
    return TestBed.createComponent(FormHost);
  }

  it('reflects the form control value and writes selection back', () => {
    const fixture = setup();
    fixture.detectChanges();

    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button',
    ) as HTMLButtonElement;
    expect(button.id).toBe('form-select');
    expect(button.textContent).toContain('Ani');

    button.click();
    fixture.detectChanges();
    const visible = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll('[role="option"]'),
    ] as HTMLElement[];
    visible[0].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.control.value).toBe(1);
    expect(button.textContent).toContain('Budi');
  });

  it('honors disabled state from the form control', () => {
    const fixture = setup();
    fixture.detectChanges();

    fixture.componentInstance.control.disable();
    fixture.detectChanges();

    const button = (fixture.nativeElement as HTMLElement).querySelector(
      'button',
    ) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
});
