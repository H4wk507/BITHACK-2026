// Boty: uzupełniają brakujących graczy (playtest w 2–3 osoby, smoke test, symulator).
// Bot gra w NORMĘ (playNorma): węgiel → kotłownia, prezent → stos (czasem własna dacza), puste ręce → kopalnia
// (gdy ciepło niskie) albo kupka przy pakowalni; zasypaną drogę odkopuje. „Gra” w minigierkę (odczekuje),
// na ekranach 'choice' (głosowanie) wybiera losową opcję. Gdy żadna stacja z planu nie działa – błąka się (wander).
import { COLOR_IDS, DIRS, type Dir } from '../../shared/constants.ts';
import type { MapObject } from '../../shared/map.ts';
import { t, tl } from '../../shared/teksty.ts';
import type { Game } from './game.ts';
import { isStationType } from './ids.ts';
import type { Player } from './types.ts';
import { tileKey } from './util.ts';

const NAMES = tl('gra.boty.imiona');

interface BotMemory {
  nextAt: number;
  /** Cel błąkania się (dawne zachowanie). */
  target: string | null;
  minigameUntil: number;
  /** Dokąd niesie obecny prezent (losowane raz na prezent). */
  giftTo: 'stos' | 'dacza' | null;
  /** Do kiedy bot się błąka zamiast grać w NORMĘ (gdy nie miał dokąd iść). */
  wanderUntil: number;
  /** Stacje chwilowo omijane: id → do kiedy. */
  avoid: Map<string, number>;
}
const memory = new WeakMap<Player, BotMemory>();

export function addBot(g: Game): { player: Player } | { error: string } {
  const color = COLOR_IDS.find((c) => !g.takenColors().includes(c));
  if (!color) return { error: 'brak wolnego koloru' };
  const nick = NAMES.find((n) => !g.playersList().some((p) => p.nick === n)) ?? t('gra.boty.imieZapasowe', { n: g.players.size });
  const r = g.setProfile(`bot${Math.random().toString(36).slice(2, 12)}`, nick, color, 'elf', true);
  return 'error' in r ? { error: r.error.msg } : { player: r.player };
}

export function tickBot(g: Game, p: Player): void {
  let m = memory.get(p);
  if (!m) { m = { nextAt: 0, target: null, minigameUntil: 0, giftTo: null, wanderUntil: 0, avoid: new Map() }; memory.set(p, m); }
  const t = g.now();
  if (t < m.nextAt) return;
  m.nextAt = t + (g.balance.botStepMs * (0.8 + Math.random() * 0.5)) / g.speed;

  // Ekran wyboru (głosowanie, ankieta): losowa opcja, raz.
  const screen = g.phoneScreen(p).body;
  if (screen.kind === 'choice') {
    if (screen.selected === null && screen.options.length) g.choose(p.token, screen.options[Math.floor(Math.random() * screen.options.length)]!.id);
    return;
  }
  if (p.role !== 'elf' || !g.currentPhase().allowMove) return;

  // Minigierka: bot „gra” przez losowy czas, potem zgłasza ukończenie.
  if (p.minigame) {
    if (!m.minigameUntil) {
      const [a, b] = g.balance.botMinigameMs;
      m.minigameUntil = t + (a + Math.random() * (b - a)) / g.speed;
    }
    if (t >= m.minigameUntil) { m.minigameUntil = 0; g.minigameDone(p.token, p.minigame.attempt); }
    return;
  }
  m.minigameUntil = 0;

  if (p.carry !== 'gift') m.giftTo = null;
  if (t >= m.wanderUntil && playNorma(g, p, m)) return;
  if (t >= m.wanderUntil) m.wanderUntil = t + g.balance.botWanderMs / g.speed;
  wander(g, p, m);
}

// ================================================================ strategia NORMY
// Tylko stan publiczny (g.vars, obiekty mapy, p.carry, podpis AKCJI) – bez importu stacji, więc działa niezależnie od tego,
// które stacje są już gotowe. Stacja bez podpisu AKCJI (zaślepka, brak prezentów) albo bez skutku AKCJI (zawał)
// jest omijana przez botAvoidMs; gdy nie ma dokąd iść, bot błąka się jak dawniej (wander).

type Goal = 'kotlownia' | 'stos' | 'dacza' | 'pakowalnia' | 'kopalnia';

/** Cele w kolejności preferencji: węgiel → kotłownia, prezent → stos (czasem dacza), puste ręce → kopalnia albo kupka. */
function goalsFor(g: Game, p: Player, m: BotMemory): Goal[] {
  if (p.carry === 'coal') return ['kotlownia'];
  if (p.carry === 'gift') {
    m.giftTo ??= Math.random() < g.balance.botStashChance ? 'dacza' : 'stos';
    return m.giftTo === 'dacza' ? ['dacza', 'stos'] : ['stos', 'dacza'];
  }
  if (p.carry) return [];
  const heatLow = g.vars.heat < g.balance.heatMax * g.balance.botHeatLowFrac;
  if (!heatLow && g.vars.pile > 0) return ['pakowalnia', 'kopalnia'];
  return ['kopalnia'];
}

const dist = (p: Player, o: MapObject): number => Math.abs(o.x - p.x) + Math.abs(o.y - p.y);

/** Obiekty danego typu, które bot może teraz wybrać (dacza tylko własna), od najbliższego. */
function candidates(g: Game, p: Player, m: BotMemory, type: string): MapObject[] {
  const t = g.now();
  return g.objectsOfType(type)
    .filter((o) => (type !== 'dacza' || o.slot === p.slot) && (m.avoid.get(o.id) ?? 0) <= t)
    .sort((a, b) => dist(p, a) - dist(p, b));
}

function avoid(g: Game, m: BotMemory, o: MapObject): void {
  m.avoid.set(o.id, g.now() + g.balance.botAvoidMs / g.speed);
}

/** AKCJA przy obiekcie obok. false = stacja nic nie przyjmuje (bot ją omija). */
function useStation(g: Game, p: Player, m: BotMemory, o: MapObject): boolean {
  faceTo(p, o);
  if (g.actionLabel(p) === null) { avoid(g, m, o); return false; }
  const carry = p.carry;
  g.action(p.token);
  if (o.type === 'zaspa') return true; // kopanie zaspy nie zmienia rąk – licznik jest na zaspie
  if (p.carry === carry && !p.minigame) { avoid(g, m, o); return false; }
  return true;
}

/** Krok w stronę zaspy, gdy droga do celu jest zasypana (albo kopanie, jeśli zaspa jest obok). */
function digTowards(g: Game, p: Player, m: BotMemory): boolean {
  for (const z of candidates(g, p, m, 'zaspa')) {
    if (g.isAdjacent(p, z)) { if (useStation(g, p, m, z)) return true; continue; }
    const dir = nextStep(g, p, z);
    if (dir) { g.move(p.token, dir); return true; }
  }
  return false;
}

/** Jeden krok strategii NORMY. false = nic sensownego do zrobienia (bot się błąka). */
function playNorma(g: Game, p: Player, m: BotMemory): boolean {
  for (const goal of goalsFor(g, p, m)) {
    for (const o of candidates(g, p, m, goal)) {
      if (g.isAdjacent(p, o)) { if (useStation(g, p, m, o)) return true; continue; }
      const dir = nextStep(g, p, o);
      if (dir) { g.move(p.token, dir); return true; }
      if (digTowards(g, p, m)) return true;
      avoid(g, m, o);
    }
  }
  return false;
}

/** Dawne zachowanie: losowa stacja, AKCJA, czasem zmiana celu. Stacje, które nic nie zrobiły, są chwilowo omijane. */
function wander(g: Game, p: Player, m: BotMemory): void {
  const t = g.now();
  const all = g.map.objects.filter((o) => isStationType(o.type));
  const fresh = all.filter((o) => (m.avoid.get(o.id) ?? 0) <= t);
  const stations = fresh.length ? fresh : all;
  if (!stations.length) return;
  let target = m.target ? g.objectById(m.target) : null;
  if (!target || Math.random() < 0.02) { target = stations[Math.floor(Math.random() * stations.length)]!; m.target = target.id; }

  if (g.isAdjacent(p, target)) {
    if (!useStation(g, p, m, target) || Math.random() < 0.3) m.target = null; // czasem zmienia cel
    return;
  }
  const dir = nextStep(g, p, target);
  if (dir) g.move(p.token, dir);
  else m.target = null;
}

function faceTo(p: Player, o: MapObject): void {
  for (const d of Object.keys(DIRS) as Dir[]) {
    const [dx, dy] = DIRS[d];
    const x = p.x + dx, y = p.y + dy;
    if (x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h) { p.facing = d; return; }
  }
}

/** Najkrótsza droga (BFS) do wolnego pola obok obiektu. Inni gracze są przeszkodą tylko na pierwszym kroku. Do użycia w strategiach botów. */
export function nextStep(g: Game, p: Player, o: MapObject): Dir | null {
  const goals = new Set<string>();
  for (let dx = 0; dx < o.w; dx++) for (let dy = 0; dy < o.h; dy++) {
    for (const [ax, ay] of Object.values(DIRS)) goals.add(tileKey(o.x + dx + ax, o.y + dy + ay));
  }
  const start = tileKey(p.x, p.y);
  const prev = new Map<string, { from: string; dir: Dir } | null>([[start, null]]);
  const queue: [number, number][] = [[p.x, p.y]];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    const k = tileKey(x, y);
    // Cel = wolne pole obok obiektu (pole zajęte przez innego elfa nie jest celem – inaczej bot krąży za jego plecami).
    if (goals.has(k) && k !== start && g.isFree(x, y, p.token)) {
      let cur = k;
      for (;;) {
        const step = prev.get(cur);
        if (!step) return null;
        if (step.from === start) return step.dir;
        cur = step.from;
      }
    }
    for (const d of Object.keys(DIRS) as Dir[]) {
      const [dx, dy] = DIRS[d];
      const nx = x + dx, ny = y + dy, nk = tileKey(nx, ny);
      if (prev.has(nk)) continue;
      const free = g.isFree(nx, ny, p.token);
      if (!free && (k === start || !isPlayerOnly(g, nx, ny, p))) continue;
      prev.set(nk, { from: k, dir: d });
      queue.push([nx, ny]);
    }
  }
  return null;
}

// Pole zajęte tylko przez innego gracza (dalej na trasie traktujemy je jako przejezdne – zdąży zejść).
function isPlayerOnly(g: Game, x: number, y: number, self: Player): boolean {
  if (!Number.isInteger(x) || x < 0 || y < 0 || x >= g.map.w || y >= g.map.h) return false;
  if (g.isDynamicBlocked(x, y)) return false;
  const obj = g.objectAt(x, y);
  if (obj?.blocking) return false;
  const ground = g.map.ground[y]?.[x];
  if (ground === '~' || ground === '#') return false;
  return g.elves().some((o) => o.id !== self.id && o.x === x && o.y === y);
}
