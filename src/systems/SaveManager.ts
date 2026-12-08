import { SAVE_KEY } from '@/config/game';
import { bus } from '@/core/EventBus';
import { SKINS } from '@/data/skins';
import type { Appearance, StageSettings } from '@/types';

const LEGACY_SAVE_KEY = 'decodify.save.v1';
const PREVIOUS_SAVE_KEY = 'decodify.save.v2';

/** Minimal storage interface so the save system is testable in Node. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface BestEntry {
  coins: number;
  score: number;
  shards?: number;
  bestTimeMs?: number;
}

export interface SaveData {
  version: 3;
  /** Level ids the player may enter. */
  unlocked: string[];
  /** Personal bests per level id. */
  best: Record<string, BestEntry>;
  wallet: number;
  ownedSkins: string[];
  equippedSkin: string;
  stageSettings: Record<string, StageSettings>;
  appearance: Appearance;
}

const DEFAULT_UNLOCKED = ['1-1'];

function defaultSave(): SaveData {
  return {
    version: 3,
    unlocked: [...DEFAULT_UNLOCKED],
    best: {},
    wallet: 0,
    ownedSkins: ['classic'],
    equippedSkin: 'classic',
    stageSettings: {},
    appearance: 'dark',
  };
}

function detectStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * Progress persistence (v3 with v1/v2 migration): unlocks, bests (with optional
 * shards & bestTimeMs), coin wallet, skins, per-stage challenge settings, and appearance.
 */
export class SaveManager {
  private data: SaveData;

  constructor(private storage: StorageLike | null = detectStorage()) {
    this.data = this.load();
  }

  private load(): SaveData {
    if (!this.storage) return defaultSave();
    try {
      const raw =
        this.storage.getItem(SAVE_KEY) ??
        this.storage.getItem(PREVIOUS_SAVE_KEY) ??
        this.storage.getItem(LEGACY_SAVE_KEY);
      if (!raw) return defaultSave();
      return this.migrate(JSON.parse(raw) as Partial<SaveData>);
    } catch {
      return defaultSave();
    }
  }

  private migrate(raw: Omit<Partial<SaveData>, 'version'> & { version?: number }): SaveData {
    if (raw.version !== 1 && raw.version !== 2 && raw.version !== 3) return defaultSave();
    const ownedSkins = Array.isArray(raw.ownedSkins)
      ? [
          ...new Set([
            'classic',
            ...raw.ownedSkins.filter((id) => SKINS.some((skin) => skin.id === id)),
          ]),
        ]
      : ['classic'];
    const stageSettings: Record<string, StageSettings> = {};
    if (raw.stageSettings && typeof raw.stageSettings === 'object') {
      for (const [levelId, value] of Object.entries(raw.stageSettings)) {
        if (!value || !['easy', 'medium', 'hard'].includes(value.difficulty)) continue;
        stageSettings[levelId] = {
          difficulty: value.difficulty,
          nightfall: value.nightfall === true && value.difficulty !== 'easy',
        };
      }
    }
    return {
      version: 3,
      unlocked:
        Array.isArray(raw.unlocked) && raw.unlocked.length > 0
          ? [...new Set([...DEFAULT_UNLOCKED, ...raw.unlocked])]
          : [...DEFAULT_UNLOCKED],
      best: raw.best && typeof raw.best === 'object' ? raw.best : {},
      wallet: Number.isFinite(raw.wallet) ? Math.max(0, Math.floor(raw.wallet as number)) : 0,
      ownedSkins,
      equippedSkin: ownedSkins.includes(raw.equippedSkin ?? 'classic')
        ? (raw.equippedSkin ?? 'classic')
        : 'classic',
      stageSettings,
      appearance: raw.appearance === 'light' ? 'light' : 'dark',
    };
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Private mode / quota — progress simply will not persist.
    }
  }

  get snapshot(): SaveData {
    return {
      version: 3,
      unlocked: [...this.data.unlocked],
      best: { ...this.data.best },
      wallet: this.data.wallet,
      ownedSkins: [...this.data.ownedSkins],
      equippedSkin: this.data.equippedSkin,
      stageSettings: Object.fromEntries(
        Object.entries(this.data.stageSettings).map(([id, setting]) => [id, { ...setting }]),
      ),
      appearance: this.data.appearance,
    };
  }

  get wallet(): number {
    return this.data.wallet;
  }

  get ownedSkins(): string[] {
    return [...this.data.ownedSkins];
  }

  get equippedSkin(): string {
    return this.data.equippedSkin;
  }

  get appearance(): Appearance {
    return this.data.appearance;
  }

  setAppearance(appearance: Appearance): void {
    this.data.appearance = appearance;
    this.persist();
    bus.emit('appearance:changed', { appearance });
  }

  toggleAppearance(): Appearance {
    const appearance = this.data.appearance === 'dark' ? 'light' : 'dark';
    this.setAppearance(appearance);
    return appearance;
  }

  skinTint(skinId = this.data.equippedSkin): number | undefined {
    return SKINS.find((skin) => skin.id === skinId)?.tint;
  }

  creditCoins(amount: number): void {
    const value = Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
    if (value === 0) return;
    this.data.wallet += value;
    this.persist();
    bus.emit('wallet:changed', { wallet: this.data.wallet });
  }

  purchaseSkin(skinId: string): 'purchased' | 'owned' | 'insufficient' | 'unknown' {
    const skin = SKINS.find((entry) => entry.id === skinId);
    if (!skin) return 'unknown';
    if (this.data.ownedSkins.includes(skinId)) return 'owned';
    if (this.data.wallet < skin.cost) return 'insufficient';
    this.data.wallet -= skin.cost;
    this.data.ownedSkins.push(skinId);
    this.data.equippedSkin = skinId;
    this.persist();
    bus.emit('wallet:changed', { wallet: this.data.wallet });
    return 'purchased';
  }

  equipSkin(skinId: string): boolean {
    if (!this.data.ownedSkins.includes(skinId)) return false;
    this.data.equippedSkin = skinId;
    this.persist();
    return true;
  }

  stageSettingsFor(levelId: string): StageSettings {
    return { ...(this.data.stageSettings[levelId] ?? { difficulty: 'medium', nightfall: false }) };
  }

  setStageSettings(levelId: string, settings: StageSettings): void {
    this.data.stageSettings[levelId] = {
      difficulty: settings.difficulty,
      nightfall: settings.difficulty !== 'easy' && settings.nightfall,
    };
    this.persist();
  }

  isUnlocked(levelId: string): boolean {
    return this.data.unlocked.includes(levelId);
  }

  unlock(levelId: string): void {
    if (this.isUnlocked(levelId)) return;
    this.data.unlocked.push(levelId);
    this.persist();
  }

  /** Unlock every provided level id (used by the Level Select judge shortcut). */
  unlockAll(levelIds: string[]): void {
    let changed = false;
    for (const id of levelIds) {
      if (!this.isUnlocked(id)) {
        this.data.unlocked.push(id);
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  bestFor(levelId: string): BestEntry | undefined {
    return this.data.best[levelId];
  }

  recordBest(levelId: string, entry: BestEntry): void {
    const previous = this.data.best[levelId];
    const next: BestEntry = {
      coins: Math.max(previous?.coins ?? 0, entry.coins),
      score: Math.max(previous?.score ?? 0, entry.score),
    };
    if (entry.shards !== undefined || previous?.shards !== undefined) {
      next.shards = Math.max(previous?.shards ?? 0, entry.shards ?? 0);
    }
    if (entry.bestTimeMs !== undefined || previous?.bestTimeMs !== undefined) {
      next.bestTimeMs =
        previous?.bestTimeMs !== undefined && entry.bestTimeMs !== undefined
          ? Math.min(previous.bestTimeMs, entry.bestTimeMs)
          : (entry.bestTimeMs ?? previous?.bestTimeMs);
    }
    this.data.best[levelId] = next;
    this.persist();
  }

  reset(): void {
    this.data = defaultSave();
    this.persist();
  }
}

export const save = new SaveManager();
