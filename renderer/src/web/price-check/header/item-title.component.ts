// Name of the checked item, colored by rarity.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TPipe } from '../../i18n/i18n';
import { GamePipe } from '../game-text.service';
import { PriceCheckState } from '../price-check.state';
import { PriceService } from '../trade/price.service';

@Component({
  selector: 'app-item-title',
  imports: [TPipe, GamePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './item-title.component.html',
  styleUrl: './item-title.component.scss',
})
export class ItemTitleComponent {
  protected state = inject(PriceCheckState);
  private svc = inject(PriceService);

  protected readonly rarityClass = computed(() => 'r-' + (this.state.plan()?.rarity || 'normal').toLowerCase());

  /** Small item icon in the title: comes from the first listing already loaded (no extra request). Only when the search is for the same base. */
  protected readonly headIcon = computed(() => {
    const p = this.state.plan();
    if (!p || p.mode !== 'search') return '';
    if (!(p.unique || p.filters.byBase || !p.canToggleBase)) return '';
    return this.svc.listings().find((r) => r.tip?.icon)?.tip?.icon ?? '';
  });

  /** Title on a single line: rares and magics show only the base (the random name does not help the price); uniques and the rest keep the name. */
  protected headTitle(): string {
    const p = this.state.plan();
    if (!p) return '';
    return p.mode === 'search' && !p.unique && (p.rarity === 'Rare' || p.rarity === 'Magic') && p.subtitle ? p.subtitle : p.title;
  }
}
