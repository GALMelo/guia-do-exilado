// Quick search: the result and the copy button.
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { MapInfoService } from './map-info.service';
import { SEARCH_LIMIT } from './map-regex';
import { MapsState } from './maps.state';
import { WaystoneTradeService } from './waystone-trade.service';

@Component({
  selector: 'app-maps-search-result',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './maps-search-result.component.html',
  styleUrls: ['./shared.scss', './maps-search-result.component.scss'],
})
export class MapsSearchResultComponent {
  protected maps = inject(MapInfoService);
  private i18n = inject(I18n);
  protected readonly state = inject(MapsState);

  protected readonly limit = SEARCH_LIMIT;

  protected modLabels(ids: string[]): string[] {
    return ids.map((id) => this.maps.label(id));
  }

  protected async copySearch(): Promise<void> {
    const s = this.state.search();
    if (!s.text) return;
    await bridge.clipboard.write(s.text);
    this.state.flash(this.i18n.t('regex.copied'));
  }

  /* ---------------- Search on Trade ---------------- */

  private trade = inject(WaystoneTradeService);
  protected readonly tradeBusy = signal(false);
  /** Guide modifiers the last trade search left out. */
  protected readonly tradeSkipped = signal<string[]>([]);

  protected async openTrade(): Promise<void> {
    this.tradeBusy.set(true);
    try {
      const r = await this.trade.open(this.state.sOpt());
      if ('error' in r) {
        this.state.flash(this.i18n.t('mp.t.error', { msg: r.error }));
        return;
      }
      this.tradeSkipped.set(r.skipped);
      this.state.flash(this.i18n.t('mp.t.opened', { league: r.league }));
    } finally {
      this.tradeBusy.set(false);
    }
  }
}
