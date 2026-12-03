// Criteria column: desired modifiers (stars).
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent } from '../ui/select.component';
import { MapInfoService } from './map-info.service';
import { MapsState } from './maps.state';

@Component({
  selector: 'app-maps-want-list',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './maps-want-list.component.html',
  styleUrls: ['./shared.scss', './maps-want-list.component.scss'],
})
export class MapsWantListComponent {
  protected maps = inject(MapInfoService);
  protected cfg = inject(ConfigService);
  private i18n = inject(I18n);
  protected readonly state = inject(MapsState);

  protected readonly wantList = computed(() =>
    this.state.all()
      .filter((m) => m.interest > 0)
      .sort((a, b) => b.interest - a.interest || a.label.localeCompare(b.label, this.i18n.locale())),
  );
}
