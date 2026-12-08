import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { resolveTheme, uiPalette } from '@/config/theme';
import { TEX } from '@/core/textures';
import { SKINS } from '@/data/skins';
import { save } from '@/systems/SaveManager';
import { audio } from '@/systems/AudioManager';
import { Button } from '@/ui/Button';
import { PLAYER_SPEC } from '@/content/player';
import { sharpenText } from '@/ui/sharpenText';

/** A persistent coin shop for original player palette variants. */
export class ShopScene extends Phaser.Scene {
  private walletText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private refreshButtons: Button[] = [];
  private cardBorders: Phaser.GameObjects.Rectangle[] = [];
  private selected = 0;
  private unsubscribe?: () => void;

  constructor() {
    super(SCENES.SHOP);
  }

  create(): void {
    this.refreshButtons = [];
    this.cardBorders = [];
    this.selected = Math.max(
      0,
      SKINS.findIndex((s) => s.id === save.equippedSkin),
    );
    createBackground(this, resolveTheme('crystal', save.appearance), GAME.WIDTH);
    const palette = uiPalette(save.appearance);
    this.add.rectangle(GAME.WIDTH / 2, GAME.HEIGHT / 2, 868, 468, palette.panel, 0.94)
      .setStrokeStyle(2, 0x9be8ff, 0.45);

    this.add.text(GAME.WIDTH / 2, 50, 'THE COIN STUDIO', {
      fontFamily: GAME.FONT,
      fontSize: '34px',
      fontStyle: 'bold',
      color: '#f3fbff',
      stroke: '#101a2a',
      strokeThickness: 4,
    }).setOrigin(0.5);

    this.add.text(GAME.WIDTH / 2, 84, 'Spend your saved coins on a new archive look.', {
      fontFamily: GAME.FONT,
      fontSize: '15px',
      color: '#b7c9df',
    }).setOrigin(0.5);

    this.add.image(725, 119, TEX.coin).setScale(0.9);
    this.walletText = this.add.text(747, 119, '', {
      fontFamily: GAME.MONO,
      fontSize: '15px',
      color: '#ffe9a8',
    }).setOrigin(0, 0.5);

    const cardWidth = 194;
    const gap = 14;
    const startX = (GAME.WIDTH - (SKINS.length * cardWidth + (SKINS.length - 1) * gap)) / 2;
    SKINS.forEach((skin, index) => {
      const x = startX + cardWidth / 2 + index * (cardWidth + gap);
      const equipped = save.equippedSkin === skin.id;
      const border = this.add.rectangle(x, 282, cardWidth, 228, palette.card, 0.98)
        .setStrokeStyle(equipped ? 3 : 1, equipped ? 0x8fffea : 0x8fa8c5, equipped ? 0.9 : 0.35);
      this.cardBorders[index] = border;

      const preview = this.add.sprite(x, 196, PLAYER_SPEC.texture, 0).setScale(2.3);
      if (skin.tint !== undefined) preview.setTint(skin.tint);
      this.add.circle(x, 197, 35, Phaser.Display.Color.HexStringToColor(skin.swatch).color, 0.11)
        .setStrokeStyle(1, Phaser.Display.Color.HexStringToColor(skin.swatch).color, 0.35)
        .setDepth(1);
      preview.setDepth(2);

      this.add.text(x, 239, skin.name, {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: palette.text,
        align: 'center',
        wordWrap: { width: cardWidth - 16 },
      }).setOrigin(0.5);
      this.add.text(x, 269, skin.description, {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#afc1d8',
        align: 'center',
        wordWrap: { width: cardWidth - 24 },
      }).setOrigin(0.5);
      this.add.text(x, 311, skin.cost === 0 ? 'STARTER LOOK' : `${skin.cost} COINS`, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#ffe9a8',
      }).setOrigin(0.5);

      const action = new Button(this, x, 365, this.buttonLabel(skin.id), {
        width: 164,
        height: 40,
        primary: equipped,
        onClick: () => this.activateSkin(skin.id),
      });
      action.setDepth(2);
      this.refreshButtons[index] = action;
    });

    this.statusText = this.add.text(GAME.WIDTH / 2, 421, '', {
      fontFamily: GAME.FONT,
      fontSize: '14px',
      color: '#b7f0c8',
      align: 'center',
    }).setOrigin(0.5);

    new Button(this, GAME.WIDTH / 2, 477, 'BACK TO STAGE SELECT', {
      width: 260,
      height: 42,
      onClick: () => this.close(),
    }).setDepth(2);

    this.walletText.setText(`${save.wallet} coins`);
    this.refreshSkinButtons();
    this.unsubscribe = bus.on('wallet:changed', () => this.walletText.setText(`${save.wallet} coins`));
    this.events.once('shutdown', () => {
      this.unsubscribe?.();
      this.unsubscribe = undefined;
    });

    this.input.keyboard?.on('keydown-LEFT', () => {
      audio.menuTick();
      this.selectCard(this.selected - 1);
    });
    this.input.keyboard?.on('keydown-RIGHT', () => {
      audio.menuTick();
      this.selectCard(this.selected + 1);
    });
    this.input.keyboard?.on('keydown-ENTER', () => {
      const skin = SKINS[this.selected];
      if (skin) this.activateSkin(skin.id);
    });
    this.input.keyboard?.on('keydown-SPACE', () => {
      const skin = SKINS[this.selected];
      if (skin) this.activateSkin(skin.id);
    });
    this.input.keyboard?.on('keydown-ESC', () => this.close());
    this.input.keyboard?.on('keydown-Q', () => this.close());
    sharpenText(this);
  }

  private selectCard(index: number): void {
    this.selected = (index + SKINS.length) % SKINS.length;
    this.refreshSkinButtons();
  }

  private buttonLabel(skinId: string): string {
    if (save.equippedSkin === skinId) return 'EQUIPPED';
    if (save.ownedSkins.includes(skinId)) return 'EQUIP';
    const skin = SKINS.find((entry) => entry.id === skinId);
    return skin ? `BUY · ${skin.cost}` : 'UNAVAILABLE';
  }

  private activateSkin(skinId: string): void {
    if (save.ownedSkins.includes(skinId)) {
      save.equipSkin(skinId);
      audio.menuTick();
      this.statusText.setText('Look equipped for your next run.').setColor('#b7f0c8');
    } else {
      const result = save.purchaseSkin(skinId);
      if (result === 'purchased') {
        audio.coin();
        this.statusText.setText('New look unlocked and equipped.').setColor('#b7f0c8');
      } else if (result === 'insufficient') {
        audio.phaseBlocked();
        this.statusText.setText('Collect more coins to unlock this look.').setColor('#ffd28a');
      }
    }
    this.walletText.setText(`${save.wallet} coins`);
    this.refreshSkinButtons();
  }

  private refreshSkinButtons(): void {
    for (const [index, skin] of SKINS.entries()) {
      const equipped = save.equippedSkin === skin.id;
      const focused = index === this.selected;
      this.refreshButtons[index]?.setLabel(this.buttonLabel(skin.id));
      this.refreshButtons[index]?.setSelected(focused || equipped);
      this.cardBorders[index]?.setStrokeStyle(
        equipped ? 3 : focused ? 2 : 1,
        equipped ? 0x8fffea : focused ? 0xffd166 : 0x8fa8c5,
        equipped || focused ? 0.95 : 0.35,
      );
    }
  }

  private close(): void {
    this.scene.stop();
    this.scene.resume(SCENES.LEVEL_SELECT);
  }

}
