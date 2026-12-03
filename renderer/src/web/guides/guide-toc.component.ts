// Reader: table of contents.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { GuidesState } from './guides.state';

@Component({
  selector: 'app-guide-toc',
  host: { style: 'display: contents' },
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './guide-toc.component.html',
  styleUrl: './guide-toc.component.scss',
})
export class GuideTocComponent {
  protected readonly state = inject(GuidesState);

  protected num(i: number): string {
    return String(i + 1).padStart(2, '0');
  }
}
