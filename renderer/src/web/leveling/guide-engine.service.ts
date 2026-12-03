import { Injectable, computed, inject, signal } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { DataService } from '../background/data.service';
import { LogWatcherService } from '../background/log-watcher.service';
import { CAMPAIGN_ACTS } from './campaign-acts';
import { PersistedStateService } from './persisted-state.service';
import type { FlatStep } from '../background/models';

const MANUAL_GRACE_MS = 2000;
const SYNC_LOOKAHEAD = 8;

/**
 * GuideEngine — guide pages, conditions (league start / optionals),
 * automatic advance by the log areaID and persisted progress.
 */
@Injectable({ providedIn: 'root' })
export class GuideEngine {
  private data = inject(DataService);
  private cfg = inject(ConfigService);
  private log = inject(LogWatcherService);
  private state = inject(PersistedStateService);

  private readonly currentId = signal<string | null>(null);
  private lastManual = 0;
  /** The last step was completed (there is no next step to move to). */
  private readonly ended = signal(false);
  /** Allows going back to a previous act (opened the app or switched characters). */
  private allowBackward = true;
  /** After dying, the next area is just the respawn (town or checkpoint). */
  private respawnPending = 0;
  /** Last area seen: the game regenerates the same area on "Respawn at checkpoint" and on reload. */
  private lastAreaId: string | null = null;

  /** Steps visible under the current settings. */
  readonly steps = computed<FlatStep[]>(() => {
    const g = this.cfg.config().guide;
    return this.data.allSteps().filter((s) => {
      const tags = s.tags ?? [];
      if (tags.includes('optional') && !g.showOptionals) return false;
      if (tags.includes('leaguestart') && !g.leagueStart) return false;
      if (tags.includes('twink') && g.leagueStart) return false;
      return true;
    });
  });

  readonly index = computed(() => {
    const steps = this.steps();
    if (!steps.length) return -1;
    const id = this.currentId();
    if (!id) return 0;
    const i = steps.findIndex((s) => s.id === id);
    if (i >= 0) return i;
    // The current step was hidden by a filter: uses the next visible one in the original order.
    const all = this.data.allSteps();
    const pos = all.findIndex((s) => s.id === id);
    const visible = new Set(steps.map((s) => s.id));
    for (let k = pos + 1; k < all.length; k++) {
      if (visible.has(all[k].id)) return steps.findIndex((s) => s.id === all[k].id);
    }
    return steps.length - 1;
  });

  readonly current = computed<FlatStep | null>(() => this.steps()[this.index()] ?? null);
  readonly currentAct = computed(() => this.current()?.act ?? 1);
  readonly hasPrev = computed(() => this.index() > 0);
  readonly hasNext = computed(() => this.index() < this.steps().length - 1);
  readonly isLast = computed(() => this.index() === this.steps().length - 1);

  readonly acts = computed(() => [...new Set(this.data.allSteps().map((s) => s.act))].sort((a, b) => a - b));

  readonly finished = computed(() => this.ended() && this.isLast());

  stepsOfAct(act: number): FlatStep[] {
    return this.steps().filter((s) => s.act === act);
  }

  init(): void {
    this.currentId.set(this.state.get().guide.stepId);
    this.ended.set(!!this.state.get().guide.finished);
    this.log.area$.subscribe((ev) => this.onArea(ev.areaId, ev.initial));
    this.log.login$.subscribe(() => {
      // Went back to character selection: the next one may be at another point of the campaign.
      this.allowBackward = true;
      this.respawnPending = 0;
      this.lastAreaId = null;
    });
    this.log.death$.subscribe(() => (this.respawnPending = Date.now()));
  }

  next(manual = true): void {
    if (this.hasNext()) this.setIndex(this.index() + 1, manual);
    else if (this.current()) this.setEnded(true);
  }

  private setEnded(ended: boolean): void {
    this.ended.set(ended);
    this.state.update((s) => (s.guide.finished = ended), true);
  }

  prev(): void {
    if (!this.hasPrev()) return;
    this.setIndex(this.index() - 1, true);
  }

  goTo(id: string): void {
    const i = this.steps().findIndex((s) => s.id === id);
    if (i >= 0) this.setIndex(i, true);
  }

  goToAct(act: number): void {
    const first = this.steps().find((s) => s.act === act);
    if (first) this.goTo(first.id);
  }

  reset(): void {
    this.setIndex(0, true);
  }

  private setIndex(i: number, manual: boolean): void {
    const step = this.steps()[i];
    if (!step) return;
    if (manual) this.lastManual = Date.now();
    if (step.id !== this.current()?.id) this.setEnded(false);
    this.currentId.set(step.id);
    this.state.update((s) => (s.guide.stepId = step.id), true);
  }

  /** Called for each area coming from the log (initial = recovered from history when the app opens). */
  private onArea(areaId: string, initial: boolean): void {
    const prevArea = this.lastAreaId;
    this.lastAreaId = areaId;
    // Respawn after death (up to 5 min later): does not count as entering the destination.
    if (!initial && this.respawnPending && Date.now() - this.respawnPending < 5 * 60 * 1000) {
      this.respawnPending = 0;
      return;
    }
    this.respawnPending = 0;
    const backward = this.allowBackward || initial;
    this.allowBackward = false;
    // Same area again (Respawn at checkpoint, reload): the player did not go anywhere.
    if (!initial && prevArea === areaId) return;
    if (!this.cfg.config().guide.autoAdvance) return;
    if (!initial && Date.now() - this.lastManual < MANUAL_GRACE_MS) return;
    const cur = this.current();
    if (!cur) return;

    // Arrived at the destination of the last step, or went past its act (next act not in the guide yet, or the
    // endgame town): the campaign is over. Also when the app opens there.
    const reached = this.data.actOf(areaId);
    if (this.isLast() && (cur.target === areaId || (!!reached && reached > cur.act))) {
      this.setEnded(true);
      return;
    }

    if (!initial && cur.target && cur.target === areaId) {
      this.next(false);
      return;
    }

    // Character in another act (e.g. logged into one already in Act 3): jumps to that act.
    // Backwards only when the app opens or after a login, so progress is not undone
    // when the player takes a waypoint back to a previous act.
    const act = this.data.actOf(areaId);
    if (act && act <= CAMPAIGN_ACTS && act !== cur.act && (act > cur.act || backward)) {
      const steps = this.steps();
      let k = steps.findIndex((s) => s.act === act && s.area === areaId);
      if (k < 0) k = steps.findIndex((s) => s.act === act);
      if (k >= 0) this.setIndex(k, false);
      return;
    }
    // Another character in the same act: if the area is unrelated to the current step, goes to its step.
    if (act && act === cur.act && backward && !this.data.isTown(areaId) && cur.area !== areaId && cur.target !== areaId) {
      const k = this.steps().findIndex((s) => s.act === act && s.area === areaId);
      if (k >= 0) {
        this.setIndex(k, false);
        return;
      }
    }
    if (initial) return;

    // Syncs if the player skipped stages: looks ahead for a step that happens in this area.
    // Towns/hideout are ignored, since the player returns to them all the time.
    if (this.data.isTown(areaId) || cur.area === areaId) return;
    const steps = this.steps();
    const start = this.index();
    for (let k = start + 1; k < Math.min(steps.length, start + 1 + SYNC_LOOKAHEAD); k++) {
      if (steps[k].area === areaId) {
        this.setIndex(k, false);
        return;
      }
    }
  }
}
