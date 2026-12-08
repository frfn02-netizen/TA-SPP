import { Component, computed, input } from '@angular/core';
import { StatusTone } from '../../util/status';

@Component({
  selector: 'app-status-badge',
  template: `
    <span
      class="inline-flex items-center rounded-[6px] px-2 py-1 text-xs font-medium ring-1 ring-inset"
      [class]="toneClass()"
    >
      {{ label() }}
    </span>
  `,
})
export class StatusBadge {
  readonly label = input.required<string>();
  readonly tone = input<StatusTone>('neutral');

  readonly toneClass = computed(() => {
    switch (this.tone()) {
      case 'paid':
        return 'bg-green-50 text-green-700 ring-green-700/15';
      case 'outstanding':
        return 'bg-amber-50 text-amber-800 ring-amber-700/15';
      case 'danger':
        return 'bg-red-50 text-red-700 ring-red-700/15';
      default:
        return 'bg-slate-50 text-ink-700 ring-line-300/70';
    }
  });
}
