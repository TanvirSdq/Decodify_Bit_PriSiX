import Phaser from 'phaser';
import type { LevelManager } from '@/systems/LevelManager';
import { input } from '@/systems/InputManager';
import type { Player } from '@/entities/Player';
import type { PhaseHazard } from '@/entities/PhaseHazard';
import type { Phase } from '@/types';

interface AutoplayScene {
  level: LevelManager;
  activePhase: Phase;
  groups: {
    enemies: Phaser.Physics.Arcade.Group;
    hazards: Phaser.Physics.Arcade.StaticGroup;
    phaseHazards: Phaser.Physics.Arcade.StaticGroup;
  };
}

/** Offline safety route: jump gaps, nearby hazards, phase lasers, and walls while heading for the exit. */
export class ScriptedAutoplay {
  enabled = false;
  private jumpReadyAt = 0;
  private jumpHoldUntil = 0;
  private phaseReadyAt = 0;
  private gapDashPending = false;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.jumpReadyAt = 0;
    this.jumpHoldUntil = 0;
    this.phaseReadyAt = 0;
    this.gapDashPending = false;
    input.setScriptedInput(null);
  }

  update(scene: AutoplayScene, player: Player, time: number): void {
    if (!this.enabled || player.dead || !player.body) return;

    const goal = scene.level.goal;
    if (!goal) {
      input.setScriptedInput({ left: false, right: false, jumpHeld: false, jumpPressed: false });
      return;
    }

    const dx = goal.x - player.x;
    let direction = Math.abs(dx) < 12 ? 0 : Math.sign(dx);
    const onGround = player.body.blocked.down || player.body.touching.down;
    const overVoid = !onGround && !scene.level.isSolidAt(player.x, player.body.bottom + 8);
    // Keep momentum through a gap even when a shard is directly underfoot.
    if (overVoid && dx > -18) direction = 1;
    const needsAltitude = goal.y < player.y - 34;
    const groundEdgeAhead = dx > -18 && onGround && !scene.level.isSolidAt(
      player.x + 46,
      player.body.bottom + 14,
    );
    if (groundEdgeAhead && direction === 0) direction = 1;
    const needsGapJump = groundEdgeAhead;
    const wallAhead = direction !== 0 && (
      (direction > 0 && (player.body.blocked.right || player.body.touching.right))
      || (direction < 0 && (player.body.blocked.left || player.body.touching.left))
      || [-12, 0, 12].some((offset) => scene.level.isSolidAt(
        player.x + direction * 28,
        player.y + offset,
      ))
    );
    const threatAhead = direction !== 0 && this.threatWithin(scene, player, direction, 140);
    const jumpNeeded = needsGapJump || Boolean(wallAhead) || threatAhead || (needsAltitude && Math.abs(dx) < 138);
    const jumpPressed = jumpNeeded && onGround && time >= this.jumpReadyAt;
    if (jumpPressed) {
      this.jumpReadyAt = time + 470;
      this.jumpHoldUntil = time + 360;
      this.gapDashPending = needsGapJump && player.isDashReady;
    }
    const dashPressed = this.gapDashPending && !onGround && player.body.velocity.y < -45;
    if (dashPressed) this.gapDashPending = false;

    const laserAhead =
      direction !== 0 &&
      time >= this.phaseReadyAt &&
      (scene.groups.phaseHazards.getChildren() as PhaseHazard[]).some(
        (laser) =>
          laser.active &&
          laser.isLethal(scene.activePhase) &&
          direction * (laser.x - player.x) > 0 &&
          Math.abs(laser.x - player.x) < 96 &&
          Math.abs(laser.y - player.y) < 76,
      );
    if (laserAhead) this.phaseReadyAt = time + 400;

    input.setScriptedInput({
      left: direction < 0,
      right: direction > 0,
      jumpHeld: (jumpNeeded && (onGround || player.body.velocity.y < -45)) || time < this.jumpHoldUntil,
      jumpPressed,
      dashPressed,
      phasePressed: laserAhead,
    });
  }

  private threatWithin(scene: AutoplayScene, player: Player, direction: number, range: number): boolean {
    const nearby = (scene.groups.enemies.getChildren() as Phaser.GameObjects.GameObject[])
      .some((enemy) => enemy.active && 'x' in enemy && 'y' in enemy
        && direction * ((enemy as Phaser.GameObjects.Sprite).x - player.x) > 0
        && Math.abs((enemy as Phaser.GameObjects.Sprite).x - player.x) < range
        && Math.abs((enemy as Phaser.GameObjects.Sprite).y - player.y) < 72);
    if (nearby) return true;
    return (scene.groups.hazards.getChildren() as Phaser.GameObjects.GameObject[])
      .some((hazard) => hazard.active && 'x' in hazard && 'y' in hazard
        && direction * ((hazard as Phaser.GameObjects.Sprite).x - player.x) > 0
        && Math.abs((hazard as Phaser.GameObjects.Sprite).x - player.x) < range
        && Math.abs((hazard as Phaser.GameObjects.Sprite).y - player.y) < 72);
  }
}
