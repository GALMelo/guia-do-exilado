// Performance: totals, timer buttons and times per act.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { bridge } from '../background/bridge';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { CampaignPerfChartComponent } from './campaign-perf-chart.component';
import { CampaignState } from './campaign.state';
import { GuideEngine } from './guide-engine.service';
import { TimerService, formatSeconds } from './timer.service';

@Component({
  selector: 'app-campaign-perf',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent, CampaignPerfChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campaign-perf.component.html',
  styleUrls: ['./campaign-shared.scss', './campaign-perf.component.scss'],
})
export class CampaignPerfComponent {
  protected guide = inject(GuideEngine);
  protected i18n = inject(I18n);
  protected timer = inject(TimerService);
  protected readonly state = inject(CampaignState);

  /** Position of the current step in the whole campaign (0..n). */
  protected readonly pct = computed(() => {
    const n = this.guide.steps().length;
    return n ? ((this.guide.index() + 1) / n) * 100 : 0;
  });

  protected goToAct(act: number): void {
    this.guide.goToAct(act);
    this.state.showCurrentAct();
    this.state.view.set('progress');
  }

  protected readonly bestTotal = computed(() => formatSeconds((this.state.best()?.acts ?? []).reduce((a, b) => a + b, 0)));

  protected readonly overallDiff = computed(() => {
    const best = this.state.best();
    const run = this.timer.run();
    if (!best || !run) return null;
    const rows = this.state.perfActs().filter((a) => a.secs > 0 && a.rec > 0);
    if (!rows.length) return null;
    const d = rows.reduce((n, a) => n + (a.secs - a.rec), 0);
    return { text: this.state.signed(d), neg: d < 0 };
  });

  protected resetTimer(): void {
    if (confirm(this.i18n.t('timer.resetConfirm'))) this.timer.reset();
  }

  protected async exportCsv(): Promise<void> {
    const file = await this.timer.exportCsv().catch(() => null);
    if (file === null) return; // the warning below the buttons explains it
    this.state.toast.set(this.i18n.t('timer.saved', { file }));
    setTimeout(() => this.state.toast.set(''), 3500);
  }

  protected openFolder(): void {
    void bridge.files.openExports();
  }
}
