// Boty: uzupełniają brakujących graczy (playtest w 2-3 osoby) i grają całe partie w symulatorze.
// Każdy bot ma rolę: górnik, pakowacz, złodziej albo mieszana.
import { key, DIRS } from './util.js';

const NAMES = ['Bot-Wasia', 'Bot-Ola', 'Bot-Kola', 'Bot-Masza', 'Bot-Fiedia', 'Bot-Nina'];
export const ROLES = ['gornik', 'pakowacz', 'zlodziej', 'mieszany'];

export function addBot(g, role) {
  role = ROLES.includes(role) ? role : ROLES[g.playersList().filter((p) => p.isBot).length % ROLES.length];
  const color = g.world().colors.find((c) => !g.takenColors().includes(c.id));
  if (!color) return { error: 'brak wolnego koloru' };
  const token = `bot${Math.random().toString(36).slice(2, 12)}`;
  const nick = NAMES.find((n) => !g.playersList().some((p) => p.nick === n)) ?? `Bot-${g.players.size}`;
  const r = g.setProfile(token, nick, color.id, { isBot: true });
  if (r.error) return { error: r.error.msg };
  r.player.bot = { role, nextAt: 0, giftDest: null, stealRate: role === 'zlodziej' ? 0.6 : role === 'mieszany' ? 0.15 : 0 };
  return { player: r.player };
}

export function tickBot(g, p) {
  const b = p.bot;
  if (g.now() < b.nextAt) return;
  // Tempo zbliżone do człowieka z telefonem: ok. 3 kroki na sekundę, czasem chwila zawahania.
  b.nextAt = g.now() + (280 + Math.random() * 160 + (Math.random() < 0.05 ? 1500 : 0)) / g.speed;

  if (g.phase.id === 'inspekcja' && p.vote === null) {
    const clues = g.phase.data.clues ?? [];
    const suspect = clues.flatMap((c) => c.suspects).find((id) => id !== p.id);
    g.choose(p.token, suspect ?? 'none');
    return;
  }
  if (g.phase.id !== 'praca') return;

  const target = chooseTarget(g, p);
  if (!target) return;
  if (adjacentTo(p, target)) {
    faceTo(p, target);
    if (target.type === 'pakowalnia' && !g.packInZone() && Math.random() > 0.25) return; // czeka na zielone pole (ok. 1/4 pudłuje)
    g.action(p.token);
    return;
  }
  const dir = nextStep(g, p, target);
  if (dir) g.move(p.token, dir);
}

function chooseTarget(g, p) {
  const b = p.bot;
  const obj = (type, slot) => g.map.objects.find((o) => o.type === type && (slot === undefined || o.slot === slot));
  if (p.carry === 'coal') return obj('kotlownia');
  if (p.carry === 'gift') {
    if (b.giftDest === null) b.giftDest = Math.random() < b.stealRate ? 'dacza' : 'magazyn';
    return b.giftDest === 'dacza' ? obj('dacza', p.slot) : obj('magazyn');
  }
  b.giftDest = null;
  const cold = g.eco.heat < 30;
  switch (b.role) {
    case 'gornik': return obj('kopalnia');
    case 'pakowacz':
    case 'zlodziej': return g.eco.heat <= 0 ? obj('kopalnia') : obj('pakowalnia');
    default: return cold ? obj('kopalnia') : obj('pakowalnia');
  }
}

function footprint(o) {
  const t = [];
  for (let dx = 0; dx < o.w; dx++) for (let dy = 0; dy < o.h; dy++) t.push([o.x + dx, o.y + dy]);
  return t;
}
function adjacentTo(p, o) {
  return footprint(o).some(([x, y]) => Math.abs(x - p.x) + Math.abs(y - p.y) === 1);
}
function faceTo(p, o) {
  for (const [d, [dx, dy]] of Object.entries(DIRS)) {
    if (footprint(o).some(([x, y]) => x === p.x + dx && y === p.y + dy)) { p.facing = d; return; }
  }
}

/** BFS do najbliższego wolnego pola obok celu. Inni gracze to przeszkody tylko na pierwszym kroku. */
function nextStep(g, p, o) {
  const goals = new Set();
  for (const [x, y] of footprint(o)) for (const [dx, dy] of Object.values(DIRS)) goals.add(key(x + dx, y + dy));
  const start = key(p.x, p.y);
  const prev = new Map([[start, null]]);
  const queue = [[p.x, p.y]];
  while (queue.length) {
    const [x, y] = queue.shift();
    const k = key(x, y);
    if (goals.has(k) && k !== start) {
      let cur = k;
      while (prev.get(cur) && prev.get(cur).from !== start) cur = prev.get(cur).from;
      return prev.get(cur)?.dir ?? null;
    }
    for (const [dir, [dx, dy]] of Object.entries(DIRS)) {
      const nx = x + dx, ny = y + dy, nk = key(nx, ny);
      if (prev.has(nk)) continue;
      const first = k === start;
      if (first ? !g.isFree(nx, ny, p.token) : (nx < 0 || ny < 0 || nx >= g.map.w || ny >= g.map.h || g.blocked.has(nk))) continue;
      prev.set(nk, { from: k, dir });
      queue.push([nx, ny]);
    }
  }
  return null;
}
