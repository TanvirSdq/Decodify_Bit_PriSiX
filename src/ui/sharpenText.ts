import Phaser from 'phaser';

/** Render canvas UI text at double resolution so scaled type stays crisp. */
export function sharpenText(scene: Phaser.Scene): void {
  const visit = (objects: Phaser.GameObjects.GameObject[]): void => {
    for (const object of objects) {
      if (object instanceof Phaser.GameObjects.Text) {
        object.setResolution(2);
      } else if (object instanceof Phaser.GameObjects.Container) {
        visit(object.list);
      }
    }
  };
  visit(scene.children.list);
}
