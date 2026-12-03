// Library of ready-made searches: filters and list.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { RegexLibraryDetailComponent } from './regex-library-detail.component';
import { RegexState } from './regex.state';

@Component({
  selector: 'app-regex-library',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent, RegexLibraryDetailComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './regex-library.component.html',
  styleUrls: ['./regex-common.scss', './regex-library.component.scss'],
})
export class RegexLibraryComponent {
  protected readonly state = inject(RegexState);

  protected setLibSection(sec: 'all' | 'essentials' | 'class' | 'favs'): void {
    this.state.libSection.set(sec);
    this.state.libSel.set(null);
  }
}
