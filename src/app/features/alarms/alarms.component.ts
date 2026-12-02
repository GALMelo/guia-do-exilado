import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../core/i18n/i18n';
import { Alarm, AlarmPreset, PRESET_ICONS, ToolsService, clock } from '../tools/tools.service';
import { IconComponent } from '../../shared/icon.component';

const MAX_MIN = 999;

/** Minutes shown in the saved alarm editor (it has no seconds field). */
const editorMin = (secs: number) => Math.max(1, Math.round(secs / 60));

/** Short duration: "5 min", "1 min 30 s", "1 h", "1 h 30", "45 s". */
function short(secs: number): string {
  if (secs < 60) return `${secs} s`;
  if (secs < 3600 && secs % 60) return `${Math.floor(secs / 60)} min ${secs % 60} s`;
  const m = Math.round(secs / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r}` : `${h} h`;
}

/**
 * Alarms: time selector with a clock, active alarms, stopwatch (own card) and saved alarms.
 * All local; the warning plays with sound and shows in an overlay over the game (optional).
 */
@Component({
  selector: 'app-alarms',
  imports: [TPipe, FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './alarms.component.html',
  styleUrl: './alarms.component.scss',
})
export class AlarmsComponent {
  protected tools = inject(ToolsService);

  protected readonly quick = [1, 5, 10, 15, 30];
  protected readonly icons = PRESET_ICONS;
  protected readonly minutes = signal(5);
  protected readonly seconds = signal(0);
  protected readonly label = signal('');
  protected readonly total = computed(() => this.minutes() * 60 + this.seconds());

  /** Clock text: mm:ss (or mmm:ss above 99 minutes). */
  protected readonly face = computed(() => `${String(this.minutes()).padStart(2, '0')}:${String(this.seconds()).padStart(2, '0')}`);

  /** Clock arc: the chosen duration relative to 1 hour (maximum). */
  protected readonly dash = computed(() => {
    const full = 2 * Math.PI * 82;
    const frac = Math.min(1, this.total() / 3600);
    return `${(full * frac).toFixed(1)} ${full.toFixed(1)}`;
  });

  /** Saved alarm editor: 'new', the id of an existing one or null (closed). */
  protected readonly editing = signal<string | null>(null);
  protected readonly draft = signal<{ label: string; min: number; icon: string }>({ label: '', min: 5, icon: 'timer' });

  protected clock = clock;
  protected short = short;

  protected setQuick(m: number): void {
    this.minutes.set(m);
    this.seconds.set(0);
  }

  protected stepMin(d: number): void {
    this.minutes.set(Math.min(MAX_MIN, Math.max(0, this.minutes() + d)));
  }

  protected stepSec(d: number): void {
    let s = this.seconds() + d;
    let m = this.minutes();
    if (s >= 60) {
      s -= 60;
      m += 1;
    } else if (s < 0) {
      if (m > 0) {
        s += 60;
        m -= 1;
      } else s = 0;
    }
    this.minutes.set(Math.min(MAX_MIN, m));
    this.seconds.set(s);
  }

  /** Scrolls the mouse over the clock to adjust the minutes. */
  protected wheel(ev: WheelEvent): void {
    ev.preventDefault();
    this.stepMin(ev.deltaY < 0 ? 1 : -1);
  }

  protected setMin(v: unknown): void {
    this.minutes.set(Math.min(MAX_MIN, Math.max(0, Math.floor(+(v as number) || 0))));
  }

  protected setSec(v: unknown): void {
    this.seconds.set(Math.min(59, Math.max(0, Math.floor(+(v as number) || 0))));
  }

  protected start(): void {
    this.tools.addAlarm(this.total() * 1000, this.label());
    this.label.set('');
  }

  /** Stores the current time and name as a saved alarm. */
  protected saveCurrent(): void {
    if (this.total() < 1) return;
    this.tools.savePreset({ label: this.label(), secs: this.total(), icon: 'timer' });
  }

  protected left(a: Alarm): number {
    return this.tools.leftOf(a);
  }

  protected pct(a: Alarm): number {
    return a.state === 'ringing' ? 100 : a.total ? 100 - (this.left(a) / a.total) * 100 : 0;
  }

  /* ---- saved alarms ---- */

  protected newPreset(): void {
    this.draft.set({ label: '', min: 5, icon: 'timer' });
    this.editing.set('new');
  }

  protected editPreset(p: AlarmPreset): void {
    this.draft.set({ label: this.tools.presetLabel(p), min: editorMin(p.secs), icon: p.icon });
    this.editing.set(p.id);
  }

  protected patchDraft(patch: Partial<{ label: string; min: number; icon: string }>): void {
    this.draft.update((d) => ({ ...d, ...patch }));
  }

  protected savePreset(): void {
    const d = this.draft();
    const id = this.editing();
    const old = this.tools.presets().find((p) => p.id === id);
    // Removed while the editor was open: nothing to save.
    if (id !== 'new' && !old) return this.editing.set(null);
    // Minutes left as they were: keeps the saved time, seconds included (e.g. 1 min 30 s).
    const secs = old && d.min === editorMin(old.secs) ? old.secs : Math.max(1, d.min) * 60;
    this.tools.savePreset({ id: old?.id, label: d.label, secs, icon: d.icon });
    this.editing.set(null);
  }
}
