import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { bridge } from '../../core/bridge';
import { ConfigService } from '../../core/config.service';
import { I18n, TPipe } from '../../core/i18n/i18n';
import type { SavedString } from '../../core/models';
import { IconComponent } from '../../shared/icon.component';
import { SelectComponent, SelectOption } from '../../shared/select.component';
import { SEARCH_LIMIT } from './regex';
import { RegexBase, StatLine, buildModSearch, hasMin, modTokens, numberAtLeast, statLines } from './mod-regex';
import { ModKind, ModRegexState, emptySelection } from './mod-regex.state';
import { VENDOR_CLASSES, VENDOR_GROUPS, VendorOption, optPattern } from './vendor-regex';

const ATTRS = ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'];
/** Item classes of the base builder: the vendor ones plus those only found as drops. */
const BASE_CLASSES: VendorOption[] = [
  ...VENDOR_CLASSES.flatMap((g) => g.options),
  { id: 'jewels', en: 'Jewels', pt: 'Joias', pattern: 's: je', ptPattern: 'm: jo' },
  { id: 'lflasks', en: 'Life Flasks', pt: 'Frascos de Vida', pattern: 's: life f', ptPattern: 'm: frascos de v' },
  { id: 'mflasks', en: 'Mana Flasks', pt: 'Frascos de Mana', pattern: 's: mana f', ptPattern: 'm: frascos de m' },
  { id: 'charms', en: 'Charms', pt: 'Patuás', pattern: 's: char', ptPattern: 'm: patu' },
];
const RARITIES: Record<ModKind, string[]> = { tablet: ['rare', 'magic', 'normal'], relic: [], base: ['rare', 'magic', 'normal'] };

/**
 * Regex builder for tablets, relics and item bases, with its own saved list.
 * Like the other builders it only copies the search to the clipboard.
 */
@Component({
  selector: 'app-mod-regex',
  imports: [TPipe, IconComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mod-regex.component.html',
  styleUrls: ['./regex.component.scss', './mod-regex.component.scss'],
})
export class ModRegexComponent implements OnInit {
  readonly kind = input.required<ModKind>();

  private cfg = inject(ConfigService);
  private i18n = inject(I18n);
  private state = inject(ModRegexState);

  protected readonly limit = SEARCH_LIMIT;
  protected readonly attrs = ATTRS;
  protected readonly tab = signal<'create' | 'saved'>('create');

  /** Opens on Saved when this category already has searches. */
  ngOnInit(): void {
    if (this.cfg.config().regex.saved.some((s) => s.kind === this.kind())) this.tab.set('saved');
  }

  protected readonly sel = computed(() => this.state.selections()[this.kind()]);
  private readonly lang = computed<'en' | 'pt'>(() => (this.cfg.config().ui?.gameNames === 'pt' ? 'pt' : 'en'));
  private readonly fileId = computed(() => (this.kind() === 'base' ? this.sel().cls : this.kind()));
  protected readonly data = computed(() => this.state.data(this.fileId()));

  protected readonly classOptions = computed<SelectOption[]>(() =>
    BASE_CLASSES.map((c) => ({ value: c.id, label: this.lang() === 'pt' ? c.pt : c.en })),
  );

  protected readonly rarities = computed(() => {
    const group = VENDOR_GROUPS.find((g) => g.id === 'rarity');
    return RARITIES[this.kind()].map((id) => group!.options.find((o) => o.id === id)!);
  });

  protected name(o: { en: string; pt: string }): string {
    return this.lang() === 'pt' ? o.pt : o.en;
  }

  /** Short label of a tablet or relic type (the full name is long and repeated). */
  protected typeName(b: RegexBase): string {
    return this.name(b)
      .replace(/^Relíquia: |^Tábua (de |do |da )?| (Tablet|Relic)$/g, '')
      .replace(/^./, (c) => c.toUpperCase());
  }

  /* ---------- Item bases ---------- */
  protected readonly baseQuery = signal('');
  /** Armour classes split their bases by attribute. */
  protected readonly hasAttrs = computed(() => this.kind() === 'base' && !!this.data()?.bases.some((b) => b.sub));
  protected readonly usedAttrs = computed(() => ATTRS.filter((a) => this.data()?.bases.some((b) => b.sub === a)));
  protected readonly baseList = computed(() => {
    const q = this.baseQuery().trim().toLowerCase();
    const attr = this.sel().attr;
    return (this.data()?.bases ?? []).filter((b) => (!attr || b.sub === attr) && (!q || this.name(b).toLowerCase().includes(q)));
  });
  private readonly chosenBases = computed(() => (this.data()?.bases ?? []).filter((b) => this.sel().bases.includes(b.en)));

  /* ---------- Modifiers ---------- */
  protected readonly modQuery = signal('');
  private readonly lines = computed(() => {
    const d = this.data();
    return d ? statLines(d) : [];
  });
  /** Only the stats the chosen types, bases or attribute can have. */
  private readonly possible = computed(() => {
    const subs = new Set(this.chosenBases().map((b) => b.sub).filter(Boolean));
    if (!subs.size && this.sel().attr) subs.add(this.sel().attr);
    return this.lines().filter((l) => !subs.size || !l.subs.length || l.subs.some((s) => subs.has(s)));
  });
  protected readonly groups = computed(() => {
    const q = this.modQuery().trim().toLowerCase();
    const list = this.possible()
      .filter((l) => !q || l.en.toLowerCase().includes(q) || l.pt.toLowerCase().includes(q))
      .sort((a, b) => this.statName(a).localeCompare(this.statName(b), this.lang()));
    return [1, 2].map((gen) => ({ gen, list: list.filter((l) => l.gen === gen) })).filter((g) => g.list.length);
  });
  protected readonly picked = computed(() => this.possible().filter((l) => l.key in this.sel().mods));

  protected statName(l: StatLine): string {
    return this.name(l);
  }
  protected readonly canMin = hasMin;

  protected readonly needBoth = computed(() => {
    const picked = this.picked();
    return this.sel().mode === 'affix' && picked.length > 0 && !(picked.some((l) => l.gen === 1) && picked.some((l) => l.gen === 2));
  });
  protected readonly failed = computed(() => this.state.failed(this.fileId()));
  protected retry(): void {
    this.state.retry(this.fileId());
  }

  /* ---------- Result ---------- */
  private readonly tokens = computed(() => {
    const d = this.data();
    return d ? modTokens(d, this.lang()) : null;
  });

  protected readonly result = computed(() => {
    const tokens = this.tokens();
    const s = this.sel();
    const kind = this.kind();
    if (!tokens) return { text: '', over: false };
    const lang = this.lang();
    const required: string[] = [];
    const bases = this.chosenBases();
    if (bases.length) required.push(bases.map((b) => tokens.base(b.en)).join('|'));
    // A base token is only unique inside its class ("gold" is also in other items), so the class always goes along.
    if (kind === 'base') {
      const cls = BASE_CLASSES.find((c) => c.id === s.cls);
      if (cls) required.push(optPattern(cls, lang));
    }
    required.push(this.rarities().filter((r) => s.rarity.includes(r.id)).map((r) => optPattern(r, lang)).join('|'));
    if (kind === 'tablet' && s.minUses > 0) {
      required.push(lang === 'pt' ? `restam ${numberAtLeast(s.minUses)} util` : `${numberAtLeast(s.minUses)} uses rem`);
    }
    if (kind === 'base' && s.minItemLevel > 0) {
      required.push(`${lang === 'pt' ? 'do item: ' : 'm level: '}${numberAtLeast(s.minItemLevel)}`);
    }
    const picked = this.picked().map((l) => ({ key: l.key, gen: l.gen, min: s.mods[l.key] }));
    // "1 of each" needs both sides: with only one, the search would be a plain "any of these".
    if (this.needBoth()) return { text: '', over: false };
    // A class alone (nothing chosen) is not worth a search.
    const something = picked.length || bases.length || s.rarity.length || s.minUses || s.minItemLevel;
    return something ? buildModSearch({ required, picked, mode: s.mode }, tokens) : { text: '', over: false };
  });

  /* ---------- Choices ---------- */
  protected setClass(cls: string): void {
    this.state.patch('base', emptySelection(cls));
    this.baseQuery.set('');
    this.modQuery.set('');
  }

  protected toggle(field: 'bases' | 'rarity', id: string): void {
    const list = this.sel()[field];
    this.state.patch(this.kind(), { [field]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] });
  }

  protected setAttr(attr: string): void {
    this.state.patch(this.kind(), { attr, bases: [] });
  }

  protected toggleMod(key: string): void {
    const mods = { ...this.sel().mods };
    if (key in mods) delete mods[key];
    else mods[key] = 0;
    this.state.patch(this.kind(), { mods });
  }

  protected setMin(key: string, value: string): void {
    this.state.patch(this.kind(), { mods: { ...this.sel().mods, [key]: this.num(value, 9999) } });
  }

  protected setMode(mode: 'any' | 'all' | 'affix'): void {
    this.state.patch(this.kind(), { mode });
  }

  protected setNumber(field: 'minUses' | 'minItemLevel', value: string): void {
    this.state.patch(this.kind(), { [field]: this.num(value, 100) });
  }

  private num(v: string, max: number): number {
    return Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  }

  protected reset(): void {
    this.state.patch(this.kind(), emptySelection(this.sel().cls));
  }

  /* ---------- Copy and save ---------- */
  protected readonly done = signal<'' | 'copy' | 'save' | 'star'>('');
  protected readonly saveName = signal('');
  protected readonly toast = signal('');

  private readonly category = computed(() => this.i18n.t('regex.cat.' + this.kind()));

  protected readonly suggestedName = computed(() => {
    const head = this.chosenBases().map((b) => (this.kind() === 'base' ? this.name(b) : this.typeName(b)));
    if (!head.length && this.kind() === 'base') head.push(this.classOptions().find((c) => c.value === this.sel().cls)?.label ?? '');
    const mods = this.picked().map((l) => this.statName(l));
    const short = (l: string[], sep: string) => (l.length > 2 ? `${l.slice(0, 2).join(sep)} +${l.length - 2}` : l.join(sep));
    return [short(head, ', '), short(mods, ' + ')].filter(Boolean).join(' — ').slice(0, 80) || this.category();
  });

  private confirm(which: 'copy' | 'save' | 'star'): void {
    this.done.set(which);
    setTimeout(() => this.done.update((d) => (d === which ? '' : d)), 1800);
  }

  protected async copyNow(): Promise<void> {
    if (!this.result().text) return;
    await bridge.clipboard.write(this.result().text);
    this.confirm('copy');
  }

  protected save(fav: boolean): void {
    const text = this.result().text;
    if (!text) return;
    const item: SavedString = { id: crypto.randomUUID(), kind: this.kind(), name: this.saveName().trim() || this.suggestedName(), category: this.category(), variants: [text], fav };
    this.cfg.update((c) => ({ ...c, regex: { ...c.regex, saved: [item, ...c.regex.saved] } }));
    this.confirm(fav ? 'star' : 'save');
  }

  /* ---------- Saved ---------- */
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
