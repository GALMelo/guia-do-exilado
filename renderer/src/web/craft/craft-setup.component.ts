// Item setup: class, base, item level and sockets.
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { I18n, TPipe } from '../i18n/i18n';
import { SelectComponent, SelectOption } from '../ui/select.component';
import { CraftDataService } from './craft-data.service';
import { isBound, maxSockets } from './craft-engine';
import { CraftState } from './craft.state';

@Component({
  selector: 'app-craft-setup',
  host: { style: 'display: contents' },
  imports: [TPipe, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './craft-setup.component.html',
  styleUrls: ['./shared.scss', './craft-setup.component.scss'],
})
export class CraftSetupComponent {
  protected readonly cd = inject(CraftDataService);
  protected readonly i18n = inject(I18n);
  protected readonly state = inject(CraftState);

  protected readonly classOptions = computed<SelectOption[]>(() => (this.cd.index()?.classes ?? []).map((c) => ({ value: c.slug, label: this.i18n.t('craft.class.' + c.slug) })));

  protected readonly baseOptions = computed<SelectOption[]>(() => {
    const d = this.state.data();
    if (!d) return [];
    return [...d.bases].sort((a, b) => b.lvl - a.lvl).map((b) => ({ value: b.name, label: (this.state.lang() === 'pt' ? b.pt : b.name) + (b.lvl ? ` (${b.lvl})` : '') }));
  });

  protected readonly socketMax = computed(() => (this.state.data() ? maxSockets(this.state.data()!) : 0));

  protected pickBase(name: string): void {
    this.state.baseName.set(name);
    this.state.resetItem();
  }

  protected setIlvl(v: string): void {
    const n = Math.max(1, Math.min(100, Math.round(Number(v)) || 82));
    this.state.ilvl.set(n);
    const it = this.state.item();
    if (it) this.state.item.set({ ...it, ilvl: n });
  }

  protected setSockets(v: string): void {
    const it = this.state.item();
    if (!it) return;
    const bound = it.socketed.filter(isBound).length;
    const n = Math.max(bound, Math.min(this.socketMax(), Math.round(Number(v)) || 0));
    this.state.item.set({ ...it, sockets: n, socketed: [...it.socketed.filter(isBound), ...it.socketed.filter((s) => !isBound(s))].slice(0, n) });
  }
}
