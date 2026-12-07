// Stałe wspólne dla serwera i klientów (telefon, ekran gry, admin).
import { t } from './teksty.ts';

export const COLOR_IDS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'cyan'] as const;
export type ColorId = (typeof COLOR_IDS)[number];

/** Nazwy kolorów (podpowiedź na przyciskach koloru w telefonie): content/teksty/gra.json → kolory. */
export const COLORS: Readonly<Record<ColorId, { readonly name: string; readonly hex: string }>> = {
  red: { name: t('gra.kolory.red'), hex: '#e5484d' },
  blue: { name: t('gra.kolory.blue'), hex: '#3e8ed0' },
  green: { name: t('gra.kolory.green'), hex: '#46a758' },
  yellow: { name: t('gra.kolory.yellow'), hex: '#f5c518' },
  purple: { name: t('gra.kolory.purple'), hex: '#8e4ec6' },
  orange: { name: t('gra.kolory.orange'), hex: '#f76b15' },
  pink: { name: t('gra.kolory.pink'), hex: '#e93d82' },
  cyan: { name: t('gra.kolory.cyan'), hex: '#12a594' },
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
