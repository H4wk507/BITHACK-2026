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

// ================================================================ ruch ciągły (docs/decisions/tech/2026-12-06-swobodny-ruch.md)

/** Najdłuższy pod-krok ruchu (pola): mniejszy od promienia elfa, więc elf nie przeskoczy przez cienką ścianę nawet przy SPEED=10. */
const MAX_SUBSTEP = 0.2;

/**
 * Ruch koła (środek x, y w polach – pole (tx, ty) to kwadrat [tx, tx+1) × [ty, ty+1), promień r) o (dx, dy) z kolizją
 * z zablokowanymi polami i brzegiem mapy. Po każdym pod-kroku koło jest wypychane z każdego zablokowanego pola wzdłuż
 * najkrótszej drogi (od najbliższego punktu pola), więc przy ścianie zostaje tylko składowa wzdłuż niej (ślizg), a róg
 * budynku elf obchodzi łukiem. Pole, w którym leży sam środek koła (np. zaspa wyrosła pod elfem), jest pomijane – elf może z niego zejść.
 */
export function moveCircle(
  blocked: (tx: number, ty: number) => boolean, w: number, h: number,
  x: number, y: number, dx: number, dy: number, r: number,
): [number, number] {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / MAX_SUBSTEP));
  for (let s = 0; s < steps; s++) {
    x += dx / steps;
    y += dy / steps;
    for (let it = 0; it < 3; it++) {
      x = Math.min(Math.max(x, r), w - r);
      y = Math.min(Math.max(y, r), h - r);
      const cx = Math.floor(x), cy = Math.floor(y);
      let pushed = false;
      for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) {
        for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
          if ((tx === cx && ty === cy) || !blocked(tx, ty)) continue;
          const qx = Math.min(Math.max(x, tx), tx + 1), qy = Math.min(Math.max(y, ty), ty + 1);
          const ex = x - qx, ey = y - qy, d = Math.hypot(ex, ey);
          if (d >= r || d < 1e-9) continue;
          x += (ex / d) * (r - d);
          y += (ey / d) * (r - d);
          pushed = true;
        }
      }
      if (!pushed) break;
    }
  }
  return [x, y];
}
