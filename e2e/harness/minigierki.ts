// Strona testowa minigierek (uruchamiana w przeglądarce przez e2e/minigierki.spec.ts, budowana esbuildem w locie).
// Montuje minigierkę z rejestru telefonu z udawanym ctx i liczy timery / nasłuchiwacze, które zostały po sprzątaniu.
import { MINIGAMES } from '../../src/client/phone/minigames/index.ts';

interface Leaks { timeouts: number; intervals: number; frames: number; listeners: string[] }
interface MgHarness {
  ids: string[];
  mount(id: string, level: number, seed: number): string;
  doneCalls(): number;
  cleanup(): void;
  leaks(): Leaks;
}
declare global { interface Window { __mg: MgHarness } }

// --- śledzenie timerów i nasłuchiwaczy na window/document (elementy znikają z DOM-em, więc ich nie liczymy)
const live = { timeouts: new Set<number>(), intervals: new Set<number>(), frames: new Set<number>(), listeners: new Map<string, number>() };
const orig = {
  setTimeout: window.setTimeout.bind(window), clearTimeout: window.clearTimeout.bind(window),
  setInterval: window.setInterval.bind(window), clearInterval: window.clearInterval.bind(window),
  raf: window.requestAnimationFrame.bind(window), caf: window.cancelAnimationFrame.bind(window),
};
let tracking = false;
window.setTimeout = ((fn: TimerHandler, ms?: number, ...rest: unknown[]) => {
  const id: number = orig.setTimeout(() => { live.timeouts.delete(id); if (typeof fn === 'function') (fn as (...a: unknown[]) => void)(...rest); }, ms);
  if (tracking) live.timeouts.add(id);
  return id;
}) as typeof window.setTimeout;
window.clearTimeout = ((id?: number) => { if (id !== undefined) live.timeouts.delete(id); orig.clearTimeout(id); }) as typeof window.clearTimeout;
window.setInterval = ((fn: TimerHandler, ms?: number, ...rest: unknown[]) => {
  const id = orig.setInterval(() => { if (typeof fn === 'function') (fn as (...a: unknown[]) => void)(...rest); }, ms);
  if (tracking) live.intervals.add(id);
  return id;
}) as typeof window.setInterval;
window.clearInterval = ((id?: number) => { if (id !== undefined) live.intervals.delete(id); orig.clearInterval(id); }) as typeof window.clearInterval;
window.requestAnimationFrame = (cb: FrameRequestCallback) => {
  const id = orig.raf((t) => { live.frames.delete(id); cb(t); });
  if (tracking) live.frames.add(id);
  return id;
};
window.cancelAnimationFrame = (id: number) => { live.frames.delete(id); orig.caf(id); };
for (const [name, target] of [['window', window], ['document', document]] as const) {
  const add = target.addEventListener.bind(target);
  const remove = target.removeEventListener.bind(target);
  target.addEventListener = (type: string, l: EventListenerOrEventListenerObject | null, o?: boolean | AddEventListenerOptions) => {
    if (tracking && l) { const k = `${name}.${type}`; live.listeners.set(k, (live.listeners.get(k) ?? 0) + 1); }
    if (l) add(type, l, o);
  };
  target.removeEventListener = (type: string, l: EventListenerOrEventListenerObject | null, o?: boolean | EventListenerOptions) => {
    const k = `${name}.${type}`;
    const n = live.listeners.get(k);
    if (n !== undefined) { if (n <= 1) live.listeners.delete(k); else live.listeners.set(k, n - 1); }
    if (l) remove(type, l, o);
  };
}

// --- ten sam generator co telefon (screens/minigame.ts): seed od serwera → powtarzalny układ
function rngFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let done = 0;
let cleanupFn: (() => void) | null = null;
const root = (): HTMLElement => {
  const el = document.getElementById('mgRoot');
  if (!el) throw new Error('brak #mgRoot');
  return el;
};

window.__mg = {
  ids: Object.keys(MINIGAMES),
  mount(id, level, seed) {
    const def = MINIGAMES[id];
    if (!def) throw new Error(`brak minigierki ${id}`);
    done = 0;
    tracking = true;
    const title = document.getElementById('mgTitle');
    if (title) title.textContent = def.title;
    cleanupFn = def.mount(root(), { level, rng: rngFrom(seed), done: () => { done++; }, buzz: () => undefined });
    return def.title;
  },
  doneCalls: () => done,
  cleanup() {
    cleanupFn?.();
    cleanupFn = null;
    root().replaceChildren(); // jak telefon: po sprzątaniu minigierki czyści kontener
    tracking = false;
  },
  leaks: () => ({ timeouts: live.timeouts.size, intervals: live.intervals.size, frames: live.frames.size, listeners: [...live.listeners.keys()] }),
};
