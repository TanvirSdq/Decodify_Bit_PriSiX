import type { Appearance, Theme, ThemeName } from '@/types';

/**
 * Visual themes. A level picks one with `"theme": "cipher"`.
 *
 * Colours are plain numbers so you can pass them straight to Phaser.
 * Add a theme here and it is instantly usable in any level JSON.
 */
export const THEMES: Record<ThemeName, Theme> = {
  meadow: {
    sky: 0x7dc4e8,
    hillFar: 0x9fd39a,
    hillNear: 0x6fb56a,
    cloud: 0xf6fbff,
    accent: 0x3f8f4a,
  },
  cave: {
    sky: 0x191a2b,
    hillFar: 0x2b2d46,
    hillNear: 0x3a3d5c,
    cloud: 0x4b4e73,
    accent: 0x8f7bd8,
  },
  dusk: {
    sky: 0x3b2b57,
    hillFar: 0x5b3f74,
    hillNear: 0x7c4f7e,
    cloud: 0xf0b8a8,
    accent: 0xe38f5c,
  },
  cipher: {
    sky: 0x0b1324,
    hillFar: 0x13223b,
    hillNear: 0x1b3254,
    cloud: 0x274770,
    accent: 0x38bdf8,
  },
  crystal: {
    sky: 0x111c3a,
    hillFar: 0x26385f,
    hillNear: 0x36597a,
    cloud: 0x9be8ff,
    accent: 0x67e8d1,
    sparkle: 0xc5f7ff,
  },
  eclipse: {
    sky: 0x191a31,
    hillFar: 0x352746,
    hillNear: 0x58405c,
    cloud: 0xb89b78,
    accent: 0xffc86b,
    sparkle: 0xffe6a8,
  },
};

export interface UiPalette {
  panel: number;
  card: number;
  raised: number;
  text: string;
  muted: string;
  outline: number;
  overlay: number;
}

export function uiPalette(appearance: Appearance): UiPalette {
  return appearance === 'light'
    ? {
        panel: 0xeaf2f2,
        card: 0xf5f8f5,
        raised: 0xd9e7e5,
        text: '#183044',
        muted: '#536978',
        outline: 0x527982,
        overlay: 0x172b39,
      }
    : {
        panel: 0x101b2b,
        card: 0x152237,
        raised: 0x203652,
        text: '#f4f8ff',
        muted: '#bdcde0',
        outline: 0x9bb2ca,
        overlay: 0x07101b,
      };
}

function blendColor(source: number, target: number, amount: number): number {
  const channel = (shift: number) => {
    const from = (source >> shift) & 0xff;
    const to = (target >> shift) & 0xff;
    return Math.round(from + (to - from) * amount);
  };
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export function resolveTheme(name?: string, appearance: Appearance = 'dark'): Theme {
  const base = name && name in THEMES ? THEMES[name as ThemeName] : THEMES.meadow;
  if (appearance === 'dark') {
    if (name === 'cipher') return base;
    return {
      ...base,
      sky: blendColor(base.sky, 0x091526, 0.78),
      hillFar: blendColor(base.hillFar, 0x102337, 0.72),
      hillNear: blendColor(base.hillNear, 0x173449, 0.66),
      cloud: blendColor(base.cloud, 0x566a7d, 0.68),
    };
  }
  return {
    ...base,
    sky: blendColor(base.sky, 0xe8f4f2, 0.72),
    hillFar: blendColor(base.hillFar, 0xc1dfd1, 0.62),
    hillNear: blendColor(base.hillNear, 0x8fc6a4, 0.48),
    cloud: blendColor(base.cloud, 0xffffff, 0.38),
  };
}
