// Małe narzędzia wspólne dla logiki gry: losowanie z seedem i szyna zdarzeń.

/** Generator liczb losowych z seedem (mulberry32): ten sam seed = ta sama partia. */
export function createRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    seed,
    next,
    int: (n) => Math.floor(next() * n),
    chance: (p) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    shuffle(arr) {
      const a2 = [...arr];
      for (let i = a2.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a2[i], a2[j]] = [a2[j], a2[i]]; }
      return a2;
    },
  };
}

/**
 * Szyna zdarzeń gry. Stacje i fazy emitują zdarzenia ('mined', 'stashed'…),
 * a dziennik meczu, statystyki i poszlaki ich słuchają. Błąd w słuchaczu nie wywraca gry.
 */
export function createBus(onListenerError = () => {}) {
  const subs = new Map();
  const any = [];
  return {
    on(type, fn) { if (!subs.has(type)) subs.set(type, []); subs.get(type).push(fn); },
    onAny(fn) { any.push(fn); },
    emit(type, data = {}) {
      for (const fn of subs.get(type) ?? []) { try { fn(data, type); } catch (err) { onListenerError(err, type); } }
      for (const fn of any) { try { fn(type, data); } catch (err) { onListenerError(err, type); } }
    },
  };
}

export const key = (x, y) => `${x},${y}`;

export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
