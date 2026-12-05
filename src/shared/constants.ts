// Stałe wspólne dla serwera i klientów (telefon, ekran gry, admin).

export const COLOR_IDS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'cyan'] as const;
export type ColorId = (typeof COLOR_IDS)[number];

export const COLORS: Readonly<Record<ColorId, { readonly name: string; readonly hex: string }>> = {
  red: { name: 'czerwony', hex: '#e5484d' },
  blue: { name: 'niebieski', hex: '#3e8ed0' },
  green: { name: 'zielony', hex: '#46a758' },
  yellow: { name: 'żółty', hex: '#f5c518' },
  purple: { name: 'fioletowy', hex: '#8e4ec6' },
  orange: { name: 'pomarańczowy', hex: '#f76b15' },
  pink: { name: 'różowy', hex: '#e93d82' },
  cyan: { name: 'turkusowy', hex: '#12a594' },
};

export const DIRS = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
} as const satisfies Record<string, readonly [number, number]>;
export type Dir = keyof typeof DIRS;
export const DIR_NAMES = ['up', 'down', 'left', 'right'] as const satisfies readonly Dir[];

/** Rola osoby przy stole: elf (postać na mapie) albo Lud (widz z telefonem). */
export const ROLES = ['elf', 'lud'] as const;
export type Role = (typeof ROLES)[number];

export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Token telefonu: losowy, zapisany w sessionStorage (powrót po odświeżeniu). */
export const TOKEN_RE = /^[a-z0-9]{8,40}$/i;
export const NICK_MAX = 12;
