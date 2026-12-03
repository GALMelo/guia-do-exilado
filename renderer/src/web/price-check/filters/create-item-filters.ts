// The empty plan of any item, and the item filters of equipment, uniques and waystones (name, base, rarity, tier).
import type { PricePlan } from './interfaces';
import { CLASS_TO_CATEGORY, augCategoryOf, baseRuneSockets } from './item-classes';
import { nf } from './util';
import type { ParsedItem } from '../../../parser/item-parser';
import type { PriceDataService } from '../trade/price-data.service';

export function createBasePlan(item: ParsedItem): PricePlan {
  const rarity = item.rarity;
  const cls = item.itemClass.replace(/s$/, '');
  const socketCount = (item.sockets?.match(/S/g) ?? []).length;
  const base: PricePlan = {
    mode: 'search',
    title: item.name || item.base,
    subtitle: item.name && item.base ? item.base : '',
    rarity,
    category: CLASS_TO_CATEGORY[item.itemClass] ?? null,
    categoryLabel: cls,
    isWaystone: false,
    canToggleBase: false,
    fixedLabel: '',
    unique: null,
    gem: null,
    baseType: item.base || null,
    bulk: null,
    filters: {
      byBase: false,
      rarity: { enabled: false, value: rarity === 'Normal' ? 'normal' : rarity === 'Magic' ? 'magic' : 'nonunique' },
      ilvl: nf(item.itemLevel),
      quality: nf(item.quality),
      gemLevel: nf(null),
      tier: nf(null),
      // Like EE2: the filter turns on if the item has more sockets than normal for the class, or if it is corrupted (can no longer change).
      sockets: nf(socketCount || null, socketCount > baseRuneSockets(item.itemClass) || (item.corrupted && socketCount > 0)),
      gemSockets: nf(null),
      reqLevel: { enabled: false, min: null, max: item.levelReq ?? null },
      corrupted: 'any',
      twiceCorrupted: 'any',
      mirrored: 'any',
      sanctified: 'any',
      foil: 'any',
      noFractured: false,
      listed: '',
      currency: '',
    },
    stats: [],
    sockets: { total: socketCount, empty: Math.max(0, socketCount - item.mods.filter((m) => m.kind === 'rune').length) },
    augCategory: augCategoryOf(item.itemClass),
    candidates: [],
    simQuality: null,
    itemQuality: item.quality ?? 0,
    unmatched: [],
    preset: 'pseudo',
    canBase: false,
  };
  return base;
}

/** Fills the item filters. The result has mode "unsupported" when the site cannot search the item. */
export function createItemPlan(item: ParsedItem, data: PriceDataService, base: PricePlan): PricePlan {
  const rarity = item.rarity;
  const prop = (label: string) => item.properties.find((p) => p.label === label)?.value;

  const isUnique = rarity === 'Unique';
  const isWaystone = base.category === 'map.waystone';
  const tier = Number(/(\d+)/.exec(prop('Waystone Tier') ?? '')?.[1]) || null;
  const plan: PricePlan = { ...base };
  if (item.unidentified) {
    plan.filters.byBase = true;
    plan.reason = 'price.r.unidentified';
    if (rarity === 'Unique') plan.candidates = data.uniquesOf(item.base || item.name);
  } else if (isUnique) {
    plan.unique = { name: item.name, type: item.base };
    plan.category = null;
  } else if (rarity === 'Normal') {
    plan.filters.byBase = true;
  }
  if (isWaystone) {
    plan.isWaystone = true;
    plan.title = tier ? `Waystone (Tier ${tier})` : 'Waystone';
    plan.subtitle = '';
    plan.fixedLabel = `${plan.categoryLabel}`;
  }
  if (isWaystone && tier) {
    plan.filters.tier = { enabled: true, min: tier, max: tier };
    plan.filters.byBase = false;
    plan.filters.mirrored = 'any';
    plan.filters.sanctified = 'any';
  }
  if (isUnique) {
    plan.foilItem = item.foil || undefined;
    plan.filters.mirrored = 'any';
    plan.filters.sanctified = 'any';
  }
  // Magic jewel (to adorn): only magic ones enter the comparison (EE2).
  if (item.itemClass === 'Jewels' && rarity === 'Magic') plan.filters.rarity = { enabled: true, value: 'magic' };
  // Normal: the exact rarity comes already on (only it accepts a Chance Orb, as in Exiled Exchange 2).
  if (rarity === 'Normal' && !isWaystone) plan.filters.rarity.enabled = true;
  plan.canToggleBase = !!plan.baseType && !!plan.category && !isUnique && !isWaystone && !item.unidentified;
  if (isUnique) plan.fixedLabel = plan.baseType ?? '';
  if (!plan.canToggleBase && !plan.fixedLabel) plan.fixedLabel = plan.baseType ?? plan.categoryLabel;
  // Corrupted, mirrored and sanctified start off (any); the player turns on whichever chip they want.
  // "Corrupted" already includes the twice corrupted ones: there is no separate filter for them.
  plan.filters.corrupted = 'any';
  plan.filters.twiceCorrupted = 'any';

  // No category of its own in the app, but the site sells this base: searches by type (covers any item in the game).
  const typeName = item.base || item.name;
  if (!plan.category && !plan.unique && !plan.filters.byBase && !plan.gem && typeName && data.hasType(typeName)) {
    plan.filters.byBase = true;
    plan.baseType = typeName;
    plan.fixedLabel = typeName;
  }
  if (!plan.category && !plan.unique && !plan.filters.byBase && !plan.gem) {
    return { ...plan, mode: 'unsupported', reason: 'price.r.unsupported', reasonArg: item.itemClass || '?' };
  }
  return plan;
}
