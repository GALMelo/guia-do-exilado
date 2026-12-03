// Settings › Behavior
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { SettingsState } from './settings.state';

@Component({
  selector: 'app-settings-behavior',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-behavior.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsBehaviorComponent {
  protected readonly state = inject(SettingsState);
}
