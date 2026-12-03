import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { TPipe } from '../i18n/i18n';
import { LogWatcherService } from '../background/log-watcher.service';
import type { AppConfig } from '../background/models';
import { HotkeyFieldComponent } from './hotkey-field.component';

/** "Settings" panels of each tab: same row pattern as the app Settings (.set-* in styles.scss). */
const PANEL_STYLES = `
  :host { display: block; }
  .set-group.gap { margin-top: 30px; }
  .set-ctrl input.num { width: 90px; text-align: right; }
  .set-note.warn { margin-top: 6px; }
`;

/** Campaign settings: guide, timer, HUD and navigation hotkeys. */
@Component({
  selector: 'app-campaign-settings',
  imports: [TPipe, FormsModule, HotkeyFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: PANEL_STYLES,
  template: `
    <div class="panel">
      <h3 class="set-group">{{ 'settings.guide' | t }}</h3>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.leagueStart' | t }}</span>
          <span class="d">{{ 'fs.leagueStart.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().guide.leagueStart" (change)="bool('guide', 'leagueStart', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.showOptionals' | t }}</span>
          <span class="d">{{ 'fs.showOptionals.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().guide.showOptionals" (change)="bool('guide', 'showOptionals', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.autoAdvance' | t }}</span>
          <span class="d">{{ 'fs.autoAdvance.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().guide.autoAdvance" (change)="bool('guide', 'autoAdvance', $event)" /></div>
      </label>

      <h3 class="set-group gap">{{ 'settings.timer' | t }}</h3>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.timerEnabled' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().timer.enabled" (change)="bool('timer', 'enabled', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.autoStart' | t }}</span>
          <span class="d">{{ 'fs.autoStart.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().timer.autoStart" (change)="bool('timer', 'autoStart', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.pauseFocus' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().timer.pauseOnFocusLoss" (change)="bool('timer', 'pauseOnFocusLoss', $event)" /></div>
      </label>
      @if (isElectron && !log.env().focusDetection) {
        <p class="set-note warn">{{ 'settings.focusUnavailable' | t }}</p>
      }
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.pauseAfk' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().timer.pauseAfk" (change)="bool('timer', 'pauseAfk', $event)" /></div>
      </label>
      <div class="set-row" [class.off]="!c().timer.pauseAfk">
        <div class="set-label">
          <span class="t">{{ 'settings.afkSeconds' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="number" min="5" max="600" class="num" [ngModel]="c().timer.afkSeconds" (change)="setAfk($any($event.target).value)" /></div>
      </div>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.pauseHideout' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().timer.pauseInHideout" (change)="bool('timer', 'pauseInHideout', $event)" /></div>
      </label>

      <h3 class="set-group gap">{{ 'settings.hud' | t }}</h3>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.hudEnabled' | t }}</span>
          <span class="d">{{ 'fs.hud.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().hud.enabled" (change)="bool('hud', 'enabled', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.hudOnlyGame' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().hud.onlyWithGame" (change)="bool('hud', 'onlyWithGame', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.hudCampaignOnly' | t }}</span>
          <span class="d">{{ 'fs.hudCampaignOnly.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().hud.hideOutsideCampaign" (change)="bool('hud', 'hideOutsideCampaign', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.hudTimers' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().hud.showTimers" (change)="bool('hud', 'showTimers', $event)" /></div>
      </label>
      <div class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.hudOpacity' | t }}</span>
        </div>
        <div class="set-ctrl">
          <input type="range" min="0.4" max="1" step="0.02" [value]="c().hud.opacity" (input)="setOpacity($any($event.target).value)" />
          <span class="val">{{ (c().hud.opacity * 100).toFixed(0) }}%</span>
        </div>
      </div>
      <div class="set-row">
        <div class="set-label">
          <span class="t">{{ 'fs.hudPos' | t }}</span>
          <span class="d">{{ 'fs.hudPos.d' | t }}</span>
        </div>
        <div class="set-ctrl"><button class="btn small" (click)="resetHud()">{{ 'fs.hudPos.btn' | t }}</button></div>
      </div>

      <h3 class="set-group gap">{{ 'settings.hotkeys' | t }}</h3>
      <p class="set-note">{{ 'set.hotkeys.sub' | t }}</p>
      @for (h of keys; track h) {
        <div class="set-row">
          <div class="set-label"><span class="t">{{ 'settings.hk.' + h | t }}</span></div>
          <div class="set-ctrl"><app-hotkey-field [name]="h" /></div>
        </div>
      }
    </div>
  `,
})
export class CampaignSettingsComponent {
  protected cfg = inject(ConfigService);
  protected log = inject(LogWatcherService);
  protected readonly isElectron = bridge.isElectron;
  protected readonly keys = ['prev', 'next', 'pause', 'toggleHud'] as const;

  protected c() {
    return this.cfg.config();
  }

  protected bool(section: 'guide' | 'timer' | 'hud', key: string, ev: Event): void {
    this.cfg.patch(section, { [key]: (ev.target as HTMLInputElement).checked } as never);
  }

  protected setAfk(v: number): void {
    this.cfg.patch('timer', { afkSeconds: Math.max(5, Math.min(600, Math.round(Number(v) || 10))) });
  }


  protected setOpacity(v: number): void {
    this.cfg.patch('hud', { opacity: Math.max(0.4, Math.min(1, Number(v))) });
  }

  protected resetHud(): void {
    bridge.hud.resetPosition();
  }
}

/** Regex tab settings: quick menu key and behavior when a search is chosen. */
@Component({
  selector: 'app-regex-settings',
  imports: [TPipe, HotkeyFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: PANEL_STYLES,
  template: `
    <div class="panel">
      <h3 class="set-group">{{ 'settings.quick' | t }}</h3>
      <p class="set-note">{{ 'fs.quick.d' | t }}</p>
      <div class="set-row">
        <div class="set-label">
          <span class="t">{{ 'fs.quickKey' | t }}</span>
        </div>
        <div class="set-ctrl"><app-hotkey-field name="regexMenu" /></div>
      </div>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.quickFavs' | t }}</span>
          <span class="d">{{ 'fs.quickFavs.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="q().onlyFavorites" (change)="bool('onlyFavorites', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.quickClose' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="q().closeAfter" (change)="bool('closeAfter', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.quickRemember' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="q().remember" (change)="bool('remember', $event)" /></div>
      </label>
    </div>
  `,
})
export class RegexSettingsComponent {
  private cfg = inject(ConfigService);

  protected q() {
    return this.cfg.config().regex.quick;
  }

  protected bool(key: 'onlyFavorites' | 'closeAfter' | 'remember', ev: Event): void {
    const quick: AppConfig['regex']['quick'] = { ...this.q(), [key]: (ev.target as HTMLInputElement).checked };
    this.cfg.patch('regex', { quick });
  }
}

/** Item shortcuts (Settings): the popup shown when an item is copied, and the omnikey. */
@Component({
  selector: 'app-item-settings',
  imports: [TPipe, HotkeyFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: PANEL_STYLES,
  template: `
    <div>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.itemInfoEnabled' | t }}</span>
          <span class="d">{{ 'fs.itemInfo.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().itemInfo.enabled" (change)="bool('enabled', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.omnikeyEnabled' | t }}</span>
          <span class="d">{{ 'fs.omnikey.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().itemInfo.omnikey" (change)="bool('omnikey', $event)" /></div>
      </label>
      <div class="set-row" [class.off]="!c().itemInfo.omnikey">
        <div class="set-label">
          <span class="t">{{ 'settings.hk.omnikey' | t }}</span>
        </div>
        <div class="set-ctrl"><app-hotkey-field name="omnikey" /></div>
      </div>
      <p class="set-note">{{ 'fs.omnikey.note' | t }}</p>
    </div>
  `,
})
export class ItemSettingsComponent {
  private cfg = inject(ConfigService);

  protected c() {
    return this.cfg.config();
  }

  protected bool(key: 'enabled' | 'omnikey', ev: Event): void {
    this.cfg.patch('itemInfo', { [key]: (ev.target as HTMLInputElement).checked });
  }
}
