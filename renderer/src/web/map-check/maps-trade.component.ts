// Quick search: trade filters (only for "Search on Trade"; the modifiers come from the criteria above).
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DataService } from '../background/data.service';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent, SelectOption } from '../ui/select.component';
import { PriceCurrency, TIER_MAX, TIER_MIN, WaystoneRarity } from './waystone-trade';
import { WaystoneTradeService } from './waystone-trade.service';

@Component({
  selector: 'app-maps-trade',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './maps-trade.component.html',
  styleUrls: ['./shared.scss', './maps-search.component.scss', './maps-trade.component.scss'],
})
export class MapsTradeComponent {
  protected readonly data = inject(DataService);
  protected readonly trade = inject(WaystoneTradeService);

  protected readonly rarities: WaystoneRarity[] = ['any', 'normal', 'magic', 'rare'];
  protected readonly currencies: { id: PriceCurrency; en: string }[] = [
    { id: 'exalted', en: 'Exalted Orb' },
    { id: 'divine', en: 'Divine Orb' },
  ];

  /** Site leagues; the current one stays listed even before the list loads (or offline). */
  protected readonly leagueOptions = computed<SelectOption[]>(() => {
    const cur = this.trade.league();
    const opts = this.trade.leagues().map((l) => ({ value: l.id, label: l.text }));
    return opts.some((o) => o.value === cur) ? opts : [{ value: cur, label: cur }, ...opts];
  });

  constructor() {
    // Leagues and site ids only when the quick search opens (the main process caches them).
    void this.trade.load();
  }

  /** Number fields: tier between 1 and 16 (min <= max); price >= 0. Empty goes back to the default. */
  protected num(key: 'tierMin' | 'tierMax' | 'priceMin' | 'priceMax', ev: Event, fallback: number): void {
    const el = ev.target as HTMLInputElement;
    let v = el.value === '' ? fallback : Number(el.value);
    if (!Number.isFinite(v)) v = fallback;
    const f = this.trade.filters();
    if (key === 'tierMin' || key === 'tierMax') {
      v = Math.min(TIER_MAX, Math.max(TIER_MIN, Math.round(v)));
      if (key === 'tierMin' && v > f.tierMax) this.trade.patchFilters({ tierMax: v });
      if (key === 'tierMax' && v < f.tierMin) this.trade.patchFilters({ tierMin: v });
    } else v = Math.max(0, v);
    this.trade.patchFilters({ [key]: v });
    el.value = key.startsWith('price') && !v ? '' : String(v);
  }
}
