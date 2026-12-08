import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { Button } from '@/ui/Button';
import { audio } from '@/systems/AudioManager';
import { input } from '@/systems/InputManager';
import { sharpenText } from '@/ui/sharpenText';

/**
 * Pause overlay with a 2-column layout: keyboard-navigable action menu on the
 * left (`↑`/`↓` + `Enter`) and a clean Controls & Frequency Reference on the right.
 */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';
  private buttons: Button[] = [];
  private actions: Array<() => void> = [];
  private selected = 0;

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    this.buttons = [];
    this.actions = [];
    this.selected = 0;
    input.clearTransient();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x050912, 0.78)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 2);

    // Outer glass container
    this.add
      .rectangle(GAME.WIDTH / 2, GAME.HEIGHT / 2 - 4, 720, 390, 0x0c1729, 0.94)
      .setStrokeStyle(1.5, 0x38bdf8, 0.35)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 92, 'DECODIFY // SIGNAL PAUSED', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#7dd3fc',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GAME.WIDTH / 2, 124, 'PAUSED', {
        fontFamily: GAME.FONT,
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#08111e',
        strokeThickness: 7,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Left column: Action buttons
    const leftX = GAME.WIDTH / 2 - 165;
    const soundLabel = () => `Sound: ${audio.isMuted ? 'OFF' : 'ON'}  [M]`;

    const resumeAction = () => this.resume();
    const restartAction = () => this.restart();
    const quitAction = () => this.quit();
    const soundAction = () => {
      audio.toggleMute();
      soundBtn.setLabel(soundLabel());
    };

    const resumeBtn = new Button(this, leftX, 200, 'Resume  [ESC]', {
      width: 248,
      height: 44,
      primary: true,
      onClick: resumeAction,
    });
    const restartBtn = new Button(this, leftX, 254, 'Restart Stage  [R]', {
      width: 248,
      height: 44,
      onClick: restartAction,
    });
    const soundBtn = new Button(this, leftX, 308, soundLabel(), {
      width: 248,
      height: 44,
      onClick: soundAction,
    });
    const quitBtn = new Button(this, leftX, 362, 'Level Select  [Q]', {
      width: 248,
      height: 44,
      onClick: quitAction,
    });

    this.buttons = [resumeBtn, restartBtn, soundBtn, quitBtn];
    this.actions = [resumeAction, restartAction, soundAction, quitAction];
    this.buttons.forEach((btn, idx) => {
      btn.on('pointerover', () => this.select(idx));
    });
    this.select(0);

    // Vertical divider
    this.add
      .rectangle(GAME.WIDTH / 2 - 12, 286, 1, 210, 0x38bdf8, 0.22)
      .setDepth(DEPTH.overlay);

    // Right column: Controls & Frequency Legend
    const rightX = GAME.WIDTH / 2 + 16;
    this.add
      .text(rightX, 174, 'CONTROLS & SIGNAL GUIDE', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#7dd3fc',
      })
      .setDepth(DEPTH.overlay);

    const rows: Array<[string, string]> = [
      ['A / D  or  ← →', 'Move'],
      ['SPACE / W / Z', 'Jump (hold for higher)'],
      ['SHIFT  or  C', 'Signal Dash'],
      ['X  or  E', 'Phase Shift (Alpha / Beta)'],
      ['R  /  M  /  ~', 'Restart / Mute / Tuning'],
    ];

    rows.forEach(([keys, desc], idx) => {
      const y = 204 + idx * 29;
      this.add
        .text(rightX, y, keys, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#fef08a',
          backgroundColor: '#16263d',
          padding: { x: 6, y: 3 },
        })
        .setDepth(DEPTH.overlay);
      this.add
        .text(rightX + 132, y + 3, desc, {
          fontFamily: GAME.FONT,
          fontSize: '13px',
          color: '#cbd5e1',
        })
        .setDepth(DEPTH.overlay);
    });

    this.add
      .text(rightX, 356, 'ALPHA', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#08111e',
        backgroundColor: '#38bdf8',
        padding: { x: 6, y: 3 },
      })
      .setDepth(DEPTH.overlay);
    this.add
      .text(rightX + 58, 356, 'BETA', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#08111e',
        backgroundColor: '#f472b6',
        padding: { x: 6, y: 3 },
      })
      .setDepth(DEPTH.overlay);
    this.add
      .text(rightX + 108, 358, 'Solid in matching phase, ghosted otherwise', {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#94a3b8',
        wordWrap: { width: 205 },
      })
      .setDepth(DEPTH.overlay);

    this.add
      .text(
        GAME.WIDTH / 2,
        436,
        '↑ ↓  navigate      ENTER  confirm      ESC / P  resume',
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#94a3b8',
        },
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
    this.input.keyboard?.on('keydown-ESC', () => this.resume());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-R', () => this.restart());
    this.input.keyboard?.on('keydown-Q', () => this.quit());
    this.input.keyboard?.on('keydown-M', () => soundAction());
    sharpenText(this);
  }

  private select(index: number): void {
    const len = this.buttons.length;
    if (len === 0) return;
    this.selected = (index + len) % len;
    this.buttons.forEach((btn, i) => btn.setSelected(i === this.selected));
  }

  private resume(): void {
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
  }

  private restart(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId });
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.LEVEL_SELECT);
  }
}
