import { bus } from '@/core/EventBus';
import { save } from '@/systems/SaveManager';
import type { Difficulty, StageSettings } from '@/types';

export const LIVES_BY_DIFFICULTY: Record<Difficulty, number> = {
  easy: 7,
  medium: 5,
  hard: 3,
};

/**
 * Run state that must survive a scene restart: lives, coins, score, shards,
 * challenge settings, and per-stage object deduplication.
 */
class GameState {
  lives = LIVES_BY_DIFFICULTY.medium;
  difficulty: Difficulty = 'medium';
  nightfall = false;
  autoplayEnabled = false;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  /** Data shards collected in the current level. */
  levelShards = 0;
  levelTotalShards = 0;
  /** Deaths on the current level (feeds adaptive AI hints). */
  levelDeaths = 0;
  currentLevelId = '';
  private collectedCoins = new Set<string>();
  private defeatedEnemies = new Set<string>();

  startRun(
    levelId: string,
    difficulty: Difficulty = this.difficulty,
    nightfall = false,
  ): void {
    this.difficulty = difficulty;
    this.nightfall = difficulty !== 'easy' && nightfall;
    this.autoplayEnabled = false;
    this.lives = LIVES_BY_DIFFICULTY[difficulty];
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.levelShards = 0;
    this.levelTotalShards = 0;
    this.levelDeaths = 0;
    this.collectedCoins.clear();
    this.defeatedEnemies.clear();
    this.startLevel(levelId, true);
  }

  /** Entering a new level keeps lives/score, resets per-level counters; retry keeps collected objects. */
  startLevel(levelId: string, options: boolean | StageSettings = false): void {
    const isNewLevel = this.currentLevelId !== levelId;
    const resetDeaths = typeof options === 'boolean' ? options : false;
    const settings = typeof options === 'object' ? options : undefined;

    if (isNewLevel || resetDeaths) {
      this.levelDeaths = 0;
    }
    if (isNewLevel) {
      this.levelCoins = 0;
      this.levelShards = 0;
      this.levelTotalShards = 0;
      this.collectedCoins.clear();
      this.defeatedEnemies.clear();
      if (settings) {
        this.difficulty = settings.difficulty;
        this.nightfall = settings.difficulty !== 'easy' && settings.nightfall;
        this.lives = LIVES_BY_DIFFICULTY[settings.difficulty];
        bus.emit('lives:changed', { lives: this.lives });
      }
    }
    this.currentLevelId = levelId;
  }

  setShardProgress(collected: number, total: number): void {
    this.levelShards = collected;
    this.levelTotalShards = total;
    bus.emit('shards:changed', { shards: this.levelShards, total: this.levelTotalShards });
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    save.creditCoins(1);
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  hasCollectedCoin(id: string): boolean {
    return this.collectedCoins.has(id);
  }

  markCoinCollected(id: string): boolean {
    if (this.collectedCoins.has(id)) return false;
    this.collectedCoins.add(id);
    return true;
  }

  hasDefeatedEnemy(id: string): boolean {
    return this.defeatedEnemies.has(id);
  }

  markEnemyDefeated(id: string): boolean {
    if (this.defeatedEnemies.has(id)) return false;
    this.defeatedEnemies.add(id);
    return true;
  }

  addShard(): void {
    this.levelShards += 1;
    this.addScore(150);
    bus.emit('shards:changed', { shards: this.levelShards, total: this.levelTotalShards });
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  recordDeath(): void {
    this.levelDeaths += 1;
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  reset(): void {
    this.lives = LIVES_BY_DIFFICULTY.medium;
    this.difficulty = 'medium';
    this.nightfall = false;
    this.autoplayEnabled = false;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.levelShards = 0;
    this.levelTotalShards = 0;
    this.levelDeaths = 0;
    this.currentLevelId = '';
    this.collectedCoins.clear();
    this.defeatedEnemies.clear();
  }
}

export const gameState = new GameState();
