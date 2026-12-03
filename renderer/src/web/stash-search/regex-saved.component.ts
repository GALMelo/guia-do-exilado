// My RegEx: toolbar, editor and the saved lists.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import type { SavedString } from '../background/models';
import { I18n, TPipe } from '../i18n/i18n';
import { ClickOutsideDirective } from '../ui/click-outside.directive';
import { IconComponent } from '../ui/icon.component';
import { RegexOtherListComponent } from './regex-other-list.component';
import { RegexQuickListComponent } from './regex-quick-list.component';
import { RegexState } from './regex.state';

@Component({
  selector: 'app-regex-saved',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent, FormsModule, ClickOutsideDirective, RegexQuickListComponent, RegexOtherListComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './regex-saved.component.html',
  styleUrls: ['./regex-common.scss', './regex-saved.component.scss'],
})
export class RegexSavedComponent {
  protected cfg = inject(ConfigService);
  protected i18n = inject(I18n);
  protected readonly state = inject(RegexState);

  /** Only what this page can show: builder searches appear here just when they are favorites. */
  protected readonly categories = computed(() => {
    const shown = this.cfg.config().regex.saved.filter((s) => !s.kind || (s.fav && s.variants.length));
    return [...new Set(shown.map((s) => s.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  });

  /** Whole collection as text (to share along with build guides). */
  protected async exportCollection(): Promise<void> {
    const items = this.cfg.config().regex.saved.map(({ name, category, variants, fav, kind }) => ({ name, category, variants, fav: !!fav, kind }));
    await bridge.clipboard.write(JSON.stringify({ app: 'guia-do-exilado', kind: 'regex-collection', items }));
    this.state.flash(this.i18n.t('regex.saved.exported'));
  }

  protected importCollection(): void {
    try {
      const o = JSON.parse((this.state.importing() ?? '').trim());
      if (o?.kind !== 'regex-collection' || !Array.isArray(o.items)) throw new Error();
      const items: SavedString[] = o.items
        .filter((i: unknown) => i && typeof (i as SavedString).name === 'string' && Array.isArray((i as SavedString).variants))
        .slice(0, 300)
        .map((i: SavedString) => ({
          id: crypto.randomUUID(),
          name: String(i.name).slice(0, 80),
          category: String(i.category ?? '').slice(0, 40),
          variants: i.variants.filter((v) => typeof v === 'string').map((v) => v.slice(0, 500)).slice(0, 10),
          fav: !!i.fav,
          kind: ['tablet', 'relic', 'base'].includes(i.kind ?? '') ? i.kind : undefined,
        }));
      if (!items.length) throw new Error();
      this.cfg.update((c) => ({ ...c, regex: { ...c.regex, saved: [...items, ...c.regex.saved] } }));
      this.state.importing.set(null);
      this.state.flash(this.i18n.t('regex.saved.imported', { n: items.length }));
    } catch {
      this.state.flash(this.i18n.t('regex.saved.importBad'));
    }
  }

  protected newString(): void {
    this.state.editing.set({ id: '', name: '', category: '', variants: [] });
    this.state.editVariants.set('');
  }

  protected patchEditing(field: 'name' | 'category', value: string): void {
    this.state.editing.update((e) => (e ? { ...e, [field]: value } : e));
  }

  protected saveEditing(): void {
    const e = this.state.editing();
    if (!e || !e.name.trim()) return;
    const variants = this.state.editVariants()
      .split(/\r?\n/)
      .map((v) => v.trim())
      .filter(Boolean);
    const item: SavedString = { ...e, id: e.id || crypto.randomUUID(), name: e.name.trim(), category: e.category.trim(), variants };
    this.cfg.update((c) => {
      const list = c.regex.saved.some((s) => s.id === item.id)
        ? c.regex.saved.map((s) => (s.id === item.id ? item : s))
        : [item, ...c.regex.saved];
      return { ...c, regex: { ...c.regex, saved: list } };
    });
    this.state.editing.set(null);
  }

  protected variantLines(): string[] {
    return this.state.editVariants().split(/\r?\n/);
  }
}
