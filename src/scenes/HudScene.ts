import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import type { GameScene } from '@/scenes/GameScene';
import { audio } from '@/systems/AudioManager';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { save } from '@/systems/SaveManager';
import type { Phase } from '@/types';
import { addAppearanceToggle } from '@/ui/AppearanceToggle';
import { Button } from '@/ui/Button';
import { TouchControls } from '@/ui/TouchControls';
import { sharpenText } from '@/ui/sharpenText';

function formatTime(ms: number): string {
  const totalTenths = Math.floor(Math.max(0, ms) / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${tenths}`;
}

/**
 * Heads-up display running in parallel above GameScene.
 * Features phase-reactive accent strip, wallet/shards/timer, Aster AI Autoplay,
 * live Light/Dark toggle, top-anchored toasts, and compact controls.
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private shardText!: Phaser.GameObjects.Text;
  private walletText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private phaseLine!: Phaser.GameObjects.Rectangle;
  private phaseBadge!: Phaser.GameObjects.Text;
  private dashBadge!: Phaser.GameObjects.Text;
  private muteBadge!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private autoplayButton?: Button;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';
  private currentPhase: Phase = 'alpha';
  private toastTimer?: Phaser.Time.TimerEvent;

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    this.currentPhase = 'alpha';
    const level = getLevel(this.levelId);

    this.add
      .rectangle(0, 0, GAME.WIDTH, 52, 0x09111f, 0.8)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud - 1);

    this.phaseLine = this.add
      .rectangle(0, 52, GAME.WIDTH, 2, 0x38bdf8, 0.85)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.add.image(22, 26, TEX.coin).setScrollFactor(0).setDepth(DEPTH.hud);

    this.coinsText = this.add
      .text(38, 26, '', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffe9a8',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.scoreText = this.add
      .text(84, 26, '', { fontFamily: GAME.MONO, fontSize: '12px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.shardText = this.add
      .text(178, 26, '', { fontFamily: GAME.MONO, fontSize: '12px', color: '#7dd3fc' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);

    this.add.image(244, 26, TEX.coin).setScale(0.68).setScrollFactor(0).setDepth(DEPTH.hud);
    this.walletText = this.add
      .text(258, 26, `${save.wallet}`, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#ffe9a8',
      })
      .setOrigin(0, 0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 7, level?.name ?? '', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.timerText = this.add
      .text(GAME.WIDTH / 2, 26, '00:00.0', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#94a3b8',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);

    this.add
      .text(GAME.WIDTH / 2, 39, this.difficultyLabel(), {
        fontFamily: GAME.MONO,
        fontSize: '9px',
        color: gameState.difficulty === 'hard' ? '#ffb4b4' : '#cbd5e1',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);

    this.phaseBadge = this.add
      .text(GAME.WIDTH - 270, 26, 'ALPHA [X]', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#08111e',
        backgroundColor: '#38bdf8',
        padding: { x: 7, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    this.dashBadge = this.add
      .text(GAME.WIDTH - 180, 26, 'DASH [⇧]', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#08111e',
        backgroundColor: '#7ef2d0',
        padding: { x: 6, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    this.livesText = this.add
      .text(GAME.WIDTH - 96, 26, '', { fontFamily: GAME.FONT, fontSize: '15px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);

    this.muteBadge = this.add
      .text(GAME.WIDTH - 62, 26, audio.isMuted ? 'MUTE' : 'SFX', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: audio.isMuted ? '#fca5a5' : '#cbd5e1',
        backgroundColor: '#17263b',
        padding: { x: 5, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => audio.toggleMute());

    this.add
      .text(GAME.WIDTH - 22, 26, '❚❚', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#ffffff',
        backgroundColor: '#17263b',
        padding: { x: 6, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    this.autoplayButton = new Button(
      this,
      96,
      74,
      `ASTER AI · ${gameState.autoplayEnabled ? 'ON' : 'OFF'}`,
      {
        width: 158,
        height: 32,
        onClick: () => this.toggleAutoplay(),
      },
    );
    this.autoplayButton.setDepth(DEPTH.hud);
    this.autoplayButton.setSelected(gameState.autoplayEnabled);
    addAppearanceToggle(this, GAME.WIDTH - 90, 74, undefined, DEPTH.hud);

    this.toast = this.add
      .text(GAME.WIDTH / 2, 102, '', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#f1f5f9',
        backgroundColor: '#09111fe8',
        padding: { x: 16, y: 7 },
        align: 'center',
        wordWrap: { width: 660 },
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    this.refreshStats();
    this.updatePhase('alpha', false);
    this.updateDash(true, false);

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('wallet:changed', ({ wallet }) => this.walletText.setText(`${wallet}`)),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('shards:changed', () => this.refreshStats()),
      bus.on('timer:tick', ({ elapsedMs }) => this.timerText.setText(formatTime(elapsedMs))),
      bus.on('phase:changed', ({ phase }) => this.updatePhase(phase, true)),
      bus.on('phase:blocked', () => this.flashPhaseBlocked()),
      bus.on('dash:changed', ({ ready }) => this.updateDash(ready, true)),
      bus.on('audio:muted', ({ muted }) => {
        this.muteBadge.setText(muted ? 'MUTE' : 'SFX').setColor(muted ? '#fca5a5' : '#cbd5e1');
      }),
      bus.on('toast', ({ text }) => {
        if (text) this.showToast(text);
        else this.toast.setAlpha(0);
      }),
    );

    if (level?.hint) {
      this.time.delayedCall(350, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }
    sharpenText(this);

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.toastTimer?.remove(false);
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    this.walletText.setText(`${save.wallet}`);
    if (gameState.levelTotalShards > 0) {
      this.shardText.setText(`◆ ${gameState.levelShards}/${gameState.levelTotalShards}`);
    } else {
      this.shardText.setText('');
    }
    this.livesText.setText(`♥ ${gameState.lives}`);
  }

  private difficultyLabel(): string {
    const name = gameState.difficulty.toUpperCase();
    return gameState.nightfall ? `${name} · NIGHTFALL` : name;
  }

  private toggleAutoplay(): void {
    const game = this.scene.get(SCENES.GAME) as GameScene | undefined;
    if (!game) return;
    const enabled = game.toggleAutoplay();
    this.autoplayButton?.setLabel(`ASTER AI · ${enabled ? 'ON' : 'OFF'}`);
    this.autoplayButton?.setSelected(enabled);
  }

  private updatePhase(phase: Phase, animate: boolean): void {
    this.currentPhase = phase;
    if (phase === 'alpha') {
      this.phaseBadge.setText('ALPHA [X]').setBackgroundColor('#38bdf8').setColor('#08111e');
      this.phaseLine.setFillStyle(0x38bdf8, 0.9);
    } else {
      this.phaseBadge.setText('BETA [X]').setBackgroundColor('#f472b6').setColor('#08111e');
      this.phaseLine.setFillStyle(0xf472b6, 0.9);
    }
    if (animate) this.pop(this.phaseBadge);
  }

  private flashPhaseBlocked(): void {
    this.phaseBadge.setBackgroundColor('#ef4444').setColor('#ffffff');
    this.phaseLine.setFillStyle(0xef4444, 0.95);
    this.time.delayedCall(150, () => {
      if (this.phaseBadge.active) this.updatePhase(this.currentPhase, false);
    });
  }

  private updateDash(ready: boolean, animate: boolean): void {
    this.dashBadge
      .setBackgroundColor(ready ? '#7ef2d0' : '#253349')
      .setColor(ready ? '#08111e' : '#7c8ea6');
    if (ready && animate) this.pop(this.dashBadge);
  }

  private pop(target: Phaser.GameObjects.GameObject): void {
    this.tweens.killTweensOf(target);
    this.tweens.add({
      targets: target,
      scaleX: 1.15,
      scaleY: 1.15,
      duration: 80,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toastTimer?.remove(false);
    this.toast.setText(text).setY(94).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      y: 102,
      alpha: 1,
      duration: 180,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.toastTimer = this.time.delayedCall(4000, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, y: 96, duration: 320 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    input.setGameplayActive(false);
    audio.stopBgm();
    const gameScene = this.scene.get(SCENES.GAME);
    gameScene.events.once('resume', () => {
      input.setGameplayActive(true);
      audio.startBgm();
    });
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
