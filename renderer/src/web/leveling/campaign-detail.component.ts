// Current objective: art, area, rewards, notes and the step buttons.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ConfigService } from '../background/config.service';
import { LogWatcherService } from '../background/log-watcher.service';
import { I18n, TPipe } from '../i18n/i18n';
import { GuideTextComponent, RewardLineComponent } from '../ui/guide-text.component';
import { IconComponent } from '../ui/icon.component';
import { SceneComponent } from '../ui/scene.component';
import { CampaignState } from './campaign.state';
import { GuideEngine } from './guide-engine.service';
import { RewardsService } from './rewards.service';

@Component({
  selector: 'app-campaign-detail',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent, GuideTextComponent, RewardLineComponent, SceneComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campaign-detail.component.html',
  styleUrl: './campaign-detail.component.scss',
})
export class CampaignDetailComponent {
  protected guide = inject(GuideEngine);
  protected log = inject(LogWatcherService);
  protected cfg = inject(ConfigService);
  protected i18n = inject(I18n);
  protected rewards = inject(RewardsService);
  private router = inject(Router);
  protected readonly state = inject(CampaignState);

  protected readonly step = this.guide.current;

  /** Act illustration: art/act-<n>.webp (see docs/ARTE_PROMPTS.md). */
  protected artUrl(act?: number): string | null {
    if (!act) return null;
    // The game has 4 acts + 3 interludes (1–7); the endgame town (act 8 in the data) uses the Interlude 3 art.
    const file = `art/act-${Math.min(act, 7)}.webp`;
    return this.state.artMissing().has(file) ? null : file;
  }

  protected artFailed(url: string): void {
    this.state.artMissing.update((s) => new Set(s).add(url));
  }

  protected readonly favCount = computed(() => this.cfg.config().regex.saved.filter((x) => x.fav && x.variants.length).length);

  protected openRegex(): void {
    void this.router.navigateByUrl('/regex?tab=saved');
  }

  protected resetGuide(): void {
    if (!confirm(this.i18n.t('campaign.resetConfirm'))) return;
    this.guide.reset();
    this.state.showCurrentAct();
  }
}
