// Testy kontraktowe: każda stacja, faza i minigierka z rejestrów przechodzi te same sprawdzenia, automatycznie.
// Nowa stacja / faza dostaje je za darmo, zanim ktoś napisze jej własny test. Nie zastępują testu zachowania
// (test/<obszar>.test.ts), tylko łapią crashe i dane, których ekran / telefon nie umie narysować.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { HostStateSchema } from '../src/shared/protocol.ts';
import { PhoneScreenSchema } from '../src/shared/screens.ts';
import type { MapData } from '../src/shared/map.ts';
import { ITEM_IDS, PHASE_IDS, STATION_TYPES, type PhaseId, type StationType } from '../src/server/game/ids.ts';
import { PHASES } from '../src/server/game/phases/index.ts';
import { STATIONS } from '../src/server/game/stations/index.ts';
import type { Game } from '../src/server/game/game.ts';
import { simulate } from '../tools/sim.ts';
import { MAP, ROOT, scenario, setup, standNextTo } from './helpers.ts';

const STATS = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };

/** Ekran TV i telefony każdego gracza muszą spełniać schematy protokołu (inaczej klient je odrzuci). */
function assertViews(g: Game, where: string): void {
  const hs = HostStateSchema.safeParse(g.hostState(STATS));
  assert.ok(hs.success, `${where}: stan TV niezgodny ze schematem: ${hs.success ? '' : hs.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  for (const p of g.playersList()) {
    const ps = PhoneScreenSchema.safeParse(g.phoneScreen(p));
    assert.ok(ps.success, `${where}: ekran telefonu ${p.nick} (${p.role}) niezgodny ze schematem: ${ps.success ? '' : ps.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }
}

/** Mapa z co najmniej jednym obiektem danej stacji (gdy mapa z repo go nie ma, dokładamy go na wolnym polu). */
function mapWith(type: StationType): MapData {
  if (MAP.objects.some((o) => o.type === type)) return MAP;
  const { g } = setup(0);
  const spawns = new Set(MAP.spawns.map(([x, y]) => `${x},${y}`));
  for (let y = 1; y < MAP.h - 1; y++) for (let x = 1; x < MAP.w - 1; x++) {
    if (spawns.has(`${x},${y}`) || !g.isFree(x, y) || g.objectAt(x, y)) continue;
    if (![[0, 1], [1, 0], [0, -1], [-1, 0]].every(([dx, dy]) => g.isFree(x + dx!, y + dy!) && !spawns.has(`${x + dx!},${y + dy!}`))) continue;
    return { ...MAP, objects: [...MAP.objects, { id: `kontrakt_${type}`, type, x, y, w: 1, h: 1, slot: 0, blocking: true }] };
  }
  throw new Error(`brak miejsca na mapie dla stacji ${type}`);
}

/** Id minigierek zarejestrowanych na telefonie (czytane z plików: testy serwera nie ładują DOM-u). */
function phoneMinigameIds(): Set<string> {
  const dir = path.join(ROOT, 'src/client/phone/minigames');
  const ids = new Set<string>();
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.ts') || f.startsWith('_') || f === 'index.ts' || f === 'types.ts') continue;
    const m = /\bid:\s*'([^']+)'/.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (m?.[1]) ids.add(m[1]);
  }
  return ids;
}

const actionPhases = PHASE_IDS.filter((id) => PHASES[id].allowAction);

for (const id of PHASE_IDS) {
  test(`kontrakt fazy „${id}”: enter/tick/exit bez błędów, poprawne widoki i przejście`, () => {
    const s = scenario(3);
    s.g.setProfile('tokentestLud', 'Widz', 'red', 'lud');
    s.phase(id);
    assert.equal(s.g.phase.id, id);
    const ph = PHASES[id];
    const dur = ph.durationMs(s.g);
    assert.ok(dur === null || (Number.isFinite(dur) && dur > 0), `durationMs: ${dur}`);
    assert.ok((PHASE_IDS as readonly PhaseId[]).includes(ph.next(s.g)), `next() zwraca nieznaną fazę: ${ph.next(s.g)}`);
    assertViews(s.g, `faza ${id} po enter`);
    // Ekrany wyboru: każda opcja musi być przyjęta albo grzecznie odrzucona, bez wyjątku.
    for (const p of s.g.playersList()) {
      const body = s.g.phoneScreen(p).body;
      if (body.kind === 'choice') for (const o of body.options) assert.ok(['ok', 'invalid', 'locked'].includes(s.g.choose(p.token, o.id)));
    }
    s.run(Math.min(dur ?? 3000, 3000));
    assertViews(s.g, `faza ${id} po 3 s`);
    s.g.go(ph.next(s.g));
    assert.deepEqual(s.errors, [], 'błędy silnika (onError)');
  });
}

for (const type of STATION_TYPES) {
  test(`kontrakt stacji „${type}”: AKCJA z pustymi rękami i z każdą rzeczą, w każdej fazie z akcją`, () => {
    assert.ok(STATIONS[type], `brak stacji ${type} w stations/index.ts`);
    assert.ok(actionPhases.length, 'żadna faza nie pozwala na AKCJĘ');
    const known = phoneMinigameIds();
    for (const phase of actionPhases) {
      for (const carry of [null, ...ITEM_IDS]) {
        const s = scenario(2, mapWith(type));
        const started: string[] = [];
        s.g.bus.on('minigame_start', (e) => { started.push(e.game); });
        s.phase(phase);
        for (const obj of s.g.objectsOfType(type)) {
          const where = `${type} (${obj.id}), faza ${phase}, w rękach ${carry ?? 'nic'}`;
          standNextTo(s.g, s.tokens[0]!, obj.id);
          s.p(0).carry = carry;
          const label = s.g.actionLabel(s.p(0));
          assert.ok(label === null || (typeof label === 'string' && label.length > 0 && label.length <= 24), `${where}: podpis AKCJI „${label}” (pusty albo za długi na przycisk)`);
          s.clock.t += 1000;
          assert.ok(['station', 'none', 'locked', 'busy'].includes(s.act(0)), where);
          if (s.p(0).minigame) {
            const r = s.finishMinigame(0);
            assert.ok(r === 'ok' || r === 'rejected', `${where}: minigameDone → ${r}`);
          }
          s.run(1000);
          assertViews(s.g, where);
          assert.deepEqual(s.errors, [], `${where}: błędy silnika`);
        }
        for (const game of started) assert.ok(known.has(game), `stacja ${type} uruchamia minigierkę „${game}”, której nie ma w src/client/phone/minigames (zarejestrowane: ${[...known].join(', ')})`);
      }
    }
  });
}

test('kontrakt minigierek: każda uruchamiana w partii botów istnieje na telefonie', () => {
  const known = phoneMinigameIds();
  const seen = new Set<string>();
  for (const seed of [1, 2, 3]) {
    simulate(seed, 4, (g) => { for (const p of g.elves()) if (p.minigame) seen.add(p.minigame.game); });
  }
  for (const game of seen) assert.ok(known.has(game), `serwer uruchamia minigierkę „${game}”, której nie ma na telefonie`);
});
