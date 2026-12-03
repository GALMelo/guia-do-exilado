// List of item listings shown under the price filters.
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { bridge } from '../../background/bridge';
import { ConfigService } from '../../background/config.service';
import { I18n, TPipe } from '../../i18n/i18n';
import { GamePipe, GameTextService } from '../game-text.service';
import type { PricePlan } from '../filters/interfaces';
import { PriceService, type ListingRow } from './price.service';

/** Width of each column. "price" takes the space the others leave. */
const COLUMN = {
  preview: '22px',
  price: 'minmax(0,1fr)',
  gemLevel: '34px',
  quality: '34px',
  dps: '46px',
  itemLevel: '36px',
  seller: '88px',
  listed: '74px',
  action: '22px',
};

/** How many listings are shown (the rest is on the site). */
const MAX_ROWS = 10;

/** Value of the socketed runes, when buying the item just for them is worth it. */
export interface Extraction {
  total: number;
  orb: number;
  profit: number;
  names: string;
}

@Component({
  selector: 'app-trade-listing',
  imports: [TPipe, GamePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trade-listing.component.html',
  styleUrl: './trade-listing.component.scss',
})
export class TradeListingComponent {
  private cfg = inject(ConfigService);
  private i18n = inject(I18n);
  protected svc = inject(PriceService);
  private game = inject(GameTextService);

  readonly plan = input.required<PricePlan>();
  readonly extraction = input<Extraction | null>(null);
  /** The player asked to search again with another payment currency. */
  readonly currency = output<string>();
  readonly openSite = output<void>();

  protected readonly rows = computed(() => this.svc.listings().slice(0, MAX_ROWS));
  protected readonly moreOnSite = computed(() => this.svc.total() > this.rows().length);
  protected readonly hasGemCols = computed(() => !!this.plan().gem);
  /** Support gems have no level: the column only shows when some listing has one. */
  protected readonly hasGemLevel = computed(() => this.hasGemCols() && this.rows().some((r) => r.level != null));
  protected readonly hasQuality = computed(() => this.hasGemCols() && this.rows().some((r) => r.quality != null));
  /** Gems always come with item level 0 and waystones use their tier, so neither shows it. */
  protected readonly hasItemLevel = computed(() => !this.plan().isWaystone && !this.hasGemCols());
  protected readonly hasDps = computed(() => this.rows().some((r) => r.dps));
  protected readonly showSeller = computed(() => this.cfg.config().price.showSeller);

  /** Grid template of the table, in the same order as the columns of the HTML. */
  protected readonly cols = computed(() =>
    [
      COLUMN.preview,
      COLUMN.price,
      ...(this.hasGemLevel() ? [COLUMN.gemLevel] : []),
      ...(this.hasQuality() ? [COLUMN.quality] : []),
      ...(this.hasDps() ? [COLUMN.dps] : []),
      ...(this.hasItemLevel() ? [COLUMN.itemLevel] : []),
      ...(this.showSeller() ? [COLUMN.seller] : []),
      COLUMN.listed,
      COLUMN.action,
    ].join(' '),
  );

  /** Row under the mouse: its item is shown in a preview window beside this one. */
  protected readonly tipId = signal('');

  protected hover(row: ListingRow | null, ev?: Event): void {
    if (!row?.tip) {
      this.tipId.set('');
      bridge.price.tip(null, 0);
      return;
    }
    const rowEl = (ev?.currentTarget as HTMLElement | undefined)?.closest('.tr');
    this.tipId.set(row.id);
    bridge.price.tip(this.game.tip(row.tip ?? null), rowEl?.getBoundingClientRect().top ?? 0);
  }

  protected statusTitle(status: 'online' | 'afk' | 'offline'): string {
    return this.i18n.t('price.status.' + status);
  }

  protected rate(n: number): string {
    return this.svc.num(n);
  }
}
