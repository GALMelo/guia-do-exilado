// Block: search string ready to copy.
import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { bridge } from '../background/bridge';
import { DataService } from '../background/data.service';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { type GuideBlock } from './guide-types';
import { GuidesState } from './guides.state';

@Component({
  selector: 'app-guide-code',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './guide-code.component.html',
  styleUrl: './guide-code.component.scss',
})
export class GuideCodeComponent {
  private game = inject(DataService);
  protected readonly state = inject(GuidesState);
  @Input({ required: true }) b!: Extract<GuideBlock, { t: 'code' }>;

  /** Example search in the game language (the search compares with the client text); null = does not exist in Portuguese yet. */
  protected patt(b: { pattern: string; patternPt?: string }): string | null {
    if (this.game.namesMode() !== 'pt' || b.patternPt === undefined) return b.pattern;
    return b.patternPt || null;
  }

  protected async copy(pattern: string): Promise<void> {
    await bridge.clipboard.write(pattern);
    this.state.copiedPattern.set(pattern);
    setTimeout(() => this.state.copiedPattern.set(''), 1600);
  }
}
