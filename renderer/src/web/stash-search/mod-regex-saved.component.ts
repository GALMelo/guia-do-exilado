import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import { I18n, TPipe } from '../i18n/i18n';
import type { SavedString } from '../background/models';
import { IconComponent } from '../ui/icon.component';
import type { ModKind } from './mod-regex.store';

/** Saved searches of one tablet, relic or base builder: filter, open, star, copy, rename and delete. */
@Component({
  selector: 'app-mod-regex-saved',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  templateUrl: './mod-regex-saved.component.html',
  styleUrls: ['./regex-common.scss', './mod-regex-saved.component.scss'],
})
export class ModRegexSavedComponent {
  readonly kind = input.required<ModKind>();

  private cfg = inject(ConfigService);
  private i18n = inject(I18n);

  protected readonly toast = signal('');
  protected readonly savedFilter = signal('');
  protected readonly renaming = signal<string | null>(null);
  protected readonly open = signal<string | null>(null);
  protected readonly savedList = computed(() => {
    const q = this.savedFilter().trim().toLowerCase();
    return this.cfg
      .config()
      .regex.saved.filter((s) => s.kind === this.kind())
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.variants.some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => Number(!!b.fav) - Number(!!a.fav));
  });

  private edit(id: string, change: (s: SavedString) => SavedString): void {
    this.cfg.update((c) => ({ ...c, regex: { ...c.regex, saved: c.regex.saved.map((s) => (s.id === id ? change(s) : s)) } }));
  }

  protected toggleFav(id: string): void {
    this.edit(id, (s) => ({ ...s, fav: !s.fav }));
  }

  protected rename(id: string, name: string): void {
    // Esc (or Enter) already closed the field: the blur that follows must not save it again.
    if (this.renaming() !== id) return;
    if (name.trim()) this.edit(id, (s) => ({ ...s, name: name.trim().slice(0, 80) }));
    this.renaming.set(null);
  }

  protected remove(id: string): void {
    this.cfg.update((c) => ({ ...c, regex: { ...c.regex, saved: c.regex.saved.filter((s) => s.id !== id) } }));
  }

  protected async copy(text: string): Promise<void> {
    await bridge.clipboard.write(text);
    this.toast.set(this.i18n.t('regex.copied'));
    setTimeout(() => this.toast.set(''), 2200);
  }
}
