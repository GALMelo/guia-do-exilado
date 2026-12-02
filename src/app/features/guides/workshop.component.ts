import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DataService } from '../../core/data.service';
import { GuideIconsService } from './guide-icons.service';
import { I18n, TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';

type Kind = 'prefix' | 'suffix';
type Rarity = 'normal' | 'magic' | 'rare';

interface Mod {
  key: string;
  kind: Kind;
  text: string;
}

/** Illustrative modifiers (not the real ones of the game, nor with the real weights). */
const POOL: { key: string; kind: Kind; make: () => string }[] = [
  { key: 'life', kind: 'prefix', make: () => `+${r(20, 70)} to maximum Life` },
  { key: 'armour', kind: 'prefix', make: () => `+${r(30, 120)} to Armour` },
  { key: 'incarmour', kind: 'prefix', make: () => `${r(15, 60)}% increased Armour` },
  { key: 'evasion', kind: 'prefix', make: () => `+${r(30, 120)} to Evasion Rating` },
  { key: 'firedmg', kind: 'prefix', make: () => `Adds ${r(3, 12)} to ${r(14, 30)} Fire damage to Attacks` },
  { key: 'fireres', kind: 'suffix', make: () => `+${r(10, 40)}% to Fire Resistance` },
  { key: 'coldres', kind: 'suffix', make: () => `+${r(10, 40)}% to Cold Resistance` },
  { key: 'lightres', kind: 'suffix', make: () => `+${r(10, 40)}% to Lightning Resistance` },
  { key: 'str', kind: 'suffix', make: () => `+${r(8, 30)} to Strength` },
  { key: 'speed', kind: 'suffix', make: () => `${r(4, 14)}% increased Attack Speed` },
];

const BASES = ['Iron Gauntlets', 'Plate Gauntlets', 'Steel Gauntlets', 'Strapped Mitts'];

function r(a: number, b: number): number {
  return a + Math.floor(Math.random() * (b - a + 1));
}
function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

interface Orb {
  id: string;
  name: string;
  short: string;
}
const ORBS: Orb[] = [
  { id: 'transmute', name: 'Orb of Transmutation', short: 'Transmutation' },
  { id: 'augment', name: 'Orb of Augmentation', short: 'Augmentation' },
  { id: 'regal', name: 'Regal Orb', short: 'Regal' },
  { id: 'alchemy', name: 'Orb of Alchemy', short: 'Alchemy' },
  { id: 'exalt', name: 'Exalted Orb', short: 'Exalted' },
  { id: 'chaos', name: 'Chaos Orb', short: 'Chaos' },
  { id: 'annul', name: 'Orb of Annulment', short: 'Annulment' },
  { id: 'divine', name: 'Divine Orb', short: 'Divine' },
];

/**
 * Crafting simulator: a practice item to try the basic currencies without spending anything in game.
 * Modifiers and values are illustrative; the slot rules (1+1 on magic, 3+3 on rare) follow the game.
 */
@Component({
  selector: 'app-workshop',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ws">
      <header>
        <h3><app-icon name="hammer" [size]="22" [stroke]="1.7" /> {{ 'guides.ws.title' | t }}</h3>
        <button class="new" (click)="reset()"><app-icon name="reset" [size]="16" /> {{ 'guides.ws.new' | t }}</button>
      </header>

      <div class="item" [class]="'r-' + rarity()">
        <div class="name">{{ base() }}</div>
        <div class="meta">{{ rarityLabel() }} · {{ mods().length }} {{ 'guides.ws.mods' | t }}</div>
        <div class="mods">
          @for (m of mods(); track m.text) {
            <div class="mod"><i [class]="m.kind">{{ m.kind === 'prefix' ? 'P' : 'S' }}</i><span>{{ m.text }}</span></div>
          } @empty {
            <div class="mod none">{{ 'guides.ws.none' | t }}</div>
          }
        </div>
        <div class="slots">
          {{ 'guides.ws.prefixes' | t }} {{ count('prefix') }}/{{ cap().p }} · {{ 'guides.ws.suffixes' | t }} {{ count('suffix') }}/{{ cap().s }}
        </div>
      </div>

      <span class="cap-title">{{ 'guides.ws.currencies' | t }}</span>
      <div class="orbs">
        @for (o of orbs; track o.id) {
          <button [disabled]="!!why(o.id)" [title]="why(o.id)" (click)="use(o.id)">
            @if (icons.icon(o.name); as src) {
              <img [src]="src" alt="" />
            } @else {
              <i class="ph"></i>
            }
            <span>{{ orbName(o) }}</span>
            <small>× {{ used()[o.id] || 0 }}</small>
          </button>
        }
      </div>

      <div class="log">
        <b>{{ log() || ('guides.ws.hint' | t) }}</b>
        <span>{{ 'guides.ws.used' | t }}: {{ total() }}</span>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .ws {
      padding: 20px 22px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: #130f0b;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      h3 {
        margin: 0;
        display: flex;
        align-items: center;
        gap: 10px;
        font-family: var(--font-body);
        font-size: var(--fs-xl);
        font-weight: 600;
        color: #f4ebde;
        app-icon {
          color: var(--copper-2);
        }
      }
    }
    .new {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 16px;
      border: 1px solid var(--line);
      border-radius: 999px;
      background: transparent;
      color: var(--text);
      font: inherit;
      cursor: pointer;
      &:hover {
        border-color: var(--copper);
        color: var(--copper-2);
      }
    }
    .item {
      padding: 16px 20px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: #0d0a08;
      text-align: center;
      &.r-magic {
        border-color: #3d4a8a;
        background: #0f1224;
        .name {
          color: #9aa6ff;
        }
      }
      &.r-rare {
        border-color: #8a7a2c;
        background: #17140a;
        .name {
          color: #f0d36a;
        }
      }
      .name {
        font-size: var(--fs-2xl);
        font-weight: 600;
        color: #f1e6d4;
      }
      .meta {
        color: var(--muted);
        margin-bottom: 8px;
      }
      .mods {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 10px 0;
        border-top: 1px solid rgba(255, 255, 255, 0.08);
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }
      .mod {
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 10px;
        color: #a7b5ff;
        &.none {
          color: var(--muted);
        }
        i {
          font-style: normal;
          font-size: var(--fs-xs);
          padding: 1px 7px;
          border-radius: 6px;
          background: rgba(255, 255, 255, 0.08);
          color: var(--muted);
        }
      }
      .r-rare .mod,
      &.r-rare .mod {
        color: #e8d9a0;
      }
      .slots {
        margin-top: 8px;
        color: var(--muted);
        font-size: var(--fs-sm);
      }
    }
    .cap-title {
      font-size: var(--fs-xs);
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #c9a27a;
    }
    .orbs {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      button {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        padding: 12px 6px 10px;
        border: 1px solid var(--line);
        border-radius: 12px;
        background: #1a1510;
        color: var(--text);
        font: inherit;
        cursor: pointer;
        img,
        .ph {
          width: 52px;
          height: 52px;
          object-fit: contain;
          border-radius: 12px;
        }
        .ph {
          background: var(--bg-2);
          border: 1px solid var(--line);
        }
        small {
          color: var(--muted);
        }
        &:hover:not(:disabled) {
          border-color: var(--copper);
          background: #22190f;
        }
        &:disabled {
          opacity: 0.35;
          cursor: not-allowed;
        }
      }
    }
    .log {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 16px;
      border-radius: 10px;
      background: #1a1510;
      color: var(--text-2);
      b {
        font-weight: 500;
        color: #f0dcb4;
      }
      span {
        color: var(--muted);
        white-space: nowrap;
      }
    }
  `,
})
export class WorkshopComponent {
  protected icons = inject(GuideIconsService);
  private game = inject(DataService);
  private i18n = inject(I18n);
  protected readonly orbs = ORBS;

  protected orbName(o: { name: string; short: string }): string {
    return this.game.namesMode() === 'pt' ? this.game.gameName(o.name) : o.short;
  }

  protected readonly base = signal(pick(BASES));
  protected readonly rarity = signal<Rarity>('normal');
  protected readonly mods = signal<Mod[]>([]);
  protected readonly log = signal('');
  protected readonly used = signal<Record<string, number>>({});
  protected readonly total = computed(() => Object.values(this.used()).reduce((a, b) => a + b, 0));

  constructor() {
    this.icons.load();
  }

  protected rarityLabel(): string {
    return this.game.term('rarity.' + this.rarity());
  }

  protected cap(): { p: number; s: number } {
    return this.rarity() === 'rare' ? { p: 3, s: 3 } : this.rarity() === 'magic' ? { p: 1, s: 1 } : { p: 0, s: 0 };
  }

  protected count(kind: Kind): number {
    return this.mods().filter((m) => m.kind === kind).length;
  }

  /** Reason why the orb cannot be used now (empty = it can). */
  protected why(id: string): string {
    const rar = this.rarity();
    const n = this.mods().length;
    switch (id) {
      case 'transmute':
        return rar === 'normal' ? '' : this.i18n.t('ws.why.normal');
      case 'augment':
        return rar !== 'magic' ? this.i18n.t('ws.why.magic') : n >= 2 ? this.i18n.t('ws.why.magicFull') : '';
      case 'regal':
        return rar === 'magic' ? '' : this.i18n.t('ws.why.magic');
      case 'alchemy':
        return rar === 'rare' ? this.i18n.t('ws.why.normalOrMagic') : '';
      case 'exalt':
        return rar !== 'rare' ? this.i18n.t('ws.why.rare') : n >= 6 ? this.i18n.t('ws.why.rareFull') : '';
      case 'chaos':
        return rar === 'rare' ? '' : this.i18n.t('ws.why.rare');
      case 'annul':
        return rar === 'normal' || n === 0 ? this.i18n.t('ws.why.noMods') : '';
      case 'divine':
        return n === 0 ? this.i18n.t('ws.why.noMods') : '';
    }
    return '';
  }

  /** Adds 1 random modifier that fits the free slots (returns false if it does not fit). */
  private addOne(list: Mod[], rarity: Rarity): Mod[] | null {
    const cap = rarity === 'rare' ? { p: 3, s: 3 } : { p: 1, s: 1 };
    const have = new Set(list.map((m) => m.key));
    const pCount = list.filter((m) => m.kind === 'prefix').length;
    const sCount = list.filter((m) => m.kind === 'suffix').length;
    const options = POOL.filter((m) => !have.has(m.key) && (m.kind === 'prefix' ? pCount < cap.p : sCount < cap.s));
    if (!options.length) return null;
    const o = pick(options);
    return [...list, { key: o.key, kind: o.kind, text: o.make() }];
  }

  protected use(id: string): void {
    if (this.why(id)) return;
    let rar = this.rarity();
    let list = [...this.mods()];
    let msg = '';
    switch (id) {
      case 'transmute':
        rar = 'magic';
        list = this.addOne([], 'magic') ?? [];
        msg = this.i18n.t('ws.msg.transmute');
        break;
      case 'augment':
        list = this.addOne(list, 'magic') ?? list;
        msg = this.i18n.t('ws.msg.augment');
        break;
      case 'regal':
        rar = 'rare';
        list = this.addOne(list, 'rare') ?? list;
        msg = this.i18n.t('ws.msg.regal');
        break;
      case 'alchemy': {
        rar = 'rare';
        let out: Mod[] = [];
        for (let i = 0; i < 4; i++) out = this.addOne(out, 'rare') ?? out;
        list = out;
        msg = this.i18n.t('ws.msg.alchemy');
        break;
      }
      case 'exalt':
        list = this.addOne(list, 'rare') ?? list;
        msg = this.i18n.t('ws.msg.exalt');
        break;
      case 'chaos': {
        const i = Math.floor(Math.random() * list.length);
        const removed = list[i];
        list.splice(i, 1);
        list = this.addOne(list, 'rare') ?? [...list, removed];
        msg = this.i18n.t('ws.msg.chaos');
        break;
      }
      case 'annul': {
        const i = Math.floor(Math.random() * list.length);
        const removed = list[i];
        list.splice(i, 1);
        msg = this.i18n.t('ws.msg.annul', { text: removed.text });
        break;
      }
      case 'divine': {
        list = list.map((m) => ({ ...m, text: POOL.find((p) => p.key === m.key)?.make() ?? m.text }));
        msg = this.i18n.t('ws.msg.divine');
        break;
      }
    }
    this.rarity.set(rar);
    this.mods.set(list);
    this.log.set(msg);
    this.used.update((u) => ({ ...u, [id]: (u[id] ?? 0) + 1 }));
  }

  protected reset(): void {
    this.base.set(pick(BASES));
    this.rarity.set('normal');
    this.mods.set([]);
    this.log.set('');
    this.used.set({});
  }
}
