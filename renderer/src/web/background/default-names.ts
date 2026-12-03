import type { AppConfig, UiLang } from './models';

/**
 * Names of the items the app creates by itself (starting macros and searches, ready-made alarms). They are saved in the player's config,
 * so when the interface language changes only the ones still with the original name are translated (what the player renamed stays).
 */
type Pair = { pt: string; en: string };

const MACROS: Record<string, Pair> = {
  'm-exit': { pt: 'Sair para a seleção', en: 'Exit to character select' },
  'm-dnd': { pt: 'Não perturbe', en: 'Do not disturb' },
  'm-played': { pt: 'Tempo jogado', en: 'Time played' },
  'm-deaths': { pt: 'Mortes', en: 'Deaths' },
};

const SEEDS: Record<string, Pair> = {
  'seed-ms': { pt: 'Botas com velocidade de movimento', en: 'Boots with movement speed' },
  'seed-res': { pt: 'Resistências elementais', en: 'Elemental resistances' },
  'seed-life': { pt: 'Vida máxima', en: 'Maximum life' },
  'seed-lvl': { pt: '+ nível de gemas', en: '+ level of gems' },
};

const CATEGORY: Pair = { pt: 'Vendedor', en: 'Vendor' };

export const ALARM_PRESETS: Record<string, Pair> = {
  p1: { pt: 'Pausa rápida', en: 'Quick break' },
  p2: { pt: 'Verificar trade', en: 'Check trade' },
  p3: { pt: 'Sessão de farm', en: 'Farm session' },
  p4: { pt: 'Hora de descansar', en: 'Time to rest' },
};

const code = (l: UiLang): 'pt' | 'en' => (l === 'en' ? 'en' : 'pt');

/** Initial language on 1st launch: the Windows one (Portuguese if pt-*, otherwise English). */
export function osLang(): UiLang {
  const l = typeof navigator !== 'undefined' ? String(navigator.language || '').toLowerCase() : '';
  return l.startsWith('pt') ? 'pt-BR' : 'en';
}

/** Translates the text if it is still the original name (in any language) of the ready-made item. */
export function swapName(text: string, pair: Pair | undefined, to: UiLang): string {
  if (!pair) return text;
  return text === pair.pt || text === pair.en ? pair[code(to)] : text;
}

/** Returns the config with the ready-made names (macros, starting searches) in language `to`. */
export function translateDefaults(cfg: AppConfig, to: UiLang): AppConfig {
  return {
    ...cfg,
    macros: { ...cfg.macros, items: cfg.macros.items.map((m) => ({ ...m, label: swapName(m.label, MACROS[m.id], to) })) },
    regex: {
      ...cfg.regex,
      saved: cfg.regex.saved.map((s) => (SEEDS[s.id] ? { ...s, name: swapName(s.name, SEEDS[s.id], to), category: swapName(s.category, CATEGORY, to) } : s)),
    },
  };
}

/** Starting vendor search items in language `to` (SEED_STRINGS of ConfigService). */
export const seedName = (id: string, to: UiLang, fallback: string): string => (SEEDS[id] ? SEEDS[id][code(to)] : fallback);
export const vendorCategory = (to: UiLang): string => CATEGORY[code(to)];
