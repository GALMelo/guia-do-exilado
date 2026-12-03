// Shared state of the item window: the copied item and the waystone reading.
import { Injectable, computed, inject, signal } from '@angular/core';
import { parseItem } from '../../parser/item-parser';
import type { MapModHit } from '../../parser/map-parser';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { I18n } from '../i18n/i18n';
import { MapInfoService } from '../map-check/map-info.service';
import { ItemLangService } from './item-lang.service';

@Injectable()
export class ItemInfoState {
  private i18n = inject(I18n);
  private lang = inject(ItemLangService);
  private maps = inject(MapInfoService);
  private cfg = inject(ConfigService);

  readonly raw = signal('');
  /** The Portuguese dictionaries could not load (trade site down): the item cannot be read now. */
  readonly langError = signal('');
  readonly item = computed(() => parseItem(this.lang.translate(this.raw())));
  unsub: (() => void) | null = null;
  ro: ResizeObserver | null = null;

  /** Copied waystone → map-info panel in place of item info. */
  readonly mapInfo = computed(() => {
    const it = this.item();
    if (!it || !this.cfg.config().mapInfo.enabled || !this.maps.isMap(it)) return null;
    return this.maps.parse(it);
  });

  /** Full list (opened by "See others"); starts collapsed on each new waystone. */
  readonly expanded = signal(false);

  /**
   * Waystone summary: the modifiers that matter (rating 3–4; or 2 if there is none)
   * stay in view, the rest goes to "See others".
   */
  readonly verdict = computed(() => {
    const mp = this.mapInfo();
    const empty = [] as MapModHit[];
    if (!mp) return { key: empty, wanted: empty, rest: empty, interest: 0, dangerText: '' };
    // Points of attention: ratings 3–4 (or 2, if there is nothing worse).
    const cut = mp.mods.some((m) => m.rank >= 3) ? 3 : 2;
    const key = mp.mods.filter((m) => m.rank >= cut);
    const wanted = mp.mods.filter((m) => (m.interest ?? 0) > 0 && m.rank < cut).sort((x, y) => (y.interest ?? 0) - (x.interest ?? 0));
    // Neutral modifiers (rank 0) never show up in the full list.
    const rest = mp.mods.filter((m) => m.rank < cut && !(m.interest ?? 0) && m.rank !== 0);
    // Map interest: the highest star among the mods; properties that reach the minimum count as desirable.
    let interest = Math.max(0, ...mp.mods.map((m) => m.interest ?? 0));
    if (!interest && mp.summary.some((s) => s.ok)) interest = 1;
    const n = key.length;
    const one = n === 1 ? '1' : 'N';
    const dangerText =
      mp.danger >= 4
        ? this.i18n.t('map.verdict.avoid' + one, { n })
        : mp.danger === 3
          ? this.i18n.t('map.verdict.danger' + one, { n })
          : mp.danger === 2
            ? this.i18n.t('map.verdict.warn' + one, { n })
            : this.i18n.t('map.verdict.ok');
    return { key, wanted, rest, interest, dangerText };
  });

  /**
   * Waystone category by the worst skull among the modifiers (your danger ratings):
   * 0 = Good, 1 = Low risk, 2 = Medium risk, 3 = High risk.
   */
  readonly status = computed(() => {
    const mp = this.mapInfo();
    if (!mp) return { kind: 'good', title: '' };
    const kind = mp.danger >= 4 ? 'high' : mp.danger === 3 ? 'mid' : mp.danger === 2 ? 'low' : 'good';
    return { kind, title: this.i18n.t('map.st.' + kind + 't') };
  });

  interactive(on: boolean): void {
    bridge.item.interactive(on);
  }
}
