/**
 * Shared, framework-free types.
 *
 * Everything here is data only. Nothing in this file imports Phaser, which is
 * why the level validator and the unit tests can use it in plain Node.
 */

/** The kinds of tile the level loader understands. */
export type TileKind = 'solid' | 'oneway' | 'spike' | 'spring';

/** Active signal frequency for Phase Shift mechanics. */
export type Phase = 'alpha' | 'beta';

/** A point in **tile** units (fractional values are allowed). */
export interface TilePoint {
  x: number;
  y: number;
}

/**
 * One thing to place in a level. `type` is looked up in the entity registry,
 * so participants add new object types without touching the loader.
 */
export interface SpawnSpec {
  type: string;
  x: number;
  y: number;
  /** Stable across scene restarts so picked-up objects stay gone. */
  id?: string;
  [key: string]: unknown;
}

export type Difficulty = 'easy' | 'medium' | 'hard';
export type Appearance = 'light' | 'dark';

export interface StageSettings {
  difficulty: Difficulty;
  /** Adds periodic blackout windows in medium and hard modes. */
  nightfall: boolean;
}

/**
 * A level is plain JSON: a rectangular ASCII map plus a list of objects.
 * See docs/LEVEL_FORMAT.md for a guided tour.
 */
export interface LevelDef {
  id: string;
  world: number;
  name: string;
  /** Visual theme. Defaults to `meadow`. */
  theme?: ThemeName;
  /** Optional override; defaults to GAME.TILE_SIZE (32). */
  tileSize?: number;
  /** Where the player appears, in tile units. */
  playerStart: TilePoint;
  /** Maps single characters in `map` to a tile kind. Unlisted chars are empty. */
  legend: Record<string, TileKind>;
  /** Equal-length rows of characters. */
  map: string[];
  /** Enemies, coins, NPCs, the goal, platforms… */
  objects?: SpawnSpec[];
  /** Short line shown when the level starts. */
  hint?: string;
}

export type ThemeName = 'meadow' | 'cave' | 'dusk' | 'cipher' | 'crystal' | 'eclipse';

/** Theme colours + which tile textures to draw. */
export interface Theme {
  sky: number;
  hillFar: number;
  hillNear: number;
  cloud: number;
  accent: number;
  /** Optional star colour for night worlds. */
  sparkle?: number;
}

/** Payloads for the global event bus. Add your own events here. */
export interface GameEvents {
  'coins:changed': { coins: number };
  'wallet:changed': { wallet: number };
  'lives:changed': { lives: number };
  'score:changed': { score: number };
  'shards:changed': { shards: number; total: number };
  'phase:changed': { phase: Phase };
  'phase:blocked': Record<string, never>;
  'dash:changed': { ready: boolean };
  'audio:muted': { muted: boolean };
  'appearance:changed': { appearance: Appearance };
  'timer:tick': { elapsedMs: number };
  'level:started': {
    levelId: string;
    name: string;
    hint?: string;
    lives: number;
    coins: number;
    score: number;
  };
  'level:complete': { levelId: string; coins: number; score: number; lives: number };
  'game:over': { levelId: string; coins: number; score: number };
  toast: { text: string };
  'tuning:changed': { key: string; value: number };
}

/** Result handed to the ResultScene. */
export interface RunResult {
  outcome: 'complete' | 'gameover';
  levelId: string;
  coins: number;
  score: number;
  lives: number;
  shards?: number;
  totalShards?: number;
  timeMs?: number;
  isNewBest?: boolean;
}
