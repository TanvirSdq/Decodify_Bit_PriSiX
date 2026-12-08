import Phaser from 'phaser';
import { bus } from '@/core/EventBus';
import type { Phase } from '@/types';

const MUTE_KEY = 'decodify.audio.muted.v1';

export const AUDIO_KEYS = {
  bgmTitle: 'bgm-title',
  bgmLevel: 'bgm-level',
  dash: 'sfx-dash',
  phase: 'sfx-phase',
  jump: 'sfx-jump',
  stomp: 'sfx-stomp',
  hurt: 'sfx-hurt',
  spring: 'sfx-spring',
  win: 'sfx-win',
  gameover: 'sfx-gameover',
  splash: 'sfx-splash',
} as const;

const AUDIO_URLS: Record<string, string> = {
  [AUDIO_KEYS.bgmTitle]: 'audio/bgm-title.mp3',
  [AUDIO_KEYS.bgmLevel]: 'audio/bgm-level.mp3',
  [AUDIO_KEYS.dash]: 'audio/sfx-dash.mp3',
  [AUDIO_KEYS.phase]: 'audio/sfx-phase.mp3',
  [AUDIO_KEYS.jump]: 'audio/sfx-jump.mp3',
  [AUDIO_KEYS.stomp]: 'audio/sfx-stomp.wav',
  [AUDIO_KEYS.hurt]: 'audio/sfx-hurt.mp3',
  [AUDIO_KEYS.spring]: 'audio/sfx-spring.mp3',
  [AUDIO_KEYS.win]: 'audio/sfx-win.mp3',
  [AUDIO_KEYS.gameover]: 'audio/sfx-gameover.mp3',
  [AUDIO_KEYS.splash]: 'audio/sfx-splash.mp3',
};

type WebAudioManagerLike = Phaser.Sound.BaseSoundManager & {
  context?: AudioContext;
  pauseOnBlur?: boolean;
};

/**
 * Unified audio manager: plays preloaded CSE project SFX/BGM tracks through
 * Phaser's WebAudio manager, falls back to HTML5 Audio + Web Audio synth when
 * locked or unloaded, and persists mute state in localStorage.
 */
class AudioManager {
  private ctx: AudioContext | null = null;
  private muted = this.readMuted();
  private scene?: Phaser.Scene;
  private activeBgm?: Phaser.Sound.BaseSound;
  private activeHtmlBgm?: HTMLAudioElement;
  private activeBgmKey?: string;
  private pendingBgm?: { key: string; volume: number; seek?: number };
  private unlockBound = false;

  get isMuted(): boolean {
    return this.muted;
  }

  /** Bind a live Phaser scene so preloaded audio buffers can play. */
  attachScene(scene: Phaser.Scene): void {
    this.scene = scene;
    const sound = scene.sound as WebAudioManagerLike | undefined;
    if (sound) {
      sound.mute = this.muted;
      sound.pauseOnBlur = false;
      sound.off('unlocked', this.onPhaserUnlocked, this);
      sound.once('unlocked', this.onPhaserUnlocked, this);
    }
    this.bindGestureUnlock();
  }

  private bindGestureUnlock(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const handleGesture = () => {
      this.unlock();
      if (this.pendingBgm && !this.muted && this.scene?.sound && !this.scene.sound.locked) {
        const next = this.pendingBgm;
        this.pendingBgm = undefined;
        this.playBgm(next.key, next.volume, next.seek);
      }
    };
    for (const evt of ['pointerdown', 'pointerup', 'click', 'touchstart', 'keydown'] as const) {
      window.addEventListener(evt, handleGesture, { capture: true, passive: true });
    }
  }

  private onPhaserUnlocked = (): void => {
    if (this.pendingBgm && !this.muted) {
      const next = this.pendingBgm;
      this.pendingBgm = undefined;
      this.playBgm(next.key, next.volume, next.seek);
    }
  };

  unlock(): void {
    if (this.muted) return;
    const sound = this.scene?.sound as WebAudioManagerLike | undefined;
    if (sound?.context?.state === 'suspended') {
      void sound.context.resume().catch(() => {});
    }
    this.ensureContext();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(MUTE_KEY, String(this.muted));
    } catch {
      // Storage may be unavailable in private browsing or tests.
    }
    if (this.scene?.sound) {
      this.scene.sound.mute = this.muted;
    }
    if (this.activeHtmlBgm) {
      this.activeHtmlBgm.muted = this.muted;
    }
    if (!this.muted) {
      this.unlock();
      if (this.pendingBgm) {
        const next = this.pendingBgm;
        this.pendingBgm = undefined;
        this.playBgm(next.key, next.volume, next.seek);
      }
    }
    bus.emit('audio:muted', { muted: this.muted });
    return this.muted;
  }

  startMenuBgm(): void {
    // Skip the initial 1.8s silence in bgm-title.mp3 so menu music starts right away.
    this.playBgm(AUDIO_KEYS.bgmTitle, 0.42, 1.8);
  }

  startBgm(): void {
    this.playBgm(AUDIO_KEYS.bgmLevel, 0.42);
  }

  stopBgm(): void {
    this.pendingBgm = undefined;
    if (this.activeBgm) {
      this.activeBgm.stop();
      this.activeBgm.destroy();
      this.activeBgm = undefined;
    }
    if (this.activeHtmlBgm) {
      this.activeHtmlBgm.pause();
      this.activeHtmlBgm.src = '';
      this.activeHtmlBgm = undefined;
    }
    this.activeBgmKey = undefined;
  }

  private playBgm(key: string, volume: number, seek = 0): void {
    const scene = this.scene;
    const isPlayingHtml = Boolean(this.activeHtmlBgm && !this.activeHtmlBgm.paused);
    if (
      this.activeBgmKey === key &&
      (this.activeBgm?.isPlaying || isPlayingHtml || this.pendingBgm?.key === key)
    ) {
      return;
    }

    if (scene?.sound && scene.cache.audio.exists(key)) {
      const webSound = scene.sound as WebAudioManagerLike;
      if (webSound.locked || webSound.context?.state === 'suspended') {
        this.unlock();
        if (webSound.locked) {
          this.pendingBgm = { key, volume, seek };
          return;
        }
      }
      this.stopBgm();
      this.activeBgmKey = key;
      this.activeBgm = scene.sound.add(key, { loop: true, volume });
      scene.sound.mute = this.muted;
      this.activeBgm.play(seek > 0 ? { seek } : undefined);
      return;
    }

    const url = AUDIO_URLS[key];
    if (!url || typeof Audio === 'undefined') return;

    this.stopBgm();
    this.activeBgmKey = key;
    const el = new Audio(url);
    el.loop = true;
    el.volume = Math.min(1, Math.max(0, volume));
    el.muted = this.muted;
    if (seek > 0) {
      el.addEventListener(
        'loadedmetadata',
        () => {
          try {
            el.currentTime = seek;
          } catch {
            // Ignore seek failure if stream isn't seekable yet.
          }
        },
        { once: true },
      );
    }
    this.activeHtmlBgm = el;
    void el.play().catch(() => {
      if (this.activeHtmlBgm === el) {
        this.pendingBgm = { key, volume, seek };
      }
    });
  }

  private playSample(key: string, volume = 0.75): boolean {
    if (this.muted) return true;
    const scene = this.scene;

    if (scene?.sound && scene.cache.audio.exists(key)) {
      const webSound = scene.sound as WebAudioManagerLike;
      if (webSound.context?.state === 'suspended') {
        void webSound.context.resume().catch(() => {});
      }
      if (!webSound.locked && webSound.context?.state === 'running') {
        try {
          if (scene.sound.play(key, { volume })) return true;
        } catch {
          // Fall through to HTML5 Audio / synth fallback.
        }
      } else {
        this.unlock();
      }
    }

    // HTML5 Audio fallback when Phaser's WebAudio manager is still locked.
    const url = AUDIO_URLS[key];
    if (url && typeof Audio !== 'undefined') {
      try {
        const el = new Audio(url);
        el.volume = Math.min(1, Math.max(0, volume));
        void el.play().catch(() => {});
        return true;
      } catch {
        // Fall through to Web Audio synth.
      }
    }

    return false;
  }

  private readMuted(): boolean {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const phaserCtx = (this.scene?.sound as WebAudioManagerLike | undefined)?.context;
    const ctx = phaserCtx ?? this.ctx;
    if (ctx) {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      return ctx;
    }

    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.2,
    delay = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  start(): void {
    this.tone(392, 523, 0.11, 'triangle', 0.2);
    this.tone(523, 784, 0.16, 'triangle', 0.2, 0.08);
  }

  menuTick(): void {
    this.tone(560, 680, 0.035, 'sine', 0.08);
  }

  jump(): void {
    if (this.playSample(AUDIO_KEYS.jump, 0.7)) return;
    this.tone(260, 520, 0.11, 'triangle', 0.22);
  }

  dash(): void {
    if (this.playSample(AUDIO_KEYS.dash, 0.8)) return;
    this.tone(420, 140, 0.12, 'sawtooth', 0.18);
    this.tone(680, 280, 0.09, 'sine', 0.15, 0.02);
  }

  phase(next: Phase): void {
    if (this.playSample(AUDIO_KEYS.phase, 0.8)) return;
    if (next === 'alpha') {
      this.tone(360, 620, 0.09, 'sine', 0.2);
      this.tone(540, 820, 0.08, 'triangle', 0.16, 0.03);
    } else {
      this.tone(620, 360, 0.09, 'sine', 0.2);
      this.tone(460, 290, 0.08, 'triangle', 0.16, 0.03);
    }
  }

  phaseBlocked(): void {
    this.tone(140, 105, 0.11, 'square', 0.2);
  }

  coin(): void {
    this.tone(880, 1175, 0.09, 'sine', 0.2);
  }

  shard(): void {
    this.tone(523, 659, 0.09, 'triangle', 0.22, 0);
    this.tone(659, 784, 0.09, 'triangle', 0.22, 0.07);
    this.tone(784, 1046, 0.16, 'sine', 0.24, 0.14);
  }

  stomp(): void {
    if (this.playSample(AUDIO_KEYS.stomp, 0.85)) return;
    this.tone(240, 95, 0.1, 'square', 0.2);
    this.tone(320, 480, 0.08, 'triangle', 0.16, 0.04);
  }

  spring(): void {
    if (this.playSample(AUDIO_KEYS.spring, 0.75)) return;
    this.tone(240, 740, 0.16, 'sine', 0.22);
  }

  checkpoint(): void {
    if (this.playSample(AUDIO_KEYS.phase, 0.6)) return;
    this.tone(440, 660, 0.1, 'sine', 0.2, 0);
    this.tone(660, 880, 0.14, 'triangle', 0.2, 0.08);
  }

  hurt(): void {
    if (this.playSample(AUDIO_KEYS.hurt, 0.8)) return;
    this.tone(210, 85, 0.18, 'sawtooth', 0.22);
  }

  splash(): void {
    if (this.playSample(AUDIO_KEYS.splash, 0.75)) return;
    this.hurt();
  }

  win(): void {
    if (this.playSample(AUDIO_KEYS.win, 0.8)) return;
    this.tone(523, 523, 0.1, 'triangle', 0.2, 0);
    this.tone(659, 659, 0.1, 'triangle', 0.2, 0.09);
    this.tone(784, 784, 0.12, 'triangle', 0.2, 0.18);
    this.tone(1046, 1046, 0.24, 'sine', 0.22, 0.28);
  }

  gameover(): void {
    if (this.playSample(AUDIO_KEYS.gameover, 0.8)) return;
    this.hurt();
  }

  lightning(): void {
    this.tone(240, 68, 0.24, 'sawtooth', 0.22, 0);
    this.tone(940, 180, 0.14, 'triangle', 0.18, 0.1);
  }
}

export const audio = new AudioManager();
