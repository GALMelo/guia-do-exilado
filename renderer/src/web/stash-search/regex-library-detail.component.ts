// Library, right panel: the open search.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { I18n, TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { RegexState } from './regex.state';
import { VENDOR_CLASSES, VENDOR_GROUPS } from './vendor-regex';

@Component({
  selector: 'app-regex-library-detail',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './regex-library-detail.component.html',
  styleUrls: ['./regex-common.scss', './regex-library-detail.component.scss'],
})
export class RegexLibraryDetailComponent {
  protected cfg = inject(ConfigService);
  protected i18n = inject(I18n);
  protected readonly state = inject(RegexState);

  /** Equipment and modifiers of the open search, with the name in the game language. */
  protected readonly libDetail = computed(() => {
    const e = this.state.libCurrent();
    if (!e) return null;
    const classes = VENDOR_CLASSES.flatMap((g) => g.options).filter((o) => e.sel.classes?.includes(o.id)).map((o) => this.state.label(o).main);
    const mods = VENDOR_GROUPS.flatMap((g) => g.options.filter((o) => e.sel.mods?.includes(g.id + ':' + o.id)).map((o) => this.state.label(o).main));
    if (e.sel.moveSpeed) mods.unshift(this.i18n.t('regex.lib.moveAny'));
    return { classes, mods };
  });

  /** "Customize": opens the builder already with the search criteria. */
  protected customize(e: { sel: { classes?: string[]; mods?: string[]; moveSpeed?: number } }): void {
    this.state.classes.set(new Set(e.sel.classes ?? []));
    this.state.options.set(new Set(e.sel.mods ?? []));
    this.state.moveSpeed.set(e.sel.moveSpeed ? 10 : 0);
    this.state.minItemLevel.set(0);
    this.state.maxReqLevel.set(0);
    this.state.saveName.set('');
    this.state.tab.set('vendor');
  }
}
