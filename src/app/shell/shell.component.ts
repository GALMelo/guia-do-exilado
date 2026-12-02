import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { bridge } from '../core/bridge';
import { HelpService } from '../core/help.service';
import { HudSyncService } from '../features/campaign/hud-sync.service';
import { I18n, TPipe } from '../core/i18n/i18n';
import { LevelService } from '../features/campaign/level.service';
import { LogWatcherService } from '../core/log-watcher.service';
import { TimerService } from '../features/campaign/timer.service';
import { MapTrackerService } from '../features/maps/map-tracker.service';
import { ToolsService } from '../features/tools/tools.service';
import { UpdateService } from '../core/update.service';
import { WidgetSyncService } from '../features/tools/widget-sync.service';
import { IconComponent } from '../shared/icon.component';
import { EmblemComponent } from '../shared/emblem.component';
import { ChannelBadgeComponent } from '../shared/channel-badge.component';
import { HelpDialogComponent } from '../shared/help-dialog.component';
import { IntroComponent } from '../shared/intro.component';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TPipe, IconComponent, EmblemComponent, ChannelBadgeComponent, IntroComponent, HelpDialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent {
  protected log = inject(LogWatcherService);
  protected timer = inject(TimerService);
  protected level = inject(LevelService);
  protected updates = inject(UpdateService);
  protected i18n = inject(I18n);
  protected help = inject(HelpService);
  private router = inject(Router);

  /** Text key of the red warning (!) next to help; empty = no problem (the button disappears). */
  protected readonly problem = computed(() => {
    const e = this.log.env();
    if (e.gameElevated) return 'alert.admin';
    if (e.hotkeyConflicts?.length) return 'alert.hotkeys';
    if (e.gameMissing) return 'alert.nogame';
    return '';
  });

  protected openProblem(): void {
    void this.router.navigateByUrl('/configuracoes?s=hotkeys');
  }
  /** Instantiated here so the alarms keep counting (and ringing) even without opening the tab. */
  private readonly tools = inject(ToolsService);
  /** Publishes the alarms and pinned notes to the overlays over the game. */
  private readonly widgetSync = inject(WidgetSyncService);
  /** Records the map runs (Atlas) all the time, even without opening the tab. */
  private readonly mapTracker = inject(MapTrackerService);

  protected readonly nav = [
    { path: '/campanha', icon: 'map', label: 'nav.campaign' },
    { path: '/regex', icon: 'search', label: 'nav.regex' },
    { path: '/mapas', icon: 'compass', label: 'nav.maps' },
    { path: '/guias', icon: 'book', label: 'nav.guides' },
    { path: '/builds', icon: 'swords', label: 'nav.builds' },
    { path: '/economia', icon: 'coins', label: 'nav.economy' },
    { path: '/ferramentas', icon: 'sliders', label: 'nav.tools' },
  ];

  constructor() {
    inject(HudSyncService).init(() => void this.router.navigateByUrl('/campanha'));
  }

  protected openRelease(url?: string): void {
    if (url) void bridge.files.openExternal(url);
  }

  protected timerReason(): string {
    const r = this.timer.pauseReason();
    return r ? this.i18n.t('timer.reason.' + r) : '';
  }
}
