import type { StepKind } from '../../../../ipc/models';

// Bridge data shapes (config, saved state, HUD, log) live in ipc/models.ts; re-exported here for the screens.
export type * from '../../../../ipc/models';

export interface AreaInfo {
  id: string;
  act: number;
  name: string;
  town?: boolean;
  levelMin?: number;
  levelMax?: number;
}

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
