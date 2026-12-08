import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground } from '@/core/background';
import { createGameTextures, TEX } from '@/core/textures';
import { PLAYER_SPEC } from '@/content/player';
import { save } from '@/systems/SaveManager';
import { AUDIO_KEYS, audio } from '@/systems/AudioManager';
import { Button } from '@/ui/Button';
import { addAppearanceToggle } from '@/ui/AppearanceToggle';
import { sharpenText } from '@/ui/sharpenText';

export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;
    this.add
      .text(cx, cy - 26, 'DECODING SIGNAL ARCHIVE...', {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#7dd3fc',
      })
      .setOrigin(0.5);
    this.add.rectangle(cx, cy + 6, 320, 10, 0x162438).setStrokeStyle(1, 0x38bdf8, 0.5);
    const bar = this.add.rectangle(cx - 158, cy + 6, 0, 6, 0x7ef2d0).setOrigin(0, 0.5);
    this.load.on('progress', (p: number) => {
      bar.width = 316 * p;
    });
    this.load.on('loaderror', (file: { key?: string; src?: string }) => {
      console.warn('[Preload] Failed to load asset:', file?.key, file?.src);
    });
    this.load.audio(AUDIO_KEYS.bgmTitle, 'audio/bgm-title.mp3');
    this.load.audio(AUDIO_KEYS.bgmLevel, 'audio/bgm-level.mp3');
    this.load.audio(AUDIO_KEYS.dash, 'audio/sfx-dash.mp3');
    this.load.audio(AUDIO_KEYS.phase, 'audio/sfx-phase.mp3');
    this.load.audio(AUDIO_KEYS.jump, 'audio/sfx-jump.mp3');
    this.load.audio(AUDIO_KEYS.stomp, 'audio/sfx-stomp.wav');
    this.load.audio(AUDIO_KEYS.hurt, 'audio/sfx-hurt.mp3');
    this.load.audio(AUDIO_KEYS.spring, 'audio/sfx-spring.mp3');
    this.load.audio(AUDIO_KEYS.win, 'audio/sfx-win.mp3');
    this.load.audio(AUDIO_KEYS.gameover, 'audio/sfx-gameover.mp3');
    this.load.audio(AUDIO_KEYS.splash, 'audio/sfx-splash.mp3');
  }

  create(): void {
    registerAnimations(this, PLAYER_SPEC);
    this.scene.start(SCENES.TITLE);
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    audio.attachScene(this);
    const theme = resolveTheme('cipher', save.appearance);
    createBackground(this, theme, GAME.WIDTH, 'cipher');

    const centerX = GAME.WIDTH / 2;

    // Subtle ambient decoding glyphs along the left/right edges
    const glyphs = ['0xA7', '10110', 'SIG//A', '0x4F', 'BETA', '01101', 'SYNC', '0xD3'];
    glyphs.forEach((code, idx) => {
      const sideX = idx % 2 === 0 ? 54 : GAME.WIDTH - 54;
      const y = 96 + Math.floor(idx / 2) * 110;
      const t = this.add
        .text(sideX, y, code, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: idx % 2 === 0 ? '#38bdf8' : '#f472b6',
        })
        .setOrigin(0.5)
        .setAlpha(0.24);
      this.tweens.add({
        targets: t,
        alpha: 0.55,
        y: y - 6,
        duration: 1800 + idx * 140,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });

    // Main glass branding frame with Alpha/Beta dual accent bars
    this.add
      .rectangle(centerX, 276, 764, 438, 0x0a1424, 0.82)
      .setStrokeStyle(1.5, 0x38bdf8, 0.42);
    this.add.rectangle(centerX - 191, 58, 382, 3, 0x38bdf8, 0.9);
    this.add.rectangle(centerX + 191, 58, 382, 3, 0xf472b6, 0.9);

    this.add
      .text(centerX, 88, 'DECODE DECEMBER  ·  DECODIFY  ·  BIT_PRISIX', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#7dd3fc',
        letterSpacing: 1,
      })
      .setOrigin(0.5);

    const targetTitle = 'DECODIFY';
    const titleText = this.add
      .text(centerX, 148, targetTitle, {
        fontFamily: GAME.FONT,
        fontSize: '72px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#08111e',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setShadow(0, 6, '#38bdf855', 14);

    // Live cipher-decode scramble reveal locking onto DECODIFY
    const charset = '01ABCDEF#$%';
    let step = 0;
    const decodeEvent = this.time.addEvent({
      delay: 48,
      repeat: targetTitle.length * 2,
      callback: () => {
        if (!titleText.active) return;
        const locked = Math.floor(step / 2);
        const scrambled = targetTitle
          .split('')
          .map((ch, idx) =>
            idx < locked ? ch : charset[(step * 5 + idx * 3) % charset.length],
          )
          .join('');
        titleText.setText(locked >= targetTitle.length ? targetTitle : scrambled);
        step += 1;
      },
    });
    this.events.once('shutdown', () => decodeEvent.remove(false));

    // Dual-frequency underline bar
    this.add.rectangle(centerX - 88, 192, 172, 3, 0x38bdf8, 0.9);
    this.add.rectangle(centerX + 88, 192, 172, 3, 0xf472b6, 0.9);

    this.add
      .text(centerX, 214, 'Decode the Signal  ·  Phase Shift & Cipher Platformer', {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        color: '#d8eaf0',
      })
      .setOrigin(0.5);

    const halo = this.add.circle(centerX, 304, 58, 0x38bdf8, 0.12).setStrokeStyle(2, 0x7ef2d0, 0.35);
    this.tweens.add({
      targets: halo,
      scale: 1.07,
      alpha: 0.85,
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    const hero = this.add.sprite(centerX, 298, PLAYER_SPEC.texture, 0).setScale(3);
    const skinTint = save.skinTint();
    if (skinTint !== undefined) hero.setTint(skinTint);
    hero.play('player-run');
    this.tweens.add({
      targets: hero,
      y: 282,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const shardLeft = this.add
      .image(centerX - 118, 300, TEX.echoShard)
      .setScale(1.8)
      .setAlpha(0.88);
    const shardRight = this.add
      .image(centerX + 118, 300, TEX.echoShard)
      .setScale(1.8)
      .setAlpha(0.88);
    shardRight.setFlipX(true);
    this.tweens.add({
      targets: [shardLeft, shardRight],
      angle: 45,
      duration: 1500,
      yoyo: true,
      repeat: -1,
    });

    new Button(this, centerX, 388, 'START DECODING  [ENTER]', {
      width: 316,
      height: 52,
      primary: true,
      onClick: () => this.play(),
    });

    const soundPill = this.add
      .text(centerX + 324, 88, audio.isMuted ? 'SFX: MUTE' : 'SFX: ON', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: audio.isMuted ? '#fca5a5' : '#7ef2d0',
        backgroundColor: '#132238',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        audio.toggleMute();
        syncSoundUi();
      });

    addAppearanceToggle(this, centerX - 280, 88, () => this.scene.restart());
    sharpenText(this);

    this.add
      .text(
        centerX,
        448,
        '[A/D] Move   ·   [SPACE] Jump   ·   [SHIFT/C] Dash   ·   [X/E] Phase   ·   [~] Tune',
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#dbe7ff',
        },
      )
      .setOrigin(0.5);

    this.footer = this.add
      .text(centerX, GAME.HEIGHT - 27, '', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5);
    const syncSoundUi = () => {
      soundPill
        .setText(audio.isMuted ? 'SFX: MUTE' : 'SFX: ON')
        .setColor(audio.isMuted ? '#fca5a5' : '#7ef2d0');
      if (!this.resetArmed) this.refreshFooter();
    };
    this.refreshFooter();

    this.input.keyboard?.on('keydown-ENTER', () => this.play());
    this.input.keyboard?.on('keydown-SPACE', () => this.play());
    this.input.keyboard?.on('keydown-R', () => this.resetProgress());
    this.input.keyboard?.on('keydown-M', () => {
      audio.toggleMute();
      syncSoundUi();
    });
  }

  private refreshFooter(): void {
    this.footer
      .setText(
        `Sound: ${audio.isMuted ? 'OFF' : 'ON'} [M]  ·  [ESC] Pause in game  ·  [R] twice resets save`,
      )
      .setColor('#c9d6e8');
  }

  private play(): void {
    audio.unlock();
    audio.start();
    audio.startMenuBgm();
    this.scene.start(SCENES.LEVEL_SELECT);
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.time.delayedCall(2500, () => {
        this.resetArmed = false;
        this.refreshFooter();
      });
      return;
    }

    save.reset();
    this.resetArmed = false;
    this.footer.setText('Saved progress erased.').setColor('#b7f0c8');
    this.time.delayedCall(2200, () => {
      if (this.footer.active && !this.resetArmed) this.refreshFooter();
    });
  }
}
