// Settings › Version
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { UpdateService } from '../background/update.service';
import { IconComponent } from '../ui/icon.component';
import { TPipe } from '../i18n/i18n';
import { SettingsState } from './settings.state';

@Component({
  selector: 'app-settings-version',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-version.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsVersionComponent {
  protected readonly state = inject(SettingsState);
  protected readonly updates = inject(UpdateService);
}
