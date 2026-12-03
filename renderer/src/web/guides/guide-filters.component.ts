// Library: categories, difficulty and the saved lists.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { GUIDE_CATEGORIES, GUIDE_LEVELS, type GuideLevel } from './guide-types';
import { GuidesState, View } from './guides.state';

@Component({
  selector: 'app-guide-filters',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './guide-filters.component.html',
  styleUrl: './guide-filters.component.scss',
})
export class GuideFiltersComponent {
  protected readonly state = inject(GuidesState);
  protected readonly categories = GUIDE_CATEGORIES;
  protected readonly levels = GUIDE_LEVELS;
  protected readonly hasFilter = computed(() => !!this.state.query().trim() || this.state.cat() !== 'all' || !!this.state.level() || this.state.view() !== 'all');

  protected count(view: View): number {
    const s = this.state.saved();
    return view === 'fav' ? s.fav.length : view === 'later' ? s.later.length : s.recent.length;
  }

  protected clearFilters(): void {
    this.state.query.set('');
    this.state.cat.set('all');
    this.state.level.set(null);
    this.state.view.set('all');
  }

  protected setView(v: View): void {
    this.state.view.set(this.state.view() === v ? 'all' : v);
  }

  protected setLevel(l: GuideLevel): void {
    this.state.level.set(this.state.level() === l ? null : l);
  }
}
