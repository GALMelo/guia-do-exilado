// My RegEx: the other saved strings.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { RegexState } from './regex.state';

@Component({
  selector: 'app-regex-other-list',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './regex-other-list.component.html',
  styleUrls: ['./regex-common.scss', './regex-other-list.component.scss'],
})
export class RegexOtherListComponent {
  protected cfg = inject(ConfigService);
  protected readonly state = inject(RegexState);

  protected readonly otherList = computed(() => {
    const q = this.state.savedFilter().trim().toLowerCase();
    return this.cfg
      .config()
      .regex.saved.filter((s) => !(s.fav && s.variants.length) && !s.kind)
      .filter((s) => !this.state.catFilter() || s.category === this.state.catFilter())
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || s.variants.some((v) => v.toLowerCase().includes(q)));
  });

  protected deleteSaved(id: string): void {
    this.cfg.update((c) => ({ ...c, regex: { ...c.regex, saved: c.regex.saved.filter((s) => s.id !== id) } }));
  }
}
