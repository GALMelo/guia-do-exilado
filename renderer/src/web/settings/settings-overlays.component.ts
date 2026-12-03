// Settings › Overlays
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { IconComponent } from '../ui/icon.component';
import { TPipe } from '../i18n/i18n';
import { SettingsState } from './settings.state';

@Component({
  selector: 'app-settings-overlays',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-overlays.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsOverlaysComponent {
  protected readonly state = inject(SettingsState);
  private cfg = inject(ConfigService);

  protected setHudScale(v: number | string): void {
    this.cfg.patch('hud', { scale: Math.max(0.6, Math.min(1.6, Number(v) || 1)) });
  }
}
