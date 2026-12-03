// Shared state of the Campaign tab: the open view, the act being looked at and the timer actions.
import { Injectable, computed, inject, signal } from '@angular/core';
import { DataService } from '../background/data.service';
import type { FlatStep } from '../background/models';
import { GuideEngine } from './guide-engine.service';
import { RewardsService } from './rewards.service';
import { TIMER_ACTS, TimerService, formatSeconds } from './timer.service';

export type View = 'progress' | 'rewards' | 'perf' | 'settings';

@Injectable()
export class CampaignState {
  private guide = inject(GuideEngine);
  private data = inject(DataService);
  private rewards = inject(RewardsService);
  private timer = inject(TimerService);

  readonly view = signal<View>((/[?&]tab=(rewards|perf|settings)/.exec(location.hash)?.[1] as View) ?? 'progress');
  readonly legend = signal(false);
  readonly toast = signal('');

  /** Act shown in the tabs (follows the current step, but the user can peek at others). */
  readonly viewAct = signal(1);

  /** Art pieces that do not exist in renderer/public/art (falls back to the SVG scene). */
  readonly artMissing = signal<ReadonlySet<string>>(new Set());

  areaName(id?: string): string {
    return this.data.areaName(id);
  }

  /** Important rewards of the step (disappears when there is none). */
  rewardList(s: FlatStep) {
    return this.rewards.forStep(s);
  }

  /** How many steps are behind: the current one only counts once the campaign is finished. */
  readonly stepsDone = computed(() => this.guide.index() + (this.guide.finished() ? 1 : 0));

  /** Step in town (where there is a vendor). */
  isTown(s: FlatStep): boolean {
    return s.kind === 'town' || /town/i.test(s.area ?? '');
  }

  /** After jumping to a step: the list may be showing another act, and its effect only reacts when the current act changes. */
  showCurrentAct(): void {
    this.viewAct.set(this.guide.currentAct());
  }

  readonly perfActs = computed(() => {
    const all = this.guide.steps();
    const behind = this.stepsDone();
    const run = this.timer.run();
    const best = this.best();
    return this.guide.acts().map((act) => {
      const steps = all.filter((s) => s.act === act);
      const done = steps.filter((s) => all.indexOf(s) < behind).length;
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

  /** Best finished campaign (shortest total time), if any. Only runs made with the same last act are comparable. */
  readonly best = computed(() => {
    const last = this.timer.lastAct();
    const done = this.timer.history().filter((r) => r.finished && (r.lastAct ?? last) === last);
    if (!done.length) return null;
    return done.reduce((a, b) => (a.acts.reduce((x, y) => x + y, 0) <= b.acts.reduce((x, y) => x + y, 0) ? a : b));
  });

  /** Height (%) of the chart bars: scaled by the longest time shown. */
  readonly bars = computed(() => {
    const rows = this.perfActs().filter((a) => a.secs > 0 || a.rec > 0);
    const max = Math.max(1, ...rows.flatMap((a) => [a.secs, a.rec]));
    return rows.map((a) => ({ act: a.act, cur: (a.secs / max) * 100, rec: (a.rec / max) * 100 }));
  });

  signed(sec: number): string {
    return (sec < 0 ? '−' : '+') + formatSeconds(Math.abs(sec));
  }
}
