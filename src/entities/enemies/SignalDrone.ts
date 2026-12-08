import { Enemy } from '@/entities/Enemy';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

export interface SignalDroneConfig {
  rangePx?: number;
  speed?: number;
}

/**
 * Hovering patrol sentinel. Flies smoothly along a horizontal route with a
 * subtle vertical sine bob. Stomping it grants a bounce and refreshes Signal Dash.
 */
export class SignalDrone extends Enemy {
  private readonly homeX: number;
  private readonly homeY: number;
  private readonly rangePx: number;
  private dir = 1;

  constructor(scene: GameScene, x: number, y: number, config: SignalDroneConfig = {}, id = '') {
    super(scene, x, y, TEX.drone, 0, id);
    this.homeX = x;
    this.homeY = y;
    this.rangePx = Math.max(32, config.rangePx ?? 112);
    this.speed = config.speed ?? 85;
    this.points = 150;

    scene.groups.enemies.add(this);
    this.body.setAllowGravity(false);
    this.body.setSize(22, 16);
    this.body.setOffset(5, 8);
  }

  protected tick(time: number): void {
    if (this.body.blocked.left) this.dir = 1;
    else if (this.body.blocked.right) this.dir = -1;
    else if (this.x >= this.homeX + this.rangePx) this.dir = -1;
    else if (this.x <= this.homeX - this.rangePx) this.dir = 1;

    this.body.setVelocityX(this.dir * this.speed);
    this.setFlipX(this.dir < 0);

    const targetY = this.homeY + Math.sin(time * 0.0045) * 12;
    this.body.setVelocityY((targetY - this.y) * 5);
  }
}
