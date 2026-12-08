import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { Theme, ThemeName } from '@/types';
import { seededRandom } from '@/utils/math';

/**
 * Theme-aware parallax backdrop returning created GameObjects so appearance
 * toggles can cleanly rebuild the sky/hills live.
 */
export function createBackground(
  scene: Phaser.Scene,
  theme: Theme,
  widthPx: number,
  themeName?: ThemeName,
): Phaser.GameObjects.GameObject[] {
  scene.cameras.main.setBackgroundColor(theme.sky);

  if (themeName === 'cipher') {
    return drawCipherBackdrop(scene, theme, widthPx);
  }

  const objects: Phaser.GameObjects.GameObject[] = [];

  // Sun / moon, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  objects.push(sun);
  sun.fillStyle(0xffffff, 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(0xffffff, 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 52);
  scene.tweens.add({
    targets: sun,
    alpha: 0.76,
    duration: 4600,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  if (themeName === 'dusk' || themeName === 'cave') {
    const stars = scene.add
      .graphics()
      .setScrollFactor(0.05)
      .setDepth(DEPTH.hills - 2);
    objects.push(stars);
    stars.fillStyle(0xffffff, 0.65);
    let s = 17;
    for (let i = 0; i < 48; i++) {
      s = (s * 48271) % 2147483647;
      const sx = s % (GAME.WIDTH + 200);
      s = (s * 48271) % 2147483647;
      const sy = 20 + (s % 230);
      stars.fillCircle(sx, sy, i % 3 === 0 ? 1.8 : 1.1);
    }
  }

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  objects.push(far);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  objects.push(near);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  objects.push(clouds);
  clouds.fillStyle(theme.cloud, 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }
  scene.tweens.add({
    targets: clouds,
    x: 42,
    duration: 32_000,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  if (theme.sparkle) {
    const sparkleStars = scene.add
      .graphics()
      .setScrollFactor(0.08)
      .setDepth(DEPTH.hills - 1);
    objects.push(sparkleStars);
    const rand = seededRandom(Math.floor(widthPx / 32) + theme.sparkle);
    const count = Math.ceil(widthPx / 18);
    for (let i = 0; i < count; i++) {
      const x = rand() * widthPx;
      const y = 24 + rand() * (GAME.HEIGHT * 0.62);
      const radius = rand() > 0.88 ? 2 : 1;
      sparkleStars.fillStyle(theme.sparkle, 0.24 + rand() * 0.5);
      sparkleStars.fillCircle(x, y, radius);
    }
  }

  return objects;
}

function drawCipherBackdrop(
  scene: Phaser.Scene,
  theme: Theme,
  widthPx: number,
): Phaser.GameObjects.GameObject[] {
  const objects: Phaser.GameObjects.GameObject[] = [];

  const grid = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 3);
  objects.push(grid);
  grid.lineStyle(1, 0x38bdf8, 0.08);
  for (let x = 0; x <= GAME.WIDTH; x += 48) {
    grid.lineBetween(x, 0, x, GAME.HEIGHT);
  }
  for (let y = 0; y <= GAME.HEIGHT; y += 48) {
    grid.lineBetween(0, y, GAME.WIDTH, y);
  }

  const stars = scene.add
    .graphics()
    .setScrollFactor(0.06)
    .setDepth(DEPTH.hills - 2);
  objects.push(stars);
  let s = 29;
  for (let i = 0; i < 42; i++) {
    s = (s * 48271) % 2147483647;
    const sx = s % (GAME.WIDTH + 300);
    s = (s * 48271) % 2147483647;
    const sy = 28 + (s % 210);
    stars.fillStyle(i % 2 === 0 ? 0x38bdf8 : 0xf472b6, 0.45);
    stars.fillRect(sx, sy, 2, 2);
  }

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.22).setDepth(DEPTH.hills);
  objects.push(far);
  let hSeed = 11;
  for (let x = 0; x < farWidth + 160; x += 72) {
    hSeed = (hSeed * 37 + 13) % 97;
    const h = 110 + (hSeed % 120);
    const w = 52;
    far.fillStyle(theme.hillFar, 0.95);
    far.fillRect(x, GAME.HEIGHT - h, w, h);
    far.fillStyle(0x38bdf8, 0.28);
    far.fillRect(x, GAME.HEIGHT - h, w, 2);
    if (hSeed % 3 === 0) {
      far.fillRect(x + w / 2 - 1, GAME.HEIGHT - h - 28, 2, 28);
      far.fillStyle(0xf472b6, 0.65);
      far.fillCircle(x + w / 2, GAME.HEIGHT - h - 28, 3);
    }
  }

  const nearWidth = widthPx * 0.42 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.42)
    .setDepth(DEPTH.hills + 1);
  objects.push(near);
  let nSeed = 5;
  for (let x = 24; x < nearWidth + 180; x += 120) {
    nSeed = (nSeed * 41 + 7) % 83;
    const h = 72 + (nSeed % 80);
    near.fillStyle(theme.hillNear, 0.92);
    near.fillRect(x, GAME.HEIGHT - h, 68, h);
    near.fillStyle(0x38bdf8, 0.16);
    for (let wy = GAME.HEIGHT - h + 14; wy < GAME.HEIGHT - 20; wy += 16) {
      near.fillRect(x + 10, wy, 48, 3);
    }
  }

  return objects;
}
