// Body of the search sent to the trade site.
import type { Listing, NumFilter, PricePlan } from '../filters/interfaces';

const STATUS: Record<Listing, string> = { securable: 'securable', available: 'available', online: 'online', any: 'any' };

/** Body of POST /api/trade2/search, same as Exiled Exchange 2's. */
/** `simple`: without "special OR normal" groups (each counts as 2 filters on the site); used when the site answers "Query is too complex". */
export function buildSearchQuery(plan: PricePlan, listing: Listing, currencyOption?: string, simple = false): unknown {
  // Like EE2: unchecked filters stay in the search, marked as disabled, so the player can re-enable them on the site. In the simple version they are removed.
  const withDisabled = !simple;
  const filters: Record<string, { filters: Record<string, unknown> }> = {};
  const set = (group: string, key: string, value: unknown) => {
    (filters[group] ??= { filters: {} }).filters[key] = value;
  };
  const query: Record<string, unknown> = { status: { option: STATUS[listing] }, stats: [{ type: 'and', filters: [] as unknown[] }], filters };
  const f = plan.filters;
  if (plan.unique) {
    query['name'] = plan.unique.name;
    query['type'] = plan.unique.type;
  } else if (plan.gem) {
    query['type'] = plan.gem;
  } else if (f.byBase && plan.baseType) {
    query['type'] = plan.baseType;
  } else if (plan.category) {
    set('type_filters', 'category', { option: plan.category });
  }
  const range = (v: NumFilter, withMax = true): Record<string, number> => {
    const r: Record<string, number> = {};
    if (v.min) r['min'] = v.min;
    if (withMax && v.max) r['max'] = v.max;
    return r;
  };
  if (plan.unique) set('type_filters', 'rarity', { option: f.foil === 'yes' ? 'uniquefoil' : 'unique' });
  else if (f.rarity.enabled) set('type_filters', 'rarity', { option: f.rarity.value });
  const setRange = (group: string, key: string, v: NumFilter): void => {
    const r = range(v);
    if (v.enabled && Object.keys(r).length) set(group, key, r);
  };
  setRange('type_filters', 'ilvl', f.ilvl);
  setRange('type_filters', 'quality', f.quality);
  setRange('equipment_filters', 'rune_sockets', f.sockets);
  if (f.reqLevel.enabled && f.reqLevel.max) set('req_filters', 'lvl', { max: f.reqLevel.max });
  setRange('misc_filters', 'gem_level', f.gemLevel);
  setRange('misc_filters', 'gem_sockets', f.gemSockets);
  setRange('map_filters', 'map_tier', f.tier);
  if (f.corrupted !== 'any') set('misc_filters', 'corrupted', { option: f.corrupted === 'yes' ? 'true' : 'false' });
  if (f.twiceCorrupted === 'yes' && f.corrupted === 'yes') set('misc_filters', 'twice_corrupted', { option: 'true' });
  if (f.mirrored !== 'any') set('misc_filters', 'mirrored', { option: f.mirrored === 'yes' ? 'true' : 'false' });
  if (f.noFractured) set('misc_filters', 'fractured_item', { option: 'false' });
  if (f.sanctified === 'yes') set('misc_filters', 'sanctified', { option: 'true' });
  else if (f.sanctified === 'no' && f.corrupted !== 'yes') set('misc_filters', 'sanctified', { option: 'false' });
  const cur = f.currency || currencyOption;
  if (cur) set('trade_filters', 'price', { option: cur });
  if (f.listed) set('trade_filters', 'indexed', { option: f.listed });
  set('trade_filters', 'collapse', { option: 'true' });

  const list = (query['stats'] as { filters: unknown[] }[])[0].filters;
  for (const s of plan.stats) {
    if (!s.enabled) {
      if (withDisabled && s.kind === 'stat' && s.tradeId && !s.hidden) {
        const v: Record<string, number | string> = {};
        if (s.option !== undefined) v['option'] = s.option;
        if (s.min !== null) v['min'] = s.min;
        if (s.max !== null) v['max'] = s.max;
        list.push({ id: s.tradeId, value: v, disabled: true });
      }
      continue;
    }
    const value: Record<string, number | string> = {};
    if (s.option !== undefined) value['option'] = s.option;
    if (s.min !== null) value['min'] = s.min;
    if (s.max !== null) value['max'] = s.max;
    if (s.kind === 'stat' && s.anyOrigin && s.alt && !simple) {
      // Fractured/crafted/desecrated OR normal: "count" group with at least one.
      (query['stats'] as unknown[]).push({ type: 'count', value: { min: 1 }, filters: [{ id: s.tradeId, value, disabled: false }, { id: s.alt, value, disabled: false }] });
    } else if (s.kind === 'stat' && s.anyOrigin && s.alt) {
      // Simplified search (the site found it too complex): keeps the normal version, which most listings have.
      list.push({ id: s.alt, value, disabled: false });
    } else if (s.kind === 'stat') list.push({ id: s.tradeId, value, disabled: false });
    else if (s.kind === 'prop') set('equipment_filters', s.propKey!, value);
    else set('map_filters', s.propKey!, value);
  }
  return { query, sort: { price: 'asc' } };
}
