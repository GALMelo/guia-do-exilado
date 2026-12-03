// Quick search: the two criteria of the search.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { MapsSearchResultComponent } from './maps-search-result.component';
import { MapsTradeComponent } from './maps-trade.component';
import { MapsState, SearchOpts } from './maps.state';

@Component({
  selector: 'app-maps-search',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent, MapsSearchResultComponent, MapsTradeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './maps-search.component.html',
  styleUrls: ['./shared.scss', './maps-search.component.scss'],
})
export class MapsSearchComponent {
  protected readonly state = inject(MapsState);

  protected range(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i);
  }

  /** What each criterion picks up today (modifier names). */
  protected readonly avoidNames = computed(() => this.state.all().filter((m) => !m.prop && m.skulls >= this.state.sOpt().avoidSkulls).map((m) => m.label));

  protected readonly wantNames = computed(() => this.state.all().filter((m) => m.interest >= this.state.sOpt().minStars).map((m) => m.label));

  protected patchOpt(p: Partial<SearchOpts>): void {
    this.state.sOpt.update((o) => ({ ...o, ...p }));
  }
}
