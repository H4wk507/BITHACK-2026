// Narzędzia silnika: losowanie z seedem i szyna zdarzeń z typami.

export interface Rng {
  readonly seed: number;
  next(): number;
  int(n: number): number;
  chance(p: number): boolean;
  pick<T>(arr: readonly T[]): T;
  shuffle<T>(arr: readonly T[]): T[];
}

/** Generator mulberry32: ten sam seed = te same losowania (powtarzalne partie i błędy). */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = (): number => {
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
    pick<T>(arr: readonly T[]): T {
      if (arr.length === 0) throw new Error('rng.pick: pusta tablica');
      return arr[Math.floor(next() * arr.length)] as T;
    },
    shuffle<T>(arr: readonly T[]): T[] {
      const out = [...arr];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j] as T, out[i] as T];
      }
      return out;
    },
  };
}

type Listener<T> = (data: T) => void;
type AnyListener<E> = <K extends keyof E>(type: K, data: E[K]) => void;

/**
 * Szyna zdarzeń z typami: `E` to mapa „nazwa zdarzenia → dane”.
 * Błąd w słuchaczu jest zgłaszany do onError i nie przerywa gry.
 */
export class Bus<E extends object> {
  private readonly subs = new Map<keyof E, Listener<never>[]>();
  private readonly any: AnyListener<E>[] = [];

  constructor(private readonly onError: (err: unknown, type: string) => void = () => {}) {}

  on<K extends keyof E>(type: K, fn: Listener<E[K]>): void {
    const list = this.subs.get(type) ?? [];
    list.push(fn as Listener<never>);
    this.subs.set(type, list);
  }

  onAny(fn: AnyListener<E>): void {
    this.any.push(fn);
  }

  emit<K extends keyof E>(type: K, data: E[K]): void {
    for (const fn of this.subs.get(type) ?? []) {
      try { (fn as Listener<E[K]>)(data); } catch (err) { this.onError(err, String(type)); }
    }
    for (const fn of this.any) {
      try { fn(type, data); } catch (err) { this.onError(err, String(type)); }
    }
  }
}

export const tileKey = (x: number, y: number): string => `${x},${y}`;

/** Odmiana: 1 prezent, 2–4 prezenty, 5+ prezentów (12–14 prezentów). Wzór dla innych słów. */
export function plural(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (n === 1) return `${n} ${one}`;
  if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return `${n} ${few}`;
  return `${n} ${many}`;
}
