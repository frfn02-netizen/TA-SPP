import { Component, computed, input } from '@angular/core';
import { formatNumber, formatRupiah } from '../../util/format';
import { AppIcon } from '../app-icon/app-icon';

export type StatTone = 'neutral' | 'pay' | 'attention';
export type StatSize = 'default' | 'large';

@Component({
  selector: 'app-stat-card',
  imports: [AppIcon],
  template: `
    <article
      class="flex h-full flex-col rounded-card border border-line-200 bg-surface shadow-card"
      [class]="containerClass()"
    >
      <div class="flex items-start justify-between gap-3">
        <p class="min-h-9 text-[13px] font-medium leading-snug text-ink-600">
          {{ label() }}
        </p>
        <span
          class="inline-flex shrink-0 items-center justify-center rounded-[10px]"
          [class]="tileClass()"
        >
          <app-icon [name]="icon()" [size]="iconSize()" [iconClass]="iconClass()" />
        </span>
      </div>
      <p
        class="mt-3 font-semibold leading-none tracking-tight text-ink-900 tabular-money"
        [class]="valueClass()"
      >
        {{ valueText() }}
      </p>
      @if (hint(); as hint) {
        <p class="mt-3 text-xs font-medium" [class]="hintClass()">{{ hint }}</p>
      }
    </article>
  `,
})
export class StatCard {
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly icon = input.required<string>();
  readonly format = input<'number' | 'currency'>('number');
  readonly tone = input<StatTone>('neutral');
  readonly size = input<StatSize>('default');
  readonly hint = input<string | null>(null);

  readonly valueText = computed(() =>
    this.format() === 'currency' ? formatRupiah(this.value()) : formatNumber(this.value()),
  );

  readonly iconSize = computed(() => (this.size() === 'large' ? 20 : 18));

  readonly valueClass = computed(() => {
    if (this.format() === 'currency') {
      return 'text-[22px] sm:text-[24px]';
    }
    return this.size() === 'large' ? 'text-[24px] sm:text-[26px]' : 'text-[26px]';
  });

  readonly containerClass = computed(() => (this.size() === 'large' ? 'p-5 sm:p-6' : 'p-5'));

  readonly tileClass = computed(() => {
    const base = this.size() === 'large' ? 'h-10 w-10' : 'h-9 w-9';
    switch (this.tone()) {
      case 'pay':
        return `${base} bg-green-50`;
      case 'attention':
        return `${base} bg-amber-50`;
      default:
        return `${base} bg-slate-50`;
    }
  });

  readonly iconClass = computed(() => {
    switch (this.tone()) {
      case 'pay':
        return 'text-green-700';
      case 'attention':
        return 'text-amber-700';
      default:
        return 'text-ink-600';
    }
  });

  readonly hintClass = computed(() =>
    this.tone() === 'attention' ? 'text-amber-800' : 'text-ink-600',
  );
}
