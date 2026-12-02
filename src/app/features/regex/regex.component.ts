import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { bridge } from '../../core/bridge';
import { ConfigService } from '../../core/config.service';
import { I18n, TPipe } from '../../core/i18n/i18n';
import { SEARCH_LIMIT } from './regex';
import { VENDOR_CLASSES, VENDOR_GROUPS, VendorGroup, buildVendorRegex, optionAllowed } from './vendor-regex';
import type { SavedString } from '../../core/models';
import { REGEX_LIBRARY } from './regex-library';
import { ClickOutsideDirective } from '../../shared/click-outside.directive';
import { IconComponent } from '../../shared/icon.component';
import { RegexSettingsComponent } from '../../shared/feature-settings.component';
import { MapsComponent } from '../maps/maps.component';
import { ModRegexComponent } from './mod-regex.component';
import { ModRegexState, RegexCategory } from './mod-regex.state';

type Tab = 'vendor' | 'library' | 'saved' | 'settings';

const CATEGORIES: { id: RegexCategory; icon: string }[] = [
  { id: 'vendor', icon: 'swords' },
  { id: 'maps', icon: 'map' },
  { id: 'tablet', icon: 'layers' },
  { id: 'relic', icon: 'gem' },
  { id: 'base', icon: 'shield' },
];

/**
 * Regex module: generates searches and only copies them to the clipboard.
 * The player pastes in game (Ctrl+F, Ctrl+V) — no key is sent to the game.
 */
@Component({
  selector: 'app-regex',
  imports: [TPipe, IconComponent, FormsModule, RegexSettingsComponent, ClickOutsideDirective, MapsComponent, ModRegexComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './regex.component.html',
  styleUrls: ['./regex.component.scss', './regex-shell.component.scss'],
})
export class RegexComponent {
  protected cfg = inject(ConfigService);
  protected i18n = inject(I18n);

  protected readonly limit = SEARCH_LIMIT;
  protected readonly categoryList = CATEGORIES;
  /** What the searches are for (remembered while the app is open). */
  protected readonly category = inject(ModRegexState).category;
  /** Initial tab: Saved when it has something to show; accepts #/regex?tab=vendor|library|saved (links and tests). */
  protected readonly tab = signal<Tab>(
    (/[?&]tab=(vendor|library|saved|settings)/.exec(location.hash)?.[1] as Tab) ?? (this.cfg.config().regex.saved.some((s) => !s.kind || s.fav) ? 'saved' : 'vendor'),
  );
  protected readonly toast = signal('');

  /* ---------- Vendor ---------- */
  protected readonly classGroups = VENDOR_CLASSES;
  protected readonly modGroups = VENDOR_GROUPS;
  protected readonly moveOptions = [0, 10, 15, 20, 25, 30];
  protected readonly classes = signal<Set<string>>(new Set());
  protected readonly options = signal<Set<string>>(new Set());
  protected readonly modMode = signal<'any' | 'all'>('any');
  protected readonly moveSpeed = signal(0);
  protected readonly minItemLevel = signal(0);
  protected readonly maxReqLevel = signal(0);
  protected readonly saveName = signal('');

  /** Checked options that still apply to the chosen classes (the ones the class does not have are left out of the search). */
  protected readonly effectiveOptions = computed(() => {
    const cls = this.classes();
    return new Set([...this.options()].filter((k) => optionAllowed(cls, k.split(':')[0], k.split(':').slice(1).join(':'))));
  });

  protected allowed(group: string, id: string): boolean {
    return optionAllowed(this.classes(), group, id);
  }

  protected readonly result = computed(() =>
    buildVendorRegex({
      classes: this.classes(),
      options: this.effectiveOptions(),
      modMode: this.modMode(),
      moveSpeed: this.moveSpeed(),
      minItemLevel: this.minItemLevel(),
      maxReqLevel: this.maxReqLevel(),
      lang: this.cfg.config().ui?.gameNames === 'pt' ? 'pt' : 'en',
    }),
  );

  /* ---- Everything visible: classes, properties and modifiers with icons ---- */
  /** Which button shows the temporary confirmation. */
  protected readonly done = signal<'' | 'copy' | 'save' | 'star'>('');
  /** Search by modifier (middle column). */
  protected readonly modQuery = signal('');

  /** Thin line icons (copper) of each group, as in the wireframe. */
  protected readonly groupIcon: Record<string, string> = {
    armour: 'shirt',
    offhand: 'shield',
    weapon1h: 'sword',
    weapon2h: 'swords',
    jewellery: 'gem',
    rarity: 'gem',
    defence: 'shield',
    props: 'target',
    damage: 'flame',
    speed: 'bolt',
    res: 'shield',
    defmods: 'heart',
    skills: 'spark',
    attr: 'dumbbell',
    other: 'gem',
  };

  protected readonly propGroups = VENDOR_GROUPS.filter((g) => ['rarity', 'defence', 'props'].includes(g.id));
  /** Display order of the modifiers (catalog). */
  protected readonly modView = ['damage', 'speed', 'res', 'defmods', 'skills', 'attr', 'other']
    .map((id) => VENDOR_GROUPS.find((g) => g.id === id))
    .filter((g): g is VendorGroup => !!g);

  /** Middle column groups already filtered by the search (name in any language). */
  protected readonly modsFiltered = computed(() => {
    const q = this.modQuery().trim().toLowerCase();
    const groups = ['damage', 'defmods', 'res', 'speed', 'skills', 'attr', 'other', 'rarity', 'defence', 'props']
      .map((id) => VENDOR_GROUPS.find((g) => g.id === id))
      .filter((g): g is VendorGroup => !!g);
    const cls = this.classes();
    return groups
      .map((g) => ({ ...g, options: g.options.filter((o) => optionAllowed(cls, g.id, o.id) && (!q || o.en.toLowerCase().includes(q) || o.pt.toLowerCase().includes(q))) }))
      .filter((g) => g.options.length);
  });

  protected groupName(g: VendorGroup): string {
    return this.cfg.config().ui?.gameNames === 'pt' ? g.pt : g.en;
  }

  /** Rarity color (Normal, Magic, Rare) as in game. */
  protected rarityClass(id: string): string {
    return id === 'magic' ? 'r-magic' : id === 'rare' ? 'r-rare' : '';
  }

  protected selectedIn(kind: 'c' | 'm', g: VendorGroup): number {
    return g.options.filter((o) => (kind === 'c' ? this.classes().has(o.id) : this.isOn(g.id, o.id))).length;
  }

  protected readonly totalSelected = computed(() => this.classes().size);

  /** All options of the group checked? */
  protected allOn(kind: 'c' | 'm', g: VendorGroup): boolean {
    return g.options.length > 0 && this.selectedIn(kind, g) === g.options.length;
  }

  /** Checks all options of the group (or unchecks them, if they are all checked already). */
  protected toggleAll(kind: 'c' | 'm', g: VendorGroup): void {
    const on = !this.allOn(kind, g);
    if (kind === 'c') {
      this.classes.update((s) => {
        const n = new Set(s);
        for (const o of g.options) on ? n.add(o.id) : n.delete(o.id);
        return n;
      });
    } else {
      this.options.update((s) => {
        const n = new Set(s);
        for (const o of g.options) on ? n.add(g.id + ':' + o.id) : n.delete(g.id + ':' + o.id);
        return n;
      });
    }
  }

  /**
   * Context: with certain equipment chosen, the most useful modifiers get highlighted.
   * Nothing is hidden or reordered.
   */
  private readonly ctx = computed(() => {
    const cls = this.classes();
    const spell = ['wands', 'sceptres', 'staves', 'foci'].some((c) => cls.has(c));
    const attack = ['bows', 'crossbows', 'spears', 'claws', 'daggers', 'flails', 'maces1', 'maces2', 'qstaves', 'talismans', 'swords1', 'swords2', 'axes1', 'axes2'].some((c) => cls.has(c));
    const armour = ['helmets', 'body', 'gloves', 'boots', 'shields', 'bucklers'].some((c) => cls.has(c));
    const jewel = ['amulets', 'rings', 'belts'].some((c) => cls.has(c));
    const hot = new Set<string>();
    if (spell) ['damage:spelldmg', 'speed:cspd', 'skills:spell', 'skills:anyskill', 'defmods:mana', 'defmods:spirit'].forEach((k) => hot.add(k));
    if (attack) ['damage:flatphys', 'damage:flatele', 'damage:incphys', 'speed:aspd', 'speed:crit', 'skills:anyskill'].forEach((k) => hot.add(k));
    if (armour) ['defence:ar', 'defence:ev', 'defence:es', 'defmods:life', 'defmods:esmod'].forEach((k) => hot.add(k));
    if (jewel) ['defmods:life', 'defmods:spirit', 'attr:str', 'attr:dex', 'attr:int'].forEach((k) => hot.add(k));
    if (armour || jewel) ['res:fire', 'res:cold', 'res:light', 'res:chaos', 'res:allres'].forEach((k) => hot.add(k));
    if (cls.has('boots')) hot.add('move');
    return hot;
  });

  protected isHot(group: string, id: string): boolean {
    return this.ctx().has(group + ':' + id);
  }

  protected readonly moveHot = computed(() => this.ctx().has('move'));

  protected clearSel(kind: 'c' | 'm', id: string, group?: string): void {
    if (kind === 'c') this.toggleClass(id);
    else this.toggleOption(group ?? '', id);
  }

  /** Items chosen for the summary (with the name in the chosen language). */
  protected readonly picked = computed(() => {
    const pick = (groups: VendorGroup[], has: (g: string, id: string) => boolean, kind: 'c' | 'm') =>
      groups.flatMap((g) => g.options.filter((o) => has(g.id, o.id)).map((o) => ({ kind, group: g.id, id: o.id, name: this.label(o).main })));
    const props = ['rarity', 'defence', 'props'];
    const all = pick(VENDOR_GROUPS, (g, id) => this.isOn(g, id) && this.allowed(g, id), 'm');
    return {
      classes: pick(VENDOR_CLASSES, (_g, id) => this.classes().has(id), 'c'),
      mods: all.filter((m) => !props.includes(m.group)),
      props: all.filter((m) => props.includes(m.group)),
    };
  });

  /** Option name according to the game name preference (English, Portuguese or both). */
  protected label(o: { en: string; pt: string }): { main: string; sub: string } {
    // Game names in the chosen language (English only or Portuguese only).
    return { main: this.cfg.config().ui?.gameNames === 'pt' ? o.pt : o.en, sub: '' };
  }

  protected toggleClass(id: string): void {
    this.classes.update((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }

  protected toggleOption(group: string, id: string): void {
    const key = group + ':' + id;
    this.options.update((s) => {
      const n = new Set(s);
      n.has(key) ? n.delete(key) : n.add(key);
      return n;
    });
  }

  protected isOn(group: string, id: string): boolean {
    return this.options().has(group + ':' + id);
  }

  protected num(v: string, max = 99): number {
    const n = Math.floor(Number(v) || 0);
    return Math.max(0, Math.min(max, n));
  }

  protected resetVendor(): void {
    this.classes.set(new Set());
    this.options.set(new Set());
    this.moveSpeed.set(0);
    this.minItemLevel.set(0);
    this.maxReqLevel.set(0);
  }

  /** Suggested name: equipment and the first modifiers chosen. */
  protected readonly suggestedName = computed(() => {
    const pk = this.picked();
    const eq = pk.classes.map((c) => c.name);
    const mods = [...pk.props, ...pk.mods].map((m) => m.name);
    if (this.moveSpeed()) mods.unshift(this.i18n.t('regex.explain.move', { n: this.moveSpeed() }));
    const head = eq.length > 2 ? `${eq.slice(0, 2).join(', ')} +${eq.length - 2}` : eq.join(', ');
    const tail = mods.length > 2 ? `${mods.slice(0, 2).join(' + ')} +${mods.length - 2}` : mods.join(' + ');
    return [head, tail].filter(Boolean).join(' — ').slice(0, 80);
  });

  /** Shows the confirmation on the button for a moment (without opening a window). */
  private confirm(which: 'copy' | 'save' | 'star'): void {
    this.done.set(which);
    setTimeout(() => this.done.update((d) => (d === which ? '' : d)), 1800);
  }

  protected async copyNow(): Promise<void> {
    const text = this.result().text;
    if (!text) return;
    await bridge.clipboard.write(text);
    this.confirm('copy');
  }

  /** Saves the current search in My RegEx (typed or suggested name). Does not clear the selection. */
  protected saveVendor(fav: boolean): void {
    const text = this.result().text;
    const name = (this.saveName().trim() || this.suggestedName()).trim();
    if (!text || !name) return;
    this.cfg.update((c) => ({
      ...c,
      regex: { ...c.regex, saved: [{ id: crypto.randomUUID(), name, category: this.i18n.t('regex.vendor.category'), variants: [text], fav }, ...c.regex.saved] },
    }));
    this.confirm(fav ? 'star' : 'save');
  }

  /**
   * "What does this search find?": the current selection in plain language,
   * for those who cannot read the expression.
   */
  protected readonly explain = computed(() => {
    const names = (groups: typeof VENDOR_CLASSES, has: (g: string, id: string) => boolean) =>
      groups.flatMap((g) => g.options.filter((o) => has(g.id, o.id)).map((o) => this.label(o).main));
    const classes = names(VENDOR_CLASSES, (_g, id) => this.classes().has(id));
    const mods = names(VENDOR_GROUPS, (g, id) => this.isOn(g, id));
    if (this.moveSpeed()) mods.unshift(this.i18n.t('regex.explain.move', { n: this.moveSpeed() }));
    const extra: string[] = [];
    if (this.minItemLevel()) extra.push(this.i18n.t('regex.explain.ilvl', { n: this.minItemLevel() }));
    if (this.maxReqLevel()) extra.push(this.i18n.t('regex.explain.req', { n: this.maxReqLevel() }));
    return { classes, mods, extra };
  });

  /* ---------- Library (ready-made searches) ---------- */
  protected readonly libFilter = signal('');
  protected readonly libSection = signal<'all' | 'essentials' | 'class' | 'favs'>('all');
  protected readonly libSel = signal<string | null>(null);

  /** Library searches that are favorites (F6 menu order, which is the My RegEx order). */
  private readonly libAll = computed(() => {
    const pt = this.cfg.config().ui?.gameNames === 'pt';
    const favs = this.cfg.config().regex.saved.filter((s) => s.fav && s.variants.length);
    const order = (text: string): number => favs.findIndex((s) => s.variants.includes(text));
    // The search compares with the client text: the text comes out in the game language.
    return REGEX_LIBRARY.map((e) => {
      const text = pt ? e.textPt : e.text;
      return { ...e, ...(pt ? e.pt : e.en), text, fav: order(text) >= 0, favOrder: order(text) };
    });
  });

  protected readonly libItems = computed(() => {
    const q = this.libFilter().trim().toLowerCase();
    const sec = this.libSection();
    let list = this.libAll().filter((e) => sec === 'all' || (sec === 'favs' ? e.fav : e.section === sec));
    if (sec === 'favs') list = [...list].sort((a, b) => a.favOrder - b.favOrder);
    return list.filter((e) => !q || e.name.toLowerCase().includes(q) || e.desc.toLowerCase().includes(q) || e.text.toLowerCase().includes(q));
  });

  /** Search open in the right panel (the first of the list, if none was chosen). */
  protected readonly libCurrent = computed(() => {
    const list = this.libItems();
    return list.find((e) => e.id === this.libSel()) ?? list[0] ?? null;
  });

  /** Equipment and modifiers of the open search, with the name in the game language. */
  protected readonly libDetail = computed(() => {
    const e = this.libCurrent();
    if (!e) return null;
    const classes = VENDOR_CLASSES.flatMap((g) => g.options).filter((o) => e.sel.classes?.includes(o.id)).map((o) => this.label(o).main);
    const mods = VENDOR_GROUPS.flatMap((g) => g.options.filter((o) => e.sel.mods?.includes(g.id + ':' + o.id)).map((o) => this.label(o).main));
    if (e.sel.moveSpeed) mods.unshift(this.i18n.t('regex.lib.moveAny'));
    return { classes, mods };
  });

  constructor() {
    // Accepts #/regex?type=maps|tablet|relic|base (links, the old Maps address and tests).
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((q) => {
        const type = CATEGORIES.find((c) => c.id === q.get('type'));
        // A link to a tab without a type (the Campaign favorites) means the vendor page.
        if (type) this.category.set(type.id);
        else if (q.has('tab')) this.category.set('vendor');
      });
    // With no favorites in the library, opens on "All"; with favorites, starts on them (as in F6).
    if (this.libAll().some((e) => e.fav)) this.libSection.set('favs');
  }

  protected setLibSection(sec: 'all' | 'essentials' | 'class' | 'favs'): void {
    this.libSection.set(sec);
    this.libSel.set(null);
  }

  /** "Customize": opens the builder already with the search criteria. */
  protected customize(e: { sel: { classes?: string[]; mods?: string[]; moveSpeed?: number } }): void {
    this.classes.set(new Set(e.sel.classes ?? []));
    this.options.set(new Set(e.sel.mods ?? []));
    this.moveSpeed.set(e.sel.moveSpeed ? 10 : 0);
    this.minItemLevel.set(0);
    this.maxReqLevel.set(0);
    this.saveName.set('');
    this.tab.set('vendor');
  }

  /** Library star: saves as favorite in "My Regex" or removes the favorite. */
  protected libStar(e: { name: string; text: string; fav: boolean }): void {
    if (!e.fav) return this.saveFromLibrary(e);
    this.cfg.update((c) => ({ ...c, regex: { ...c.regex, saved: c.regex.saved.map((s) => (s.variants.includes(e.text) ? { ...s, fav: false } : s)) } }));
  }

  /** Copies a library search to "My Regex" (already as favorite). */
  protected saveFromLibrary(e: { name: string; text: string }): void {
    this.cfg.update((c) => ({
      ...c,
      regex: { ...c.regex, saved: [{ id: crypto.randomUUID(), name: e.name, category: this.i18n.t('regex.tab.library'), variants: [e.text], fav: true }, ...c.regex.saved] },
    }));
    this.flash(this.i18n.t('regex.lib.savedOk'));
  }

  /* ---------- My Regex (saved strings) ---------- */
  protected readonly savedFilter = signal('');
  protected readonly onlyFav = signal(false);
  /** Category filter ('' = all) and open filter menu. */
  protected readonly catFilter = signal('');
  protected readonly filtersOpen = signal(false);
  /** Only what this page can show: builder searches appear here just when they are favorites. */
  protected readonly categories = computed(() => {
    const shown = this.cfg.config().regex.saved.filter((s) => !s.kind || (s.fav && s.variants.length));
    return [...new Set(shown.map((s) => s.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  });
  protected readonly importing = signal<string | null>(null);
  protected readonly editing = signal<SavedString | null>(null);
  protected readonly editVariants = signal('');

  protected readonly saved = computed(() => {
    const q = this.savedFilter().trim().toLowerCase();
    return this.cfg
      .config()
      .regex.saved.filter((s) => !this.onlyFav() || s.fav)
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || s.variants.some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => Number(!!b.fav) - Number(!!a.fav));
  });

  protected readonly savedOpen = signal<Set<string>>(new Set());

  /** Quick access: favorites in F6 menu order (the first 9 get a number). */
  protected readonly quickList = computed(() => {
    const q = this.savedFilter().trim().toLowerCase();
    const cat = this.catFilter();
    const all = this.cfg.config().regex.saved.filter((s) => s.fav && s.variants.length);
    return all.filter((s) => (!q || s.name.toLowerCase().includes(q)) && (!cat || s.category === cat)).map((s) => ({ ...s, no: all.indexOf(s) + 1 }));
  });

  protected readonly otherList = computed(() => {
    const q = this.savedFilter().trim().toLowerCase();
    return this.cfg
      .config()
      .regex.saved.filter((s) => !(s.fav && s.variants.length) && !s.kind)
      .filter((s) => !this.catFilter() || s.category === this.catFilter())
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || s.variants.some((v) => v.toLowerCase().includes(q)));
  });

  protected toggleSavedRx(id: string): void {
    this.savedOpen.update((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }

  /** Moves a favorite up or down in the quick menu order. */
  protected moveFav(id: string, dir: -1 | 1): void {
    this.cfg.update((c) => {
      const list = [...c.regex.saved];
      const favIdx = list.map((s, i) => (s.fav && s.variants.length ? i : -1)).filter((i) => i >= 0);
      const pos = favIdx.findIndex((i) => list[i].id === id);
      const swap = pos + dir;
      if (pos < 0 || swap < 0 || swap >= favIdx.length) return c;
      [list[favIdx[pos]], list[favIdx[swap]]] = [list[favIdx[swap]], list[favIdx[pos]]];
      return { ...c, regex: { ...c.regex, saved: list } };
    });
  }

  /** Icon by search name (same as in the in-game quick menu). */
  protected iconFor(name: string): string {
    const n = name.toLowerCase();
    if (/bota|boot|moviment|movement|speed/.test(n)) return 'route';
    if (/resist|armou?r|armadura|escudo|shield|defes/.test(n)) return 'shield';
    if (/vida|life|heart/.test(n)) return 'heart';
    if (/mana|spirit|esp[ií]rito/.test(n)) return 'drop';
    if (/gema|gem|n[ií]vel|level|skill|habilidade/.test(n)) return 'gem';
    if (/arma|weapon|bow|arco|sword|espada|dano|damage/.test(n)) return 'sword';
    return 'bookmark';
  }

  protected readonly dragId = signal<string | null>(null);

  /** Number (1–9) of the favorite in the in-game quick menu: follows the list order. */
  protected favNo(id: string): number {
    const favs = this.cfg.config().regex.saved.filter((x) => x.fav && x.variants.length);
    const i = favs.findIndex((x) => x.id === id);
    return i >= 0 && i < 9 ? i + 1 : 0;
  }

  /** Drags a card before another: the order sets the quick menu numbers. */
  protected dropOn(targetId: string): void {
    const from = this.dragId();
    this.dragId.set(null);
    if (!from || from === targetId) return;
    this.cfg.update((c) => {
      const list = [...c.regex.saved];
      const i = list.findIndex((s) => s.id === from);
      if (i < 0) return c;
      const [moved] = list.splice(i, 1);
      const j = list.findIndex((s) => s.id === targetId);
      list.splice(j < 0 ? list.length : j, 0, moved);
      return { ...c, regex: { ...c.regex, saved: list } };
    });
  }

  protected toggleFav(id: string): void {
    this.cfg.update((c) => ({ ...c, regex: { ...c.regex, saved: c.regex.saved.map((s) => (s.id === id ? { ...s, fav: !s.fav } : s)) } }));
  }

  /** Whole collection as text (to share along with build guides). */
  protected async exportCollection(): Promise<void> {
    const items = this.cfg.config().regex.saved.map(({ name, category, variants, fav, kind }) => ({ name, category, variants, fav: !!fav, kind }));
    await bridge.clipboard.write(JSON.stringify({ app: 'guia-do-exilado', kind: 'regex-collection', items }));
    this.flash(this.i18n.t('regex.saved.exported'));
  }

  protected importCollection(): void {
    try {
      const o = JSON.parse((this.importing() ?? '').trim());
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
      this.importing.set(null);
      this.flash(this.i18n.t('regex.saved.imported', { n: items.length }));
    } catch {
      this.flash(this.i18n.t('regex.saved.importBad'));
    }
  }

  protected newString(): void {
    this.editing.set({ id: '', name: '', category: '', variants: [] });
    this.editVariants.set('');
  }

  protected edit(s: SavedString): void {
    this.editing.set({ ...s });
    this.editVariants.set(s.variants.join('\n'));
  }

  protected patchEditing(field: 'name' | 'category', value: string): void {
    this.editing.update((e) => (e ? { ...e, [field]: value } : e));
  }

  protected saveEditing(): void {
    const e = this.editing();
    if (!e || !e.name.trim()) return;
    const variants = this.editVariants()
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
    this.editing.set(null);
  }

  protected deleteSaved(id: string): void {
    this.cfg.update((c) => ({ ...c, regex: { ...c.regex, saved: c.regex.saved.filter((s) => s.id !== id) } }));
  }

  protected variantLines(): string[] {
    return this.editVariants().split(/\r?\n/);
  }

  /* ---------- Shared ---------- */
  protected async copy(text: string): Promise<void> {
    await bridge.clipboard.write(text);
    this.toast.set(this.i18n.t('regex.copied'));
    setTimeout(() => this.toast.set(''), 2200);
  }

  private flash(msg: string): void {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(''), 2200);
  }
}
