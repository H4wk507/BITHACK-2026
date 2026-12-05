// Boty: uzupełniają brakujących graczy (playtest w 2–3 osoby, smoke test, symulator).
// Domyślny bot: idzie do losowej stacji, wciska AKCJA, „gra” w minigierkę (odczekuje), wybiera losową opcję na ekranach 'choice'.
// Mądrzejsze zachowanie dla konkretnej gry: dopisz strategię w BOT_BRAINS i ustaw p.botBrain.
import { COLOR_IDS, DIRS, type Dir } from '../../shared/constants.ts';
import { BLOCKING_GROUND, type MapObject } from '../../shared/map.ts';
import type { Game } from './game.ts';
import { isStationType } from './ids.ts';
import type { Player } from './types.ts';
import { tileKey } from './util.ts';

const NAMES = ['Bot-Wasia', 'Bot-Ola', 'Bot-Kola', 'Bot-Masza', 'Bot-Fiedia', 'Bot-Nina'];

interface BotMemory { nextAt: number; target: string | null; minigameUntil: number; }
const memory = new WeakMap<Player, BotMemory>();

export function addBot(g: Game): { player: Player } | { error: string } {
  const color = COLOR_IDS.find((c) => !g.takenColors().includes(c));
  if (!color) return { error: 'brak wolnego koloru' };
  const nick = NAMES.find((n) => !g.playersList().some((p) => p.nick === n)) ?? `Bot-${g.players.size}`;
  const r = g.setProfile(`bot${Math.random().toString(36).slice(2, 12)}`, nick, color, 'elf', true);
  return 'error' in r ? { error: r.error.msg } : { player: r.player };
}

export function tickBot(g: Game, p: Player): void {
  let m = memory.get(p);
  if (!m) { m = { nextAt: 0, target: null, minigameUntil: 0 }; memory.set(p, m); }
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

  const stations = g.map.objects.filter((o) => isStationType(o.type));
  if (!stations.length) return;
  let target = m.target ? g.objectById(m.target) : null;
  if (!target || Math.random() < 0.02) { target = stations[Math.floor(Math.random() * stations.length)]!; m.target = target.id; }

  if (g.isAdjacent(p, target)) {
    faceTo(p, target);
    g.action(p.token);
    if (Math.random() < 0.3) m.target = null; // czasem zmienia cel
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

/** Najkrótsza droga (BFS) do pola obok obiektu. Inni gracze są przeszkodą tylko na pierwszym kroku. Do użycia w strategiach botów. */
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
    if (goals.has(k) && k !== start) {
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
  if (ground !== undefined && BLOCKING_GROUND.has(ground)) return false;
  return g.elves().some((o) => o.id !== self.id && o.x === x && o.y === y);
}
