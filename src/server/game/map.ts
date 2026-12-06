// Mapa: wczytanie z walidacją (schemat zod + osiągalność) i generator losowych map (szablony układu w mapgen.ts).
import fs from 'node:fs';
import { MapDataSchema, BLOCKING_GROUND, type MapData } from '../../shared/map.ts';
import { DIRS } from '../../shared/constants.ts';
import { isStationType } from './ids.ts';
import { createRng, tileKey, type Rng } from './util.ts';
import { mapTemplate, tryGenerateMap, type MapTemplate } from './mapgen.ts';

/** Ile prób generatora, zanim oddamy mapę zapasową. */
export const MAX_GEN_ATTEMPTS = 50;

export function loadMapFile(file: string): MapData {
  const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
  const r = MapDataSchema.safeParse(raw);
  if (!r.success) throw new Error(`zła mapa ${file}: ${r.error.issues.map((i) => i.message).join('; ')}`);
  const problems = checkReachability(r.data);
  if (problems.length) throw new Error(`mapa ${file} ma nieosiągalne miejsca: ${problems.join('; ')}`);
  return r.data;
}

/** Sprawdza, czy z każdego punktu startu da się dojść obok każdej stacji. Zwraca listę problemów (pusta = OK). */
export function checkReachability(map: MapData): string[] {
  const blocked = new Set<string>();
  map.ground.forEach((row, y) => [...row].forEach((ch, x) => { if (BLOCKING_GROUND.has(ch)) blocked.add(tileKey(x, y)); }));
  for (const o of map.objects) if (o.blocking) for (let dx = 0; dx < o.w; dx++) for (let dy = 0; dy < o.h; dy++) blocked.add(tileKey(o.x + dx, o.y + dy));
  const problems: string[] = [];
  for (const [sx, sy] of map.spawns) {
    if (blocked.has(tileKey(sx, sy))) { problems.push(`start (${sx},${sy}) na zablokowanym polu`); continue; }
    const seen = new Set([tileKey(sx, sy)]);
    const q: [number, number][] = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.shift()!;
      for (const [dx, dy] of Object.values(DIRS)) {
        const nx = x + dx, ny = y + dy, k = tileKey(nx, ny);
        if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h || seen.has(k) || blocked.has(k)) continue;
        seen.add(k);
        q.push([nx, ny]);
      }
    }
    for (const o of map.objects) {
      if (!isStationType(o.type) && o.type !== 'dacza') continue;
      let ok = false;
      for (let dx = 0; dx < o.w && !ok; dx++) for (let dy = 0; dy < o.h && !ok; dy++) {
        for (const [ax, ay] of Object.values(DIRS)) if (seen.has(tileKey(o.x + dx + ax, o.y + dy + ay))) ok = true;
      }
      if (!ok) problems.push(`z (${sx},${sy}) nie da się dojść do ${o.id}`);
    }
  }
  return problems;
}

/**
 * Losowa mapa partii (generator w mapgen.ts). Ten sam seed = ta sama mapa. Każdy kandydat musi przejść schemat zod
 * i checkReachability – także po odwilży (cały lód jeziora jako przerębel). Po MAX_GEN_ATTEMPTS nieudanych próbach
 * zwraca mapę zapasową. Szablon układu (mapTemplate) zależy tylko od seeda – ponowienia go nie zmieniają.
 * `attempt` podmieniają tylko testy.
 */
export function generateMap(seed: number, fallback: MapData, attempt: (rng: Rng, template: MapTemplate) => unknown = tryGenerateMap): MapData {
  const rng = createRng(seed);
  const template = mapTemplate(seed);
  for (let i = 0; i < MAX_GEN_ATTEMPTS; i++) {
    const r = MapDataSchema.safeParse(attempt(rng, template));
    if (!r.success) continue;
    const thawed = { ...r.data, ground: r.data.ground.map((row) => row.replaceAll('_', '~')) };
    if (checkReachability(r.data).length === 0 && checkReachability(thawed).length === 0) return r.data;
  }
  return fallback;
}
