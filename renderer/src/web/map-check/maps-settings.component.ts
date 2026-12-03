// Map overlay settings.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { I18n, TPipe } from '../i18n/i18n';
import { MapInfoService } from './map-info.service';

@Component({
  selector: 'app-maps-settings',
  host: { style: 'display: contents' },
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './maps-settings.component.html',
  styleUrl: './shared.scss',
})
export class MapsSettingsComponent {
  protected maps = inject(MapInfoService);
  protected cfg = inject(ConfigService);
  private i18n = inject(I18n);

  protected opt(key: 'enabled', ev: Event): void {
    this.cfg.patch('mapInfo', { [key]: (ev.target as HTMLInputElement).checked });
  }

  protected reset(): void {
    if (confirm(this.i18n.t('map.resetConfirm'))) this.maps.resetAll();
  }
}
