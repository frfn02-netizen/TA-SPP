import {
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { AppIcon } from '../app-icon/app-icon';

export interface SelectOption<T = unknown> {
  value: T;
  label: string;
  sublabel?: string;
  disabled?: boolean;
}

export type SelectSize = 'sm' | 'md';

const MAX_MENU_HEIGHT = 240;
const VIEWPORT_EDGE = 8;
const TRIGGER_GAP = 6;

let nextSelectId = 0;

@Component({
  selector: 'app-select',
  imports: [AppIcon],
  templateUrl: './select.html',
  styleUrl: './select.css',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => Select),
      multi: true,
    },
  ],
})
export class Select<T = unknown> implements ControlValueAccessor {
  readonly options = input<readonly SelectOption<T>[]>([]);
  readonly placeholder = input('Pilih opsi...');
  readonly searchable = input(false);
  readonly searchPlaceholder = input('Cari...');
  readonly disabled = input(false);
  readonly size = input<SelectSize>('md');
  readonly selectId = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);
  readonly ariaDescribedBy = input<string | null>(null);
  readonly invalid = input(false);

  readonly value = model<T | null>(null);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly triggerEl = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private readonly menuEl = viewChild<ElementRef<HTMLElement>>('menu');
  private readonly searchInputEl = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly listEl = viewChild<ElementRef<HTMLElement>>('list');

  private readonly uid = nextSelectId++;
  readonly listboxId = `select-listbox-${this.uid}`;

  private readonly isOpenState = signal(false);
  private readonly searchTermState = signal('');
  private readonly activeIndexState = signal(-1);
  private readonly formDisabledState = signal(false);

  private readonly placementState = signal<'above' | 'below'>('below');
  private readonly menuTopState = signal<number | null>(null);
  private readonly menuBottomState = signal<number | null>(null);
  private readonly menuLeftState = signal(VIEWPORT_EDGE);
  private readonly menuWidthState = signal(208);
  private readonly menuMaxHeightState = signal(MAX_MENU_HEIGHT);

  readonly isOpen = this.isOpenState.asReadonly();
  readonly placement = this.placementState.asReadonly();
  readonly menuTop = this.menuTopState.asReadonly();
  readonly menuBottom = this.menuBottomState.asReadonly();
  readonly menuLeft = this.menuLeftState.asReadonly();
  readonly menuWidth = this.menuWidthState.asReadonly();
  readonly menuMaxHeight = this.menuMaxHeightState.asReadonly();
  readonly activeIndex = this.activeIndexState.asReadonly();
  readonly searchTerm = this.searchTermState.asReadonly();

  readonly isDisabled = computed(() => this.disabled() || this.formDisabledState());

  readonly selectedOption = computed<SelectOption<T> | null>(() => {
    const current = this.value();
    if (current === null || current === undefined) {
      return null;
    }
    return this.options().find((option) => Object.is(option.value, current)) ?? null;
  });

  readonly hasSelection = computed(() => this.selectedOption() !== null);

  readonly displayLabel = computed(() => this.selectedOption()?.label ?? this.placeholder());

  readonly filteredOptions = computed<readonly SelectOption<T>[]>(() => {
    const term = this.searchTermState().trim().toLowerCase();
    if (!term) {
      return this.options();
    }
    return this.options().filter((option) => {
      if (option.label.toLowerCase().includes(term)) {
        return true;
      }
      return option.sublabel?.toLowerCase().includes(term) ?? false;
    });
  });

  readonly activeDescendant = computed(() =>
    this.activeIndexState() >= 0 ? this.optionId(this.activeIndexState()) : null,
  );

  private onChange: ((value: unknown) => void) | null = null;
  private onTouched: (() => void) | null = null;

  constructor() {
    effect((onCleanup) => {
      if (!this.isOpenState()) {
        return;
      }

      const handleOutsidePointer = (event: PointerEvent) => {
        const target = event.target as Node | null;
        if (target && !this.host.nativeElement.contains(target)) {
          this.close();
        }
      };

      const handleReflow = () => this.updatePosition();

      document.addEventListener('pointerdown', handleOutsidePointer, true);
      window.addEventListener('scroll', handleReflow, true);
      window.addEventListener('resize', handleReflow);

      onCleanup(() => {
        document.removeEventListener('pointerdown', handleOutsidePointer, true);
        window.removeEventListener('scroll', handleReflow, true);
        window.removeEventListener('resize', handleReflow);
      });
    });

    effect(() => {
      if (this.isDisabled() && this.isOpenState()) {
        this.close();
      }
    });
  }

  writeValue(value: unknown): void {
    this.value.set((value ?? null) as T | null);
  }

  registerOnChange(fn: (value: unknown) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabledState.set(isDisabled);
  }

  optionId(index: number): string {
    return `select-option-${this.uid}-${index}`;
  }

  isSelected(option: SelectOption<T>): boolean {
    return Object.is(option.value, this.value());
  }

  toggle(): void {
    if (this.isDisabled()) {
      return;
    }
    if (this.isOpenState()) {
      this.close(true);
      return;
    }
    this.open();
  }

  close(focusTrigger = false): void {
    if (!this.isOpenState()) {
      return;
    }

    this.isOpenState.set(false);
    this.searchTermState.set('');
    this.activeIndexState.set(-1);
    this.onTouched?.();

    if (focusTrigger) {
      this.triggerEl()?.nativeElement.focus();
    }
  }

  selectOption(option: SelectOption<T>): void {
    if (option.disabled) {
      return;
    }

    if (!Object.is(option.value, this.value())) {
      this.value.set(option.value);
      this.onChange?.(option.value);
    }

    this.onTouched?.();
    this.close(true);
  }

  setActive(index: number): void {
    if (index === this.activeIndexState()) {
      return;
    }
    this.activeIndexState.set(index);
    this.scrollActiveIntoView();
  }

  onSearchInput(event: Event): void {
    this.searchTermState.set((event.target as HTMLInputElement).value);
    this.activeIndexState.set(this.initialActiveIndex());
    this.updatePosition();
  }

  onTriggerBlur(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && this.host.nativeElement.contains(next)) {
      return;
    }
    this.onTouched?.();
  }

  @HostListener('keydown', ['$event'])
  onHostKeydown(event: KeyboardEvent): void {
    if (!this.isOpenState()) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        this.open();
      }
      return;
    }

    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        this.close(true);
        break;
      case 'Tab':
        this.close(true);
        break;
      case 'ArrowDown':
        event.preventDefault();
        this.moveActive(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.moveActive(-1);
        break;
      case 'Enter':
        event.preventDefault();
        this.selectActive();
        break;
      case 'Home':
      case 'End':
        if (!this.isSearchField(event.target)) {
          event.preventDefault();
          this.jumpActive(event.key === 'Home' ? 0 : this.filteredOptions().length - 1);
        }
        break;
    }
  }

  private open(): void {
    if (this.isDisabled()) {
      return;
    }

    this.searchTermState.set('');
    this.activeIndexState.set(this.initialActiveIndex());
    this.isOpenState.set(true);
    this.updatePosition();

    setTimeout(() => {
      if (!this.isOpenState()) {
        return;
      }
      this.updatePosition();
      this.scrollActiveIntoView();
      const input = this.searchInputEl()?.nativeElement;
      if (this.searchable() && input) {
        input.focus();
        input.select();
      }
    });
  }

  private updatePosition(): void {
    const trigger = this.triggerEl()?.nativeElement;
    if (!trigger) {
      return;
    }

    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.min(
      Math.max(rect.width, 208),
      Math.max(208, viewportWidth - VIEWPORT_EDGE * 2),
    );
    const left = Math.min(
      Math.max(rect.left, VIEWPORT_EDGE),
      Math.max(VIEWPORT_EDGE, viewportWidth - width - VIEWPORT_EDGE),
    );
    const estimatedHeight =
      8 +
      (this.searchable() ? 49 : 0) +
      Math.min(Math.max(this.filteredOptions().length, 1), 6) * 44;
    const spaceBelow = viewportHeight - rect.bottom - TRIGGER_GAP - VIEWPORT_EDGE;
    const spaceAbove = rect.top - TRIGGER_GAP - VIEWPORT_EDGE;
    const placeBelow =
      spaceBelow >= Math.min(estimatedHeight, MAX_MENU_HEIGHT) || spaceBelow >= spaceAbove;

    this.menuWidthState.set(width);
    this.menuLeftState.set(left);
    this.placementState.set(placeBelow ? 'below' : 'above');
    this.menuMaxHeightState.set(
      Math.max(96, Math.min(MAX_MENU_HEIGHT, placeBelow ? spaceBelow : spaceAbove)),
    );

    if (placeBelow) {
      this.menuTopState.set(rect.bottom + TRIGGER_GAP);
      this.menuBottomState.set(null);
    } else {
      this.menuBottomState.set(viewportHeight - rect.top + TRIGGER_GAP);
      this.menuTopState.set(null);
    }
  }

  private firstEnabledIndex(): number {
    const options = this.filteredOptions();
    return options.findIndex((option) => !option.disabled);
  }

  private initialActiveIndex(): number {
    const options = this.filteredOptions();
    const current = this.value();
    const selected = options.findIndex(
      (option) => !option.disabled && Object.is(option.value, current),
    );
    return selected >= 0 ? selected : this.firstEnabledIndex();
  }

  private moveActive(delta: 1 | -1): void {
    const options = this.filteredOptions();
    if (options.length === 0) {
      return;
    }

    let index = this.activeIndexState();
    if (index < 0) {
      index = delta > 0 ? -1 : 0;
    }

    for (let step = 0; step < options.length; step++) {
      index = (index + delta + options.length) % options.length;
      if (!options[index].disabled) {
        this.setActive(index);
        return;
      }
    }
  }

  private jumpActive(index: number): void {
    const options = this.filteredOptions();
    if (options.length === 0) {
      return;
    }
    const clamped = Math.min(Math.max(index, 0), options.length - 1);
    if (!options[clamped].disabled) {
      this.setActive(clamped);
      return;
    }
    this.moveActive(clamped === 0 ? 1 : -1);
  }

  private selectActive(): void {
    const option = this.filteredOptions()[this.activeIndexState()];
    if (option) {
      this.selectOption(option);
    }
  }

  private scrollActiveIntoView(): void {
    setTimeout(() => {
      const list = this.listEl()?.nativeElement;
      const active = list?.querySelector<HTMLElement>('[data-active="true"]');
      if (!list || !active) {
        return;
      }

      const top = active.offsetTop - list.offsetTop;
      const bottom = top + active.offsetHeight;
      if (top < list.scrollTop) {
        list.scrollTop = top;
      } else if (bottom > list.scrollTop + list.clientHeight) {
        list.scrollTop = bottom - list.clientHeight;
      }
    });
  }

  private isSearchField(target: EventTarget | null): boolean {
    return target === this.searchInputEl()?.nativeElement;
  }
}
