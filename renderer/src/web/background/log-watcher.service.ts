import { Injectable, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { bridge } from './bridge';
import { ConfigService } from './config.service';
import type { EnvInfo, LogAreaEvent, LogEvent, LogLevelEvent } from './models';

/**
 * Receives from the main process the Client.txt events (area, level, login)
 * and the environment state (game focus, inactivity).
 */
@Injectable({ providedIn: 'root' })
export class LogWatcherService {
  readonly areaId = signal<string | null>(null);
  readonly areaLevel = signal<number | null>(null);
  readonly character = signal<string>('');
  readonly className = signal<string>('');
  readonly level = signal<number | null>(null);
  readonly onLoginScreen = signal(false);
  readonly file = signal<string | null>(null);
  readonly status = signal<'waiting' | 'ok' | 'not-found' | 'error'>('waiting');
  readonly env = signal<EnvInfo>({ focusDetection: false, poeFocused: true, appFocused: true, idleSec: 0 });

  /** "Live" area events (does not include the initial history read). */
  readonly areaEntered$ = new Subject<LogAreaEvent>();
  readonly levelUp$ = new Subject<LogLevelEvent>();
  /** All areas, including the one recovered from history when the app opens (initial=true). */
  readonly area$ = new Subject<LogAreaEvent>();
  /** Went back to the login/character selection screen. */
  readonly login$ = new Subject<void>();
  /** The character died: the next area is the respawn, not an advance on the route. */
  readonly death$ = new Subject<void>();

  private started = false;
  private cfg = inject(ConfigService);

  start(): void {
    if (this.started) return;
    this.started = true;
    bridge.log.onEvent((ev) => this.handle(ev));
    bridge.env.onUpdate((env) => this.env.set(env));
    // Asks the main process to (re)start reading now that we are listening.
    void bridge.log.restart().then((s) => {
      this.file.set(s.file);
      if (!bridge.isElectron) this.status.set('waiting');
    });
  }

  private handle(ev: LogEvent): void {
    switch (ev.type) {
      case 'status':
        this.file.set(ev.file);
        this.status.set(ev.ok ? 'ok' : ev.error === 'not-found' ? 'not-found' : 'error');
        break;
      case 'area':
        this.areaId.set(ev.areaId);
        this.areaLevel.set(ev.areaLevel);
        this.onLoginScreen.set(false);
        this.area$.next(ev);
        if (!ev.initial) this.areaEntered$.next(ev);
        break;
      case 'level':
        // No character configured: follows the first one seen and ignores party members.
        // A new character (level ≤ 2) takes its place.
        if (!this.cfg.config().log.character && this.character() && ev.character !== this.character() && ev.level > 2 && !ev.initial) break;
        this.character.set(ev.character);
        this.className.set(ev.className);
        this.level.set(ev.level);
        if (!ev.initial) this.levelUp$.next(ev);
        break;
      case 'death':
        // Ignores deaths of other characters (party) once we know which one is ours.
        if (!ev.initial && (!this.character() || ev.character === this.character())) this.death$.next();
        break;
      case 'login':
        this.onLoginScreen.set(true);
        this.login$.next();
        break;
    }
  }
}
