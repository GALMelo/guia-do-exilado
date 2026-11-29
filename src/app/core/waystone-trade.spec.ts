import { describe, expect, it } from 'vitest';
import {
  DELIRIOUS_STAT,
  TRADE_SEARCH_BASE,
  buildWaystoneTradeQuery,
  buildWaystoneTradeUrl,
  defaultLeague,
  matchWaystoneStats,
  statKey,
  tradeIdsFor,
} from './waystone-trade';

/** Lê a consulta de volta a partir da URL (como o site faria). */
function decode(url: string): { league: string; q: any } {
  const [path, qs] = url.slice(TRADE_SEARCH_BASE.length).split('?q=');
  return { league: decodeURIComponent(path), q: JSON.parse(decodeURIComponent(qs)) };
}

describe('buildWaystoneTradeUrl', () => {
  it('sem filtros: só status, categoria e ordenação', () => {
    const { league, q } = decode(buildWaystoneTradeUrl('Standard'));
    expect(league).toBe('Standard');
    expect(q).toEqual({
      query: {
        status: { option: 'securable' },
        filters: { type_filters: { disabled: false, filters: { category: { option: 'map.waystone' } } } },
      },
      sort: { price: 'asc' },
    });
  });

  it('JSON compacto (sem espaços) e com URL-encode', () => {
    const url = buildWaystoneTradeUrl('Standard', { tierMin: 15 });
    expect(url).not.toMatch(/[\s{}"]/);
    expect(decodeURIComponent(url.split('?q=')[1])).not.toContain(' ');
  });

  it('só tier: min > 1 e max < 16', () => {
    expect(decode(buildWaystoneTradeUrl('Standard', { tierMin: 15, tierMax: 16 })).q.query.filters.map_filters).toEqual({
      disabled: false,
      filters: { map_tier: { min: 15 } },
    });
    expect(decode(buildWaystoneTradeUrl('Standard', { tierMin: 1, tierMax: 10 })).q.query.filters.map_filters.filters).toEqual({ map_tier: { max: 10 } });
    expect(decode(buildWaystoneTradeUrl('Standard', { tierMin: 1, tierMax: 16 })).q.query.filters.map_filters).toBeUndefined();
  });

  it('propriedades só com valor > 0', () => {
    const f = decode(buildWaystoneTradeUrl('Standard', { itemRarity: 30, packSize: 0, dropChance: 200 })).q.query.filters.map_filters.filters;
    expect(f).toEqual({ map_iir: { min: 30 }, map_bonus: { min: 200 } });
  });

  it('mods desejados: "todos" vira grupo and', () => {
    const { q } = decode(buildWaystoneTradeUrl('Standard', { want: ['explicit.stat_1', 'explicit.stat_2'], wantMode: 'all' }));
    expect(q.query.stats).toEqual([{ type: 'and', filters: [{ id: 'explicit.stat_1' }, { id: 'explicit.stat_2' }] }]);
  });

  it('mods desejados: "qualquer um" vira grupo count com min 1', () => {
    const { q } = decode(buildWaystoneTradeUrl('Standard', { want: ['explicit.stat_1', 'explicit.stat_2'], wantMode: 'any' }));
    expect(q.query.stats).toEqual([{ type: 'count', value: { min: 1 }, filters: [{ id: 'explicit.stat_1' }, { id: 'explicit.stat_2' }] }]);
  });

  it('mods indesejados viram grupo not (sem repetidos)', () => {
    const { q } = decode(buildWaystoneTradeUrl('Standard', { avoid: ['explicit.stat_9', 'explicit.stat_8', 'explicit.stat_9'] }));
    expect(q.query.stats).toEqual([{ type: 'not', filters: [{ id: 'explicit.stat_9' }, { id: 'explicit.stat_8' }] }]);
  });

  it('delirious adiciona um grupo and com o encantamento', () => {
    const { q } = decode(buildWaystoneTradeUrl('Standard', { delirious: true }));
    expect(q.query.stats).toEqual([{ type: 'and', filters: [{ id: DELIRIOUS_STAT }] }]);
  });

  it('corrompido, não corrompido e ambos', () => {
    expect(decode(buildWaystoneTradeUrl('Standard', { corrupted: 'yes' })).q.query.filters.misc_filters).toEqual({
      disabled: false,
      filters: { corrupted: { option: 'true' } },
    });
    expect(decode(buildWaystoneTradeUrl('Standard', { corrupted: 'no' })).q.query.filters.misc_filters.filters.corrupted.option).toBe('false');
    expect(decode(buildWaystoneTradeUrl('Standard', { corrupted: 'any' })).q.query.filters.misc_filters).toBeUndefined();
  });

  it('raridade entra no type_filters', () => {
    const f = decode(buildWaystoneTradeUrl('Standard', { rarity: 'rare' })).q.query.filters.type_filters.filters;
    expect(f).toEqual({ category: { option: 'map.waystone' }, rarity: { option: 'rare' } });
    expect(decode(buildWaystoneTradeUrl('Standard', { rarity: 'any' })).q.query.filters.type_filters.filters.rarity).toBeUndefined();
  });

  it('preço: moeda com mínimo e máximo; sem valores, fica de fora', () => {
    expect(decode(buildWaystoneTradeUrl('Standard', { price: { currency: 'divine', min: 1, max: 5 } })).q.query.filters.trade_filters).toEqual({
      filters: { price: { option: 'divine', min: 1, max: 5 } },
    });
    expect(decode(buildWaystoneTradeUrl('Standard', { price: { currency: 'exalted', max: 20 } })).q.query.filters.trade_filters.filters.price).toEqual({
      option: 'exalted',
      max: 20,
    });
    expect(decode(buildWaystoneTradeUrl('Standard', { price: { currency: 'divine' } })).q.query.filters.trade_filters).toBeUndefined();
  });

  it('liga com espaço no nome', () => {
    const url = buildWaystoneTradeUrl('Rise of the Abyssal', { tierMin: 15 });
    expect(url.startsWith(TRADE_SEARCH_BASE + 'Rise%20of%20the%20Abyssal?q=')).toBe(true);
    expect(decode(url).league).toBe('Rise of the Abyssal');
  });

  it('exemplo completo da especificação', () => {
    const q = buildWaystoneTradeQuery({
      tierMin: 15,
      tierMax: 16,
      rarity: 'rare',
      corrupted: 'no',
      itemRarity: 30,
      packSize: 20,
      dropChance: 200,
      want: ['explicit.stat_X'],
      wantMode: 'any',
      avoid: ['explicit.stat_Y'],
      price: { currency: 'divine', min: 1, max: 5 },
    });
    expect(q).toEqual({
      query: {
        status: { option: 'securable' },
        filters: {
          type_filters: { disabled: false, filters: { category: { option: 'map.waystone' }, rarity: { option: 'rare' } } },
          map_filters: { disabled: false, filters: { map_tier: { min: 15 }, map_iir: { min: 30 }, map_packsize: { min: 20 }, map_bonus: { min: 200 } } },
          misc_filters: { disabled: false, filters: { corrupted: { option: 'false' } } },
          trade_filters: { filters: { price: { option: 'divine', min: 1, max: 5 } } },
        },
        stats: [
          { type: 'count', value: { min: 1 }, filters: [{ id: 'explicit.stat_X' }] },
          { type: 'not', filters: [{ id: 'explicit.stat_Y' }] },
        ],
      },
      sort: { price: 'asc' },
    });
  });
});

describe('defaultLeague', () => {
  it('escolhe a primeira liga de desafio', () => {
    const list = [{ id: 'Standard' }, { id: 'Hardcore' }, { id: 'HC Rise of the Abyssal' }, { id: 'Rise of the Abyssal' }, { id: 'SSF Rise of the Abyssal' }];
    expect(defaultLeague(list)).toBe('Rise of the Abyssal');
    expect(defaultLeague([{ id: 'Ruthless Rise of the Abyssal' }, { id: 'Standard' }])).toBe('Standard');
    expect(defaultLeague([])).toBe('Standard');
  });
});

describe('matchWaystoneStats', () => {
  const groups = [
    {
      id: 'explicit',
      entries: [
        { id: 'explicit.stat_pack', text: '#% increased Pack size' },
        { id: 'explicit.stat_fire', text: 'Monsters deal #% of Damage as Extra Fire' },
        { id: 'explicit.stat_armour', text: 'Monsters are Armoured' },
        { id: 'explicit.stat_crit', text: 'Monsters have #% increased Critical Hit Chance' },
        { id: 'explicit.stat_critdmg', text: 'Monsters have +#% Critical Damage Bonus' },
        { id: 'explicit.stat_cdr', text: 'Players have #% more Cooldown Recovery Rate' },
      ],
    },
    { id: 'enchant', entries: [{ id: DELIRIOUS_STAT, text: 'Players in Area are #% Delirious' }] },
  ];

  it('normaliza números, "+" e "%" como a API', () => {
    expect(statKey('Monsters have +38% Critical Damage Bonus')).toBe(statKey('Monsters have +#% Critical Damage Bonus'));
    expect(statKey('# increased Pack size')).toBe('# increased pack size');
  });

  it('associa mods do Guia aos IDs e lista os que faltam', () => {
    const m = matchWaystoneStats(
      [
        { id: '005', patterns: [['# increased Pack size']] },
        { id: 'fire', patterns: [['monsters deal # of damage as extra fire']] },
        { id: 'armour', patterns: [['Monsters are Armoured']] },
        { id: 'crit', patterns: [['monsters have # increased critical hit chance', 'monsters have # critical damage bonus']] },
        { id: 'cdr', patterns: [['Players have # less Cooldown Recovery Rate']] },
        { id: 'nope', patterns: [['Area is haunted by ghosts']] },
        { id: 'rarity', patterns: [], prop: 'rarity' },
      ],
      groups,
    );
    expect(m.ids.get('005')).toEqual([['explicit.stat_pack']]);
    expect(m.ids.get('fire')).toEqual([['explicit.stat_fire']]);
    expect(m.ids.get('armour')).toEqual([['explicit.stat_armour']]);
    expect(m.ids.get('crit')).toEqual([['explicit.stat_crit', 'explicit.stat_critdmg']]);
    expect(m.ids.get('cdr')).toEqual([['explicit.stat_cdr']]); // "less" no jogo, "more" (negativo) no site
    expect(m.missing.map((x) => x.id)).toEqual(['nope']);

    expect(tradeIdsFor(['crit', 'nope'], m, 'want')).toEqual({ ids: ['explicit.stat_crit'], missing: ['nope'] });
    expect(tradeIdsFor(['crit'], m, 'avoid').ids).toEqual(['explicit.stat_crit', 'explicit.stat_critdmg']);
  });
});
