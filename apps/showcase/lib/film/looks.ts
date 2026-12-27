import data from './looks.json';

export type Look = (typeof data)[number];

export const LOOKS: Look[] = data;

const ACRONYMS = new Set(['CCD', 'JPEG']);

/** "POCKET COLOR" in the film data reads "Pocket Color" on the page, like in the apps. */
export const lookTitle = (look: Look) =>
  look.name
    .split(' ')
    .map((word) => (ACRONYMS.has(word) ? word : word.toLowerCase().replace(/(^|-)[a-z]/g, (start) => start.toUpperCase())))
    .join(' ');

export const lookById = (id: string): Look => LOOKS.find((look) => look.id === id) ?? LOOKS[0];

export const lookImage = (id: string) => `/looks/${id}.webp`;
