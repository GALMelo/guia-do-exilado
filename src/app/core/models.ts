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

/** Recompensa de missão: itens em inglês como no jogo ("100 Gold, Uncut Support Gem"). */
export interface QuestReward {
  quest: string;
  items: string;
  from?: string;
}

/** Opcional: texto em pt-BR, versão em inglês e itens (nomes em inglês, como no jogo). */
export type GuideOptional = string | { text: string; en?: string; items?: string; reward?: QuestReward; /** Área própria: ao entrar nela, o HUD mostra este opcional no lugar do principal. */ area?: string };

export interface GuideStep {
  id: string;
  area: string;
  kind: StepKind;
  title: string;
  target?: string;
  notes?: string[];
  /** Conteúdo opcional mostrado embaixo do objetivo principal (não é um passo à parte). */
  optionals?: GuideOptional[];
  /** Recompensas oficiais de missão recebidas neste passo (dados do poe2db). */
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

/** Passo já "achatado", com o ato e a posição global. */
export interface FlatStep extends GuideStep {
  act: number;
  draft: boolean;
}

export interface SavedString {
  id: string;
  name: string;
  category: string;
  variants: string[];
  /** Favorita: aparece primeiro e na sugestão do vendedor na Campanha. */
  fav?: boolean;
}

export type UiLang = 'pt-BR' | 'en';
export type GameNamesMode = 'en' | 'pt';

export interface ChatMacro {
  id: string;
  label: string;
  command: string;
  /** Descrição curta (aparece na lista da aba Macros). */
  desc?: string;
  /** Ícone escolhido (nome do IconComponent); sem ele, o app adivinha pelo comando. */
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
    /** Ajuste do tamanho dos overlays (1 = automático pela resolução). */
    scale: number;
    position?: { x: number; y: number };
  };
  hotkeys: { prev: string; next: string; pause: string; toggleHud: string; omnikey: string; hideout: string; macroMenu: string; regexMenu: string; priceCheck: string; priceLocked: string };
  /** Checagem de preço (modelo do Exiled Exchange 2). */
  price: { enabled: boolean; league: string; statRange: number; exact: boolean; listing: 'securable' | 'available' | 'online' | 'any'; coreCurrency: 'exalted' | 'chaos'; showSeller: boolean; accountName: string; defaultAll: boolean };
  macros: { items: ChatMacro[] };
  updates: { autoCheck: boolean };
  ui: { lang: UiLang; gameNames: GameNamesMode; /** O jogador escolheu o idioma do jogo à mão: a detecção automática não mexe mais. */ gameNamesManual?: boolean; /** Tamanho do texto do app principal (1 = original; padrão 1,1). */ appScale?: number; };
  window: { escMenu: boolean; startMinimized: boolean; disableGpu?: boolean; gameTitle?: string };
  /** Fonte de Navegador do OBS: espelho das janelas do app (HUD, popups e app aberto com ESC), servidor local com chave. */
  obs?: { enabled: boolean; port: number; key: string };
  itemInfo: { enabled: boolean; omnikey: boolean };
  mapInfo: {
    enabled: boolean;
    ranks: Record<string, number>;
    hidden: Record<string, boolean>;
    /** Overlay começa só com o resumo (o resto em "Ver outros"). */
    compact: boolean;
    /** Esconde os modificadores neutros (nota 0) na lista completa. */
    hideNeutral: boolean;
    /** Perfil ativo e os perfis guardados (notas por build). */
    profile: string;
    profiles: Record<string, { ranks: Record<string, number>; hidden: Record<string, boolean> }>;
    /** Interesse para o farm (por mod): 1 desejável, 2 prioritário (ausente = sem interesse). */
    interest: Record<string, number>;
    /** Valores mínimos das propriedades do waystone (ex.: raridade >= 50). 0/ausente = sem mínimo. */
    mins: Record<string, number>;
    /** Perfil de farm ativo e os guardados (independentes dos perfis de build). */
    farmProfile: string;
    farmProfiles: Record<string, { interest: Record<string, number>; mins: Record<string, number> }>;
  };
  regex: {
    gemLists: GemList[];
    saved: SavedString[];
    exactGemNames: boolean;
    seeded: boolean;
    /** Seleção rápida (tecla no jogo): escolhe a busca sem abrir o app e aplica no campo de busca do vendedor. */
    quick: { onlyFavorites: boolean; closeAfter: boolean; remember: boolean; autoPaste: boolean; lastId?: string };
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
  /** Atalhos que o Windows recusou porque outro programa já usa a combinação. */
  hotkeyConflicts?: string[];
  /** O jogo roda como administrador e o Guia não: o Windows não entrega os atalhos. */
  gameElevated?: boolean;
  /** Nem o jogo em foco nem uma janela dele aberta (há mais de 8 s): "jogo não encontrado". */
  gameMissing?: boolean;
}

/** Item de recompensa já interpretado, pronto para exibir. */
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
  destination: string;
  /** O HUD está mostrando um opcional (o jogador entrou na área dele). */
  optionalFocus?: boolean;
  /** Dica do vendedor (cidade): quantas buscas favoritas e a tecla do menu rápido. */
  vendorTip?: { count: number; key: string };
  progress: string;
  hasPrev: boolean;
  hasNext: boolean;
  timer: { enabled: boolean; total: string; act: string; state: 'idle' | 'running' | 'paused' | 'finished'; reason: string };
  level: { char: number | null; area: number | null; diff: string; state: LevelState; recommended: string };
  /** Alarmes ativos (Ferramentas), no rodapé do HUD. */
  alarms: { label: string; time: string; ringing: boolean; paused: boolean }[];
  opacity: number;
}

/** Overlays de alarme e de notas fixas (janelinhas por cima do jogo). */
export type WidgetKind = 'alarm' | 'note';

export interface WidgetSnapshot {
  /** O jogador quer ver o overlay dos alarmes (não fechou no X e a opção está ligada). */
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
  /** Personagem dono da run (ao entrar outro personagem novo, a run recomeça). */
  character?: string;
}

export interface PersistedState {
  guide: { stepId: string | null };
  timer: {
    run: TimerRun | null;
    currentAct: number;
    manualPause: boolean;
  };
  history: TimerRun[];
}
