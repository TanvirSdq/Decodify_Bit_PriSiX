export interface PlayerSkin {
  id: string;
  name: string;
  cost: number;
  tint?: number;
  swatch: string;
  description: string;
}

/** Original palette variants for the archive runner. */
export const SKINS: PlayerSkin[] = [
  {
    id: 'classic',
    name: 'Archive Classic',
    cost: 0,
    swatch: '#f2a84b',
    description: 'The explorer’s original colors.',
  },
  {
    id: 'solar',
    name: 'Solar Ember',
    cost: 18,
    tint: 0xffc85c,
    swatch: '#ffc85c',
    description: 'A warm glow for the garden paths.',
  },
  {
    id: 'glacier',
    name: 'Glacier Signal',
    cost: 36,
    tint: 0x79dcf1,
    swatch: '#79dcf1',
    description: 'Cool light from the Glass Archive.',
  },
  {
    id: 'orchid',
    name: 'Orchid Echo',
    cost: 55,
    tint: 0xc89aff,
    swatch: '#c89aff',
    description: 'A rare spectrum from the Quiet Sun.',
  },
];
