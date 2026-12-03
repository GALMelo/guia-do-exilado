// Settings › Streaming (OBS)
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { bridge, type ObsStatus } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { IconComponent } from '../ui/icon.component';
import { TPipe } from '../i18n/i18n';
import { SettingsState } from './settings.state';

@Component({
  selector: 'app-settings-obs',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-obs.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsObsComponent {
  protected readonly state = inject(SettingsState);
  private cfg = inject(ConfigService);

  protected readonly obsStatus = signal<ObsStatus | null>(null);
  protected readonly obsCopied = signal(false);

  constructor() {
    void this.refreshObs();
  }

  protected obs() {
    return this.state.c().obs ?? { enabled: false, port: 47631, key: '' };
  }

  /** OBS Browser Source address (the key stays only on this computer). */
  protected obsUrl(masked = false, only = ''): string {
    const o = this.obs();
    return `http://127.0.0.1:${o.port}/?key=${masked ? '•'.repeat(12) : o.key}${only ? '&only=' + only : ''}`;
  }

  private newKey(): string {
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  }

  protected async obsToggle(ev: Event): Promise<void> {
    const enabled = (ev.target as HTMLInputElement).checked;
    const o = this.obs();
    this.cfg.patch('obs', { enabled, key: o.key || this.newKey() });
    await this.refreshObs();
  }

  protected async obsRegenerate(): Promise<void> {
    this.cfg.patch('obs', { key: this.newKey() });
    await this.refreshObs();
  }

  protected async obsCopy(only = ''): Promise<void> {
    await bridge.clipboard.write(this.obsUrl(false, only));
    this.obsCopied.set(true);
    setTimeout(() => this.obsCopied.set(false), 2000);
  }

  private async refreshObs(): Promise<void> {
    await new Promise((r) => setTimeout(r, 300));
    this.obsStatus.set(await bridge.obs.status());
  }
}
