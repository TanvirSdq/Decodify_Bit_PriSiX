import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { bus } from '@/core/EventBus';
import { audio } from '@/systems/AudioManager';
import { save } from '@/systems/SaveManager';
import { input } from '@/systems/InputManager';
import { approach } from '@/utils/math';
import type { PlayerSpec } from '@/content/player';

export const PLAYER_ANIM = {
  idle: 'player-idle',
  run: 'player-run',
  jump: 'player-jump',
  fall: 'player-fall',
  hurt: 'player-hurt',
} as const;

/**
 * Character controller with Signal Dash (`Shift` / `C`), variable-height jump,
 * coyote time, jump buffer, squash/stretch, dash afterimages, and `cancelDash()` recovery.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly spec: PlayerSpec;
  dead = false;

  private coyote = 0;
  private buffer = 0;
  private jumpCutDone = true;
  private invulnUntil = 0;
  private facing = 1;

  private dashReady = true;
  private dashUntil = 0;
  private dashCooldownUntil = 0;
  private afterimageAccum = 0;
  private wasOnGround = false;
  private hurtTintUntil = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec.texture, spec.anims.idle[0] ?? 0);
    this.spec = spec;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.player);
    this.body.setSize(spec.body.width, spec.body.height);
    this.body.setOffset(spec.body.offsetX, spec.body.offsetY);
    this.body.setCollideWorldBounds(false);
    this.play(PLAYER_ANIM.idle);
    this.applySkinTint();
    bus.emit('dash:changed', { ready: true });
  }

  /** Facing direction: 1 = right, -1 = left. */
  get direction(): number {
    return this.facing;
  }

  get isDashReady(): boolean {
    return this.dashReady;
  }

  isDashing(time: number): boolean {
    return time < this.dashUntil;
  }

  isInvulnerable(time: number): boolean {
    return time < this.invulnUntil;
  }

  private setDashReady(ready: boolean): void {
    if (this.dashReady === ready) return;
    this.dashReady = ready;
    bus.emit('dash:changed', { ready });
  }

  /** Refreshes air dash (on ground, stomp, or spring). */
  refreshDash(): void {
    this.setDashReady(true);
  }

  /** Refills air dash early (e.g. from a Resonance Shard), clearing cooldown. */
  rechargeDash(): boolean {
    const restored = !this.dashReady;
    this.dashCooldownUntil = 0;
    this.setDashReady(true);
    return restored;
  }

  /** Unconditionally ends an active dash and restores gravity. */
  cancelDash(): void {
    if (this.dashUntil > 0) {
      this.dashUntil = 0;
      this.applySkinTint();
    }
    if (this.body) {
      this.body.setAllowGravity(true);
    }
  }

  override update(time: number, delta: number): void {
    if (this.dead) return;

    const dt = Math.min(delta, 40) / 1000;
    const onGround = this.body.blocked.down;

    if (onGround) {
      this.refreshDash();
      if (!this.wasOnGround) {
        this.spawnLandingDust();
        this.squash(1.16, 0.86);
      }
    }
    this.wasOnGround = onGround;

    // --- Signal Dash trigger & active state ------------------------------
    const dirInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dirInput !== 0 && !this.isDashing(time)) {
      this.facing = dirInput;
      this.setFlipX(dirInput < 0);
    }

    if (input.consumeDash() && this.dashReady && time >= this.dashCooldownUntil) {
      const dashDir = dirInput !== 0 ? dirInput : this.facing;
      this.facing = dashDir;
      this.setFlipX(dashDir < 0);
      this.setDashReady(false);
      this.dashUntil = time + TUNING.dashDurationMs;
      this.dashCooldownUntil = time + TUNING.dashDurationMs + TUNING.dashCooldownMs;
      this.afterimageAccum = 0;

      this.body.setAllowGravity(false);
      this.body.setMaxVelocity(TUNING.dashVelocity * 1.1, TUNING.maxFall);
      this.body.setVelocity(dashDir * TUNING.dashVelocity, 0);
      this.setTint(0x7dd3fc);
      audio.dash();
      this.spawnAfterimage();
    }

    if (this.isDashing(time)) {
      this.body.setVelocity(this.facing * TUNING.dashVelocity, 0);
      this.afterimageAccum += delta;
      if (this.afterimageAccum >= 36) {
        this.afterimageAccum = 0;
        this.spawnAfterimage();
      }
      this.play(PLAYER_ANIM.jump, true);
      return;
    } else if (!this.body.allowGravity) {
      this.cancelDash();
      this.body.setVelocityX(this.body.velocity.x * 0.55);
    }

    // Terminal velocity is enforced here so the tuning panel can change it.
    this.body.setMaxVelocity(TUNING.maxRun * 2.2, TUNING.maxFall);

    // --- coyote time + jump buffer -------------------------------------
    this.coyote = onGround ? TUNING.coyoteMs : Math.max(0, this.coyote - delta);
    if (input.consumeJump()) this.buffer = TUNING.jumpBufferMs;
    else this.buffer = Math.max(0, this.buffer - delta);

    // --- horizontal movement -------------------------------------------
    const target = dirInput * TUNING.maxRun;
    const accel = onGround ? (dirInput !== 0 ? TUNING.runAccel : TUNING.runDecel) : TUNING.airAccel;
    this.body.setVelocityX(approach(this.body.velocity.x, target, accel * dt));

    // --- jump ------------------------------------------------------------
    if (this.buffer > 0) {
      if (this.coyote > 0) {
        this.body.setVelocityY(-TUNING.jumpVelocity);
        this.buffer = 0;
        this.coyote = 0;
        this.jumpCutDone = false;
        audio.jump();
        this.squash(0.86, 1.16);
      } else if (this.tryAirJump()) {
        this.buffer = 0;
        this.jumpCutDone = false;
        audio.jump();
      }
    }

    // Release early => shorter hop. Only cut once per jump.
    if (!input.jumpHeld && !this.jumpCutDone && this.body.velocity.y < 0) {
      this.body.setVelocityY(this.body.velocity.y * TUNING.jumpCut);
      this.jumpCutDone = true;
    }

    // --- animation -------------------------------------------------------
    const vx = Math.abs(this.body.velocity.x);
    if (!onGround) {
      this.play(this.body.velocity.y < 0 ? PLAYER_ANIM.jump : PLAYER_ANIM.fall, true);
    } else if (vx > 18) {
      this.play(PLAYER_ANIM.run, true);
    } else {
      this.play(PLAYER_ANIM.idle, true);
    }

    // --- invulnerability blink -------------------------------------------
    this.setAlpha(this.isInvulnerable(time) ? 0.45 + 0.25 * Math.sin(time / 55) : 1);
  }

  /** A stomp bounce. Refills dash so chaining feels great. */
  bounce(strength = TUNING.stompBounce): void {
    this.cancelDash();
    this.refreshDash();
    this.body.setVelocityY(-strength);
    this.jumpCutDone = true;
  }

  protected tryAirJump(): boolean {
    return false;
  }

  springBounce(): void {
    this.cancelDash();
    this.refreshDash();
    this.body.setVelocityY(-TUNING.springVelocity);
    this.jumpCutDone = false;
  }

  /** Take a hit. Returns false when still invulnerable (nothing happened). */
  hurt(fromX: number, time: number): boolean {
    if (this.dead || this.isInvulnerable(time)) return false;

    this.cancelDash();
    this.invulnUntil = time + TUNING.invulnMs;
    this.hurtTintUntil = time + 150;
    const away = this.x < fromX ? -1 : 1;
    this.body.setVelocity(away * TUNING.knockbackX, -TUNING.knockbackY);
    this.play(PLAYER_ANIM.hurt, true);
    audio.hurt();

    this.setTint(0xff8a8a);
    this.scene.time.delayedCall(150, () => {
      if (this.active && !this.dead) this.applySkinTint();
    });
    return true;
  }

  /** Death animation. The scene decides when to restart. */
  kill(): void {
    if (this.dead) return;
    this.cancelDash();
    this.dead = true;
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, -260);
    this.body.setAllowGravity(true);
    this.play(PLAYER_ANIM.hurt, true);
    this.setTint(0xff6b6b);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      y: this.y - 48,
      duration: 550,
      delay: 120,
    });
  }

  private squash(scaleX: number, scaleY: number): void {
    this.scene.tweens.killTweensOf(this);
    this.setScale(scaleX, scaleY);
    this.scene.tweens.add({
      targets: this,
      scaleX: 1,
      scaleY: 1,
      duration: 110,
      ease: 'Quad.easeOut',
    });
  }

  private spawnAfterimage(): void {
    const ghost = this.scene.add
      .sprite(this.x, this.y, this.texture.key, this.frame.name)
      .setFlipX(this.flipX)
      .setDepth(DEPTH.player - 1)
      .setTint(0x38bdf8)
      .setAlpha(0.55);

    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      scale: 0.9,
      duration: 180,
      onComplete: () => ghost.destroy(),
    });
  }

  private spawnLandingDust(): void {
    for (const dir of [-1, 1]) {
      const puff = this.scene.add
        .circle(this.x + dir * 6, this.body.bottom - 2, 3, 0xe2e8f0, 0.7)
        .setDepth(DEPTH.effects);
      this.scene.tweens.add({
        targets: puff,
        x: puff.x + dir * 12,
        y: puff.y - 4,
        alpha: 0,
        scale: 0.3,
        duration: 180,
        onComplete: () => puff.destroy(),
      });
    }
  }

  private applySkinTint(): void {
    if (this.scene && this.scene.time.now < this.hurtTintUntil) {
      this.setTint(0xff8a8a);
      return;
    }
    const tint = save.skinTint();
    if (tint === undefined) this.clearTint();
    else this.setTint(tint);
  }
}
