// WIECZÓR (docs/PROJEKT.md §5.2–5.3): ocena dnia + głosowanie „Kogo wydajesz?”.
// - enter: stos vs PLAN (g.vars.dayPlan) i górna kreska (g.vars.dayUpper), oba ustawia faza „dzien”.
//   Poniżej planu → dayResult 'fail', krótki panel i od razu Wigilia (Lista niegrzecznych).
//   Górna kreska → następne ulepszenie z kolejki; w ostatnim dniu zamiast tego Premia (wypłaca ją Wigilia: dayResult 'upper').
// - głosowanie: każdy elf wybiera innego elfa albo NIKOGO (p.vars.vote, null = NIKOGO), może zmieniać zdanie;
//   koniec przed czasem, gdy zagłosowali wszyscy podłączeni elfowie. Werdykt liczy faza „werdykt”.
// - Lud (B4, PROJEKT.md §7.1): 2 karty pogody na jutro (weather.ts: drawWeatherCards), każdy głosuje i może zmieniać zdanie.
//   Na wyjściu: większość głosów → g.vars.nextWeather (remis = losowo spośród remisujących, g.rng).
//   Bez Ludu albo bez głosów nextWeather zostaje null → startDayWeather losuje bez powtórki (by 'los').
//   Kart nie ma po porażce, w ostatnim dniu i gdy jutro jest jeszcze spokojnie (balance.weatherFromDay).
import type { Game } from '../game.ts';
import type { PhaseDef, Player } from '../types.ts';
import { drawWeatherCards, isWeatherId, weatherCard } from '../weather.ts';
import { t, tDynamic } from '../../../shared/teksty.ts';

const NIKOGO = 'nikogo';

const failed = (g: Game): boolean => g.vars.stack < g.vars.dayPlan;
const voters = (g: Game): Player[] => g.elves().filter((p) => p.connected);
const votedCount = (g: Game): number => voters(g).filter((p) => p.vars.voted).length;
const ludVoters = (g: Game): Player[] => g.spectators().filter((p) => p.connected);

/** Karty pogody na jutro: tylko gdy jutro jest dzień z pogodą. */
function dealWeatherCards(g: Game): void {
  const tomorrow = g.round + 1;
  const deal = g.vars.dayResult !== 'fail' && tomorrow <= g.balance.days && tomorrow >= g.balance.weatherFromDay;
  g.vars.weatherCards = deal ? drawWeatherCards(g) : [];
}

/** Głosy Ludu na każdą kartę (kolejność kart). */
function weatherTally(g: Game): { id: string; votes: number }[] {
  return g.vars.weatherCards.map((id) => ({ id, votes: g.spectators().filter((p) => p.vars.weatherVote === id).length }));
}

/** Wynik głosowania Ludu → g.vars.nextWeather. Bez głosów zostaje null (losuje weather.ts). */
function resolveWeather(g: Game): void {
  const tally = weatherTally(g);
  const top = Math.max(0, ...tally.map((t) => t.votes));
  if (top === 0) return;
  g.vars.nextWeather = g.rng.pick(tally.filter((t) => t.votes === top).map((t) => t.id));
}

function evaluate(g: Game): void {
  const { stack, dayPlan: plan, dayUpper: upper } = g.vars;
  const day = g.round;
  g.vars.eveningUpgrade = null;
  let result: 'fail' | 'plan' | 'upper';
  if (stack < plan) result = 'fail';
  else if (upper > 0 && stack >= upper) result = 'upper';
  else result = 'plan';
  g.vars.dayResult = result;
  g.emit('day_result', { day, stack, plan, upper, result });
  if (result === 'upper' && day < g.balance.days) {
    const upgrade = g.vars.upgradeQueue.shift();
    if (upgrade !== undefined) {
      g.vars.upgrades[upgrade] = 1;
      g.vars.eveningUpgrade = upgrade;
      g.emit('upgrade_unlocked', { upgrade, day });
    }
  }
}

/** Wszyscy podłączeni elfowie zagłosowali → koniec wieczoru przed czasem. */
function endIfAllVoted(g: Game): void {
  if (g.phase.id !== 'wieczor' || failed(g)) return;
  const v = voters(g);
  if (v.length === 0 || !v.every((p) => p.vars.voted)) return;
  // Lud z kartami pogody też musi zdążyć zagłosować.
  if (g.vars.weatherCards.length && !ludVoters(g).every((p) => p.vars.weatherVote !== null)) return;
  g.go(wieczor.next(g));
}

function resultLine(g: Game): string {
  switch (g.vars.dayResult) {
    case 'fail': return t('fazy.wieczor.panel.planNiewykonany');
    case 'upper': {
      const up = g.vars.eveningUpgrade;
      if (up) return t('fazy.wieczor.panel.gornaKreskaUlepszenie', { ulepszenie: tDynamic(`fazy.wieczor.ulepszenia.${up}`, {}, up) });
      return g.round >= g.balance.days ? t('fazy.wieczor.panel.gornaKreskaPremia') : t('fazy.wieczor.panel.gornaKreska');
    }
    default: return t('fazy.wieczor.panel.planWykonany');
  }
}

/** Panel TV: karty pogody na jutro z głosami Ludu. */
function weatherLines(g: Game): string[] {
  if (!g.vars.weatherCards.length) return [];
  if (!g.spectators().length) return [t('fazy.wieczor.panel.pogodaLosowa')];
  const cards = weatherTally(g).flatMap(({ id, votes }) => (isWeatherId(id) ? [t('fazy.wieczor.panel.pogodaKarta', { nazwa: weatherCard(g, id).title, glosy: votes })] : []));
  return [t('fazy.wieczor.panel.pogodaLudWybiera', { karty: cards.join(' · ') })];
}

export const wieczor: PhaseDef = {
  id: 'wieczor',
  title: t('fazy.wieczor.tytul'),
  allowMove: false,
  allowAction: false,
  // Liczone przed enter(): porażka = krótki panel z wynikiem, bez głosowania.
  durationMs: (g) => (failed(g) ? g.balance.eveningFailSec : g.balance.eveningSec) * 1000,
  next: (g) => (g.vars.dayResult === 'fail' ? 'wigilia' : 'werdykt'),
  enter(g) {
    for (const p of g.elves()) { p.vars.vote = null; p.vars.voted = false; }
    for (const p of g.spectators()) p.vars.weatherVote = null;
    g.vars.nextWeather = null;
    evaluate(g);
    dealWeatherCards(g);
  },
  exit(g) {
    resolveWeather(g);
    g.vars.weatherCards = [];
  },
  tick(g) { endIfAllVoted(g); },
  choose(g, p, id) {
    if (p.role === 'lud') {
      if (!g.vars.weatherCards.length) return 'locked';
      if (!g.vars.weatherCards.includes(id)) return 'invalid';
      p.vars.weatherVote = id;
      g.emit('weather_vote', { pid: p.id, weather: id });
      endIfAllVoted(g);
      return 'ok';
    }
    if (p.role !== 'elf' || g.vars.dayResult === 'fail') return 'locked';
    let target: string | null;
    if (id === NIKOGO) target = null;
    else {
      const t = g.byId(id);
      if (!t || t.role !== 'elf' || t.id === p.id) return 'invalid';
      target = t.id;
    }
    p.vars.vote = target;
    p.vars.voted = true;
    g.emit('vote', { pid: p.id, target });
    endIfAllVoted(g);
    return 'ok';
  },
  phone(g, p) {
    if (g.vars.dayResult === 'fail') return { kind: 'card', title: t('fazy.wieczor.telefon.porazkaTytul'), text: t('fazy.wieczor.telefon.porazkaTekst') };
    const options = [
      ...g.elves().filter((e) => e.id !== p.id).map((e) => ({ id: e.id, label: e.nick, color: e.color })),
      { id: NIKOGO, label: t('fazy.wieczor.telefon.nikogo') },
    ];
    return {
      kind: 'choice', title: t('fazy.wieczor.telefon.glosujTytul'), text: t('fazy.wieczor.telefon.glosujTekst'),
      options, selected: p.vars.voted ? (p.vars.vote ?? NIKOGO) : null, layout: 'list',
    };
  },
  ludPhone(g, p) {
    const cards = g.vars.weatherCards.filter(isWeatherId);
    if (!cards.length) return { kind: 'card', title: t('fazy.wieczor.tytul'), text: t('fazy.wieczor.lud.bezPogody') };
    return {
      kind: 'choice', title: t('fazy.wieczor.lud.pogodaTytul'), text: t('fazy.wieczor.lud.pogodaTekst'),
      options: cards.map((id) => { const c = weatherCard(g, id); return { id, label: t('fazy.wieczor.lud.karta', { nazwa: c.title, opis: c.desc }) }; }),
      selected: p.vars.weatherVote, layout: 'list',
    };
  },
  panel(g) {
    const fail = g.vars.dayResult === 'fail';
    return {
      title: t('fazy.wieczor.panel.tytul', { dzien: g.round, dni: g.balance.days }),
      lines: [resultLine(g), ...weatherLines(g)],
      rows: [
        { label: t('fazy.wieczor.panel.wierszStos'), value: String(g.vars.stack) },
        { label: t('fazy.wieczor.panel.wierszPlan'), value: String(g.vars.dayPlan) },
        { label: t('fazy.wieczor.panel.wierszGornaKreska'), value: String(g.vars.dayUpper) },
      ],
      footer: fail ? '' : t('fazy.wieczor.panel.stopkaGlosy', { n: votedCount(g), wszyscy: voters(g).length }),
    };
  },
};
