// Campaign tab: tabs, character level and the open view. Shared state lives in campaign.state.ts.
import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { LogWatcherService } from '../background/log-watcher.service';
import { TPipe } from '../i18n/i18n';
import { CampaignSettingsComponent } from './campaign-settings.component';
import { IconComponent } from '../ui/icon.component';
import { CampaignDetailComponent } from './campaign-detail.component';
import { CampaignPerfComponent } from './campaign-perf.component';
import { CampaignRewardsComponent } from './campaign-rewards.component';
import { CampaignRouteComponent } from './campaign-route.component';
import { CampaignStripComponent } from './campaign-strip.component';
import { CampaignState, View } from './campaign.state';
import { GuideEngine } from './guide-engine.service';
import { LevelService } from './level.service';

/**
 * Campaign: progression (route, current step, area information), permanent rewards
 * and performance (timer, times per act and comparison with the best record) in a single tab.
 */
@Component({
  selector: 'app-campaign',
  imports: [TPipe, IconComponent, CampaignSettingsComponent, CampaignRewardsComponent, CampaignRouteComponent, CampaignDetailComponent, CampaignStripComponent, CampaignPerfComponent],
  providers: [CampaignState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campaign.component.html',
  styleUrls: ['./campaign-shared.scss', './campaign.component.scss'],
})
export class CampaignComponent {
  protected guide = inject(GuideEngine);
  protected level = inject(LevelService);
  protected log = inject(LogWatcherService);
  protected readonly state = inject(CampaignState);

  protected readonly views: View[] = ['progress', 'rewards', 'perf', 'settings'];
  protected readonly viewIcon: Record<string, string> = { progress: 'route', rewards: 'gift', perf: 'timer', settings: 'gear' };

  constructor() {
    effect(() => this.state.viewAct.set(this.guide.currentAct()));
  }

  protected goToStep(id: string): void {
    this.guide.goTo(id);
    this.state.showCurrentAct();
    this.state.view.set('progress');
  }
}
