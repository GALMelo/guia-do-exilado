// History of what was applied; a click goes back.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { I18n, TPipe } from '../i18n/i18n';
import { CraftState } from './craft.state';

@Component({
  selector: 'app-craft-history',
  host: { style: 'display: contents' },
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './craft-history.component.html',
  styleUrls: ['./shared.scss', './craft-history.component.scss'],
})
export class CraftHistoryComponent {
  protected readonly i18n = inject(I18n);
  protected readonly state = inject(CraftState);

  protected stepLabel(label: string): string {
    const m = /^(.*?)( ×\d+)?$/.exec(label);
    const base = m?.[1] ?? label;
    const named = base === 'unsocket' || base === 'reveal' ? this.i18n.t('craft.step.' + base) : this.state.shown(base);
    return named + (m?.[2] ?? '');
  }

  /** Returns the item to the state before step `i` (0 = the oldest). */
  protected undoTo(i: number): void {
    this.state.undoTo(i);
  }

  protected readonly historyRev = computed(() =>
    this.state.history()
      .map((s, i) => ({ i, label: s.label }))
      .reverse(),
  );
}
