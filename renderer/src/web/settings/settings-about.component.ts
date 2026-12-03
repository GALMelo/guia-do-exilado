// Settings › About and credits
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { IconComponent } from '../ui/icon.component';
import { TPipe } from '../i18n/i18n';
import { SettingsState } from './settings.state';

@Component({
  selector: 'app-settings-about',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './settings-about.component.html',
  styleUrl: './settings-sections.scss',
})
export class SettingsAboutComponent {
  protected readonly state = inject(SettingsState);
  protected readonly sources = [
    { id: 'exileui', name: 'Exile-UI', url: 'https://github.com/Lailloken/Exile-UI' },
    { id: 'pob', name: 'Path of Building', url: 'https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2' },
    { id: 'poe2db', name: 'PoE2DB', url: 'https://poe2db.tw/' },
    { id: 'ee2', name: 'Exiled Exchange 2', url: 'https://github.com/kvan7/Exiled-Exchange-2' },
    { id: 'ninja', name: 'poe.ninja', url: 'https://poe.ninja/' },
  ];
}
