// Waystone: risk badge, main numbers and the modifiers that matter.
import { ChangeDetectionStrategy, Component, Input, computed, inject } from '@angular/core';
import type { MapInfo } from '../../parser/map-parser';
import { DataService } from '../background/data.service';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { ItemInfoState } from './item-info.state';
import { ItemMapModsComponent } from './item-map-mods.component';

@Component({
  selector: 'app-item-verdict',
  host: { style: 'display: contents' },
  imports: [TPipe, IconComponent, ItemMapModsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './item-verdict.component.html',
  styleUrls: ['./shared.scss', './item-verdict.component.scss'],
})
export class ItemVerdictComponent {
  private data = inject(DataService);
  protected readonly state = inject(ItemInfoState);
  @Input({ required: true }) mp!: MapInfo;

  /** "Waystone", in the game language. */
  protected wayName(): string {
    return this.data.gameName('Waystone', 'items');
  }

  /** Names of the dangerous modifiers, for High risk. */
  protected keyNames(): string {
    return this.state.verdict().key.map((m) => m.label).join(' • ');
  }

  /** How many farm criteria (stars) the waystone meets. */
  protected readonly farmHits = computed(() => (this.state.mapInfo()?.mods ?? []).filter((m) => (m.interest ?? 0) > 0).length);

  /** The three numbers that matter most, in mockup order: rarity, rare monsters and waystones. */
  protected readonly stats = computed(() => {
    const mp = this.state.mapInfo();
    if (!mp) return [];
    const want: [string, string][] = [
      ['Item Rarity', this.data.term('stat.rarity')],
      ['Monster Rarity', this.data.term('stat.rares')],
      ['Waystone Drop Chance', this.data.term('stat.waystones')],
    ];
    return want
      .map(([prop, label]) => ({ s: mp.summary.find((x) => x.prop === prop), label }))
      .filter((x) => !!x.s)
      .map((x) => ({ label: x.label, value: x.s!.value, ok: x.s!.ok }));
  });

  protected term(key: string): string {
    return this.data.term(key);
  }
}
