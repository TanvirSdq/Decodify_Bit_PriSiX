import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { audio } from '@/systems/AudioManager';
import { Button } from '@/ui/Button';
import { sharpenText } from '@/ui/sharpenText';
import type { RunResult } from '@/types';

function formatTime(ms: number): string {
  const totalTenths = Math.floor(Math.max(0, ms) / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${tenths}`;
}

/** End-of-level / game-over screen with framed stat card, NEW BEST badge, and keyboard nav. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;
  private buttons: Button[] = [];
  private actions: Array<() => void> = [];
  private selected = 0;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    this.buttons = [];
    this.actions = [];
    this.selected = 0;

    const complete = data.outcome === 'complete';
    const level = getLevel(data.levelId);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);
    const isNewBest = complete && Boolean(data.isNewBest);

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, complete ? 0x091a24 : 0x221016, 0.95)
      .setOrigin(0)
      .setDepth(DEPTH.background);

    this.add
      .text(GAME.WIDTH / 2, 42, 'DECODIFY // SIGNAL TELEMETRY', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#7dd3fc',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 78, complete ? 'STAGE DECODED' : 'SIGNAL LOST', {
        fontFamily: GAME.FONT,
        fontSize: '46px',
        fontStyle: 'bold',
        color: complete ? '#7ef2d0' : '#ffb4b4',
        stroke: '#08111e',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 122, `${data.levelId}  ·  ${level?.name ?? data.levelId}`, {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: '#e2e8f0',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Framed Stat Summary Card
    const cardW = 420;
    const cardH = 180;
    const cardY = 240;
    this.add
      .rectangle(GAME.WIDTH / 2, cardY, cardW, cardH, 0x0f1d31, 0.94)
      .setStrokeStyle(1.5, complete ? 0x38bdf8 : 0xf43f5e, 0.45)
      .setDepth(DEPTH.overlay - 1);

    if (isNewBest) {
      this.add
        .text(GAME.WIDTH / 2 + cardW / 2 - 12, cardY - cardH / 2 - 2, '★ NEW BEST', {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#08111e',
          backgroundColor: '#ffd166',
          padding: { x: 8, y: 4 },
        })
        .setOrigin(1, 0.5)
        .setDepth(DEPTH.overlay + 1);
    }

    const rows: Array<[string, string, string]> = [
      ['COINS COLLECTED', `${data.coins}`, '#ffe9a8'],
      ['SCORE', `${data.score}`, '#f8fafc'],
    ];
    if (data.totalShards && data.totalShards > 0) {
      rows.push(['DATA SHARDS', `◆ ${data.shards ?? 0} / ${data.totalShards}`, '#7dd3fc']);
    }
    if (data.timeMs !== undefined) {
      rows.push(['STAGE TIME', formatTime(data.timeMs), '#a7f3d0']);
    }
    if (complete) {
      rows.push(['LIVES REMAINING', '♥'.repeat(Math.max(0, data.lives)), '#ff8ba5']);
    }

    const startY = cardY - ((rows.length - 1) * 26) / 2 - 12;
    rows.forEach(([label, value, color], idx) => {
      const y = startY + idx * 26;
      this.add
        .text(GAME.WIDTH / 2 - cardW / 2 + 24, y, label, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#94a3b8',
        })
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.overlay);
      this.add
        .text(GAME.WIDTH / 2 + cardW / 2 - 24, y, value, {
          fontFamily: GAME.MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          color,
        })
        .setOrigin(1, 0.5)
        .setDepth(DEPTH.overlay);
    });

    if (complete && best) {
      const bestParts = [`${best.coins}c`, `${best.score}pt`];
      if (best.shards !== undefined) bestParts.push(`◆${best.shards}`);
      if (best.bestTimeMs !== undefined) bestParts.push(formatTime(best.bestTimeMs));
      this.add
        .text(GAME.WIDTH / 2, cardY + cardH / 2 - 16, `BEST:  ${bestParts.join('  ·  ')}`, {
          fontFamily: GAME.MONO,
          fontSize: '11px',
          color: '#7dd3fc',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (complete && next) {
      const nextAction = () => this.startNext(next.id);
      const retryAction = () => this.retry();
      this.buttons = [
        new Button(this, GAME.WIDTH / 2, 384, `Next: ${next.name}  [ENTER]`, {
          width: 300,
          primary: true,
          onClick: nextAction,
        }),
        new Button(this, GAME.WIDTH / 2, 442, 'Retry Stage  [R]', {
          width: 300,
          onClick: retryAction,
        }),
      ];
      this.actions = [nextAction, retryAction];
    } else {
      const firstAction = () => (complete ? this.toSelect() : this.retry());
      const secondAction = () => this.toSelect();
      this.buttons = [
        new Button(this, GAME.WIDTH / 2, 384, complete ? 'Back to Archive  [ENTER]' : 'Try Again  [R]', {
          width: 300,
          primary: true,
          onClick: firstAction,
        }),
        new Button(this, GAME.WIDTH / 2, 442, 'Level Select  [ESC]', {
          width: 300,
          onClick: secondAction,
        }),
      ];
      this.actions = [firstAction, secondAction];
    }

    this.buttons.forEach((btn, idx) => btn.on('pointerover', () => this.select(idx)));
    this.select(0);

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 22,
        complete && next
          ? '↑ ↓  choose      ENTER  confirm      R  retry      ESC  level select'
          : '↑ ↓  choose      ENTER  confirm      R  retry      ESC  level select',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#94a3b8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard?.on('keydown-UP', () => {
      audio.menuTick();
      this.select(this.selected - 1);
    });
    this.input.keyboard?.on('keydown-DOWN', () => {
      audio.menuTick();
      this.select(this.selected + 1);
    });
    this.input.keyboard?.on('keydown-ENTER', () => this.actions[this.selected]?.());
    this.input.keyboard?.on('keydown-SPACE', () => this.actions[this.selected]?.());
    this.input.keyboard?.on('keydown-ESC', () => this.toSelect());
    this.input.keyboard?.on('keydown-R', () => this.retry());
    sharpenText(this);
  }

  private select(index: number): void {
    const len = this.buttons.length;
    if (len === 0) return;
    this.selected = (index + len) % len;
    this.buttons.forEach((btn, i) => btn.setSelected(i === this.selected));
  }

  private startNext(levelId: string): void {
    gameState.startLevel(levelId, save.stageSettingsFor(levelId));
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    gameState.startRun(this.result.levelId, gameState.difficulty, gameState.nightfall);
    this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
  }

  private toSelect(): void {
    bus.emit('toast', { text: '' });
    gameState.reset();
    this.scene.start(SCENES.LEVEL_SELECT);
  }
}
