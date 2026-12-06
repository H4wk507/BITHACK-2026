// Strona /podglad: sztuczna plansza ze WSZYSTKIMI rodzajami obiektów, podłoża i elfów – do oglądania grafik w kontekście
// prawdziwego renderera TV (src/client/host/render.ts), bez serwera gry i bez startu partii. Same dane, zero logiki.
import { COLORS, type ColorId, type Dir } from '../../shared/constants.ts';
import type { MapData, MapObject } from '../../shared/map.ts';
import type { HostState, PlayerView } from '../../shared/protocol.ts';
import type { ObjectOverlay } from '../../shared/screens.ts';

// Podłoże 24×15: '.' śnieg, '=' droga, '_' lód, '~' przerębel, '#' skała. Rzędy budynków co 6 pól, drogi między nimi.
const GROUND = [
  '........................',
  '........................',
  '........................',
  '========================',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '========================',
  '........................',
  '........................',
  '..............___~~__#..',
  '..............__~~___##.',
  '..............________#.',
];

const obj = (id: string, type: string, x: number, y: number, w = 1, h = 1, extra: Partial<MapObject> = {}): MapObject =>
  ({ id, type, x, y, w, h, blocking: true, ...extra });

/** Budynki 2×2 (każdy wariant osobno: podmiana sprite'a przez nakładkę, jak robi to serwer) i obiekty 1×1. */
const OBJECTS: MapObject[] = [
  obj('kopalnia', 'kopalnia', 0, 0, 2, 2), obj('kopalnia_kilof', 'kopalnia', 4, 0, 2, 2),
  obj('kotlownia', 'kotlownia', 8, 0, 2, 2), obj('kotlownia_piec', 'kotlownia', 12, 0, 2, 2),
  obj('pakowalnia', 'pakowalnia', 16, 0, 2, 2), obj('pakowalnia_tasma', 'pakowalnia', 20, 0, 2, 2),
  obj('pakowalnia_awaria', 'pakowalnia', 0, 6, 2, 2),
  obj('stos_0', 'stos', 4, 6, 2, 2), obj('stos_1', 'stos', 8, 6, 2, 2), obj('stos_2', 'stos', 12, 6, 2, 2), obj('stos_3', 'stos', 16, 6, 2, 2),
  obj('magazyn', 'magazyn', 20, 6, 2, 2),
  ...[0, 1, 2, 3, 4].map((slot) => obj(`dacza${slot}`, 'dacza', 1 + slot * 3, 12, 1, 1, { slot })),
  obj('t1', 'tree', 23, 11), obj('t2', 'tree', 16, 10), obj('t3', 'tree', 23, 5), obj('t4', 'tree', 0, 11), obj('t5', 'tree', 11, 14),
  obj('zaspa1', 'zaspa', 5, 10), obj('zaspa2', 'zaspa', 6, 11),
  obj('slizgawica_9_10', 'ground.slizgawica', 9, 10, 1, 1, { blocking: false }), obj('slizgawica_10_10', 'ground.slizgawica', 10, 10, 1, 1, { blocking: false }),
];

export const PREVIEW_MAP: MapData = { w: 24, h: 15, ground: GROUND, objects: OBJECTS, spawns: [[2, 4]] };

const OVERLAYS: ObjectOverlay[] = [
  { id: 'kopalnia_kilof', sprite: 'kopalnia_kilof' },
  { id: 'kotlownia', bar: { value: 7, max: 10, color: '#FF7A1A' } },
  { id: 'kotlownia_piec', sprite: 'kotlownia_piec', bar: { value: 2, max: 10, color: '#3E7DB8' } },
  { id: 'pakowalnia', pile: { sprite: 'item.gift', count: 6 } },
  { id: 'pakowalnia_tasma', sprite: 'pakowalnia_tasma', pile: { sprite: 'item.gift', count: 2 }, badge: 'ZAMARZNIĘTA' },
  { id: 'pakowalnia_awaria', sprite: 'pakowalnia_awaria', badge: 'AWARIA' },
  ...[0, 1, 2, 3].map((n) => ({ id: `stos_${n}`, sprite: `stos_${n}` })),
];

const COLORS4: ColorId[] = ['red', 'blue', 'green', 'yellow'];

function elf(i: number, color: ColorId, x: number, y: number, facing: Dir, o: Partial<PlayerView> = {}): PlayerView {
  return {
    id: `elf${i}`, nick: `${COLORS[color].name} ${facing === 'right' || facing === 'up' ? '→' : '←'}`, color, role: 'elf', slot: null, x, y, facing,
    connected: true, isBot: true, rtt: null, carrySprite: null, badge: null, progress: null, lastActionAt: 0, lastBumpAt: 0, ...o,
  };
}

/** Elfy: 4 kolory × 2 strony patrzenia; z węglem, prezentem, kilofem nad głową (minigierka), paskiem postępu; właściciele dacz. */
const PLAYERS: PlayerView[] = [
  ...COLORS4.map((c, n) => elf(n, c, 3 + n * 5, 4, 'right', { slot: n, ...(n === 0 ? { carrySprite: 'item.coal' } : n === 1 ? { carrySprite: 'item.gift' } : n === 2 ? { badge: '[[kilof]]' } : { progress: 0.6 }) })),
  ...COLORS4.map((c, n) => elf(4 + n, c, 3 + n * 5, 10, 'left', n === 0 ? { carrySprite: 'item.gift' } : n === 1 ? { carrySprite: 'item.coal' } : n === 3 ? { connected: false } : {})),
];

export const PREVIEW_STATE: HostState = {
  phase: { id: 'podglad', title: 'PODGLĄD', remainingMs: null, paused: false },
  hud: { subtitle: '', meters: [] },
  panel: null,
  players: PLAYERS,
  spectators: 0,
  overlays: OVERLAYS,
  dynamicTiles: [[15, 14, 'ground.przerebel']],
  toasts: [],
  weatherFx: 'none',
  stats: { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 },
};
