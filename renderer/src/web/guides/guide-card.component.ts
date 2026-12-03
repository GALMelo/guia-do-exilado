// Library: card of one guide.
import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { type Guide } from './guide-types';
import { GuidesState } from './guides.state';

@Component({
  selector: 'app-guide-card',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './guide-card.component.html',
  styleUrls: ['./shared.scss', './guide-card.component.scss'],
})
export class GuideCardComponent {
  protected readonly state = inject(GuidesState);
  @Input({ required: true }) g!: Guide;

  protected open(g: Guide): void {
    this.state.openId.set(g.id);
    const stopped = this.state.progress[g.id] ?? 0;
    this.state.chapter.set(stopped > 0 ? Math.min(stopped, g.chapters.length - 1) : -1);
    this.state.saved.update((s) => ({ ...s, recent: [g.id, ...s.recent.filter((i) => i !== g.id)].slice(0, 20) }));
  }

  /** There is a saved chapter beyond the first one ("Continue" badge). */
  protected started(id: string): boolean {
    return (this.state.progress[id] ?? 0) > 0 && !this.isDone(id);
  }

  protected isDone(id: string): boolean {
    return this.state.saved().done.includes(id);
  }
}
