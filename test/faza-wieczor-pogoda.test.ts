// Faza wieczór (B4): Lud wybiera pogodę na jutro z 2 kart; bez Ludu pogoda losowa (weather.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { scenario } from './helpers.ts';
import { startDayWeather } from '../src/server/game/weather.ts';
import { WEATHER_IDS } from '../src/server/game/ids.ts';
import type { GameEvents } from '../src/server/game/events.ts';

type S = ReturnType<typeof scenario> & { lud: string[] };

/** Wieczór dnia `day` z planem wykonanym (stos 7 / plan 6), 3 elfów i `lud` telefonów Ludu. */
function evening(opts: { lud?: number; day?: number; stack?: number } = {}): S {
  const s = scenario(3);
  const lud: string[] = [];
  for (let i = 0; i < (opts.lud ?? 0); i++) {
    const tok = `tokenlud${i}`;
    const r = s.g.setProfile(tok, `Lud${i}`, 'red', 'lud');
    if ('error' in r) throw new Error(r.error.msg);
    lud.push(tok);
  }
  s.g.round = opts.day ?? 1;
  s.g.vars.stack = opts.stack ?? 7;
  s.g.vars.dayPlan = 6;
  s.g.vars.dayUpper = 8;
  s.phase('wieczor');
  return { ...s, lud };
}

const ludScreen = (s: S, i: number) => {
  const p = s.g.get(s.lud[i]);
  if (!p) throw new Error(`brak Ludu ${i}`);
  return s.g.phoneScreen(p).body;
};
const cardIds = (s: S, i = 0): string[] => {
  const sc = ludScreen(s, i);
  return sc.kind === 'choice' ? sc.options.map((o) => o.id) : [];
};
const panelText = (s: S): string => s.g.currentPhase().panel?.(s.g)?.lines.join(' ') ?? '';
/** Koniec wieczoru po czasie, potem start następnego dnia z pogodą (jak faza „dzien”). */
function nextDay(s: S): GameEvents['weather_set'] | null {
  s.run(s.g.balance.eveningSec * 1000 + 100);
  const evs: GameEvents['weather_set'][] = [];
  s.g.bus.on('weather_set', (e) => { evs.push(e); });
  s.g.round++;
  startDayWeather(s.g);
  return evs.at(-1) ?? null;
}

test('pogoda Ludu: telefon Ludu dostaje 2 różne karty pogody z opisem, elf dalej głosuje na elfa', () => {
  const s = evening({ lud: 3 });
  const sc = ludScreen(s, 0);
  assert.equal(sc.kind, 'choice');
  if (sc.kind !== 'choice') return;
  assert.equal(sc.title, 'Pogoda na jutro');
  assert.equal(sc.options.length, 2);
  assert.notEqual(sc.options[0]?.id, sc.options[1]?.id);
  for (const o of sc.options) {
    assert.ok((WEATHER_IDS as readonly string[]).includes(o.id), o.id);
    assert.match(o.label, /MRÓZ|ZAMIEĆ|ODWILŻ/);
  }
  assert.deepEqual(cardIds(s, 1), cardIds(s, 0), 'cały Lud widzi te same karty');
  const elf = s.g.phoneScreen(s.p(0)).body;
  assert.equal(elf.kind === 'choice' ? elf.title : '', 'Kogo wydajesz?');
  assert.match(panelText(s), /Widzowie wybierają pogodę na jutro/);
});

test('pogoda Ludu: większość głosów → nextWeather → pogoda następnego dnia (by lud), licznik na TV', () => {
  const s = evening({ lud: 3 });
  const [a, b] = cardIds(s);
  assert.ok(a && b);
  assert.equal(s.g.choose(s.lud[0]!, 'nieznana'), 'invalid');
  assert.equal(s.g.choose(s.lud[0]!, b), 'ok');
  assert.equal(s.g.choose(s.lud[0]!, a), 'ok', 'zmiana zdania');
  assert.equal(s.g.choose(s.lud[1]!, a), 'ok');
  assert.equal(s.g.choose(s.lud[2]!, b), 'ok');
  const sc = ludScreen(s, 0);
  assert.equal(sc.kind === 'choice' ? sc.selected : undefined, a);
  assert.match(panelText(s), /2 głosy/);
  assert.match(panelText(s), /1 głos\b/);
  const ev = nextDay(s);
  assert.equal(s.g.vars.weather, a);
  assert.equal(ev?.by, 'lud');
  assert.equal(ev?.day, 2);
});

test('pogoda Ludu: remis = losowo spośród remisujących, powtarzalnie przy tym samym seedzie', () => {
  const run = (): { cards: string[]; next: string | null } => {
    const s = evening({ lud: 2 });
    const cards = cardIds(s);
    s.g.choose(s.lud[0]!, cards[0]!);
    s.g.choose(s.lud[1]!, cards[1]!);
    s.run(s.g.balance.eveningSec * 1000 + 100);
    return { cards, next: s.g.vars.nextWeather };
  };
  const r1 = run();
  const r2 = run();
  assert.ok(r1.next !== null && r1.cards.includes(r1.next), 'wynik to jedna z kart');
  assert.deepEqual(r2, r1, 'ten sam seed = ten sam wynik');
});

test('pogoda Ludu: bez Ludu nextWeather zostaje null, a dzień losuje pogodę bez powtórki (by los)', () => {
  const s = evening({ lud: 0 });
  assert.match(panelText(s), /losowa \(brak widzów\)/);
  s.g.vars.weather = 'mroz';
  s.run(s.g.balance.eveningSec * 1000 + 100);
  assert.equal(s.g.vars.nextWeather, null);
  s.g.round++;
  const evs: GameEvents['weather_set'][] = [];
  s.g.bus.on('weather_set', (e) => { evs.push(e); });
  startDayWeather(s.g);
  assert.ok(s.g.vars.weather !== null && s.g.vars.weather !== 'mroz', 'bez powtórki z rzędu');
  assert.equal(evs.at(-1)?.by, 'los');
});

test('pogoda Ludu: Lud bez głosu = losowo (nextWeather null)', () => {
  const s = evening({ lud: 2 });
  s.run(s.g.balance.eveningSec * 1000 + 100);
  assert.equal(s.g.vars.nextWeather, null);
});

test('pogoda Ludu: dzień 1 spokojny, brak kart po porażce i w ostatnim dniu', () => {
  const s = evening({ lud: 1 });
  s.g.round = 1;
  startDayWeather(s.g);
  assert.equal(s.g.vars.weather, null, 'dzień 1 zawsze spokojny');

  const last = evening({ lud: 1, day: 4, stack: 20 });
  assert.equal(ludScreen(last, 0).kind, 'card');
  assert.equal(last.g.choose(last.lud[0]!, 'mroz'), 'locked');

  const fail = evening({ lud: 1, stack: 2 });
  assert.equal(ludScreen(fail, 0).kind, 'card');
  const elfCard = fail.g.phoneScreen(fail.p(0)).body;
  assert.match(elfCard.kind === 'card' ? elfCard.text : '', /Mikołaj jest niezadowolony/);
  assert.equal(fail.g.choose(fail.lud[0]!, 'mroz'), 'locked');
});

test('pogoda Ludu: koniec przed czasem czeka na głos Ludu; głosy elfów bez zmian', () => {
  const s = evening({ lud: 1 });
  for (let i = 0; i < 3; i++) assert.equal(s.g.choose(s.tokens[i]!, 'nikogo'), 'ok');
  assert.equal(s.g.phase.id, 'wieczor', 'Lud jeszcze nie zagłosował');
  assert.equal(s.g.choose(s.lud[0]!, cardIds(s)[0]!), 'ok');
  assert.equal(s.g.phase.id, 'werdykt');
  assert.equal(s.p(0).vars.voted, true);
  assert.equal(s.p(0).vars.vote, null);
});
