export interface AreaInfo {
  id: string;
  act: number;
  name: string;
  town?: boolean;
  levelMin?: number;
  levelMax?: number;
}

export interface GemInfo {
  name: string;
  type: 'skill' | 'spirit' | 'support';
  tier: number;
  attr: 'str' | 'dex' | 'int' | 'none';
}

export type StepKind = 'boss' | 'quest' | 'travel' | 'optional' | 'town';
export type StepTag = 'optional' | 'leaguestart' | 'twink';

/** Quest reward: items in English as in game ("100 Gold, Uncut Support Gem"). */
export interface QuestReward {
  quest: string;
  items: string;
  from?: string;
}

/** Optional: text in pt-BR, English version and items (names in English, as in game). */
export type GuideOptional = string | { text: string; en?: string; items?: string; reward?: QuestReward; /** Own area: when entering it, the HUD shows this optional instead of the main one. */ area?: string };

export interface GuideStep {
  id: string;
  area: string;
  kind: StepKind;
  title: string;
  target?: string;
  notes?: string[];
  /** Optional content shown below the main objective (not a separate step). */
  optionals?: GuideOptional[];
  /** Official quest rewards received on this step (poe2db data). */
  rewards?: QuestReward[];
  tags?: StepTag[];
}

export interface GuideAct {
  act: number;
  draft?: boolean;
  steps: GuideStep[];
}

export interface GuideFile {
  meta: { name: string; version: string; note?: string };
  acts: GuideAct[];
}

/** Step already "flattened", with the act and the global position. */
export interface FlatStep extends GuideStep {
  act: number;
  draft: boolean;
}

export interface SavedString {
  id: string;
  name: string;
  category: string;
  variants: string[];
  /** Builder that made it (missing = vendor or written by hand). */
  kind?: 'tablet' | 'relic' | 'base';
  /** Favorite: appears first and in the vendor suggestion in Campaign. */
  fav?: boolean;
}

export type UiLang = 'pt-BR' | 'en';
export type GameNamesMode = 'en' | 'pt';

export interface ChatMacro {
  id: string;
  label: string;
  command: string;
  /** Short description (appears in the Macros tab list). */
  desc?: string;
  /** Chosen icon (IconComponent name); without it, the app guesses from the command. */
  icon?: string;
}

export interface GemList {
  id: string;
  name: string;
  gems: string[];
}

export interface AppConfig {
  version?: number;
  log: { file: string | null; character: string };
  guide: { leagueStart: boolean; showOptionals: boolean; autoAdvance: boolean };
  timer: {
    enabled: boolean;
    autoStart: boolean;
    pauseOnFocusLoss: boolean;
    pauseAfk: boolean;
    afkSeconds: number;
    pauseInHideout: boolean;
  };
  hud: {
    enabled: boolean;
    locked: boolean;
    onlyWithGame: boolean;
    opacity: number;
    showTimers: boolean;
    hideOutsideCampaign: boolean;
    /** Overlay size adjustment (1 = automatic by resolution). */
    scale: number;
    position?: { x: number; y: number };
  };
  hotkeys: { prev: string; next: string; pause: string; toggleHud: string; omnikey: string; hideout: string; macroMenu: string; regexMenu: string; priceCheck: string; priceLocked: string };
  /** Price check (Exiled Exchange 2 model). */
  price: { enabled: boolean; league: string; statRange: number; exact: boolean; listing: 'securable' | 'available' | 'online' | 'any'; coreCurrency: 'exalted' | 'chaos'; showSeller: boolean; accountName: string; defaultAll: boolean };
  macros: { items: ChatMacro[] };
  updates: { autoCheck: boolean };
  ui: { lang: UiLang; gameNames: GameNamesMode; /** The player chose the game language by hand: automatic detection no longer changes it. */ gameNamesManual?: boolean; /** Text size of the main app (1 = original; default 1.1). */ appScale?: number; };
  window: { escMenu: boolean; startMinimized: boolean; disableGpu?: boolean; gameTitle?: string };
  /** OBS Browser Source: mirror of the app windows (HUD, popups and the app opened with ESC), local server with a key. */
  obs?: { enabled: boolean; port: number; key: string };
  itemInfo: { enabled: boolean; omnikey: boolean };
  mapInfo: {
    enabled: boolean;
    ranks: Record<string, number>;
    hidden: Record<string, boolean>;
    /** Active profile and the stored profiles (ratings per build). */
    profile: string;
    profiles: Record<string, { ranks: Record<string, number>; hidden: Record<string, boolean> }>;
    /** Farm interest (per mod): 1 desirable, 2 priority (absent = no interest). */
    interest: Record<string, number>;
    /** Minimum values of the waystone properties (e.g. rarity >= 50). 0/absent = no minimum. */
    mins: Record<string, number>;
    /** Active farm profile and the stored ones (independent from the build profiles). */
    farmProfile: string;
    farmProfiles: Record<string, { interest: Record<string, number>; mins: Record<string, number> }>;
  };
  regex: {
    gemLists: GemList[];
    saved: SavedString[];
    exactGemNames: boolean;
    seeded: boolean;
    /** Quick pick (in-game key): chooses the search without opening the app and applies it in the vendor search field. */
    quick: { onlyFavorites: boolean; closeAfter: boolean; remember: boolean; lastId?: string };
  };
}

export interface LogAreaEvent {
  type: 'area';
  areaId: string;
  areaLevel: number;
  seed: string | null;
  time: string | null;
  initial: boolean;
}
export interface LogLevelEvent {
  type: 'level';
  character: string;
  className: string;
  level: number;
  time: string | null;
  initial: boolean;
}
export interface LogLoginEvent {
  type: 'login';
  time: string | null;
  initial: boolean;
}
export interface LogStatusEvent {
  type: 'status';
  file: string | null;
  ok: boolean;
  error?: string;
}
export interface LogDeathEvent {
  type: 'death';
  character: string;
  time: string | null;
  initial: boolean;
}
export type LogEvent = LogAreaEvent | LogLevelEvent | LogLoginEvent | LogStatusEvent | LogDeathEvent;

export interface EnvInfo {
  focusDetection: boolean;
  poeFocused: boolean;
  appFocused: boolean;
  idleSec: number;
  /** Hotkeys Windows refused because another program already uses the combination. */
  hotkeyConflicts?: string[];
  /** The game runs as administrator and the Guide does not: Windows does not deliver the hotkeys. */
  gameElevated?: boolean;
  /** Neither the game in focus nor one of its windows open (for more than 8 s): "game not found". */
  gameMissing?: boolean;
}

/** Reward item already interpreted, ready to display. */
export interface RewardItem {
  icon: string;
  label: string;
  title: string;
}

export type LevelState = 'none' | 'ok' | 'edge' | 'warn' | 'danger';

export interface HudSnapshot {
  actLabel: string;
  areaName: string;
  stepTitle: string;
  stepKind: StepKind;
  stepNotes: string[];
  optionals: { text: string; reward: RewardItem[] }[];
  rewards: { from?: string; items: RewardItem[] }[];
  /** Permanent bonuses of the step: title and, when it is another place, where. */
  bonuses: { title: string; where: string }[];
  destination: string;
  /** The HUD is showing an optional (the player entered its area). */
  optionalFocus?: boolean;
  /** Vendor tip (town): how many favorite searches and the quick menu key. */
  vendorTip?: { count: number; key: string };
  progress: string;
  hasPrev: boolean;
  hasNext: boolean;
  timer: { enabled: boolean; total: string; act: string; state: 'idle' | 'running' | 'paused' | 'finished'; reason: string };
  level: { char: number | null; area: number | null; diff: string; state: LevelState; recommended: string };
  /** Active alarms (Tools), in the HUD footer. */
  alarms: { label: string; time: string; ringing: boolean; paused: boolean }[];
  opacity: number;
}

/** Alarm and pinned note overlays (small windows over the game). */
export type WidgetKind = 'alarm' | 'note';

export interface WidgetSnapshot {
  /** The player wants to see the alarms overlay (did not close it with X and the option is on). */
  alarmOverlay: boolean;
  alarms: { id: string; label: string; time: string; state: 'running' | 'paused' | 'ringing'; pct: number }[];
  notes: { id: string; title: string; text: string; icon: string; tasks: { id: string; text: string; done: boolean }[] }[];
}

export type WidgetCommand =
  | { type: 'alarm-pause' | 'alarm-resume' | 'alarm-restart' | 'alarm-remove'; id: string }
  | { type: 'alarm-silence' | 'alarm-close' }
  | { type: 'note-unpin'; id: string }
  | { type: 'note-close' }
  | { type: 'note-task'; id: string; taskId: string };

export interface TimerRun {
  id: string;
  startedAt: string;
  acts: number[];
  finished: boolean;
  /** Character that owns the run (when another new character comes in, the run restarts). */
  character?: string;
}

export interface PersistedState {
  guide: { stepId: string | null; finished?: boolean };
  timer: {
    run: TimerRun | null;
    currentAct: number;
    manualPause: boolean;
  };
  history: TimerRun[];
}
