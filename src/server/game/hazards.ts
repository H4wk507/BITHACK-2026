// Mini-utrudnienia dnia (docs/PROJEKT.md §7.2): zaspa, awaria pakowalni, zawał w kopalni, ślizgawica. Obszar `pogoda`.
// Dzień 1: brak, dzień 2: 1, dni 3–4: 2 (balance.hazardsByDay), każde w losowej sekundzie dnia (balance.hazardWindowSec),
// losowane z g.rng (seed partii), nigdy dwa tego samego rodzaju naraz. Każde ogłasza radio na TV.
//
// Wpięcie: installHazards(g) raz na grę (idempotentne). Dalej wszystko idzie przez szynę zdarzeń:
//  - „phase”: start dnia → plan na dziś; każda inna faza → sprzątanie (zaspy i ślizgawica znikają, awarie się kończą),
//  - „positions” (co balance.positionsEveryMs w fazach z akcją) → takt: start zaplanowanych i koniec awarii/zawału,
//  - „moved” → wejście na ślizgawicę = g.slide(p, kierunek ruchu, balance.slideTiles),
//  - „object_removed” → ostatnia zasypana zaspa odkopana (stacja „zaspa” emituje też „zaspa_cleared”) = koniec utrudnienia.
// Skutki czytają stacje: pakowalnia (g.vars.pakBrokenUntil), kopalnia (g.vars.mineClosedUntil), zaspa (AKCJA ×3).
import type { Game } from './game.ts';
import { HAZARD_IDS, type HazardId } from './ids.ts';
import { checkReachability } from './map.ts';
import { tileKey } from './util.ts';
import { t } from '../../shared/teksty.ts';
import { BLOCKING_GROUND, type MapObject } from '../../shared/map.ts';

const ROAD = '=';
/** Ślizgawica to przechodni obiekt (blocking: false) – TV rysuje go jak kafel podłoża, elf idzie po nim. */
const SLIZGAWICA_SPRITE = 'ground.slizgawica';

/** Ikona utrudnienia w komunikacie radia (src/shared/icons.ts). */
const ICON: Record<HazardId, string> = { zaspa: '[[zaspa]]', awaria: '[[awaria]]', zawal: '[[zawal]]', slizgawica: '[[slizgawica]]' };

const START_TOAST: Record<HazardId, (g: Game) => string> = {
  zaspa: (g) => t('pogoda.utrudnienia.zaspa.radioStart', { ikona: ICON.zaspa, n: g.balance.zaspaDigs }),
  awaria: (g) => t('pogoda.utrudnienia.awaria.radioStart', { ikona: ICON.awaria, s: g.balance.awariaSec }),
  zawal: (g) => t('pogoda.utrudnienia.zawal.radioStart', { ikona: ICON.zawal, s: g.balance.zawalSec }),
  slizgawica: (g) => t('pogoda.utrudnienia.slizgawica.radioStart', { ikona: ICON.slizgawica, pola: g.balance.slideTiles }),
};
const END_TOAST: Record<HazardId, string> = {
  zaspa: t('pogoda.utrudnienia.zaspa.radioKoniec'),
  awaria: t('pogoda.utrudnienia.awaria.radioKoniec'),
  zawal: t('pogoda.utrudnienia.zawal.radioKoniec'),
  slizgawica: t('pogoda.utrudnienia.slizgawica.radioKoniec'),
};

const isHazardId = (s: string): s is HazardId => (HAZARD_IDS as readonly string[]).includes(s);
const isActive = (g: Game, id: HazardId): boolean => g.vars.hazardActive.includes(id);
const slizgawicaId = (x: number, y: number): string => `slizgawica_${x}_${y}`;

/** Gry z podpiętymi nasłuchiwaczami (jedna subskrypcja na grę; stan i tak siedzi w g.vars). */
const installed = new WeakSet<Game>();

/** Podepnij utrudnienia do gry (raz; kolejne wywołania nic nie robią). */
export function installHazards(g: Game): void {
  if (installed.has(g)) return;
  installed.add(g);
  g.bus.on('phase', (e) => {
    clearHazards(g, false);
    if (e.id === 'dzien') planDay(g);
  });
  g.bus.on('positions', () => tickHazards(g));
  g.bus.on('moved', (e) => {
    if (!g.vars.slizgawica.some(([x, y]) => x === e.x && y === e.y)) return;
    const p = g.byId(e.pid);
    if (p) g.slide(p, p.facing, g.balance.slideTiles); // w trakcie poślizgu rdzeń ignoruje zagnieżdżony slide
  });
  g.bus.on('object_removed', (e) => {
    if (!g.vars.hazardZaspy.includes(e.id)) return;
    g.vars.hazardZaspy = g.vars.hazardZaspy.filter((id) => id !== e.id);
    if (g.vars.hazardZaspy.length === 0) endHazard(g, 'zaspa', true);
  });
}

/** Ile sekund (czasu gry) minęło od startu bieżącej fazy; pauza i zmiana prędkości przesuwają endsAt, więc się liczą. */
function phaseElapsedSec(g: Game): number {
  const total = g.currentPhase().durationMs(g);
  if (total === null || g.phase.endsAt === null) return ((g.now() - g.phase.startedAt) * g.speed) / 1000;
  return (total - (g.phase.endsAt - g.now()) * g.speed) / 1000;
}

/** Plan na dziś: ile z hazardsByDay, różne rodzaje, każde w losowej sekundzie z hazardWindowSec. */
export function planDay(g: Game): void {
  const b = g.balance;
  const count = b.hazardsByDay[Math.min(Math.max(g.round, 1), b.hazardsByDay.length) - 1] ?? 0;
  const [lo, hi] = b.hazardWindowSec;
  g.vars.hazardPlan = g.rng
    .shuffle(HAZARD_IDS)
    .slice(0, count)
    .map((hazard) => ({ hazard, atSec: lo + g.rng.int(hi - lo + 1) }))
    .sort((a, c) => a.atSec - c.atSec);
}

/** Takt: start utrudnień, których chwila nadeszła, i koniec awarii / zawału po czasie. */
export function tickHazards(g: Game): void {
  if (g.phase.id !== 'dzien') return;
  const t = g.now();
  if (isActive(g, 'awaria') && (g.vars.pakBrokenUntil === null || t >= g.vars.pakBrokenUntil)) endHazard(g, 'awaria', true);
  if (isActive(g, 'zawal') && (g.vars.mineClosedUntil === null || t >= g.vars.mineClosedUntil)) endHazard(g, 'zawal', true);
  if (!g.vars.hazardPlan.length) return;
  const elapsed = phaseElapsedSec(g);
  const due = g.vars.hazardPlan.filter((h) => h.atSec <= elapsed);
  if (!due.length) return;
  g.vars.hazardPlan = g.vars.hazardPlan.filter((h) => h.atSec > elapsed);
  for (const h of due) if (isHazardId(h.hazard)) startHazard(g, h.hazard);
}

/** Uruchom utrudnienie teraz. false = już trwa albo nie ma gdzie go postawić (np. brak wolnej drogi). */
export function startHazard(g: Game, id: HazardId): boolean {
  if (isActive(g, id)) return false;
  const b = g.balance;
  let until: number | null = null;
  let tiles: [number, number][] = [];
  if (id === 'awaria') g.vars.pakBrokenUntil = until = g.now() + (b.awariaSec * 1000) / g.speed;
  else if (id === 'zawal') g.vars.mineClosedUntil = until = g.now() + (b.zawalSec * 1000) / g.speed;
  else if (id === 'zaspa') tiles = placeZaspy(g);
  else tiles = placeSlizgawica(g);
  if ((id === 'zaspa' || id === 'slizgawica') && !tiles.length) return false;
  g.vars.hazardActive.push(id);
  g.emit('hazard_start', { hazard: id, until, tiles });
  g.toast(START_TOAST[id](g), 'warn');
  return true;
}

/** Zakończ utrudnienie: posprzątaj jego ślady, hazard_end, (opcjonalnie) komunikat radia. */
function endHazard(g: Game, id: HazardId, announce: boolean): void {
  if (!isActive(g, id)) return;
  // Najpierw zdejmij z listy aktywnych – usuwanie zasp niżej nie wywoła drugiego końca.
  g.vars.hazardActive = g.vars.hazardActive.filter((h) => h !== id);
  if (id === 'awaria') g.vars.pakBrokenUntil = null;
  else if (id === 'zawal') g.vars.mineClosedUntil = null;
  else if (id === 'zaspa') {
    const left = g.vars.hazardZaspy;
    g.vars.hazardZaspy = [];
    for (const zid of left) g.removeObject(zid);
  } else {
    for (const [x, y] of g.vars.slizgawica) g.removeObject(slizgawicaId(x, y));
    g.vars.slizgawica = [];
  }
  g.emit('hazard_end', { hazard: id });
  if (announce) g.toast(END_TOAST[id], 'good');
}

/** Koniec dnia / nowa partia: wszystkie utrudnienia znikają, plan przepada. */
export function clearHazards(g: Game, announce: boolean): void {
  g.vars.hazardPlan = [];
  for (const h of [...g.vars.hazardActive]) if (isHazardId(h)) endHazard(g, h, announce);
  g.vars.hazardActive = [];
}

/** Pola, na których można coś położyć: bez obiektu, bez blokady, bez elfa. */
function freeTiles(g: Game, accept: (ch: string) => boolean): [number, number][] {
  const occupied = new Set(g.elves().map((p) => tileKey(p.x, p.y)));
  const out: [number, number][] = [];
  g.map.ground.forEach((row, y) => [...row].forEach((ch, x) => {
    if (accept(ch) && !occupied.has(tileKey(x, y)) && !g.isDynamicBlocked(x, y) && !g.objectAt(x, y)) out.push([x, y]);
  }));
  return out;
}

/**
 * Zaspa: balance.zaspaTiles losowych pól DROGI, każde jako osobny obiekt „zaspa” (stacja z AKCJĄ ×zaspaDigs).
 * Najpierw tylko pola, które nikogo nie odcinają od budynku (osiągalność z miejsc, gdzie elfy stoją teraz);
 * gdy takich brak – jedno pole mimo wszystko (zaspę i tak da się odkopać z drugiej strony).
 */
function placeZaspy(g: Game): [number, number][] {
  const [min, max] = g.balance.zaspaTiles;
  const want = min + g.rng.int(max - min + 1);
  const candidates = g.rng.shuffle(freeTiles(g, (ch) => ch === ROAD));
  const spawns = g.elves().map((p): [number, number] => [p.x, p.y]);
  const extra: MapObject[] = [];
  const problems = (): number => checkReachability({ ...g.map, objects: [...g.map.objects, ...extra], spawns }).length;
  const before = problems();
  const chosen: [number, number][] = [];
  for (const [x, y] of candidates) {
    if (chosen.length >= want) break;
    const obj = zaspaObject(g, x, y);
    extra.push(obj);
    if (problems() > before) { extra.pop(); continue; }
    chosen.push([x, y]);
  }
  const first = candidates[0];
  if (!chosen.length && first) chosen.push(first);
  const placed: [number, number][] = [];
  for (const [x, y] of chosen) {
    const obj = zaspaObject(g, x, y);
    if (!g.addObject(obj)) continue;
    g.vars.hazardZaspy.push(obj.id);
    placed.push([x, y]);
  }
  return placed;
}

const zaspaObject = (g: Game, x: number, y: number): MapObject =>
  ({ id: `zaspa_d${g.round}_${x}_${y}`, type: 'zaspa', x, y, w: 1, h: 1, blocking: true });

/** Ślizgawica: balance.slizgawicaTiles pól (najpierw droga, potem inne przechodnie pola) – przechodnie obiekty z kaflem lodu. */
function placeSlizgawica(g: Game): [number, number][] {
  const n = g.balance.slizgawicaTiles;
  const road = g.rng.shuffle(freeTiles(g, (ch) => ch === ROAD));
  const rest = road.length >= n ? [] : g.rng.shuffle(freeTiles(g, (ch) => ch !== ROAD && !BLOCKING_GROUND.has(ch)));
  const placed: [number, number][] = [];
  for (const [x, y] of [...road, ...rest]) {
    if (placed.length >= n) break;
    if (!g.addObject({ id: slizgawicaId(x, y), type: SLIZGAWICA_SPRITE, x, y, w: 1, h: 1, blocking: false })) continue;
    placed.push([x, y]);
  }
  g.vars.slizgawica = placed;
  return placed;
}
