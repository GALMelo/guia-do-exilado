import { Injectable, computed, inject, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { DataService } from '../background/data.service';
import { I18n } from '../i18n/i18n';
import { LogWatcherService } from '../background/log-watcher.service';
import { PersistedStateService } from './persisted-state.service';
import type { TimerRun } from '../background/models';

import { CAMPAIGN_ACTS, ENDGAME_ACT } from './campaign-acts';

/** One time slot per story act (1 to 6). */
export const TIMER_ACTS = CAMPAIGN_ACTS;
/** Runs saved before 03/12/2026 had 7 slots: acts 1–4 and the three interludes (removed from the game). */
const LEGACY_SLOTS = 7;
const LEGACY_LAST_ACT = 4;
const CSV_FILE = 'campanhas-poe2.csv';

/**
 * Converts a run saved with the interludes: only acts 1–4 are kept (the campaign now ends there until acts 5 and 6
 * have a guide). A run that was already past act 4 is done.
 */
function migrateRun(r: TimerRun, currentAct = 1): { run: TimerRun; currentAct: number } {
  if (r.lastAct || r.acts.length !== LEGACY_SLOTS) return { run: r, currentAct };
  const acts = [...r.acts.slice(0, LEGACY_LAST_ACT), ...Array(TIMER_ACTS - LEGACY_LAST_ACT).fill(0)];
  const pastLast = currentAct > LEGACY_LAST_ACT;
  return { run: { ...r, acts, lastAct: LEGACY_LAST_ACT, finished: r.finished || pastLast }, currentAct: Math.min(currentAct, LEGACY_LAST_ACT) };
}

export function formatSeconds(total: number): string {
  const s = Math.max(0, Math.floor(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export type TimerReason = '' | 'manual' | 'focus' | 'afk' | 'hideout' | 'login';

/**
 * TimerService — campaign Total/Act timer.
 * Pauses on: manual pause, game focus loss, inactivity (AFK) and hideout (optional).
 */
@Injectable({ providedIn: 'root' })
export class TimerService {
  private cfg = inject(ConfigService);
  private log = inject(LogWatcherService);
  private data = inject(DataService);
  private state = inject(PersistedStateService);
  private i18n = inject(I18n);

  readonly run = signal<TimerRun | null>(null);
  readonly currentAct = signal(1);
  readonly manualPause = signal(false);
  readonly history = signal<TimerRun[]>([]);
  readonly lastCsv = signal<string | null>(null);
  /** The last CSV export could not be written (usually the file is open in Excel). */
  readonly csvFailed = signal(false);

  private lastTick = Date.now();
  /** When the character last entered the first area (so the first minutes of a new character are not lost). */
  private firstAreaAt = 0;

  /** Reason why the timer is not counting now ('' = counting). */
  readonly pauseReason = computed<TimerReason>(() => {
    const t = this.cfg.config().timer;
    const env = this.log.env();
    if (this.manualPause()) return 'manual';
    if (this.log.onLoginScreen()) return 'login';
    if (t.pauseInHideout && this.data.isHideout(this.log.areaId())) return 'hideout';
    if (t.pauseOnFocusLoss && env.focusDetection && !env.poeFocused) return 'focus';
    if (t.pauseAfk && env.idleSec >= t.afkSeconds) return 'afk';
    return '';
  });

  readonly status = computed<'idle' | 'running' | 'paused' | 'finished'>(() => {
    const r = this.run();
    if (!r) return 'idle';
    if (r.finished) return 'finished';
    return this.pauseReason() ? 'paused' : 'running';
  });

  /** Last act of the campaign right now: the last one with guide steps (4 until acts 5 and 6 get theirs). */
  readonly lastAct = computed(() => {
    const steps = this.data.allSteps();
    // Guide not loaded yet: no act counts as the last one, so an early area change does not end the run.
    return steps.length ? Math.min(TIMER_ACTS, Math.max(1, ...steps.map((s) => s.act))) : TIMER_ACTS;
  });

  readonly actSeconds = computed(() => {
    const r = this.run();
    if (!r) return 0;
    return r.finished ? r.acts[(r.lastAct ?? this.lastAct()) - 1] ?? 0 : r.acts[this.currentAct() - 1] ?? 0;
  });
  readonly totalSeconds = computed(() => (this.run()?.acts ?? []).reduce((a, b) => a + b, 0));
  readonly totalLabel = computed(() => formatSeconds(this.totalSeconds()));
  readonly actLabel = computed(() => formatSeconds(this.actSeconds()));

  init(): void {
    const st = this.state.get().timer;
    const cur = st.run ? migrateRun(st.run, st.currentAct || 1) : { run: null, currentAct: st.currentAct || 1 };
    this.run.set(cur.run);
    this.currentAct.set(cur.currentAct);
    this.manualPause.set(!!st.manualPause);
    const history = this.state.get().history.map((r) => migrateRun(r).run);
    // A run that was in an interlude when the app updated is a finished campaign now: it goes into the records too.
    const ended = cur.run && cur.run.finished && st.run && !st.run.finished ? cur.run : null;
    this.history.set(ended && !history.some((r) => r.id === ended.id) ? [ended, ...history].slice(0, 50) : history);
    if (cur.run !== st.run) this.persist(true);

    this.log.areaEntered$.subscribe((ev) => this.onArea(ev.areaId));
    this.log.levelUp$.subscribe((ev) => this.onLevel(ev.character, ev.level));
    this.lastTick = Date.now();
    setInterval(() => this.tick(), 1000);
  }

  start(): void {
    if (this.run() && !this.run()!.finished) {
      this.manualPause.set(false);
      this.persist();
      return;
    }
    const act = Math.min(this.lastAct(), Math.max(1, this.data.actOf(this.log.areaId()) ?? 1));
    this.run.set({ id: crypto.randomUUID(), startedAt: new Date().toISOString(), acts: Array(TIMER_ACTS).fill(0), finished: false, character: this.log.character() || undefined });
    this.currentAct.set(act);
    this.manualPause.set(false);
    this.persist(true);
  }

  togglePause(): void {
    if (!this.run()) return this.start();
    this.manualPause.update((v) => !v);
    this.persist(true);
  }

  reset(): void {
    this.run.set(null);
    this.currentAct.set(1);
    this.manualPause.set(false);
    this.persist(true);
  }

  private tick(): void {
    const now = Date.now();
    // Caps the increment so time the PC was asleep/frozen is not added.
    const delta = Math.min(2, (now - this.lastTick) / 1000);
    this.lastTick = now;
    const r = this.run();
    if (!this.cfg.config().timer.enabled || !r || r.finished || this.pauseReason()) return;
    const acts = [...r.acts];
    acts[this.currentAct() - 1] += delta;
    this.run.set({ ...r, acts });
    this.persist();
  }

  /**
   * New character (level ≤ 2 with a name different from the run owner): the old run no longer counts.
   * If the run has just started (autostart on the first map), only swaps the owner and keeps the time.
   */
  private onLevel(character: string, level: number): void {
    const r = this.run();
    if (!r || r.finished || !character) return;
    if (r.character === character) {
      // The run owner levelling up in a later act confirms a jump that onArea does not accept on its own (app closed for a while).
      const act = this.data.actOf(this.log.areaId()) ?? 0;
      if (act <= this.lastAct() && act > this.currentAct()) this.enterAct(act);
      return;
    }
    if (!r.character) {
      if (level > 2) {
        this.run.set({ ...r, character });
        this.persist();
        return;
      }
    } else if (level > 2) {
      return;
    }
    // Only at the start of the campaign: a party member at level 2 while you are in another act does not count as a new character.
    if ((this.data.actOf(this.log.areaId()) ?? 1) > 1) return;
    const young = Date.now() - new Date(r.startedAt).getTime() < 20 * 60_000 && this.totalSeconds() < 1200;
    if (young) {
      this.run.set({ ...r, character });
      this.persist(true);
      return;
    }
    // The old run is not lost: it goes to history before restarting.
    if (this.totalSeconds() > 0) {
      this.history.update((h) => [r, ...h.filter((x) => x.id !== r.id)].slice(0, 50));
      this.autoExport();
    }
    const seed = this.firstAreaAt ? Math.min(600, (Date.now() - this.firstAreaAt) / 1000) : 0;
    const acts: number[] = Array(TIMER_ACTS).fill(0);
    acts[0] = seed;
    this.run.set({ id: crypto.randomUUID(), startedAt: new Date().toISOString(), acts, finished: false, character });
    this.currentAct.set(1);
    this.manualPause.set(false);
    this.persist(true);
  }

  private onArea(areaId: string): void {
    if (areaId === 'g1_1') this.firstAreaAt = Date.now();
    const t = this.cfg.config().timer;
    if (t.enabled && t.autoStart && areaId === 'g1_1' && (!this.run() || this.run()!.finished)) {
      this.start();
      return;
    }
    const r = this.run();
    if (!r || r.finished) return;
    const act = this.data.actOf(areaId);
    if (!act) return;
    if (act >= ENDGAME_ACT || act > this.lastAct()) {
      // Past the last act (next act without a guide yet, or the endgame town): the campaign is over. Only for a run
      // that got to the last act: another character standing there does not finish the campaign.
      if (this.currentAct() >= this.lastAct()) this.finish();
      return;
    }
    // One act at a time: a bigger jump is most likely another character.
    if (act === this.currentAct() + 1) this.enterAct(act);
  }

  /** New act: closes the previous act's split and exports the CSV. */
  private enterAct(act: number): void {
    this.currentAct.set(act);
    this.persist(true);
    this.autoExport();
  }

  private finish(): void {
    const r = this.run();
    if (!r) return;
    // A run started before new acts got a guide may have gone further than the last act it was made with.
    const done = { ...r, finished: true, lastAct: Math.max(r.lastAct ?? this.lastAct(), this.currentAct()) };
    this.run.set(done);
    this.history.update((h) => [done, ...h.filter((x) => x.id !== done.id)].slice(0, 50));
    this.persist(true);
    this.autoExport();
  }

  private persist(immediate = false): void {
    this.state.update((s) => {
      s.timer = { run: this.run(), currentAct: this.currentAct(), manualPause: this.manualPause() };
      s.history = this.history();
    }, immediate);
  }

  /** CSV with one line per run (current run included), separated by ';' for Excel in pt-BR. */
  async exportCsv(): Promise<string> {
    const header = [this.i18n.t('timer.csv.date'), ...Array.from({ length: TIMER_ACTS }, (_, i) => this.i18n.actLabel(i + 1)), this.i18n.t('timer.total'), this.i18n.t('timer.csv.done')];
    const runs = [...this.history()];
    const cur = this.run();
    if (cur && !runs.some((r) => r.id === cur.id)) runs.unshift(cur);
    const rows = runs.map((r) => {
      const date = new Date(r.startedAt).toLocaleString(this.i18n.locale());
      const acts = r.acts.map((s) => (s > 0 ? formatSeconds(s) : ''));
      const total = formatSeconds(r.acts.reduce((a, b) => a + b, 0));
      return [date, ...acts, total, r.finished ? this.i18n.t('timer.csv.yes') : this.i18n.t('timer.csv.no')];
    });
    const csv = [header, ...rows].map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    try {
      const file = await bridge.files.saveCsv(CSV_FILE, csv);
      this.lastCsv.set(file);
      this.csvFailed.set(false);
      return file;
    } catch (err) {
      this.csvFailed.set(true);
      throw err;
    }
  }

  /** Export nobody is waiting for: a failure only shows the warning on the performance screen. */
  private autoExport(): void {
    void this.exportCsv().catch(() => undefined);
  }
}
