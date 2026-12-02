import type { AppConfig, EnvInfo, HudSnapshot, LogEvent, PersistedState, WidgetCommand, WidgetKind, WidgetSnapshot } from './models';

type Unsub = () => void;

export interface UpdateStatus {
  state: 'idle' | 'checking' | 'available' | 'none' | 'downloading' | 'installing' | 'error';
  current: string;
  kind: 'installed' | 'portable' | 'dev';
  latest?: string;
  url?: string;
  notes?: string;
  progress?: number;
  error?: string;
  checkedAt?: number;
}

export interface ObsStatus {
  running: boolean;
  port: number;
  error: string;
}

export interface QuickRegexItem {
  id: string;
  name: string;
  variants: string[];
}

export interface QuickRegexPayload {
  items: QuickRegexItem[];
  last: string | null;
}

export interface HudCommand {
  type: 'prev' | 'next' | 'openRoute' | 'pause' | 'close';
}

/** Response of price requests (the main process never throws: it returns ok/error). */
export type PriceReply<T> = { ok: true; data: T } | { ok: false; error: string; retry?: number };

export interface ExiladoPriceApi {
  onShow(cb: (p: { text: string; locked: boolean }) => void): Unsub;
  size(height: number): void;
  close(): void;
  /** Pins the window: it only closes with ×, Esc or unpinning (useful for a screenshot). */
  pin(on: boolean): void;
  dragStart(): void;
  dragEnd(): void;
  /** Preview of the listing under the mouse (null = left the row); `rowTop` = top of the row in the price window, in px. */
  tip(item: unknown | null, rowTop: number): void;
  onTip(cb: (item: unknown) => void): Unsub;
  tipSize(height: number): void;
  /** Asks for the keyboard to type in a field (the window normally does not steal focus from the game). */
  focus(): void;
  blur(): void;
  /** Kept for the whole session; `force` asks the site again. */
  leagues(force?: boolean): Promise<PriceReply<{ list: { id: string; text: string }[]; suggested: string }>>;
  data(): Promise<PriceReply<{ stats: unknown[]; items: unknown[]; static: unknown[] }>>;
  /** Modifiers from the Portuguese (br) trade site, to translate items from a Portuguese client. */
  statsPt(): Promise<PriceReply<{ stats: unknown[]; items: unknown[]; static: unknown[] }>>;
  search(league: string, query: unknown): Promise<PriceReply<{ id: string; result: string[]; total: number; inexact: boolean }>>;
  fetch(ids: string[], queryId: string): Promise<PriceReply<unknown[]>>;
  exchange(league: string, query: unknown): Promise<PriceReply<{ id: string; total: number; result: unknown[] }>>;
  /** Sends the whisper message of a listing to the game chat (one message per click). */
  whisper(text: string): void;
  /** poe.ninja prices (memory only, renewed while in use); `force` downloads now. `at` = download time. */
  ninja(league: string, type: string, force?: boolean): Promise<PriceReply<{ at: number; rates: Record<string, number>; primary: string; lines: Record<string, { name: string; value: number; change: number | null; volume: number | null; detailsId: string; image: string; spark: number[] }> } | null>>;
}

export interface ExiladoBridge {
  isElectron: boolean;
  config: {
    get(): Promise<Partial<AppConfig> | null>;
    set(cfg: AppConfig): Promise<boolean>;
    onChanged(cb: (cfg: Partial<AppConfig>) => void): Unsub;
  };
  state: { get(): Promise<PersistedState | null>; set(data: PersistedState): Promise<boolean> };
  log: {
    onEvent(cb: (ev: LogEvent) => void): Unsub;
    status(): Promise<{ file: string | null }>;
    restart(): Promise<{ file: string | null }>;
    candidates(): Promise<{ file: string; mtime: number; size: number }[]>;
    pick(): Promise<string | null>;
  };
  env: { onUpdate(cb: (env: EnvInfo) => void): Unsub };
  clipboard: { write(text: string): Promise<boolean> };
  files: {
    saveCsv(fileName: string, content: string): Promise<string>;
    openExports(): Promise<string>;
    openExternal(url: string): Promise<boolean>;
  };
  channel: {
    get(): Promise<ChannelStatus | null>;
    refresh(): Promise<ChannelStatus | null>;
    onStatus(cb: (s: ChannelStatus) => void): Unsub;
  };
  obs: {
    status(): Promise<ObsStatus>;
    /** OBS wants to see the open app (on/off): the main window records its own DOM only while this holds. */
    onAppView(cb: (on: boolean) => void): Unsub;
    onAppSnapshot(cb: () => void): Unsub;
    appEvent(payload: { base: string; event: unknown }): void;
  };
  update: {
    get(): Promise<UpdateStatus | null>;
    check(): Promise<UpdateStatus>;
    install(): Promise<void>;
    onStatus(cb: (s: UpdateStatus) => void): Unsub;
  };
  macros: {
    onShow(cb: (items: { label: string; command: string; icon?: string }[]) => void): Unsub;
    run(index: number): void;
    close(): void;
    size(height: number): void;
  };
  regex: {
    onShow(cb: (p: QuickRegexPayload) => void): Unsub;
    onKey(cb: (key: string) => void): Unsub;
    pick(id: string, variant: number): void;
    close(): void;
    size(height: number): void;
  };
  item: {
    onShow(cb: (text: string) => void): Unsub;
    size(height: number): void;
    hide(): void;
    interactive(on: boolean): void;
    /** Opens Craft of Exile with the item (text copied from the game) already imported. */
    craftOfExile(text: string): void;
  };
  price: ExiladoPriceApi;
  widgets: {
    sendState(s: WidgetSnapshot): void;
    onState(cb: (s: WidgetSnapshot) => void): Unsub;
    ready(): void;
    onRequestState(cb: () => void): Unsub;
    command(cmd: WidgetCommand): void;
    onCommand(cb: (cmd: WidgetCommand) => void): Unsub;
    size(kind: WidgetKind, height: number): void;
    dragStart(kind: WidgetKind): void;
    dragEnd(kind: WidgetKind): void;
  };
  hud: {
    sendState(s: HudSnapshot): void;
    onState(cb: (s: HudSnapshot) => void): Unsub;
    ready(): void;
    onRequestState(cb: () => void): Unsub;
    command(cmd: HudCommand): void;
    onCommand(cb: (cmd: HudCommand) => void): Unsub;
    setRects(rects: { x: number; y: number; w: number; h: number }[]): void;
    dragStart(): void;
    dragEnd(): void;
    resetPosition(): void;
  };
}

/** Browser implementation (ng serve without Electron) to develop the interface. */
function browserFallback(): ExiladoBridge {
  const noop = () => () => {};
  const read = <T>(k: string): T | null => {
    try {
      return JSON.parse(localStorage.getItem(k) || 'null') as T;
    } catch {
      return null;
    }
  };
  const write = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
  const appOnly = () => ((read<AppConfig>('gde-config')?.ui?.lang ?? navigator.language).startsWith('en') ? 'Only available in the app.' : 'Disponível só no aplicativo.');
  return {
    isElectron: false,
    config: {
      get: async () => read('gde-config'),
      set: async (c) => (write('gde-config', c), true),
      onChanged: noop,
    },
    state: {
      get: async () => read('gde-state'),
      set: async (s) => (write('gde-state', s), true),
    },
    log: {
      onEvent: noop,
      status: async () => ({ file: null }),
      restart: async () => ({ file: null }),
      candidates: async () => [],
      pick: async () => null,
    },
    env: { onUpdate: noop },
    clipboard: { write: async (t) => (await navigator.clipboard?.writeText(t), true) },
    files: {
      saveCsv: async (name) => name,
      openExports: async () => '',
      openExternal: async (url) => (window.open(url, '_blank'), true),
    },
    channel: { get: async () => null, refresh: async () => null, onStatus: noop },
    obs: { status: async () => ({ running: false, port: 0, error: '' }), onAppView: noop, onAppSnapshot: noop, appEvent: () => {} },
    update: { get: async () => null, check: async () => ({ state: 'none', current: '0.0.0', kind: 'dev' }), install: async () => {}, onStatus: noop },
    macros: { onShow: noop, run: () => {}, close: () => {}, size: () => {} },
    regex: { onShow: noop, onKey: noop, pick: () => {}, close: () => {}, size: () => {} },
    item: { onShow: noop, size: () => {}, hide: () => {}, interactive: () => {}, craftOfExile: () => {} },
    price: {
      onShow: noop,
      size: () => {},
      close: () => {},
      pin: () => {},
      dragStart: () => {},
      dragEnd: () => {},
      tip: () => {},
      onTip: noop,
      tipSize: () => {},
      focus: () => {},
      blur: () => {},
      leagues: async () => ({ ok: false, error: appOnly() }),
      data: async () => ({ ok: false, error: appOnly() }),
      statsPt: async () => ({ ok: false, error: appOnly() }),
      search: async () => ({ ok: false, error: appOnly() }),
      fetch: async () => ({ ok: false, error: appOnly() }),
      exchange: async () => ({ ok: false, error: appOnly() }),
      ninja: async () => ({ ok: false, error: appOnly() }),
      whisper: () => {},
    },
    widgets: {
      sendState: () => {},
      onState: noop,
      ready: () => {},
      onRequestState: noop,
      command: () => {},
      onCommand: noop,
      size: () => {},
      dragStart: () => {},
      dragEnd: () => {},
    },
    hud: {
      sendState: () => {},
      onState: noop,
      ready: () => {},
      onRequestState: noop,
      command: () => {},
      onCommand: noop,
      setRects: () => {},
      dragStart: () => {},
      dragEnd: () => {},
      resetPosition: () => {},
    },
  };
}

declare global {
  interface Window {
    exilado?: ExiladoBridge;
  }
}

export const bridge: ExiladoBridge = window.exilado ?? browserFallback();

/** Status of the author's live stream (comes from the public status file on GitHub). */
export interface ChannelStatus {
  live: boolean;
  title: string;
  game: string;
  viewers: number;
}
