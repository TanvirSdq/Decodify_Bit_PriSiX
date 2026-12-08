import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { resolveTheme, uiPalette } from '@/config/theme';
import { generateCipherStage } from '@/ai/decodifyAi';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { registerLevel, WORLDS, type World } from '@/levels/worlds';
import { audio } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import type { Difficulty, LevelDef, StageSettings } from '@/types';
import { addAppearanceToggle } from '@/ui/AppearanceToggle';
import { Button } from '@/ui/Button';
import { sharpenText } from '@/ui/sharpenText';

interface Card {
  level: LevelDef;
  worldIndex: number;
  localIndex: number;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  nameText: Phaser.GameObjects.Text;
  badgeText: Phaser.GameObjects.Text;
  locked: boolean;
}

const WORLD_ACCENTS = [0x4ade80, 0x38bdf8, 0xf472b6] as const;
const WORLD_ACCENT_HEX = ['#86efac', '#7dd3fc', '#f9a8d4'] as const;

function formatTime(ms: number): string {
  const totalTenths = Math.floor(Math.max(0, ms) / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${tenths}`;
}

/**
 * 3-world stage selector with Coin Studio shop, Light/Dark theme toggle,
 * Stage Settings difficulty/Nightfall modal, Judge Access modal, and AI Cipher Stage.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private aiBusy = false;
  private aiButton?: Button;
  private feedbackText!: Phaser.GameObjects.Text;
  private feedbackTimer?: Phaser.Time.TimerEvent;
  private summaryText = '';
  private walletText!: Phaser.GameObjects.Text;

  private modalRoot?: Phaser.GameObjects.Container;
  private activeSettings?: StageSettings;
  private difficultyButtons: Button[] = [];
  private nightfallButton?: Button;
  private settingDescription?: Phaser.GameObjects.Text;
  private judgeDescription?: Phaser.GameObjects.Text;
  private judgeButton?: Button;
  private unsubscribers: Array<() => void> = [];

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(data?: { selected?: number }): void {
    this.cards = [];
    this.aiBusy = false;
    this.modalRoot = undefined;
    this.difficultyButtons = [];
    audio.attachScene(this);
    audio.startMenuBgm();

    const theme = resolveTheme('cipher', save.appearance);
    createBackground(this, theme, GAME.WIDTH, 'cipher');
    const palette = uiPalette(save.appearance);

    const all = WORLDS.flatMap((w) => w.levels);
    const clearedCount = all.filter((l) => Boolean(save.bestFor(l.id))).length;
    const totalShards = all.reduce((sum, l) => sum + (save.bestFor(l.id)?.shards ?? 0), 0);
    this.summaryText = `Cleared ${clearedCount}/${all.length}  ·  ◆ ${totalShards} Shards  ·  Click or press ENTER for Stage Settings`;

    this.add
      .rectangle(GAME.WIDTH / 2, 34, 930, 56, palette.panel, 0.88)
      .setStrokeStyle(1, 0x38bdf8, 0.28);

    addAppearanceToggle(this, 88, 34, () => this.scene.restart({ selected: this.selected }));

    this.add
      .text(GAME.WIDTH / 2, 22, 'DECODIFY  ·  SELECT SIGNAL SECTOR', {
        fontFamily: GAME.FONT,
        fontSize: '25px',
        fontStyle: 'bold',
        color: palette.text,
        stroke: save.appearance === 'light' ? '#ffffff' : '#08111e',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    this.feedbackText = this.add
      .text(GAME.WIDTH / 2, 49, this.summaryText, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: palette.muted,
      })
      .setOrigin(0.5);

    this.add
      .rectangle(GAME.WIDTH - 148, 34, 112, 28, palette.card, 0.95)
      .setStrokeStyle(1, 0xffd166, 0.45);
    this.add.image(GAME.WIDTH - 190, 34, TEX.coin).setScale(0.72);
    this.walletText = this.add
      .text(GAME.WIDTH - 175, 34, `${save.wallet}`, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: save.appearance === 'light' ? '#b45309' : '#ffe9a8',
      })
      .setOrigin(0, 0.5);

    const soundPill = this.add
      .text(GAME.WIDTH - 18, 34, audio.isMuted ? 'SFX: MUTE' : 'SFX: ON', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: audio.isMuted ? '#fca5a5' : '#7ef2d0',
        backgroundColor: '#111d2f',
        padding: { x: 7, y: 5 },
      })
      .setOrigin(1, 0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        const muted = audio.toggleMute();
        soundPill
          .setText(muted ? 'SFX: MUTE' : 'SFX: ON')
          .setColor(muted ? '#fca5a5' : '#7ef2d0');
      });

    const rowBaseY = 78;
    const rowSpacing = 120;
    WORLDS.forEach((world, worldIndex) => {
      const labelY = rowBaseY + worldIndex * rowSpacing;
      this.add
        .text(GAME.WIDTH / 2, labelY, `WORLD ${world.id}  —  ${world.name.toUpperCase()}`, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          fontStyle: 'bold',
          color: WORLD_ACCENT_HEX[worldIndex % WORLD_ACCENT_HEX.length],
          stroke: '#08111e',
          strokeThickness: 4,
        })
        .setOrigin(0.5);

      world.levels.forEach((level, localIndex) => {
        this.createCard(world, worldIndex, level, localIndex, labelY + 55);
      });
    });

    new Button(this, 176, GAME.HEIGHT - 52, 'COIN STUDIO  [S]', {
      width: 230,
      height: 36,
      onClick: () => this.openShop(),
    });

    this.aiButton = new Button(this, GAME.WIDTH / 2, GAME.HEIGHT - 52, '✦ AI Cipher Stage  [G]', {
      width: 280,
      height: 36,
      primary: true,
      onClick: () => void this.launchAiCipherStage(),
    });

    new Button(this, GAME.WIDTH - 176, GAME.HEIGHT - 52, 'JUDGE ACCESS  [J]', {
      width: 230,
      height: 36,
      onClick: () => this.openJudgeAccess(),
    });

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 16,
        '↑↓←→  navigate    ENTER  settings    1-7  quick play    S  shop    G  AI stage    U  unlock all    ESC  back',
        { fontFamily: GAME.MONO, fontSize: '11px', color: '#94a3b8' },
      )
      .setOrigin(0.5);

    this.select(data?.selected ?? 0);

    this.unsubscribers.push(
      bus.on('wallet:changed', ({ wallet }) => this.walletText.setText(`${wallet}`)),
    );
    this.events.on('resume', () => {
      this.walletText.setText(`${save.wallet}`);
      audio.attachScene(this);
    });
    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
    });

    this.input.keyboard?.on('keydown-LEFT', () => {
      if (this.modalRoot) {
        this.cycleDifficulty(-1);
        return;
      }
      audio.menuTick();
      this.move(-1);
    });
    this.input.keyboard?.on('keydown-RIGHT', () => {
      if (this.modalRoot) {
        this.cycleDifficulty(1);
        return;
      }
      audio.menuTick();
      this.move(1);
    });
    this.input.keyboard?.on('keydown-UP', () => {
      if (this.modalRoot) return;
      audio.menuTick();
      this.moveRow(-1);
    });
    this.input.keyboard?.on('keydown-DOWN', () => {
      if (this.modalRoot) return;
      audio.menuTick();
      this.moveRow(1);
    });
    this.input.keyboard?.on('keydown-ENTER', () => {
      if (this.modalRoot && this.activeSettings) this.startSelected();
      else if (!this.modalRoot) this.openSettings();
    });
    this.input.keyboard?.on('keydown-SPACE', () => {
      if (this.modalRoot && this.activeSettings) this.startSelected();
      else if (!this.modalRoot) this.openSettings();
    });
    this.input.keyboard?.on('keydown-N', () => {
      if (this.modalRoot && this.activeSettings) this.toggleNightfall();
    });
    this.input.keyboard?.on('keydown-S', () => {
      if (!this.modalRoot) this.openShop();
    });
    this.input.keyboard?.on('keydown-J', () => {
      if (!this.modalRoot) this.openJudgeAccess();
    });
    this.input.keyboard?.on('keydown-G', () => {
      if (!this.modalRoot) void this.launchAiCipherStage();
    });
    this.input.keyboard?.on('keydown-M', () => {
      const muted = audio.toggleMute();
      soundPill
        .setText(muted ? 'SFX: MUTE' : 'SFX: ON')
        .setColor(muted ? '#fca5a5' : '#7ef2d0');
    });
    this.input.keyboard?.on('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart({ selected: this.selected });
    });
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.modalRoot) this.closeModal();
      else this.scene.start(SCENES.TITLE);
    });
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (this.modalRoot) return;
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.quickStartSelected();
      }
    });

    sharpenText(this);
  }

  private createCard(
    world: World,
    worldIndex: number,
    level: LevelDef,
    localIndex: number,
    y: number,
  ): void {
    const unlocked = save.isUnlocked(level.id);
    const width = world.levels.length >= 3 ? 222 : 264;
    const height = 84;
    const gap = 22;
    const total = world.levels.length * width + (world.levels.length - 1) * gap;
    const x = GAME.WIDTH / 2 - total / 2 + width / 2 + localIndex * (width + gap);
    const biomeAccent = WORLD_ACCENTS[worldIndex % WORLD_ACCENTS.length];

    const frame = this.add.rectangle(0, 0, width, height, 0x111d2f, 0.94).setOrigin(0.5);
    frame.setStrokeStyle(2, unlocked ? biomeAccent : 0x475569, unlocked ? 0.45 : 0.25);

    const accent = this.add
      .rectangle(0, -height / 2 + 2, width - 4, 3, unlocked ? biomeAccent : 0x475569, unlocked ? 0.9 : 0.35)
      .setOrigin(0.5, 0);

    const number = this.add
      .text(-width / 2 + 12, -height / 2 + 10, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: unlocked ? '#94a3b8' : '#64748b',
      })
      .setOrigin(0, 0);

    const best = save.bestFor(level.id);
    const badgeLabel = !unlocked ? 'LOCKED' : best ? 'CLEARED' : 'PLAY';
    const badgeColor = !unlocked ? '#fca5a5' : best ? '#7ef2d0' : '#7dd3fc';
    const badgeText = this.add
      .text(width / 2 - 12, -height / 2 + 10, badgeLabel, {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        fontStyle: 'bold',
        color: badgeColor,
      })
      .setOrigin(1, 0);

    const nameText = this.add
      .text(0, -2, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        fontStyle: 'bold',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: width - 22 },
      })
      .setOrigin(0.5);

    const statParts: string[] = [];
    if (best) {
      statParts.push(`${best.coins}c`);
      statParts.push(`${best.score}pt`);
      if (best.shards !== undefined) statParts.push(`◆${best.shards}`);
      if (best.bestTimeMs !== undefined) statParts.push(formatTime(best.bestTimeMs));
    }
    const stats = this.add
      .text(0, 23, best ? statParts.join(' · ') : unlocked ? 'ready to decode' : 'clear prior stage', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: best ? '#cbd5e1' : '#64748b',
        align: 'center',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, accent, number, badgeText, nameText, stats]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => {
      if (!this.modalRoot) this.select(cardIndex);
    });
    container.on('pointerdown', () => {
      if (this.modalRoot) return;
      this.select(cardIndex);
      this.openSettings();
    });

    this.cards.push({
      level,
      worldIndex,
      localIndex,
      container,
      frame,
      nameText,
      badgeText,
      locked: !unlocked,
    });
  }

  private async launchAiCipherStage(): Promise<void> {
    if (this.aiBusy) return;
    this.aiBusy = true;
    this.aiButton?.setLabel('Decoding cipher blueprint...');

    const { level, fromAi } = await generateCipherStage();
    if (!this.sys.isActive()) return;

    const note = fromAi
      ? `${level.hint ?? ''} (AI Generated)`
      : `${level.hint ?? ''} (Offline Fallback)`;
    registerLevel({ ...level, hint: note.trim() });
    const settings = save.stageSettingsFor(level.id);
    gameState.startRun(level.id, settings.difficulty, settings.nightfall);
    this.aiBusy = false;
    audio.start();
    this.scene.start(SCENES.GAME, { levelId: level.id });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      const biomeAccent = WORLD_ACCENTS[card.worldIndex % WORLD_ACCENTS.length];
      card.frame.setStrokeStyle(
        active ? 3 : 2,
        active ? 0xffd166 : card.locked ? 0x475569 : biomeAccent,
        active ? 1 : card.locked ? 0.25 : 0.45,
      );
      card.frame.setFillStyle(active ? 0x1b2d47 : 0x111d2f, 0.96);
      card.container.setScale(active ? 1.03 : 1);
    });
  }

  private move(delta: number): void {
    this.select(this.selected + delta);
  }

  private moveRow(rowDelta: number): void {
    const current = this.cards[this.selected];
    if (!current) return;
    const targetWorld = (current.worldIndex + rowDelta + WORLDS.length) % WORLDS.length;
    const rowCards = this.cards
      .map((card, idx) => ({ card, idx }))
      .filter(({ card }) => card.worldIndex === targetWorld);
    if (rowCards.length === 0) return;
    const target = rowCards[Math.min(current.localIndex, rowCards.length - 1)];
    if (target) this.select(target.idx);
  }

  private openSettings(): void {
    const card = this.cards[this.selected];
    if (!card || card.locked) {
      audio.phaseBlocked();
      this.cameras.main.shake(120, 0.004);
      this.showFeedback('Stage locked — clear the previous stage or press U to unlock all', '#fca5a5');
      return;
    }

    this.closeModal();
    this.activeSettings = save.stageSettingsFor(card.level.id);
    const palette = uiPalette(save.appearance);
    const root = this.add.container(0, 0).setDepth(DEPTH.overlay);
    this.modalRoot = root;

    root.add(
      this.add.rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, palette.overlay, 0.72).setOrigin(0).setInteractive(),
    );
    root.add(
      this.add
        .rectangle(GAME.WIDTH / 2, GAME.HEIGHT / 2, 644, 404, palette.panel, 0.98)
        .setStrokeStyle(2, 0x38bdf8, 0.6),
    );
    root.add(
      this.add
        .text(GAME.WIDTH / 2, 104, 'STAGE SETTINGS', {
          fontFamily: GAME.FONT,
          fontSize: '28px',
          fontStyle: 'bold',
          color: palette.text,
        })
        .setOrigin(0.5),
    );
    root.add(
      this.add
        .text(GAME.WIDTH / 2, 138, `${card.level.id}  ·  ${card.level.name}`, {
          fontFamily: GAME.FONT,
          fontSize: '16px',
          color: palette.muted,
        })
        .setOrigin(0.5),
    );
    root.add(
      this.add
        .text(GAME.WIDTH / 2, 176, 'CHOOSE YOUR LIVES & CHALLENGE', {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: palette.muted,
        })
        .setOrigin(0.5),
    );

    const options: Array<{ difficulty: Difficulty; label: string; x: number }> = [
      { difficulty: 'easy', label: 'EASY · 7 LIVES', x: 315 },
      { difficulty: 'medium', label: 'MEDIUM · 5 LIVES', x: 480 },
      { difficulty: 'hard', label: 'HARD · 3 LIVES', x: 645 },
    ];
    this.difficultyButtons = options.map(({ difficulty, label, x }) => {
      const button = new Button(this, x, 218, label, {
        width: 154,
        height: 46,
        primary: difficulty === this.activeSettings?.difficulty,
        onClick: () => this.chooseDifficulty(difficulty),
      });
      button.setDepth(DEPTH.overlay + 1);
      root.add(button);
      return button;
    });

    this.nightfallButton = new Button(this, GAME.WIDTH / 2, 282, '', {
      width: 282,
      height: 40,
      onClick: () => this.toggleNightfall(),
    });
    this.nightfallButton.setDepth(DEPTH.overlay + 1);
    root.add(this.nightfallButton);

    this.settingDescription = this.add
      .text(GAME.WIDTH / 2, 326, '', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        color: palette.muted,
        align: 'center',
        wordWrap: { width: 520 },
      })
      .setOrigin(0.5);
    root.add(this.settingDescription);

    const playButton = new Button(this, GAME.WIDTH / 2, 389, 'START THIS STAGE  [ENTER]', {
      width: 268,
      height: 46,
      primary: true,
      onClick: () => this.startSelected(),
    });
    playButton.setDepth(DEPTH.overlay + 1);
    root.add(playButton);

    const backButton = new Button(this, GAME.WIDTH / 2, 446, 'BACK TO STAGES  [ESC]', {
      width: 210,
      height: 36,
      onClick: () => this.closeModal(),
    });
    backButton.setDepth(DEPTH.overlay + 1);
    root.add(backButton);

    this.updateSettingsPanel();
    sharpenText(this);
  }

  private cycleDifficulty(delta: number): void {
    if (!this.activeSettings) return;
    const order: Difficulty[] = ['easy', 'medium', 'hard'];
    const idx = order.indexOf(this.activeSettings.difficulty);
    const next = order[(idx + delta + order.length) % order.length];
    audio.menuTick();
    this.chooseDifficulty(next);
  }

  private chooseDifficulty(difficulty: Difficulty): void {
    if (!this.activeSettings) return;
    this.activeSettings.difficulty = difficulty;
    if (difficulty === 'easy') this.activeSettings.nightfall = false;
    const level = this.cards[this.selected]?.level;
    if (level) save.setStageSettings(level.id, this.activeSettings);
    this.updateSettingsPanel();
  }

  private toggleNightfall(): void {
    if (!this.activeSettings || this.activeSettings.difficulty === 'easy') return;
    audio.menuTick();
    this.activeSettings.nightfall = !this.activeSettings.nightfall;
    const level = this.cards[this.selected]?.level;
    if (level) save.setStageSettings(level.id, this.activeSettings);
    this.updateSettingsPanel();
  }

  private updateSettingsPanel(): void {
    if (!this.activeSettings) return;
    this.difficultyButtons.forEach((button, index) =>
      button.setSelected(['easy', 'medium', 'hard'][index] === this.activeSettings?.difficulty),
    );
    this.nightfallButton?.setLabel(
      this.activeSettings.difficulty === 'easy'
        ? 'NIGHTFALL · EASY MODE'
        : `NIGHTFALL [N] · ${this.activeSettings.nightfall ? 'ON' : 'OFF'}`,
    );
    this.nightfallButton?.setSelected(this.activeSettings.nightfall);
    const details: Record<Difficulty, string> = {
      easy: 'Seven lives. No blackout or lightning events.',
      medium: 'Five lives. Optional Nightfall: a 2.5s blackout spotlight every 10s.',
      hard: 'Three lives. Telegraph-led lightning strikes; Nightfall can be enabled too.',
    };
    const extra =
      this.activeSettings.nightfall && this.activeSettings.difficulty !== 'easy'
        ? ' Your light halo stays visible during each blackout.'
        : '';
    this.settingDescription?.setText(details[this.activeSettings.difficulty] + extra);
  }

  private openJudgeAccess(): void {
    this.closeModal();
    const allLevelsList = WORLDS.flatMap((world) => world.levels);
    const allUnlocked = allLevelsList.every((level) => save.isUnlocked(level.id));
    const palette = uiPalette(save.appearance);
    const root = this.add.container(0, 0).setDepth(DEPTH.overlay);
    this.modalRoot = root;

    root.add(
      this.add.rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, palette.overlay, 0.72).setOrigin(0).setInteractive(),
    );
    root.add(
      this.add
        .rectangle(GAME.WIDTH / 2, GAME.HEIGHT / 2, 584, 302, palette.panel, 0.98)
        .setStrokeStyle(2, 0xffd166, 0.62),
    );
    root.add(
      this.add
        .text(GAME.WIDTH / 2, 160, 'JUDGE ACCESS', {
          fontFamily: GAME.FONT,
          fontSize: '30px',
          fontStyle: 'bold',
          color: palette.text,
        })
        .setOrigin(0.5),
    );
    this.judgeDescription = this.add
      .text(GAME.WIDTH / 2, 220, '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: palette.muted,
        align: 'center',
        wordWrap: { width: 470 },
      })
      .setOrigin(0.5);
    root.add(this.judgeDescription);

    this.judgeButton = new Button(
      this,
      GAME.WIDTH / 2,
      291,
      allUnlocked ? 'ALL STAGES UNLOCKED' : `UNLOCK ALL ${allLevelsList.length} STAGES`,
      {
        width: 286,
        height: 46,
        primary: true,
        onClick: () => this.enableJudgeAccess(),
      },
    );
    this.judgeButton.setDepth(DEPTH.overlay + 1);
    root.add(this.judgeButton);

    const cancel = new Button(this, GAME.WIDTH / 2, 353, 'CLOSE  [ESC]', {
      width: 160,
      height: 36,
      onClick: () => this.closeModal(),
    });
    cancel.setDepth(DEPTH.overlay + 1);
    root.add(cancel);

    this.judgeDescription.setText(
      allUnlocked
        ? 'Every stage is already open on this browser.'
        : `This optional showcase mode unlocks all ${allLevelsList.length} stages so reviewers can preview every world immediately.`,
    );
    sharpenText(this);
  }

  private enableJudgeAccess(): void {
    save.unlockAll(WORLDS.flatMap((world) => world.levels.map((level) => level.id)));
    this.cards.forEach((card) => {
      card.locked = false;
      card.nameText.setColor('#ffffff');
      card.badgeText.setText(save.bestFor(card.level.id) ? 'CLEARED' : 'PLAY').setColor('#7ef2d0');
    });
    this.judgeButton?.setLabel('ALL STAGES UNLOCKED');
    this.judgeDescription?.setText('Judge preview enabled. Every stage is now unlocked.');
    this.showFeedback('Judge preview enabled — all 7 stages unlocked!', '#7ef2d0');
  }

  private openShop(): void {
    this.closeModal();
    this.scene.pause();
    this.scene.launch(SCENES.SHOP);
  }

  private closeModal(): void {
    this.modalRoot?.destroy(true);
    this.modalRoot = undefined;
    this.activeSettings = undefined;
    this.difficultyButtons = [];
    this.nightfallButton = undefined;
    this.settingDescription = undefined;
    this.judgeDescription = undefined;
    this.judgeButton = undefined;
  }

  private showFeedback(text: string, color = '#fca5a5'): void {
    this.feedbackTimer?.remove(false);
    this.feedbackText.setText(text).setColor(color);
    this.feedbackTimer = this.time.delayedCall(2200, () => {
      if (this.feedbackText.active) {
        this.feedbackText.setText(this.summaryText).setColor(uiPalette(save.appearance).muted);
      }
    });
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card || card.locked) {
      audio.phaseBlocked();
      this.cameras.main.shake(120, 0.004);
      this.showFeedback('Stage locked — clear the previous stage or press U to unlock all', '#fca5a5');
      return;
    }
    const settings = this.activeSettings ?? save.stageSettingsFor(card.level.id);
    save.setStageSettings(card.level.id, settings);
    audio.start();
    gameState.startRun(card.level.id, settings.difficulty, settings.nightfall);
    this.closeModal();
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }

  private quickStartSelected(): void {
    const card = this.cards[this.selected];
    if (!card || card.locked) {
      audio.phaseBlocked();
      this.cameras.main.shake(120, 0.004);
      this.showFeedback('Stage locked — clear the previous stage or press U to unlock all', '#fca5a5');
      return;
    }
    const settings = save.stageSettingsFor(card.level.id);
    audio.start();
    gameState.startRun(card.level.id, settings.difficulty, settings.nightfall);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }
}
