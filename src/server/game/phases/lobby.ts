// LOBBY: gracze dołączają i chodzą po mapie (rozgrzewka). Start: klawisz Enter na TV albo /admin.
// Na TV (decyzja: docs/decisions/design/2026-12-07-poczekalnia-plansza-na-zywo.md) plansza zostaje widoczna:
//  - panel = małe okienko „JAK GRAĆ” w rogu (3 zasady z GAME.md), nie zasłania rozgrzewki,
//  - pasek boczny: elfy z wolnymi miejscami, Lud z imionami, przycisk START, a w USTAWIENIACH pole „losowa mapa (test)”,
//    długość dnia i liczba dni (`lobby` w HostState),
//  - każde dołączenie ogłasza komunikat radia (elf albo Lud).
import type { Game } from '../game.ts';
import { t, tl } from '../../../shared/teksty.ts';
import type { PhaseDef } from '../types.ts';

/** Komunikat radia przy dołączeniu – tylko w poczekalni (w trakcie partii elf nie dołączy, a Lud wchodzi po cichu). */
const watched = new WeakSet<Game>();
function announceJoins(g: Game): void {
  if (watched.has(g)) return;
  watched.add(g);
  g.bus.on('join', (e) => {
    if (g.phase.id !== 'lobby') return;
    if (e.role === 'elf') g.toast(t('fazy.lobby.komunikatElf', { nick: e.nick }), 'good');
    else g.toast(t('fazy.lobby.komunikatLud', { nick: e.nick }));
  });
}

export const lobby: PhaseDef = {
  id: 'lobby',
  title: t('fazy.lobby.tytul'),
  allowMove: true,
  allowAction: false,
  durationMs: () => null,
  next: () => 'dzien',
  enter: announceJoins,
  phone: (g, p) => g.defaultDpad(p, t('fazy.lobby.telefon')),
  hud(g) {
    announceJoins(g); // pierwsza poczekalnia gry nie przechodzi przez enter
    return { subtitle: '', meters: [] }; // sam tytuł POCZEKALNIA, bez podtytułu
  },
  panel: () => ({ title: t('fazy.lobby.jakGrac'), lines: tl('fazy.lobby.zasady'), rows: [], footer: '' }),
  lobby(g) {
    announceJoins(g);
    const n = g.elves().length;
    const min = g.balance.lobbyMinElves;
    const canStart = n >= min;
    return {
      maxElves: g.maxElves(), canStart, startHint: canStart ? t('fazy.lobby.moznaStart') : t('fazy.lobby.zaMaloElfow', { min, n }),
      randomMap: g.canRandomMap() ? g.randomMap : null,
      // Ustawienia partii (sekcja USTAWIENIA w pasku bocznym TV): wartości i dozwolone wybory z balance.
      settings: [
        { id: 'daySec', label: t('fazy.lobby.ustawienia.dlugoscDnia'), value: g.balance.daySec,
          choices: g.balance.daySecChoices.map((v) => ({ value: v, label: t('fazy.lobby.ustawienia.sekundy', { n: v }) })) },
        { id: 'days', label: t('fazy.lobby.ustawienia.liczbaDni'), value: g.balance.days,
          choices: g.balance.daysChoices.map((v) => ({ value: v, label: String(v) })) },
      ],
    };
  },
};
