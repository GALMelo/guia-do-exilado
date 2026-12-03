// Search, favorites, league and refresh.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { SelectComponent } from '../ui/select.component';
import { EconomyState } from './economy.state';

@Component({
  selector: 'app-economy-search',
  host: { style: 'display: contents' },
  imports: [TPipe, FormsModule, IconComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './economy-search.component.html',
  styleUrls: ['./shared.scss', './economy-search.component.scss'],
})
export class EconomySearchComponent {
  protected readonly state = inject(EconomyState);

  /** While typing, loads the missing categories so the search looks in all of them. */
  protected async onFilter(v: string): Promise<void> {
    this.state.filter.set(v);
    await this.state.loadAllForSearch();
  }
}
