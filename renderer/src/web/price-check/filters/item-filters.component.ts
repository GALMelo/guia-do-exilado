// Filters of the item itself: category, rarity, number fields, corrupted and similar.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { IconsService } from '../../background/icons.service';
import { TPipe } from '../../i18n/i18n';
import { GamePipe } from '../game-text.service';
import { PriceCheckState } from '../price-check.state';
import { PriceService } from '../trade/price.service';
import type { ItemFilterState, NumFilter } from './interfaces';
import { NumFieldComponent } from './num-field.component';

/** Editable numeric filters (min/max) of the chip strip. */
type NumKey = 'ilvl' | 'quality' | 'gemLevel' | 'tier' | 'sockets' | 'gemSockets' | 'reqLevel';

interface NumChip {
  key: NumKey;
  label: string;
  /** Shows the maximum field. */
  max: boolean;
  /** Only the maximum counts (required level). */
  maxOnly?: boolean;
}

@Component({
  selector: 'app-item-filters',
  imports: [TPipe, GamePipe, NumFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './item-filters.component.html',
  styleUrl: './item-filters.component.scss',
})
export class ItemFiltersComponent {
  protected state = inject(PriceCheckState);
  private svc = inject(PriceService);
  private icons = inject(IconsService);

  protected readonly enabledCount = computed(() => (this.state.plan()?.stats ?? []).filter((s) => s.enabled).length);

  /** Numeric chips the item allows (item level, quality, sockets, required level...). */
  protected readonly numChips = computed<NumChip[]>(() => {
    const p = this.state.plan();
    if (!p || p.mode !== 'search') return [];
    const f = p.filters;
    const out: NumChip[] = [];
    if (f.ilvl.min !== null && !p.unique && !p.gem && !p.isWaystone) out.push({ key: 'ilvl', label: 'price.ilvl', max: false });
    if (p.isWaystone && f.tier.min) out.push({ key: 'tier', label: 'price.tier', max: true });
    if (p.gem) out.push({ key: 'gemLevel', label: 'price.gemLevel', max: true });
    if (p.gem && f.gemSockets.min) out.push({ key: 'gemSockets', label: 'price.gemSockets', max: false });
    if (f.quality.min) out.push({ key: 'quality', label: 'price.quality', max: false });
    if (!p.gem && f.sockets.min) out.push({ key: 'sockets', label: 'price.sockets', max: false });
    if (f.reqLevel.max && !p.gem && !p.unique && !p.isWaystone) out.push({ key: 'reqLevel', label: 'price.reqLevel', max: false, maxOnly: true });
    return out;
  });

  /** Rarity, mirrored and sanctified only apply to equipment (not to uniques, gems or waystones). */
  protected readonly showFlags = computed(() => {
    const p = this.state.plan();
    return !!p && p.mode === 'search' && !p.unique && !p.gem && !p.isWaystone;
  });

  /** Game icon (local file) by English name; '' while the map loads or if it does not exist. */
  protected icon(name: string): string {
    return this.icons.get(name);
  }

  /** "Corrupted" chip: cycles any → yes → no. */
  protected cycleCorrupted(): void {
    const order: ItemFilterState['corrupted'][] = ['any', 'yes', 'no'];
    const cur = this.state.plan()?.filters.corrupted ?? 'any';
    this.state.setFilter('corrupted', order[(order.indexOf(cur) + 1) % 3]);
  }

  /** Mirrored/sanctified: cycles any → yes → no (like corrupted). */
  protected cycleFlag(key: 'mirrored' | 'sanctified' | 'foil'): void {
    const order: ('any' | 'yes' | 'no')[] = key === 'foil' ? ['any', 'yes'] : ['any', 'yes', 'no'];
    const cur = this.state.plan()?.filters[key] ?? 'any';
    this.state.setFilter(key, order[(order.indexOf(cur) + 1) % order.length]);
  }

  /** Updates a numeric filter; touching the value turns the filter on. */
  protected setNum(key: NumKey, patch: Partial<NumFilter>): void {
    this.state.setFilter(key, { ...patch, enabled: true } as Partial<ItemFilterState[NumKey]>);
  }

  protected toggleNum(key: NumKey): void {
    const cur = this.state.plan()?.filters[key];
    if (cur) this.state.setFilter(key, { enabled: !cur.enabled } as Partial<ItemFilterState[NumKey]>);
  }

  /** Rarity: off → exact item one → any non-unique → off. */
  protected cycleRarity(): void {
    const f = this.state.plan()?.filters.rarity;
    if (!f) return;
    const r = this.state.item()?.rarity;
    const exact = r === 'Normal' ? 'normal' : r === 'Magic' ? 'magic' : 'rare';
    if (!f.enabled) this.state.setFilter('rarity', { enabled: true, value: exact });
    else if (f.value === exact) this.state.setFilter('rarity', { enabled: true, value: 'nonunique' });
    else this.state.setFilter('rarity', { enabled: false, value: exact });
  }

  /** Switches between the "pseudo" preset (default) and "Item base" and redoes the search. */
  protected async togglePreset(): Promise<void> {
    const p = this.state.plan();
    if (!p || !this.state.item() || this.svc.busy()) return;
    this.state.rebuild(p.preset === 'base' ? 'pseudo' : 'base');
    await this.state.search();
  }

  /** Unidentified unique: the player says which one it is. */
  protected pickUnique(name: string): void {
    const p = this.state.plan();
    if (!p) return;
    this.state.plan.set({ ...p, unique: { name, type: p.baseType ?? '' }, title: name, subtitle: p.baseType ?? '', candidates: [], reason: undefined, canToggleBase: false, fixedLabel: p.baseType ?? '', filters: { ...p.filters, byBase: false, mirrored: 'any', sanctified: 'any' } });
    void this.state.search();
  }
}
