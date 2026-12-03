// Price table of the open list.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DataService } from '../background/data.service';
import { I18n, TPipe } from '../i18n/i18n';
import { EconomyState, Row, SortKey } from './economy.state';

@Component({
  selector: 'app-economy-table',
  host: { style: 'display: contents' },
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './economy-table.component.html',
  styleUrls: ['./shared.scss', './economy-table.component.scss'],
})
export class EconomyTableComponent {
  private game = inject(DataService);
  private i18n = inject(I18n);
  protected readonly state = inject(EconomyState);

  /** Rows of the current list (category or favorites), already filtered and sorted. */
  protected readonly rows = computed(() => {
    const q = this.state.filter().trim().toLowerCase();
    const all = this.state.data();
    let list: Row[];
    if (q) {
      // With text in the search, looks in all categories (the ones already loaded).
      list = Object.values(all).flat();
    } else if (this.state.view() === 'fav') {
      list = this.state.favs()
        .map((f) => (all[f.k] ?? []).find((r) => r.id === f.id))
        .filter((r): r is Row => !!r);
    } else {
      list = all[this.state.view()] ?? [];
    }
    list = list.filter((r) => !q || r.name.toLowerCase().includes(q) || this.game.gameName(r.name).toLowerCase().includes(q));
    const key = this.state.sortKey();
    const dir = this.state.sortDesc() ? -1 : 1;
    return [...list].sort((a, b) => {
      // By the name on screen (it follows the game language).
      if (key === 'name') return this.state.nm(a.name).localeCompare(this.state.nm(b.name), this.i18n.locale()) * dir;
      const x = (key === 'div' ? a.div : key === 'ex' ? (a.ex ?? 0) : (a.change ?? -Infinity)) as number;
      const y = (key === 'div' ? b.div : key === 'ex' ? (b.ex ?? 0) : (b.change ?? -Infinity)) as number;
      return (x - y) * dir;
    });
  });

  protected readonly searching = computed(() => this.state.filter().trim().length > 0);

  protected sort(k: SortKey): void {
    if (this.state.sortKey() === k) this.state.sortDesc.set(!this.state.sortDesc());
    else {
      this.state.sortKey.set(k);
      this.state.sortDesc.set(k !== 'name');
    }
  }

  protected pick(r: Row): void {
    this.state.selected.set({ kind: r.kind, id: r.id });
  }

  /** Sparkline of the table row. */
  protected spark(r: Row): string {
    if (r.series.length < 2) return '';
    const lo = Math.min(...r.series);
    const hi = Math.max(...r.series);
    const span = hi - lo || 1;
    return r.series.map((v, i) => `${i ? 'L' : 'M'}${((i / (r.series.length - 1)) * 70).toFixed(1)} ${(20 - ((v - lo) / span) * 18 - 1).toFixed(1)}`).join(' ');
  }
}
