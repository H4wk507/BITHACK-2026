// Pogoda dnia (docs/PROJEKT.md §7): mróz, zamieć, odwilż. Obszar `pogoda`.
// Kto woła:
//  - faza „wieczor” (B4): drawWeatherCards(g) → 2 karty dla Ludu, wybór do g.vars.nextWeather
//    (bez Ludu: pickRandomWeather(g, karty)); weatherCard(g, id) = podpis karty,
//  - faza „dzien” (F1): startDayWeather(g) w enter(), PO zwiększeniu g.round,
//  - kotłownia (S1): spadek ciepła × g.modifiers.heatDecayMult (pogoda) × piec.
// Pogoda trwa jeden dzień: przerębel z odwilży zamarza na starcie następnego dnia (docs/decisions/design/2026-12-05-pogoda-na-jeden-dzien.md).
import type { HostState } from '../../shared/protocol.ts';
import { t } from '../../shared/teksty.ts';
import type { Game } from './game.ts';
import { WEATHER_IDS, type WeatherId } from './ids.ts';
import { checkReachability } from './map.ts';
import { tileKey } from './util.ts';

const ICE = '_';
const CRACKED_SPRITE = 'ground.przerebel';

interface WeatherDef {
  name: string;
  icon: string;
  /** Efekt na TV (src/client/host/weatherfx.ts). */
  fx: HostState['weatherFx'];
  /** Opis dla graczy z liczbami z balance. */
  desc: (g: Game) => string;
}

const num = (x: number): string => String(Math.round(x * 100) / 100).replace('.', ',');
const pct = (mult: number): number => Math.round(Math.abs(1 - mult) * 100);

export const WEATHER: Record<WeatherId, WeatherDef> = {
  mroz: { name: t('pogoda.mroz.nazwa'), icon: '[[pogoda_mroz]]', fx: 'frost', desc: (g) => t('pogoda.mroz.opis', { razy: num(g.balance.mrozHeatDecayMult) }) },
  zamiec: { name: t('pogoda.zamiec.nazwa'), icon: '[[pogoda_zamiec]]', fx: 'blizzard', desc: (g) => t('pogoda.zamiec.opis', { proc: pct(g.balance.zamiecMoveCooldownMult) }) },
  odwilz: {
    name: t('pogoda.odwilz.nazwa'), icon: '[[pogoda_odwilz]]', fx: 'thaw',
    desc: (g) => t('pogoda.odwilz.opis', { proc: pct(g.balance.odwilzHeatDecayMult) }),
  },
};

export const isWeatherId = (s: string | null): s is WeatherId => s !== null && (WEATHER_IDS as readonly string[]).includes(s);

/** Podpis karty pogody (telefon Ludu, panel TV). */
export function weatherCard(g: Game, id: WeatherId): { id: WeatherId; title: string; desc: string } {
  const w = WEATHER[id];
  return { id, title: t('pogoda.tytulKarty', { ikona: w.icon, nazwa: w.name }), desc: w.desc(g) };
}

/** Karty pogody na jutro: `balance.weatherCards` różnych pogód w losowej kolejności. */
export function drawWeatherCards(g: Game): WeatherId[] {
  return g.rng.shuffle(WEATHER_IDS).slice(0, g.balance.weatherCards);
}

/** Losowy wybór z kart (bez Ludu albo bez głosów): bez powtórzenia dzisiejszej pogody, jeśli się da. */
export function pickRandomWeather(g: Game, cards: readonly WeatherId[]): WeatherId {
  const pool = cards.length ? cards : WEATHER_IDS;
  const fresh = pool.filter((id) => id !== g.vars.weather);
  return g.rng.pick(fresh.length ? fresh : pool);
}

/**
 * Start dnia: przerębel z wczoraj zamarza, potem pogoda na dziś.
 * Dzień < `weatherFromDay` = spokojnie; później g.vars.nextWeather (wybór Ludu), a gdy go brak – losowo.
 */
export function startDayWeather(g: Game): WeatherId | null {
  let id: WeatherId | null = null;
  let by: 'lud' | 'los' = 'los';
  if (g.round >= g.balance.weatherFromDay) {
    if (isWeatherId(g.vars.nextWeather)) { id = g.vars.nextWeather; by = 'lud'; } else id = pickRandomWeather(g, drawWeatherCards(g));
  }
  g.vars.nextWeather = null;
  setWeather(g, id, by);
  return id;
}

/** Ustaw pogodę dnia: mnożniki (g.modifiers), efekt na TV, pęknięty lód przy odwilży, zdarzenie i komunikat radia. */
export function setWeather(g: Game, id: WeatherId | null, by: 'lud' | 'los' = 'los'): void {
  freezeIce(g);
  const b = g.balance;
  g.vars.weather = id;
  g.modifiers.moveCooldownMult = id === 'zamiec' ? b.zamiecMoveCooldownMult : 1;
  g.modifiers.heatDecayMult = id === 'mroz' ? b.mrozHeatDecayMult : id === 'odwilz' ? b.odwilzHeatDecayMult : 1;
  g.modifiers.weatherFx = id ? WEATHER[id].fx : 'none';
  const cracked = id === 'odwilz' ? crackIce(g) : 0;
  g.emit('weather_set', { day: g.round, weather: id, by, cracked });
  if (id) g.toast(t('pogoda.radioPogoda', { ikona: WEATHER[id].icon, nazwa: WEATHER[id].name, opis: WEATHER[id].desc(g) }), 'warn');
}

/** Przerębel z poprzedniego dnia zamarza (pola znów przechodnie). */
function freezeIce(g: Game): void {
  for (const [x, y] of g.vars.crackedIce) g.unblockTile(x, y);
  g.vars.crackedIce = [];
}

/**
 * Odwilż: `odwilzCrackTiles` losowych pól lodu staje się przeręblem (g.blockTile).
 * Pomija pola z elfem albo już zablokowane i takie, które odcięłyby kogoś od budynku. Zwraca liczbę pękniętych pól.
 */
function crackIce(g: Game): number {
  const [min, max] = g.balance.odwilzCrackTiles;
  const want = min + g.rng.int(max - min + 1);
  const occupied = new Set(g.elves().map((p) => tileKey(p.x, p.y)));
  const candidates: [number, number][] = [];
  g.map.ground.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === ICE && !occupied.has(tileKey(x, y)) && !g.isDynamicBlocked(x, y) && !g.objectAt(x, y)) candidates.push([x, y]);
  }));
  // Osiągalność liczona z miejsc, gdzie elfy stoją teraz (a nie z punktów startu mapy).
  const ground = g.map.ground.map((row) => [...row]);
  const spawns = g.elves().map((p): [number, number] => [p.x, p.y]);
  const problems = (): number => checkReachability({ ...g.map, ground: ground.map((r) => r.join('')), spawns }).length;
  const before = problems();
  for (const [x, y] of g.rng.shuffle(candidates)) {
    if (g.vars.crackedIce.length >= want) break;
    const row = ground[y];
    if (!row) continue;
    row[x] = '~';
    if (problems() > before) { row[x] = ICE; continue; }
    g.blockTile(x, y, CRACKED_SPRITE);
    g.vars.crackedIce.push([x, y]);
  }
  return g.vars.crackedIce.length;
}
