// Materials column: sections of currencies, essences, bones, runes and omens.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { CraftDataService } from './craft-data.service';
import { CURRENCIES, FLUXES, OMENS, essenceType, maxSockets } from './craft-engine';
import type { Material, Omen } from './craft-types';
import { CraftState, Group } from './craft.state';

type MatTab = 'currencies' | 'essences' | 'desecrate' | 'alloys' | 'fluxes' | 'sockets' | 'omens';

@Component({
  selector: 'app-craft-materials',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './craft-materials.component.html',
  styleUrls: ['./shared.scss', './craft-materials.component.scss'],
})
export class CraftMaterialsComponent {
  protected readonly cd = inject(CraftDataService);
  protected readonly state = inject(CraftState);

  /** Collapses or expands a section. With an active search, everything stays open to show the results. */
  protected toggleSection(id: string): void {
    this.state.collapsed.update((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
    try {
      localStorage.setItem('gde.craft.collapsed', JSON.stringify([...this.state.collapsed()]));
    } catch {
      /* no storage: only holds for this session */
    }
  }

  protected isCollapsed(id: string): boolean {
    return !this.state.matQuery().trim() && this.state.collapsed().has(id);
  }

  /** One icon per group; the tiers (Lesser, Normal, Greater, Perfect...) are on the buttons of the detail panel. */
  private groupsOf(tab: MatTab): Group[] {
    switch (tab) {
      case 'currencies':
        return CraftState.group(CURRENCIES, (m) => m.action);
      case 'essences':
        return CraftState.group(this.state.essenceMats(), (m) => essenceType(m.name));
      case 'desecrate':
        return this.state.bones().length ? [{ key: 'bones', list: this.state.bones() }] : [];
      case 'alloys':
        return CraftState.group(this.state.alloyMats(), (m) => m.name);
      case 'fluxes':
        return FLUXES.map((m) => ({ key: m.id, list: [m] }));
      case 'sockets':
        return CraftState.group(this.state.socketMats(), (m) => essenceType(m.name));
      default:
        return [];
    }
  }

  /** Material tabs that exist for the class (without sockets, without alloys, etc.). */
  protected readonly tabs = computed(() => {
    const d = this.state.data();
    const t: { id: MatTab; label: string; icon: string[] }[] = [{ id: 'currencies', label: 'craft.currencies', icon: ['Chaos Orb'] }];
    const first = (names: (string | undefined)[]) => names.filter(Boolean) as string[];
    t.push({ id: 'essences', label: 'craft.essences', icon: first([...this.state.essenceMats().map((m) => m.name), 'Essence of Abrasion']) });
    t.push({ id: 'desecrate', label: 'craft.desecrate', icon: first([this.state.bones()[1]?.name, 'Preserved Rib']) });
    if (this.state.alloyMats().length) t.push({ id: 'alloys', label: 'craft.alloys', icon: first([this.state.alloyMats()[0].name]) });
    t.push({ id: 'fluxes', label: 'craft.fluxes', icon: ['Blazing Flux'] });
    if (d && maxSockets(d) > 0 && this.state.socketMats().length) t.push({ id: 'sockets', label: 'craft.augments', icon: first([...this.state.socketMats().map((m) => m.name), 'Desert Rune']) });
    t.push({ id: 'omens', label: 'craft.omens', icon: ['Omen of Whittling'] });
    return t;
  });

  /** All material sections at once (no tabs), filtered by the search. */
  protected readonly sections = computed(() => {
    const q = this.state.matQuery().trim().toLowerCase();
    const hit = (n: string): boolean => !q || n.toLowerCase().includes(q) || this.state.shown(n).toLowerCase().includes(q);
    const out: { id: MatTab; label: string; icon: string[]; groups: Group[]; omens: Omen[] }[] = [];
    for (const t of this.tabs()) {
      if (t.id === 'omens') {
        const omens = this.omenList().filter((o) => hit(o.name));
        if (omens.length) out.push({ ...t, groups: [], omens });
        continue;
      }
      const groups = this.groupsOf(t.id).filter((g) => g.list.some((m) => hit(m.name)));
      if (groups.length) out.push({ ...t, groups, omens: [] });
    }
    return out;
  });

  protected readonly omenList = computed(() => OMENS);

  /** Group icon: the first one that exists among the material tiers. */
  protected groupIcon(g: Group): string {
    this.cd.info();
    const order = [...g.list].sort((a, b) => (a.tier === 'normal' ? -1 : 0) - (b.tier === 'normal' ? -1 : 0));
    return this.cd.iconAny(order.map((m) => m.name));
  }

  /** Click on a material icon: picks (or drops) the material; the icon starts following the mouse. */
  protected choose(m: Material, ev?: MouseEvent): void {
    if (ev) {
      this.state.mx = ev.clientX;
      this.state.my = ev.clientY;
    }
    this.state.sel.set(this.state.sel()?.id === m.id ? null : m);
  }

  protected chooseGroup(g: Group, ev: MouseEvent): void {
    const keep = this.state.sel() && g.list.some((m) => m.id === this.state.sel()!.id);
    this.choose(keep ? this.state.sel()! : (g.list.find((m) => m.tier === 'normal') ?? g.list[0]), ev);
  }

  /** Turns an omen on/off. The ones that do not serve the same currency and the opposite side (Sinistral x Dextral) are removed. */
  protected chooseOmen(o: Omen): void {
    const cur = this.state.omens();
    if (cur.some((x) => x.id === o.id)) {
      this.state.omens.set(cur.filter((x) => x.id !== o.id));
      return;
    }
    const side = o.effect === 'sinistral' || o.effect === 'dextral';
    this.state.omens.set([...cur.filter((x) => x.actions.some((a) => o.actions.includes(a)) && !(side && (x.effect === 'sinistral' || x.effect === 'dextral'))), o]);
  }

  protected omenOn(o: Omen): boolean {
    return this.state.omens().some((x) => x.id === o.id);
  }

  protected clearOmens(): void {
    this.state.omens.set([]);
  }

  protected tierShort(m: Material): string {
    return this.state.tierLabel(m).charAt(0).toUpperCase();
  }

  protected groupSelected(g: Group): boolean {
    const s = this.state.sel();
    return !!s && g.list.some((m) => m.id === s.id);
  }

  protected groupBlocked(g: Group): boolean {
    return g.list.every((m) => this.state.blocked().has(m.id));
  }
}
