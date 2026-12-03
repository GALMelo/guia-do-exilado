// Economy tab: tabs and the footer; the parts do the rest. Shared state lives in economy.state.ts.
import { ChangeDetectionStrategy, Component, OnInit, computed, effect, inject } from '@angular/core';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent } from '../ui/select.component';
import { EconomyCategoriesComponent } from './economy-categories.component';
import { EconomyConverterComponent } from './economy-converter.component';
import { EconomyDetailComponent } from './economy-detail.component';
import { EconomyQuotesComponent } from './economy-quotes.component';
import { EconomySearchComponent } from './economy-search.component';
import { EconomyTableComponent } from './economy-table.component';
import { EconomyState, FAV_KEY } from './economy.state';

/**
 * Economy: poe.ninja prices by category, with favorites, 7 day charts, details panel and converter.
 * Only queries poe.ninja (the main process keeps the prices in memory and renews them); nothing is read from the game screen.
 */
@Component({
  selector: 'app-economy',
  imports: [TPipe, IconComponent, SelectComponent, EconomyQuotesComponent, EconomySearchComponent, EconomyCategoriesComponent, EconomyTableComponent, EconomyDetailComponent, EconomyConverterComponent],
  providers: [EconomyState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './economy.component.html',
  styleUrls: ['./shared.scss', './economy.component.scss'],
})
export class EconomyComponent implements OnInit {
  private i18n = inject(I18n);
  protected readonly state = inject(EconomyState);

  /** The oldest download among the categories listed on screen (a search lists all the loaded ones). */
  private readonly updated = computed<Date | null>(() => {
    const times = this.state.times();
    const view = this.state.view() === 'fav' ? this.state.favs().map((f) => f.k) : [this.state.view()];
    const shown = this.state.filter().trim() ? Object.keys(times) : view.length ? view : ['Currency'];
    const at = shown.map((k) => times[k]).filter((t): t is number => t !== undefined);
    return at.length ? new Date(Math.min(...at)) : null;
  });

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(FAV_KEY, JSON.stringify(this.state.favs()));
      } catch {
        /* no space left */
      }
    });
  }

  protected readonly convOptions = computed(() => this.state.currencyRows());

  ngOnInit(): void {
    void this.state.start();
  }

  protected time(): string {
    const d = this.updated();
    return d ? d.toLocaleTimeString(this.i18n.locale(), { hour: '2-digit', minute: '2-digit' }) : '';
  }
}
