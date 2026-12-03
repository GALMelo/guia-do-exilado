// Shared state of the vendor searches, the library and the saved strings.
import { Injectable, computed, inject, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { ConfigService } from '../background/config.service';
import type { SavedString } from '../background/models';
import { I18n } from '../i18n/i18n';
import { SEARCH_LIMIT } from './regex';
import { REGEX_LIBRARY } from './regex-library';
import { VendorGroup } from './vendor-regex';

export type Tab = 'vendor' | 'library' | 'saved' | 'settings';

@Injectable()
export class RegexState {
  private cfg = inject(ConfigService);
  private i18n = inject(I18n);

  readonly limit = SEARCH_LIMIT;

  /** Initial tab: Saved when it has something to show; accepts #/regex?tab=vendor|library|saved (links and tests). */
  readonly tab = signal<Tab>(
    (/[?&]tab=(vendor|library|saved|settings)/.exec(location.hash)?.[1] as Tab) ?? (this.cfg.config().regex.saved.some((s) => !s.kind || s.fav) ? 'saved' : 'vendor'),
  );

  readonly toast = signal('');
  readonly classes = signal<Set<string>>(new Set());
  readonly options = signal<Set<string>>(new Set());
  readonly modMode = signal<'any' | 'all'>('any');
  readonly moveSpeed = signal(0);
  readonly minItemLevel = signal(0);
  readonly maxReqLevel = signal(0);
  readonly saveName = signal('');

  /* ---- Everything visible: classes, properties and modifiers with icons ---- */
  /** Which button shows the temporary confirmation. */
  readonly done = signal<'' | 'copy' | 'save' | 'star'>('');

  /** Search by modifier (middle column). */
  readonly modQuery = signal('');

  groupName(g: VendorGroup): string {
    return this.cfg.config().ui?.gameNames === 'pt' ? g.pt : g.en;
  }

  /** Option name according to the game name preference (English, Portuguese or both). */
  label(o: { en: string; pt: string }): { main: string; sub: string } {
    // Game names in the chosen language (English only or Portuguese only).
    return { main: this.cfg.config().ui?.gameNames === 'pt' ? o.pt : o.en, sub: '' };
  }

  toggleClass(id: string): void {
    this.classes.update((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }

  toggleOption(group: string, id: string): void {
    const key = group + ':' + id;
    this.options.update((s) => {
      const n = new Set(s);
      n.has(key) ? n.delete(key) : n.add(key);
      return n;
    });
  }

  isOn(group: string, id: string): boolean {
    return this.options().has(group + ':' + id);
  }

  readonly libFilter = signal('');
  readonly libSection = signal<'all' | 'essentials' | 'class' | 'favs'>('all');
  readonly libSel = signal<string | null>(null);

  /** Library searches that are favorites (F6 menu order, which is the My RegEx order). */
  readonly libAll = computed(() => {
    const pt = this.cfg.config().ui?.gameNames === 'pt';
    const favs = this.cfg.config().regex.saved.filter((s) => s.fav && s.variants.length);
    const order = (text: string): number => favs.findIndex((s) => s.variants.includes(text));
    // The search compares with the client text: the text comes out in the game language.
    return REGEX_LIBRARY.map((e) => {
      const text = pt ? e.textPt : e.text;
      return { ...e, ...(pt ? e.pt : e.en), text, fav: order(text) >= 0, favOrder: order(text) };
    });
  });

  readonly libItems = computed(() => {
    const q = this.libFilter().trim().toLowerCase();
    const sec = this.libSection();
    let list = this.libAll().filter((e) => sec === 'all' || (sec === 'favs' ? e.fav : e.section === sec));
    if (sec === 'favs') list = [...list].sort((a, b) => a.favOrder - b.favOrder);
    return list.filter((e) => !q || e.name.toLowerCase().includes(q) || e.desc.toLowerCase().includes(q) || e.text.toLowerCase().includes(q));
  });

  /** Search open in the right panel (the first of the list, if none was chosen). */
  readonly libCurrent = computed(() => {
    const list = this.libItems();
    return list.find((e) => e.id === this.libSel()) ?? list[0] ?? null;
  });

  /** Library star: saves as favorite in "My Regex" or removes the favorite. */
  libStar(e: { name: string; text: string; fav: boolean }): void {
    // A search that was saved before (and unstarred) gets its star back instead of a second copy.
    const saved = this.cfg.config().regex.saved.some((s) => s.variants.includes(e.text));
    if (!e.fav && !saved) return this.saveFromLibrary(e);
    this.cfg.update((c) => ({ ...c, regex: { ...c.regex, saved: c.regex.saved.map((s) => (s.variants.includes(e.text) ? { ...s, fav: !e.fav } : s)) } }));
  }

  /** Copies a library search to "My Regex" (already as favorite). */
  private saveFromLibrary(e: { name: string; text: string }): void {
    this.cfg.update((c) => ({
      ...c,
      regex: { ...c.regex, saved: [{ id: crypto.randomUUID(), name: e.name, category: this.i18n.t('regex.tab.library'), variants: [e.text], fav: true }, ...c.regex.saved] },
    }));
    this.flash(this.i18n.t('regex.lib.savedOk'));
  }

  readonly savedFilter = signal('');

  /** Category filter ('' = all) and open filter menu. */
  readonly catFilter = signal('');

  readonly filtersOpen = signal(false);
  readonly importing = signal<string | null>(null);
  readonly editing = signal<SavedString | null>(null);
  readonly editVariants = signal('');
  readonly savedOpen = signal<Set<string>>(new Set());

  toggleSavedRx(id: string): void {
    this.savedOpen.update((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }

  readonly dragId = signal<string | null>(null);

  toggleFav(id: string): void {
    this.cfg.update((c) => ({ ...c, regex: { ...c.regex, saved: c.regex.saved.map((s) => (s.id === id ? { ...s, fav: !s.fav } : s)) } }));
  }

  edit(s: SavedString): void {
    this.editing.set({ ...s });
    this.editVariants.set(s.variants.join('\n'));
  }

  async copy(text: string): Promise<void> {
    await bridge.clipboard.write(text);
    this.toast.set(this.i18n.t('regex.copied'));
    setTimeout(() => this.toast.set(''), 2200);
  }

  flash(msg: string): void {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(''), 2200);
  }
}
