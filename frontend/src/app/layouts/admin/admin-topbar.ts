import { Component, computed, inject, input, output } from '@angular/core';
import { ThemeService } from '../../core/theme/theme.service';
import { AppIcon } from '../../shared/ui/app-icon/app-icon';

@Component({
  selector: 'app-admin-topbar',
  imports: [AppIcon],
  templateUrl: './admin-topbar.html',
  styleUrl: './admin-topbar.css',
})
export class AdminTopbar {
  readonly theme = inject(ThemeService);
  readonly pageTitle = input.required<string>();
  readonly username = input.required<string>();
  readonly roleLabel = input.required<string>();
  readonly menuOpen = input(false);
  readonly menuToggle = output<void>();
  readonly logout = output<void>();

  readonly initial = computed(() => {
    const name = this.username().trim();
    return name ? name.charAt(0).toUpperCase() : '?';
  });
}
