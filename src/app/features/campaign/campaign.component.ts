import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { bridge } from '../../core/bridge';
import { ConfigService } from '../../core/config.service';
import { CampaignBonus, DataService } from '../../core/data.service';
import { GuideEngine } from './guide-engine.service';
import { I18n, TPipe } from '../../core/i18n/i18n';
import { LevelService } from './level.service';
import { LogWatcherService } from '../../core/log-watcher.service';
import type { FlatStep } from '../../core/models';
import { RewardsService } from './rewards.service';
import { TIMER_ACTS, TimerService, formatSeconds } from './timer.service';
import { GuideTextComponent, RewardLineComponent } from '../../shared/guide-text.component';
import { SceneComponent } from '../../shared/scene.component';
import { CampaignSettingsComponent } from '../../shared/feature-settings.component';
import { IconComponent } from '../../shared/icon.component';

type View = 'progress' | 'rewards' | 'perf' | 'settings';
type Cat = 'resist' | 'spirit' | 'passive' | 'vitals' | 'choice' | 'other';
const CATS: Cat[] = ['passive', 'spirit', 'resist', 'vitals', 'choice', 'other'];
const CAT_ICON: Record<Cat, string> = { resist: 'shield', spirit: 'spark', passive: 'route', vitals: 'heart', choice: 'sliders', other: 'gem' };

/**
 * Campaign: progression (route, current step, area information), permanent rewards
 * and performance (timer, times per act and comparison with the best record) in a single tab.
 */
@Component({
  selector: 'app-campaign',
  imports: [TPipe, IconComponent, GuideTextComponent, RewardLineComponent, SceneComponent, CampaignSettingsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campaign.component.html',
  styleUrl: './campaign.component.scss',
})
export class CampaignComponent {
  protected guide = inject(GuideEngine);
  protected data = inject(DataService);
  protected level = inject(LevelService);
  protected log = inject(LogWatcherService);
  protected cfg = inject(ConfigService);
  protected i18n = inject(I18n);
  protected rewards = inject(RewardsService);
  protected timer = inject(TimerService);
  private router = inject(Router);

  protected readonly views: View[] = ['progress', 'rewards', 'perf', 'settings'];
  protected readonly viewIcon: Record<string, string> = { progress: 'route', rewards: 'gift', perf: 'timer', settings: 'gear' };
  protected readonly view = signal<View>((/[?&]tab=(rewards|perf|settings)/.exec(location.hash)?.[1] as View) ?? 'progress');
  protected readonly legend = signal(false);
  protected readonly toast = signal('');

  /** Act shown in the tabs (follows the current step, but the user can peek at others). */
  protected readonly viewAct = signal(1);
  protected readonly step = this.guide.current;
  protected readonly viewSteps = computed(() => this.guide.stepsOfAct(this.viewAct()));
  protected readonly acts = this.guide.acts;
  protected readonly cats = CATS;
  protected readonly catIcon = CAT_ICON;

  constructor() {
    effect(() => this.viewAct.set(this.guide.currentAct()));
  }

  /** Art pieces that do not exist in public/art (falls back to the SVG scene). */
  protected readonly artMissing = signal<ReadonlySet<string>>(new Set());

  /** Act illustration: art/act-<n>.webp (see docs/ARTE_PROMPTS.md). */
  protected artUrl(act?: number): string | null {
    if (!act) return null;
    // The game has 4 acts + 3 interludes (1–7); the endgame town (act 8 in the data) uses the Interlude 3 art.
    const file = `art/act-${Math.min(act, 7)}.webp`;
    return this.artMissing().has(file) ? null : file;
  }

  protected artFailed(url: string): void {
    this.artMissing.update((s) => new Set(s).add(url));
  }

  protected areaName(id?: string): string {
    return this.data.areaName(id);
  }

  protected localize(text: string): string {
    return this.data.localize(text);
  }

  /** Important rewards of the step (disappears when there is none). */
  protected rewardList(s: FlatStep) {
    return (s.rewards ?? []).map((r) => this.rewards.forReward(r)).filter((r) => r.items.length);
  }

  /** Step icon on the route (legend): boss, optional, town, NPC, travel. */
  protected routeIcon(s: FlatStep): string {
    switch (s.kind) {
      case 'boss':
        return 'sword';
      case 'optional':
        return 'skull';
      case 'town':
        return 'bag';
      case 'travel':
        return 'compass';
      default:
        return this.isTown(s) ? 'bag' : 'chat';
    }
  }

  protected stepState(s: FlatStep): 'done' | 'current' | 'todo' {
    const idx = this.guide.steps().findIndex((x) => x.id === s.id);
    const cur = this.guide.index();
    return idx < cur ? 'done' : idx === cur ? 'current' : 'todo';
  }

  protected inArea(s: FlatStep): boolean {
    return this.log.areaId() === s.area;
  }

  /** Step in town (where there is a vendor). */
  protected isTown(s: FlatStep): boolean {
    return s.kind === 'town' || /town/i.test(s.area ?? '');
  }

  protected readonly favCount = computed(() => this.cfg.config().regex.saved.filter((x) => x.fav && x.variants.length).length);

  /** Progress strip per act (I, II, III, IV, Int. I...): how much of each act is done. */
  protected readonly strip = computed(() => {
    const all = this.guide.steps();
    const cur = this.guide.index();
    return this.guide.acts().map((act) => {
      const steps = all.filter((s) => s.act === act);
      const done = steps.filter((s) => all.indexOf(s) < cur).length;
      return { act, pct: steps.length ? (done / steps.length) * 100 : 0, current: this.guide.currentAct() === act };
    });
  });

  /** Short act name on the strip: I, II, III, IV, Int. I... */
  protected short(act: number): string {
    const rom = ['I', 'II', 'III', 'IV', 'I', 'II', 'III'][act - 1] ?? String(act);
    return act >= 5 ? (this.i18n.lang() === 'en' ? 'Int. ' : 'Int. ') + rom : rom;
  }

  protected stepAct(delta: number): void {
    const list = this.acts();
    const i = list.indexOf(this.viewAct());
    const next = list[i + delta];
    if (next) this.viewAct.set(next);
  }

  protected openRegex(): void {
    void this.router.navigateByUrl('/regex?tab=saved');
  }

  protected resetGuide(): void {
    if (confirm(this.i18n.t('campaign.resetConfirm'))) this.guide.reset();
  }

  /** Position of the current step in the whole campaign (0..n). */
  protected readonly pct = computed(() => {
    const n = this.guide.steps().length;
    return n ? ((this.guide.index() + 1) / n) * 100 : 0;
  });

  /* ---------------- Permanent rewards ---------------- */

  /** Position (in the whole guide) where each bonus is obtained: the first step of its area in the act. */
  private pos(b: { act: number; area: string | null; atEnd?: boolean }): number {
    const all = this.data.allSteps();
    if (b.atEnd) {
      for (let i = all.length - 1; i >= 0; i--) if (all[i].act === b.act) return i;
    }
    const i = all.findIndex((s) => s.act === b.act && (s.area === b.area || s.target === b.area));
    if (i >= 0) return i;
    for (let k = all.length - 1; k >= 0; k--) if (all[k].act === b.act) return k;
    return 0;
  }

  /** All permanent campaign bonuses by type, checked off by guide progress. */
  protected readonly perm = computed(() => {
    const all = this.data.allSteps();
    const cur = this.step();
    const curPos = cur ? all.findIndex((s) => s.id === cur.id) : -1;
    const groups: Record<Cat, { b: CampaignBonus; done: boolean; stepId: string }[]> = { resist: [], spirit: [], passive: [], vitals: [], choice: [], other: [] };
    for (const b of this.data.bonuses()) {
      const p = this.pos(b);
      groups[b.cat].push({ b, done: p < curPos, stepId: all[p]?.id ?? '' });
    }
    const total = CATS.reduce((n, c) => n + groups[c].length, 0);
    const got = CATS.reduce((n, c) => n + groups[c].filter((x) => x.done).length, 0);
    const points = (c: Cat) => ({ got: groups[c].filter((x) => x.done).reduce((n, x) => n + (x.b.value ?? 0), 0), total: groups[c].reduce((n, x) => n + (x.b.value ?? 0), 0) });
    return { groups, total, got, passive: points('passive'), spirit: points('spirit') };
  });

  protected goToStep(id: string): void {
    this.guide.goTo(id);
    this.view.set('progress');
  }

  /* ---------------- Performance ---------------- */

  protected readonly perfActs = computed(() => {
    const all = this.guide.steps();
    const cur = this.guide.index();
    const run = this.timer.run();
    const best = this.best();
    return this.guide.acts().map((act) => {
      const steps = all.filter((s) => s.act === act);
      const done = steps.filter((s) => all.indexOf(s) < cur).length;
      const secs = act <= TIMER_ACTS ? (run?.acts[act - 1] ?? 0) : 0;
      const rec = act <= TIMER_ACTS ? (best?.acts[act - 1] ?? 0) : 0;
      return {
        act,
        total: steps.length,
        done,
        pct: steps.length ? (done / steps.length) * 100 : 0,
        current: this.guide.currentAct() === act,
        secs,
        time: secs > 0 ? formatSeconds(secs) : '—',
        rec,
        recTime: rec > 0 ? formatSeconds(rec) : '—',
        diff: secs > 0 && rec > 0 ? this.signed(secs - rec) : '—',
        diffNeg: secs > 0 && rec > 0 && secs < rec,
        diffPos: secs > 0 && rec > 0 && secs > rec,
      };
    });
  });

  /** Best finished campaign (shortest total time), if any. */
  protected readonly best = computed(() => {
    const done = this.timer.history().filter((r) => r.finished);
    if (!done.length) return null;
    return done.reduce((a, b) => (a.acts.reduce((x, y) => x + y, 0) <= b.acts.reduce((x, y) => x + y, 0) ? a : b));
  });

  protected readonly bestTotal = computed(() => formatSeconds((this.best()?.acts ?? []).reduce((a, b) => a + b, 0)));

  protected readonly overallDiff = computed(() => {
    const best = this.best();
    const run = this.timer.run();
    if (!best || !run) return null;
    const rows = this.perfActs().filter((a) => a.secs > 0 && a.rec > 0);
    if (!rows.length) return null;
    const d = rows.reduce((n, a) => n + (a.secs - a.rec), 0);
    return { text: this.signed(d), neg: d < 0 };
  });

  /** Height (%) of the chart bars: scaled by the longest time shown. */
  protected readonly bars = computed(() => {
    const rows = this.perfActs().filter((a) => a.secs > 0 || a.rec > 0);
    const max = Math.max(1, ...rows.flatMap((a) => [a.secs, a.rec]));
    return rows.map((a) => ({ act: a.act, cur: (a.secs / max) * 100, rec: (a.rec / max) * 100 }));
  });

  private signed(sec: number): string {
    return (sec < 0 ? '−' : '+') + formatSeconds(Math.abs(sec));
  }

  protected resetTimer(): void {
    if (confirm(this.i18n.t('timer.resetConfirm'))) this.timer.reset();
  }

  protected async exportCsv(): Promise<void> {
    const file = await this.timer.exportCsv();
    this.toast.set(this.i18n.t('timer.saved', { file }));
    setTimeout(() => this.toast.set(''), 3500);
  }

  protected openFolder(): void {
    void bridge.files.openExports();
  }
}
