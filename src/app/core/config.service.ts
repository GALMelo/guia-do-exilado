import { Injectable, signal } from '@angular/core';
import { bridge } from './bridge';
import type { AppConfig, SavedString } from './models';
import { osLang, seedName, translateDefaults, vendorCategory } from './default-names';

export const SEED_STRINGS: SavedString[] = [
  { id: 'seed-ms', name: 'Botas com velocidade de movimento', category: 'Vendedor', variants: ['"movement speed"'] },
  { id: 'seed-res', name: 'Resistências elementais', category: 'Vendedor', variants: ['"to (fire|cold|lightning) res"', '"all elemental res"'] },
  { id: 'seed-life', name: 'Vida máxima', category: 'Vendedor', variants: ['"to maximum life"'] },
  { id: 'seed-lvl', name: '+ nível de gemas', category: 'Vendedor', variants: ['"level of all"'] },
];

/** Versão do formato da config; sobe quando um padrão muda e precisa de migração. */
export const CONFIG_VERSION = 8;

export const DEFAULT_CONFIG: AppConfig = {
  version: CONFIG_VERSION,
  log: { file: null, character: '' },
  guide: { leagueStart: true, showOptionals: true, autoAdvance: true },
  timer: { enabled: true, autoStart: true, pauseOnFocusLoss: true, pauseAfk: true, afkSeconds: 10, pauseInHideout: true },
  hud: { enabled: true, locked: true, onlyWithGame: true, opacity: 0.94, showTimers: true, hideOutsideCampaign: true, scale: 1 },
  hotkeys: { prev: '', next: '', pause: '', toggleHud: '', omnikey: 'Capslock', hideout: 'F5', macroMenu: 'F3', regexMenu: 'F6', priceCheck: 'Ctrl+D', priceLocked: 'Ctrl+Alt+D' },
  price: { enabled: true, league: '', statRange: 10, exact: true, listing: 'securable', coreCurrency: 'exalted', showSeller: false, accountName: '', defaultAll: false },
  macros: {
    items: [
      { id: 'm-hideout', label: 'Hideout', command: '/hideout' },
      { id: 'm-exit', label: 'Sair para a seleção', command: '/exit' },
      { id: 'm-dnd', label: 'Não perturbe', command: '/dnd' },
      { id: 'm-afk', label: 'AFK', command: '/afk' },
      { id: 'm-played', label: 'Tempo jogado', command: '/played' },
      { id: 'm-deaths', label: 'Mortes', command: '/deaths' },
    ],
  },
  itemInfo: { enabled: true, omnikey: true },
  updates: { autoCheck: true },
  ui: { lang: 'pt-BR', gameNames: 'en', appScale: 1.1 },
  window: { escMenu: true, startMinimized: true, disableGpu: false },
  obs: { enabled: false, port: 47631, key: '' },
  mapInfo: { enabled: true, ranks: {}, hidden: {}, compact: true, hideNeutral: false, profile: 'Padrão', profiles: {}, interest: { 'p-quantity': 3, 'p-rarity': 2, 'p-monsterRarity': 2 }, mins: {}, farmProfile: 'Currency', farmProfiles: {} },
  regex: { gemLists: [], saved: [], exactGemNames: true, seeded: false, quick: { onlyFavorites: true, closeAfter: true, remember: true, autoPaste: true } },
};

function merge<T>(base: T, over: unknown): T {
  if (!over || typeof over !== 'object' || Array.isArray(base)) return (over as T) ?? base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
    const b = (base as Record<string, unknown>)[k];
    out[k] = b && typeof b === 'object' && !Array.isArray(b) ? merge(b, v) : v;
  }
  return out as T;
}

@Injectable({ providedIn: 'root' })
export class ConfigService {
  readonly config = signal<AppConfig>(structuredClone(DEFAULT_CONFIG));
  readonly loaded = signal(false);

  async load(): Promise<void> {
    const stored = await bridge.config.get();
    let cfg = merge(structuredClone(DEFAULT_CONFIG), stored ?? {});
    if (!stored?.ui?.lang) {
      // 1ª abertura (ou config antiga sem idioma): segue o idioma do Windows; quem já usava o app em português continua em português.
      const first = !stored || Object.keys(stored).length === 0;
      cfg = { ...cfg, ui: { ...cfg.ui, lang: first ? osLang() : 'pt-BR' } };
      cfg = translateDefaults(cfg, cfg.ui.lang);
    }
    if ((cfg.version ?? 1) < 2) {
      // v2: omnikey passa a vir ligada, no CapsLock (padrão do Exile-UI).
      cfg = { ...cfg, version: 2, hotkeys: { ...cfg.hotkeys, omnikey: cfg.hotkeys.omnikey || 'Capslock' }, itemInfo: { ...cfg.itemInfo, omnikey: true } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 3) {
      // v3: a opção "inglês + português" saiu; vira só inglês (como no cliente do jogo).
      const gn = (cfg.ui?.gameNames as string) === 'pt' ? 'pt' : 'en';
      cfg = { ...cfg, version: 3, ui: { ...cfg.ui, gameNames: gn } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 4) {
      // v4: atalhos padrão F5 (hideout) e F3 (menu de macros), sem apagar o que o jogador já escolheu.
      cfg = { ...cfg, version: 4, hotkeys: { ...cfg.hotkeys, hideout: cfg.hotkeys.hideout || 'F5', macroMenu: cfg.hotkeys.macroMenu || 'F3' } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 5) {
      // v5: interesse de farm por mod; começa com o modelo "Currency" (quantidade, raridade, pack size).
      cfg = { ...cfg, version: 5, mapInfo: { ...cfg.mapInfo, interest: { '001': 2, '002': 2, '005': 2 }, farmProfile: 'Currency' } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 6) {
      // v6: raridade, quantidade, pack size e waystones são propriedades do waystone (versão atual),
      // não mods. As estrelas dos mods antigos passam para as propriedades; mínimo sem estrela ganha 1.
      const move: Record<string, string> = { '002': 'p-rarity', '001': 'p-quantity', '005': 'p-pack', '202': 'p-waystones' };
      const fix = (interest: Record<string, number> = {}, mins: Record<string, number> = {}) => {
        const out = { ...interest };
        for (const [from, to] of Object.entries(move)) if (out[from] && !out[to]) out[to] = out[from];
        for (const [k, v] of Object.entries(mins)) if (v > 0 && !out['p-' + k]) out['p-' + k] = 1;
        return out;
      };
      const mi = cfg.mapInfo;
      const farmProfiles = Object.fromEntries(Object.entries(mi.farmProfiles ?? {}).map(([n, p]) => [n, { ...p, interest: fix(p.interest, p.mins) }]));
      cfg = { ...cfg, version: 6, mapInfo: { ...mi, interest: fix(mi.interest, mi.mins), farmProfiles } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 7) {
      // v7: interesse passa a ter 3 estrelas (antes: 1 = desejável, 2 = prioritário) → 2 e 3 estrelas.
      const up = (r: Record<string, number> = {}) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v > 0 ? Math.min(3, v + 1) : v]));
      const mi = cfg.mapInfo;
      const farmProfiles = Object.fromEntries(Object.entries(mi.farmProfiles ?? {}).map(([n, p]) => [n, { ...p, interest: up(p.interest) }]));
      cfg = { ...cfg, version: 7, mapInfo: { ...mi, interest: up(mi.interest), farmProfiles } };
      await bridge.config.set(cfg);
    }
    if ((cfg.version ?? 1) < 8) {
      // v8: o tamanho dos overlays 100% passa a ser o que era 80% (o visual atual continua igual: escala antiga ÷ 0,8).
      const old = cfg.hud?.scale ?? 1;
      const scale = Math.max(0.6, Math.min(1.6, Math.round((old / 0.8) * 20) / 20));
      cfg = { ...cfg, version: 8, hud: { ...cfg.hud, scale } };
      await bridge.config.set(cfg);
    }
    if (!cfg.regex.seeded) {
      const lg = cfg.ui.lang;
      const seeds = SEED_STRINGS.map((x) => ({ ...x, name: seedName(x.id, lg, x.name), category: vendorCategory(lg) }));
      cfg = { ...cfg, regex: { ...cfg.regex, saved: [...seeds, ...cfg.regex.saved], seeded: true } };
      await bridge.config.set(cfg);
    }
    // Grava os padrões novos (ex.: macros) para o processo principal também enxergá-los.
    if (JSON.stringify(stored ?? {}) !== JSON.stringify(cfg)) await bridge.config.set(cfg);
    this.config.set(cfg);
    this.loaded.set(true);
    // Mudanças feitas pelo processo principal (ex.: atalho de mostrar/ocultar HUD).
    bridge.config.onChanged((c) => this.config.set(merge(structuredClone(DEFAULT_CONFIG), c)));
  }

  update(fn: (c: AppConfig) => AppConfig): void {
    const prev = this.config();
    let next = fn(structuredClone(prev));
    if (next.ui?.lang && next.ui.lang !== prev.ui?.lang) next = translateDefaults(next, next.ui.lang);
    this.config.set(next);
    void bridge.config.set(next);
  }

  patch<K extends Exclude<keyof AppConfig, 'version'>>(section: K, values: Partial<AppConfig[K]>): void {
    this.update((c) => ({ ...c, [section]: { ...c[section], ...values } }));
  }
}
