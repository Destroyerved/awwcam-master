export const STICKERS = ['heart', 'star', 'glint', 'cherry', 'bow', 'butterfly', 'smiley', 'aww'] as const;
export type StickerId = (typeof STICKERS)[number];

export const STICKER_NAMES: Record<StickerId, string> = {
  heart: 'Heart',
  star: 'Star',
  glint: 'Sparkle',
  cherry: 'Cherries',
  bow: 'Bow',
  butterfly: 'Butterfly',
  smiley: 'Smiley',
  aww: 'The word aww',
};

export type Part = { d: string; fill?: string; stroke?: string; width?: number };

const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;

const star = [...Array(10)]
  .map((_, i) => {
    const r = i % 2 ? 19 : 39;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${i ? 'L' : 'M'}${(50 + Math.cos(angle) * r).toFixed(1)} ${(53 + Math.sin(angle) * r).toFixed(1)}`;
  })
  .join('');

/** Every sticker in a box of 100 by 100. Parts are drawn in order; the white edge is added around all of them. */
export const STICKER_PARTS: Record<StickerId, Part[]> = {
  heart: [
    { d: 'M50 85C22 64 11 48 11 33C11 20 21 13 31 13C40 13 47 17 50 26C53 17 60 13 69 13C79 13 89 20 89 33C89 48 78 64 50 85z', fill: '#ff2e7e' },
    { d: 'M24 34C24 27 28 24 33 24', stroke: '#ffd3e3', width: 6 },
  ],
  star: [
    { d: `${star}z`, fill: '#ffd84d', stroke: '#ffd84d', width: 9 },
    { d: 'M41 41L46 33', stroke: '#fff6cf', width: 5 },
  ],
  glint: [{ d: 'M50 8Q57 43 92 50Q57 57 50 92Q43 57 8 50Q43 43 50 8z', fill: '#a9e5ff', stroke: '#a9e5ff', width: 4 }],
  cherry: [
    { d: 'M33 60C36 38 46 24 62 16C62 34 66 46 68 58', stroke: '#3f8f3a', width: 5 },
    { d: 'M62 16C72 10 86 12 90 22C80 28 68 26 62 16z', fill: '#5fc255' },
    { d: circle(32, 70, 18), fill: '#e0113f' },
    { d: circle(69, 69, 17), fill: '#e0113f' },
    { d: 'M23 66C24 61 27 59 31 59M61 65C62 61 65 58 68 58', stroke: '#ffb3c4', width: 4.5 },
  ],
  bow: [
    { d: 'M46 54L30 86L42 82L50 58L58 82L70 86L54 54z', fill: '#ff86b5' },
    { d: 'M50 46C38 26 18 18 11 26C6 34 7 54 13 62C22 68 40 58 50 48C60 58 78 68 87 62C93 54 94 34 89 26C82 18 62 26 50 46z', fill: '#ff5a9d' },
    { d: 'M42 48C34 44 24 42 18 44M58 48C66 44 76 42 82 44', stroke: '#d91a66', width: 3.5 },
    { d: 'M43 40h14a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-14a4 4 0 0 1-4-4v-10a4 4 0 0 1 4-4z', fill: '#e0115f' },
  ],
  butterfly: [
    { d: 'M48 46C40 18 14 12 10 28C7 44 24 54 46 52C28 54 20 66 26 78C34 88 46 74 49 56z', fill: '#b79cff' },
    { d: 'M52 46C60 18 86 12 90 28C93 44 76 54 54 52C72 54 80 66 74 78C66 88 54 74 51 56z', fill: '#b79cff' },
    { d: `${circle(24, 31, 6)}${circle(76, 31, 6)}${circle(34, 71, 4)}${circle(66, 71, 4)}`, fill: '#ffd3e3' },
    { d: 'M50 34V74M50 34C48 26 44 22 40 21M50 34C52 26 56 22 60 21', stroke: '#2b0716', width: 4.5 },
  ],
  smiley: [
    { d: circle(50, 50, 38), fill: '#ffd84d' },
    { d: 'M38 30a5 8 0 1 0 .1 0zM62 30a5 8 0 1 0 .1 0z', fill: '#2b0716' },
    { d: 'M28 56C34 74 66 74 72 56', stroke: '#2b0716', width: 5.5 },
  ],
  // Drawn as text on top of this bubble
  aww: [{ d: 'M22 26h56a18 18 0 0 1 18 18v8a18 18 0 0 1-18 18H46L32 84L33 70H22A18 18 0 0 1 4 52v-8A18 18 0 0 1 22 26z', fill: '#e0115f' }],
};
