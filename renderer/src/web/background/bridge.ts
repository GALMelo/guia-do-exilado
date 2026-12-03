// Access to window.exilado, with a fallback for running in a plain browser. Types: ipc/types.ts.
import type { ExiladoBridge } from '../../../../ipc/types';
import type { AppConfig } from './models';

export type * from '../../../../ipc/types';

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
  const appOnly = () =>
    (read<AppConfig>('gde-config')?.ui?.lang ?? navigator.language).startsWith('en')
      ? 'Only available in the app.'
      : 'Disponível só no aplicativo.';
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
    obs: {
      status: async () => ({ running: false, port: 0, error: '' }),
      onAppView: noop,
      onAppSnapshot: noop,
      appEvent: () => {},
    },
    update: {
      get: async () => null,
      check: async () => ({ state: 'none', current: '0.0.0', kind: 'dev' }),
      install: async () => {},
      onStatus: noop,
    },
    macros: { onShow: noop, run: () => {}, close: () => {}, size: () => {} },
    regex: { onShow: noop, onKey: noop, pick: () => {}, close: () => {}, size: () => {} },
    item: {
      onShow: noop,
      size: () => {},
      hide: () => {},
      interactive: () => {},
      craftOfExile: () => {},
    },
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
      logUnmatched: (list) => console.warn('waystone trade: mods sem id no site', list),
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
