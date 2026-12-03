// Progress strip per act and the timer.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { CampaignState } from './campaign.state';
import { GuideEngine } from './guide-engine.service';
import { TimerService } from './timer.service';

@Component({
  selector: 'app-campaign-strip',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campaign-strip.component.html',
  styleUrl: './campaign-strip.component.scss',
})
export class CampaignStripComponent {
  protected guide = inject(GuideEngine);
  protected i18n = inject(I18n);
  protected timer = inject(TimerService);
  protected readonly state = inject(CampaignState);

  /** Progress strip per act (I, II, III, IV, Int. I...): how much of each act is done. */
  protected readonly strip = computed(() => {
    const all = this.guide.steps();
    const behind = this.state.stepsDone();
    return this.guide.acts().map((act) => {
      const steps = all.filter((s) => s.act === act);
      const done = steps.filter((s) => all.indexOf(s) < behind).length;
      return { act, pct: steps.length ? (done / steps.length) * 100 : 0, current: this.guide.currentAct() === act };
    });
  });

  /** Short act name on the strip: I, II, III, IV, Int. I... */
  protected short(act: number): string {
    const rom = ['I', 'II', 'III', 'IV', 'I', 'II', 'III'][act - 1] ?? String(act);
    return act >= 5 ? (this.i18n.lang() === 'en' ? 'Int. ' : 'Int. ') + rom : rom;
  }
}
