// Category list.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { EconomyState, KINDS } from './economy.state';

@Component({
  selector: 'app-economy-categories',
  host: { style: 'display: contents' },
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './economy-categories.component.html',
  styleUrl: './economy-categories.component.scss',
})
export class EconomyCategoriesComponent {
  protected readonly state = inject(EconomyState);
  protected readonly kinds = KINDS;
}
