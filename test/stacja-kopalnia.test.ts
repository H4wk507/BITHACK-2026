// Stacja Kopalnia (S2, docs/PROJEKT.md §4–6): AKCJA → minigierka → węgiel w rękach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAP, ROOT, scenario, standNextTo } from './helpers.ts';
import { Game } from '../src/server/game/game.ts';
import { BALANCE, type Balance } from '../src/server/game/balance.ts';
import { BACKUP_MINIGAME, MINE_MINIGAMES } from '../src/server/game/ids.ts';
import type { GameEvents } from '../src/server/game/events.ts';
import fs from 'node:fs';
import path from 'node:path';
import { t } from '../src/shared/teksty.ts';

/** Rejestr telefonu czytany jako tekst (testy serwera nie mają typów DOM, więc bez importu klienta). */
const PHONE_REGISTRY = fs.readFileSync(path.join(ROOT, 'src/client/phone/minigames/index.ts'), 'utf8');

const MINE = 'kopalnia1';
const NET = { conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 };
const overlay = (g: Game) => g.hostState(NET).overlays.find((o) => o.id === MINE);

/** Postaw kopalnię na mapie testowej (mapa zapasowa jej nie ma) i elfa obok niej. */
function placeMine(g: Game, token: string): void {
  for (let y = 0; y < g.map.h; y++) {
    for (let x = 0; x < g.map.w; x++) {
      if (!g.isFree(x, y) || g.objectAt(x, y)) continue;
      if (!g.addObject({ id: MINE, type: 'kopalnia', x, y, w: 1, h: 1, blocking: true })) continue;
      try { standNextTo(g, token, MINE); return; } catch { g.removeObject(MINE); }
    }
  }
  throw new Error('nie da się postawić kopalni');
}

function mineScenario() {
  const s = scenario(2);
  const tok = s.tokens[0];
  assert.ok(tok);
  placeMine(s.g, tok);
  return s;
}

/** Gra po starcie z własnym balansem (np. więcej minigierek dostępnych na telefonie). */
function gameWith(balance: Balance) {
  const clock = { t: 1_000_000 };
  const g = new Game({ map: MAP, now: () => clock.t, seed: 7, balance });
  const tokens = ['tokentest0', 'tokentest1'];
  g.setProfile('tokentest0', 'G0', 'red', 'elf');
  g.setProfile('tokentest1', 'G1', 'blue', 'elf');
  const err = g.start();
  if (err) throw new Error(err);
  placeMine(g, 'tokentest0');
  const p = g.get('tokentest0');
  assert.ok(p);
  const finish = (): void => {
    const m = p.minigame;
    assert.ok(m);
    clock.t += Math.ceil(g.balance.minigameMinMs / g.speed) + 10;
    assert.equal(g.minigameDone('tokentest0', m.attempt), 'ok');
  };
  return { g, p, tokens, finish };
}

test('kopalnia: AKCJA z pustymi rękami uruchamia minigierkę dostępną na telefonie', () => {
  const s = mineScenario();
  assert.equal(s.g.actionLabel(s.p(0)), 'KOP');
  assert.equal(s.act(0), 'station');
  const m = s.p(0).minigame;
  assert.ok(m, 'minigierka wystartowała');
  assert.ok((BALANCE.mineMinigames as readonly string[]).includes(m.game), `gra ${m.game} jest na telefonie`);
  assert.ok(([...MINE_MINIGAMES, BACKUP_MINIGAME] as string[]).includes(m.game), 'gra jest minigierką kopalni');
  assert.ok(m.level >= 1);
  assert.equal(s.p(0).vars.lastMinigame, m.game);
});

test('kopalnia: ukończona minigierka daje węgiel do rąk i liczy wykopany węgiel', () => {
  const s = mineScenario();
  const ev: GameEvents['coal_mined'][] = [];
  s.g.bus.on('coal_mined', (e: GameEvents['coal_mined']) => ev.push(e));
  s.act(0);
  const game = s.p(0).minigame?.game;
  assert.equal(s.finishMinigame(0), 'ok');
  assert.equal(s.p(0).carry, 'coal');
  assert.equal(s.p(0).vars.coalMined, 1);
  assert.equal(s.p(0).stats['coalMined'], 1);
  assert.equal(ev.length, 1);
  assert.equal(ev[0]?.pid, s.p(0).id);
  assert.equal(ev[0]?.game, game);
  assert.equal(ev[0]?.total, 1);
});

test('kopalnia: pełne ręce blokują AKCJĘ', () => {
  const s = mineScenario();
  const reasons: string[] = [];
  s.g.bus.on('blocked', (e: GameEvents['blocked']) => reasons.push(e.reason));
  s.p(0).carry = 'gift';
  assert.equal(s.g.actionLabel(s.p(0)), 'RĘCE PEŁNE');
  s.act(0);
  assert.equal(s.p(0).minigame, null);
  assert.deepEqual(reasons, ['RĘCE PEŁNE']);
});

test('kopalnia: zawał zamyka kopalnię do czasu mineClosedUntil', () => {
  const s = mineScenario();
  const reasons: string[] = [];
  s.g.bus.on('blocked', (e: GameEvents['blocked']) => reasons.push(e.reason));
  s.g.vars.mineClosedUntil = s.g.now() + 5000;
  assert.equal(s.g.actionLabel(s.p(0)), t('stacje.kopalnia.przyciskZawal'));
  assert.equal(overlay(s.g)?.badge, t('stacje.kopalnia.plakietkaZawal'));
  s.act(0);
  assert.equal(s.p(0).minigame, null);
  assert.deepEqual(reasons, ['zawał']);
  s.clock.t += 5001;
  assert.equal(s.g.actionLabel(s.p(0)), 'KOP');
  assert.equal(overlay(s.g), undefined, 'po zawale bez plakietki');
  s.act(0);
  assert.ok(s.p(0).minigame, 'po zawale znowu kopiemy');
});

test('kopalnia: poziom minigierki rośnie z dniem, nowy kilof go obniża (minimum 1)', () => {
  const s = mineScenario();
  const levelOnDay = (day: number, kilof: boolean): number => {
    s.g.round = day;
    s.g.vars.upgrades = kilof ? { kilof: 1 } : {};
    s.p(0).minigame = null;
    s.p(0).carry = null;
    s.act(0);
    const lvl = s.p(0).minigame?.level;
    assert.ok(lvl !== undefined);
    return lvl;
  };
  // Łagodna krzywa (playtest): dni 1–2 = poziom 1, dni 3–4 = poziom 2.
  assert.equal(levelOnDay(1, false), 1);
  assert.equal(levelOnDay(2, false), 1);
  assert.equal(levelOnDay(3, false), 2);
  assert.equal(levelOnDay(4, false), 2);
  assert.equal(levelOnDay(9, false), 2, 'dzień poza tabelą = ostatni poziom');
  assert.equal(levelOnDay(1, true), 1, 'kilof nie schodzi poniżej 1');
  assert.equal(levelOnDay(2, true), 1);
  assert.equal(levelOnDay(3, true), 1, 'kilof obniża o stopień');
  assert.equal(levelOnDay(4, true), 1);
});

test('kopalnia: ta sama minigierka nie wypada dwa razy z rzędu (gdy jest wybór)', () => {
  const { p, finish, g } = gameWith({ ...BALANCE, mineMinigames: ['szyb', 'lampy', 'wagonik'] });
  let prev: string | null = null;
  for (let i = 0; i < 30; i++) {
    p.carry = null;
    assert.equal(g.action('tokentest0'), 'station');
    const game = p.minigame?.game;
    assert.ok(game);
    assert.notEqual(game, prev, `powtórka ${game} w próbie ${i}`);
    prev = game;
    finish();
  }
});

test('kopalnia: losuje szyb, lampy i wagonik – wszystkie są na telefonie, zapasowej skały nie', () => {
  for (const id of BALANCE.mineMinigames) assert.ok(PHONE_REGISTRY.includes(`from './${id}.ts'`), `minigierka ${id} jest w rejestrze telefonu`);
  assert.ok(!(BALANCE.mineMinigames as readonly string[]).includes(BACKUP_MINIGAME), 'skała to zapas, nie losujemy jej');
  const { p, finish, g } = gameWith(BALANCE);
  const seen = new Set<string>();
  for (let i = 0; i < 30; i++) {
    p.carry = null;
    assert.equal(g.action('tokentest0'), 'station');
    const game = p.minigame?.game;
    assert.ok(game);
    seen.add(game);
    finish();
  }
  assert.deepEqual([...seen].sort(), ['lampy', 'szyb', 'wagonik']);
});

test('kopalnia: jedyna dostępna minigierka może się powtarzać', () => {
  const { p, finish, g } = gameWith({ ...BALANCE, mineMinigames: ['szyb'] });
  for (let i = 0; i < 3; i++) {
    p.carry = null;
    g.action('tokentest0');
    assert.equal(p.minigame?.game, 'szyb');
    finish();
  }
});
