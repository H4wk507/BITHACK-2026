// Pomocnicy testów: gra z udawanym zegarem na mapie testowej.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Game } from '../src/server/game/game.ts';
import { loadMapFile } from '../src/server/game/map.ts';
import type { MapData } from '../src/shared/map.ts';
import type { ColorId } from '../src/shared/constants.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MAP: MapData = loadMapFile(path.join(ROOT, 'content/map.json'));
const COLORS: ColorId[] = ['red', 'blue', 'green', 'yellow'];

export function setup(elves = 2, map: MapData = MAP) {
  const clock = { t: 1_000_000 };
  const errors: string[] = [];
  const g = new Game({ map, now: () => clock.t, seed: 7, onError: (e, w) => errors.push(`${w}: ${e instanceof Error ? e.message : String(e)}`) });
  const tokens: string[] = [];
  for (let i = 0; i < elves; i++) {
    const tok = `tokentest${i}`;
    tokens.push(tok);
    const r = g.setProfile(tok, `G${i}`, COLORS[i]!, 'elf');
    if ('error' in r) throw new Error(r.error.msg);
  }
  const advance = (ms: number): void => { clock.t += ms; g.tick(); };
  const p = (i: number) => { const pl = g.get(tokens[i]); if (!pl) throw new Error(`brak gracza ${i}`); return pl; };
  return { g, clock, tokens, advance, errors, p };
}

/** Ustaw gracza obok obiektu, twarzą do niego. */
export function standNextTo(g: Game, token: string, objId: string): void {
  const p = g.get(token);
  const o = g.objectById(objId);
  if (!p || !o) throw new Error('brak gracza albo obiektu');
  const tries: [number, number, 'up' | 'down' | 'left' | 'right'][] = [
    [o.x, o.y - 1, 'down'], [o.x, o.y + o.h, 'up'], [o.x - 1, o.y, 'right'], [o.x + o.w, o.y, 'left'],
  ];
  for (const [x, y, facing] of tries) if (g.isFree(x, y, token)) { p.x = x; p.y = y; p.facing = facing; return; }
  throw new Error(`nie da się stanąć przy ${objId}`);
}
