import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { bus } from '@/core/EventBus';
import { save } from '@/systems/SaveManager';
import type { Appearance } from '@/types';
import { Button } from '@/ui/Button';

/** A persistent light/dark toggle shared by menus and the in-game HUD. */
export function addAppearanceToggle(
  scene: Phaser.Scene,
  x: number,
  y: number,
  onChanged?: (appearance: Appearance) => void,
  depth: number = DEPTH.overlay,
): Button {
  const label = () => `THEME · ${save.appearance.toUpperCase()}`;
  const button = new Button(scene, x, y, label(), {
    width: 146,
    height: 38,
    onClick: () => {
      const appearance = save.toggleAppearance();
      onChanged?.(appearance);
    },
  });
  button.setDepth(depth);

  const off = bus.on('appearance:changed', () => button.setLabel(label()));
  scene.events.once('shutdown', off);
  return button;
}
