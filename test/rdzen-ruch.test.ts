// Ruch ciągły (docs/decisions/tech/2026-12-06-swobodny-ruch.md): joystick `stick`, kolizja koła z polami, ślizg po ścianie,
// brzeg mapy, prędkość z balansu i pogody, zgodność kroku `move` (boty) z pozycją ciągłą.
import test from 'node:test';
import assert from 'node:assert/strict';
import { moveCircle } from '../src/server/game/util.ts';
import { scenario } from './helpers.ts';
import { parseClientMessage, PLAYER_MESSAGE_TYPES } from '../src/shared/protocol.ts';

type S = ReturnType<typeof scenario>;

/** Postaw elfa i na środku pola (x, y) przez teleport (jak admin). */
function put(s: S, i: number, x: number, y: number): void {
  assert.ok(s.g.teleport(s.p(i).id, x, y), `pole (${x},${y}) wolne`);
}

/** Trzymaj joystick (x, y) przez ms – wiadomość co 100 ms, takt 50 ms (jak telefon i serwer). */
function hold(s: S, i: number, x: number, y: number, ms: number): void {
  for (let t = 0; t < ms; t += 50) {
    if (t % 100 === 0) s.g.stick(s.tokens[i]!, x, y);
    s.advance(50);
  }
}

const near = (a: number, b: number, eps = 1e-6): boolean => Math.abs(a - b) <= eps;

test('ruch: pełne wychylenie = 1 pole na moveStepMs, pozycja ciągła, pole = floor pozycji', () => {
  const s = scenario(2);
  put(s, 0, 1, 3); // wiersz 3 mapy zapasowej jest pusty od x = 0 do 13
  const moved: number[] = [];
  s.g.bus.on('moved', (e) => { if (e.pid === s.p(0).id) moved.push(e.x); });
  hold(s, 0, 1, 0, 100);
  const mid = s.g.hostState({ conns: 0, msgsIn: 0, msgsOut: 0, badMsgs: 0, tooFast: 0, tickMsMax: 0, uptimeS: 0 }).players.find((v) => v.id === s.p(0).id);
  assert.ok(mid?.fx !== undefined && !Number.isInteger(mid.fx), `TV dostaje ułamkową pozycję w trakcie ruchu (fx=${mid?.fx})`);
  hold(s, 0, 1, 0, 500);
  // 600 ms / 150 ms = 4 pola: ze środka pola 1 na środek pola 5.
  assert.ok(near(s.p(0).px, 1.5 + 600 / s.g.balance.moveStepMs), `px=${s.p(0).px}`);
  assert.equal(s.p(0).x, 5);
  assert.equal(s.p(0).y, 3);
  assert.equal(s.p(0).facing, 'right');
  assert.deepEqual(moved, [2, 3, 4, 5], 'zdarzenie moved przy wejściu na każde nowe pole');
});

test('ruch: zamieć (moveCooldownMult) spowalnia, pół wychylenia = pół prędkości', () => {
  const s = scenario(2);
  put(s, 0, 1, 3);
  s.g.modifiers.moveCooldownMult = 1.4;
  hold(s, 0, 1, 0, 600);
  assert.ok(near(s.p(0).px, 1.5 + 600 / (s.g.balance.moveStepMs * 1.4)), `zamieć: px=${s.p(0).px}`);
  s.g.modifiers.moveCooldownMult = 1;
  put(s, 0, 1, 3);
  hold(s, 0, 0.5, 0, 600);
  assert.ok(near(s.p(0).px, 1.5 + 300 / s.g.balance.moveStepMs), `pół wychylenia: px=${s.p(0).px}`);
});

test('ruch: nie da się wejść w budynek – elf staje na promień od ściany', () => {
  const s = scenario(2);
  put(s, 0, 2, 9); // kopalnia: x 0–1, y 9–10
  hold(s, 0, -1, 0, 1000);
  assert.ok(near(s.p(0).px, 2 + s.g.balance.elfRadius), `px=${s.p(0).px}`);
  assert.equal(s.p(0).x, 2, 'pole obok kopalni');
  assert.ok(s.g.isAdjacent(s.p(0), s.g.objectById('kopalnia')!), 'stacja obok: AKCJA działa jak dawniej');
  assert.ok(s.p(0).lastBumpAt > 0, 'TV pokazuje uderzenie');
});

test('ruch: skos w ścianę = ślizg wzdłuż niej, a za rogiem elf idzie dalej', () => {
  const s = scenario(2);
  put(s, 0, 2, 9);
  const k = Math.SQRT1_2;
  hold(s, 0, -k, k, 200);
  assert.ok(near(s.p(0).px, 2 + s.g.balance.elfRadius), `trzyma się ściany: px=${s.p(0).px}`);
  assert.ok(s.p(0).py > 10.2, `zjechał wzdłuż ściany: py=${s.p(0).py}`);
  hold(s, 0, -k, k, 600);
  assert.ok(s.p(0).py > 11 && s.p(0).px < 2, `obszedł róg kopalni: (${s.p(0).px}, ${s.p(0).py})`);
});

test('ruch: brzeg mapy i brak przenikania przy SPEED=10', () => {
  const s = scenario(2);
  put(s, 0, 0, 3);
  hold(s, 0, -1, -1, 1000);
  const r = s.g.balance.elfRadius;
  assert.ok(near(s.p(0).px, r) && s.p(0).py >= r - 1e-9, `w rogu mapy: (${s.p(0).px}, ${s.p(0).py})`);
  s.g.setSpeed(10);
  put(s, 0, 2, 9);
  for (let n = 0; n < 20; n++) {
    hold(s, 0, -1, 0, 100);
    assert.ok(s.p(0).px >= 2 + r - 1e-9, `nie przeskoczył do kopalni: px=${s.p(0).px}`);
  }
});

test('ruch: puszczony joystick (albo brak wiadomości) = stop; pauza i faza bez ruchu blokują', () => {
  const s = scenario(2);
  put(s, 0, 1, 3);
  hold(s, 0, 1, 0, 100);
  s.g.stick(s.tokens[0]!, 0, 0);
  const x0 = s.p(0).px;
  s.run(500);
  assert.equal(s.p(0).px, x0, '(0, 0) zatrzymuje');
  s.g.stick(s.tokens[0]!, 1, 0);
  s.run(2000); // brak odświeżeń: zgubione puszczenie / rozłączenie
  assert.ok(s.p(0).px - x0 <= (s.g.balance.stickTimeoutMs + 50) / s.g.balance.moveStepMs + 1e-9, `stop po stickTimeoutMs: ${s.p(0).px - x0}`);
  const x1 = s.p(0).px;
  s.g.setPaused(true);
  assert.equal(s.g.stick(s.tokens[0]!, 1, 0), 'locked');
  s.g.setPaused(false);
  s.run(300);
  assert.equal(s.p(0).px, x1, 'joystick z pauzy nie rusza elfa');
  s.phase('werdykt');
  assert.equal(s.g.stick(s.tokens[0]!, 1, 0), 'locked');
  assert.equal(s.g.stick('nieznany', 1, 0), 'not_joined');
});

test('ruch: wychylenie joysticka przerywa minigierkę, elfy się nie blokują', () => {
  const s = scenario(2);
  s.at(0, 'kopalnia');
  assert.equal(s.act(0), 'station');
  assert.ok(s.p(0).minigame);
  s.g.stick(s.tokens[0]!, 0, -1);
  assert.equal(s.p(0).minigame, null);
  put(s, 0, 1, 3);
  put(s, 1, 3, 3);
  hold(s, 0, 1, 0, 600);
  assert.ok(s.p(0).px > 4, `przeszedł przez elfa: px=${s.p(0).px}`);
});

test('ruch: krok move (boty) zmienia pole od razu, a pozycja ciągła dojeżdża do środka', () => {
  const s = scenario(2);
  put(s, 0, 1, 3);
  s.clock.t += 1000;
  s.advance(50);
  assert.equal(s.g.move(s.tokens[0]!, 'right'), 'moved');
  assert.equal(s.p(0).x, 2);
  s.advance(50);
  assert.ok(s.p(0).px > 1.5 && s.p(0).px < 2.5, `w drodze: px=${s.p(0).px}`);
  s.run(500);
  assert.ok(near(s.p(0).px, 2.5) && near(s.p(0).py, 3.5), 'na środku nowego pola');
});

test('moveCircle: koło nie wchodzi w pole, ślizga się po ścianie, przy dużym kroku nie przenika', () => {
  const wall = (tx: number, _ty: number): boolean => tx === 5;
  const [x, y] = moveCircle(wall, 10, 10, 4.5, 4.5, 0.5, 0.5, 0.3);
  assert.ok(near(x, 4.7) && near(y, 5), `ślizg: (${x}, ${y})`);
  const [x2] = moveCircle(wall, 10, 10, 4.5, 4.5, 3, 0, 0.3);
  assert.ok(near(x2, 4.7), `bez przenikania: ${x2}`);
  // Środek koła już w zablokowanym polu (zaspa wyrosła pod elfem): może z niego zejść.
  const [x3] = moveCircle(wall, 10, 10, 5.5, 4.5, 1, 0, 0.3);
  assert.ok(x3 >= 6 + 0.3 - 1e-9, `zszedł z pola i jest poza nim: ${x3}`);
});

test('protokół: stick – wektor w [-1, 1], tylko od telefonu', () => {
  assert.ok(parseClientMessage({ t: 'stick', x: 0.5, y: -1 }).ok);
  for (const bad of [{ t: 'stick', x: 2, y: 0 }, { t: 'stick', x: Number.NaN, y: 0 }, { t: 'stick', x: '1', y: 0 }, { t: 'stick', x: 0 }]) {
    assert.ok(!parseClientMessage(bad).ok, JSON.stringify(bad));
  }
  assert.ok(PLAYER_MESSAGE_TYPES.has('stick'));
});

test('ruch: skos prosto w róg budynku – elf ześlizguje się z rogu zamiast stać na wierzchołku', () => {
  const s = scenario(2);
  put(s, 0, 3, 7); // od środka (3,5; 7,5) skos (-1, 1) trafia dokładnie w róg kopalni (2, 9)
  const k = Math.SQRT1_2;
  hold(s, 0, -k, k, 600);
  const { px, py } = s.p(0);
  const r = s.g.balance.elfRadius;
  assert.ok(px < 2 || py > 9, `minął róg (${px}, ${py})`);
  // Kopalnia = prostokąt [0, 2] × [9, 11]: środek elfa co najmniej o promień od niego.
  const qx = Math.min(Math.max(px, 0), 2), qy = Math.min(Math.max(py, 9), 11);
  assert.ok(Math.hypot(px - qx, py - qy) >= r - 1e-6, `nie wszedł w kopalnię (${px}, ${py})`);
});
