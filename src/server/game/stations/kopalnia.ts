// Stacja Kopalnia (S2, docs/PROJEKT.md §4–6): AKCJA z pustymi rękami → minigierka na telefonie → węgiel do rąk.
// Minigierka losowana z balance.mineMinigames (tylko te, które ma już telefon), nie ta sama dwa razy z rzędu.
// Poziom = dzień (minigameLevelByDay), nowy kilof obniża o stopień, minimum 1. Zawał (mineClosedUntil) zamyka kopalnię.
import { t } from '../../../shared/teksty.ts';
import type { Game } from '../game.ts';
import type { Player, StationDef } from '../types.ts';

const isClosed = (g: Game): boolean => g.vars.mineClosedUntil !== null && g.vars.mineClosedUntil > g.now();

/** Losowa minigierka, inna niż ostatnia (o ile jest z czego wybierać). */
function pickGame(g: Game, p: Player): string {
  const all = g.balance.mineMinigames;
  const fresh = all.filter((id) => id !== p.vars.lastMinigame);
  return g.rng.pick(fresh.length > 0 ? fresh : all);
}

/** Poziom minigierki: wg dnia (dzień poza tabelą = ostatni wpis), z kilofem łatwiej, minimum 1. */
function levelFor(g: Game): number {
  const byDay = g.balance.minigameLevelByDay;
  const idx = Math.min(Math.max(g.round - 1, 0), byDay.length - 1);
  const base = byDay[idx] ?? 1;
  const kilof = (g.vars.upgrades['kilof'] ?? 0) > 0 ? g.balance.upgradeKilofLevelDelta : 0;
  return Math.max(1, base + kilof);
}

export const kopalnia = {
  type: 'kopalnia',
  label(g, p) {
    if (isClosed(g)) return t('stacje.kopalnia.przyciskZawal');
    if (p.carry) return t('stacje.kopalnia.przyciskRecePelne');
    return t('stacje.kopalnia.przyciskKop');
  },
  action(g, p, obj) {
    if (isClosed(g)) { g.emit('blocked', { pid: p.id, reason: 'zawał' }); return; }
    if (p.carry) { g.emit('blocked', { pid: p.id, reason: 'RĘCE PEŁNE' }); return; }
    const game = pickGame(g, p);
    p.vars.lastMinigame = game;
    g.startMinigame(p, obj, game, levelFor(g));
  },
  minigameDone(g, p) {
    const game = p.vars.lastMinigame ?? '';
    p.carry = 'coal';
    p.vars.coalMined++;
    g.stat(p, 'coalMined', 1);
    g.emit('coal_mined', { pid: p.id, game, level: levelFor(g), total: p.vars.coalMined });
  },
  overlay(g) {
    return isClosed(g) ? { badge: t('stacje.kopalnia.plakietkaZawal') } : null;
  },
} satisfies StationDef;
