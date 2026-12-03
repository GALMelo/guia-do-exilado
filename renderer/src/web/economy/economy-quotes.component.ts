// Quick quote cards.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { EconomyState } from './economy.state';

@Component({
  selector: 'app-economy-quotes',
  host: { style: 'display: contents' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './economy-quotes.component.html',
  styleUrl: './economy-quotes.component.scss',
})
export class EconomyQuotesComponent {
  protected readonly state = inject(EconomyState);
}
