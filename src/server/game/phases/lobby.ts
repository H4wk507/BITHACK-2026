// LOBBY: gracze dołączają i chodzą po mapie (rozgrzewka). Start: klawisz S na TV albo /admin.
// Panel na TV: zasady w 3 zdaniach (GAME.md), licznik elfów i Ludu, lista elfów.
import { plural } from '../util.ts';
import type { PhaseDef } from '../types.ts';

/** Zasady gry w 3 zdaniach (GAME.md: „W jednym zdaniu” i „Główna pętla gry”). */
const RULES = [
  '1. W dzień kopcie węgiel, grzejcie pakowalnię i noście prezenty na STOS – poniżej PLANU przegrywają wszyscy.',
  '2. Prezent możesz po cichu schować do swojej DACZY – to twoje punkty, ale inni patrzą.',
  '3. Wieczorem głosujecie, kogo wydać, a Lud wybiera pogodę na jutro.',
] as const;

export const lobby: PhaseDef = {
  id: 'lobby',
  title: 'POCZEKALNIA',
  allowMove: true,
  allowAction: false,
  durationMs: () => null,
  next: () => 'runda',
  phone: (g, p) => g.defaultDpad(p, 'Rozgrzewka: pochodź po mapie. Partię startuje ekran gry (klawisz S).'),
  panel(g) {
    const elves = g.elves();
    const n = elves.length;
    const lud = g.spectators().length;
    const can = n >= g.balance.lobbyMinElves;
    return {
      title: 'POCZEKALNIA',
      lines: [
        ...RULES,
        'Zeskanujcie kod i wybierzcie kolor. Możecie już chodzić po mapie.',
        can ? 'Naciśnij S, żeby zacząć.' : `Potrzeba co najmniej ${g.balance.lobbyMinElves} elfów (teraz: ${n}).`,
      ],
      rows: elves.map((p) => ({ label: p.nick, value: p.connected ? 'elf' : 'elf (rozłączony)', color: p.color })),
      footer: `Elfy: ${n}/${g.maxElves()} · Lud: ${plural(lud, 'osoba', 'osoby', 'osób')}`,
    };
  },
};
