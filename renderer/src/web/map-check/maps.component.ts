// Maps screen: tabs and build/farm pickers; each tab is its own part. Shared state lives in maps.state.ts.
import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent } from '../ui/select.component';
import { AtlasComponent } from './atlas.component';
import { MapInfoService } from './map-info.service';
import { MapsCriteriaComponent } from './maps-criteria.component';
import { MapsProfilesComponent } from './maps-profiles.component';
import { MapsSearchComponent } from './maps-search.component';
import { MapsSettingsComponent } from './maps-settings.component';
import { MapsState, View, SEARCH_KEY } from './maps.state';

/**
 * Maps, around three player questions:
 *  - Can I run this map with my build?         → My criteria (skulls) and the waystone overlay;
 *  - Is it worth it for my farm?               → My criteria (stars) and the farm strategies;
 *  - How do I find several good maps in stash? → Quick search (two independent criteria).
 */
@Component({
  selector: 'app-maps',
  host: { '(document:pointerdown)': 'closePicker($event)', '(document:keydown.escape)': 'state.adding.set(null)' },
  imports: [TPipe, IconComponent, AtlasComponent, SelectComponent, MapsCriteriaComponent, MapsSearchComponent, MapsProfilesComponent, MapsSettingsComponent],
  providers: [MapsState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './maps.component.html',
  styleUrl: './maps.component.scss',
})
export class MapsComponent {
  protected maps = inject(MapInfoService);
  protected cfg = inject(ConfigService);
  protected readonly state = inject(MapsState);

  protected readonly views: { id: View; icon: string }[] = [
    { id: 'criteria', icon: 'sliders' },
    { id: 'search', icon: 'search' },
    { id: 'profiles', icon: 'shield' },
    { id: 'atlas', icon: 'compass' },
    { id: 'settings', icon: 'gear' },
  ];

  /** Clicking outside the "Add" list (or losing focus) closes the selector. */
  protected closePicker(ev: Event): void {
    if (!this.state.adding()) return;
    const t = ev.target as HTMLElement | null;
    if (t?.closest('.picker, .add')) return;
    this.state.adding.set(null);
  }

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(SEARCH_KEY, JSON.stringify(this.state.sOpt()));
      } catch {
        /* no space left */
      }
    });
  }
}
