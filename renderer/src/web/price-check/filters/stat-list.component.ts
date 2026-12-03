// List of modifiers: check, min/max, tier, tags and the quality simulation.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ConfigService } from '../../background/config.service';
import { IconsService } from '../../background/icons.service';
import { TPipe } from '../../i18n/i18n';
import { GameTextService } from '../game-text.service';
import { PriceCheckState } from '../price-check.state';
import { PriceService } from '../trade/price.service';
import type { StatFilter } from './interfaces';
import { NumFieldComponent } from './num-field.component';
import { applyQuality } from './pseudo/item-property';

@Component({
  selector: 'app-stat-list',
  imports: [TPipe, NumFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './stat-list.component.html',
  styleUrl: './stat-list.component.scss',
})
export class StatListComponent {
  protected state = inject(PriceCheckState);
  protected svc = inject(PriceService);
  protected game = inject(GameTextService);
  private cfg = inject(ConfigService);
  private icons = inject(IconsService);

  /** Visible filters (the ones summed into pseudo mods stay under "Hidden"). */
  protected readonly stats = computed(() => {
    const all = this.state.plan()?.stats ?? [];
    return this.state.showHidden() ? all : all.filter((s) => !s.hidden);
  });
  protected readonly hiddenCount = computed(() => (this.state.plan()?.stats ?? []).filter((s) => s.hidden).length);

  protected toggleStat(s: StatFilter): void {
    s.enabled = !s.enabled;
    this.state.touch();
  }

  protected setMin(s: StatFilter, v: string): void {
    s.min = v === '' ? null : Number(v);
    this.state.touch();
  }

  protected setMax(s: StatFilter, v: string): void {
    s.max = v === '' ? null : Number(v);
    this.state.touch();
  }

  protected setAny(s: StatFilter, any: boolean): void {
    s.anyOrigin = any;
    this.state.touch();
  }

  /** Game icon of the modifier type (corruption, fractured, desecrated, crafted, rune); '' = uses the symbol. */
  protected statIcon(s: StatFilter): string {
    const o = s.origin ?? s.tag;
    const name = o === 'corrupted' ? 'Vaal Orb' : o === 'fractured' ? 'Fracturing Orb' : o === 'desecrated' ? 'Preserved Rib' : o === 'crafted' ? 'Essence of Abrasion' : o === 'rune' ? 'Desert Rune' : '';
    return name ? this.icons.get(name) : '';
  }

  protected statGlyph(s: StatFilter): string {
    const o = s.origin ?? s.tag;
    return o === 'pseudo' ? 'Σ' : o === 'implicit' ? '◆' : o === 'enchant' ? '✦' : o === 'property' ? '▣' : o === 'sanctum' ? '✧' : '•';
  }

  /** Splits the modifier text to bold the numbers: "+85% to X" → [+85%][ to X]. */
  protected segs(text: string): { t: string; b: boolean }[] {
    return text
      .split(/([+-]?\d+(?:[.,]\d+)?%?)/)
      .filter((t) => t !== '')
      .map((t) => ({ t, b: /^[+-]?\d/.test(t) }));
  }

  /** The 3 anoint oils in the right order, with icon and the summed cost in Divine (if poe.ninja has answered). */
  protected oilsOf(s: StatFilter): { oils: { name: string; icon: string }[]; div: number | null } | null {
    const a = this.state.anoints();
    if (!a || s.tag !== 'enchant') return null;
    const ids = a.map[s.text.toLowerCase().trim()];
    if (!ids?.length) return null;
    const pt = this.cfg.config().ui?.gameNames === 'pt';
    const prices = this.svc.oilValues();
    let sum: number | null = 0;
    const oils = ids.map((i) => {
      const o = a.oils[i];
      const v = prices[o?.id ?? ''];
      sum = sum !== null && v !== undefined ? sum + v : null;
      return { name: o ? (pt ? o.pt : o.en) : '', icon: o?.icon ?? '' };
    });
    return { oils, div: sum };
  }

  /* ---------- Quality simulation ---------- */
  /** Is there defense or physical damage per second to recompute? */
  protected readonly canQuality = computed(() => !!this.state.plan()?.stats.some((s) => s.kind === 'prop' && ['ar', 'ev', 'es', 'pdps'].includes(s.propKey ?? '')));

  protected setSimQuality(v: number | null): void {
    const p = this.state.plan();
    const it = this.state.item();
    if (!p || !it) return;
    this.state.plan.set(applyQuality(p, it, v === null ? null : Math.min(30, Math.max(0, v)), this.state.rangePct()));
    this.state.dirty.set(true);
  }

  protected resetQuality(): void {
    this.setSimQuality(null);
  }
}
