// Action bar: exact or broad search, number of listings, trade site and search buttons.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ConfigService } from '../../background/config.service';
import { TPipe } from '../../i18n/i18n';
import { applyRange } from '../filters/adjust-filters';
import { applyQuality } from '../filters/pseudo/item-property';
import { PriceCheckState } from '../price-check.state';
import { PriceService } from '../trade/price.service';

@Component({
  selector: 'app-action-bar',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './action-bar.component.html',
  styleUrl: './action-bar.component.scss',
})
export class ActionBarComponent {
  protected state = inject(PriceCheckState);
  protected svc = inject(PriceService);
  private cfg = inject(ConfigService);

  /** Switches between exact and broad match (-10%) and redoes the minimums of all mods. */
  protected setExact(exact: boolean): void {
    if (exact === this.state.isExact()) return;
    this.cfg.patch('price', { exact });
    const p = this.state.plan();
    if (!p) return;
    const it = this.state.item();
    const q = p.simQuality;
    let next = applyRange(p, this.state.rangePct());
    if (it && q !== null) next = applyQuality(next, it, q, this.state.rangePct());
    this.state.plan.set(next);
    void this.state.search();
  }
}
