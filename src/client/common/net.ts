// Połączenie WebSocket z automatycznym powrotem, walidacja wiadomości od serwera (zod)
// i przechwytywanie WSZYSTKICH błędów przeglądarki (trafiają do logów serwera).
import type { ZodType } from 'zod';
import type { LogLevel } from '../../shared/constants.ts';
import type { ClientMessage } from '../../shared/protocol.ts';

export type ConnStatus = 'connecting' | 'open' | 'closed';

export interface NetClient {
  send(msg: ClientMessage): boolean;
  log(level: LogLevel, msg: string, data?: unknown): void;
  onDebug(fn: (lines: readonly string[]) => void): void;
}

export interface NetOptions<In extends { t: string }> {
  /** Jak się przedstawić po połączeniu (wołane przy każdym połączeniu i powrocie). */
  hello: () => ClientMessage;
  who: string;
  schema: ZodType<In>;
  onMessage: (msg: In) => void;
  onOpen?: () => void;
  onStatus?: (s: ConnStatus, retry: number) => void;
  /** Kod zamknięcia 4001 = to samo urządzenie połączyło się drugi raz (inna karta). */
  onReplaced?: () => void;
}

/** Id budowy klientów (public/build/version.json, pisze tools/build-client.ts); null = brak pliku albo sieci. */
async function fetchBuildId(): Promise<string | null> {
  try {
    const r = await fetch('/build/version.json', { cache: 'no-store' });
    if (!r.ok) return null;
    const j: unknown = await r.json();
    return j && typeof j === 'object' && 'id' in j && typeof j.id === 'string' ? j.id : null;
  } catch { return null; }
}

export function createClient<In extends { t: string }>(opts: NetOptions<In>): NetClient {
  let ws: WebSocket | null = null;
  let retry = 0;
  let everOpen = false;
  // Id budowy, z której jest ta strona. Połączenie wraca samo (bez przeładowania), więc po restarcie serwera z nowym kodem
  // TV i telefony grałyby dalej starym JS-em – przy każdym powrocie porównujemy id i przeładowujemy stronę, gdy się zmieniło.
  const loadedBuild = fetchBuildId();
  const reloadIfNewBuild = async (): Promise<void> => {
    const [mine, now] = await Promise.all([loadedBuild, fetchBuildId()]);
    if (mine && now && mine !== now) { log('info', `nowa wersja klienta (${mine} → ${now}), przeładowuję`); location.reload(); }
  };
  const queue: ClientMessage[] = [];
  const debugLines: string[] = [];
  let debugListener: ((l: readonly string[]) => void) | null = null;

  const remember = (level: string, msg: string): void => {
    debugLines.push(`${new Date().toLocaleTimeString()} ${level.toUpperCase()} ${msg}`);
    if (debugLines.length > 40) debugLines.shift();
    debugListener?.(debugLines);
  };
  const rawSend = (m: ClientMessage): boolean => {
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(m));
    return true;
  };
  const beacon = (level: LogLevel, msg: string, data?: unknown): void => {
    try {
      const body = JSON.stringify([{ level, msg, data: safe(data), who: opts.who }]);
      if (!navigator.sendBeacon?.('/log', new Blob([body], { type: 'application/json' }))) {
        void fetch('/log', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
      }
    } catch { /* nie ma już gdzie zgłosić */ }
  };

  function log(level: LogLevel, msg: string, data?: unknown): void {
    remember(level, msg);
    const item: ClientMessage = { t: 'log', level, msg: msg.slice(0, 2000), ...(data === undefined ? {} : { data: safe(data) }) };
    if (!rawSend(item)) {
      queue.push(item);
      if (queue.length > 50) queue.shift();
      if (level === 'error' || level === 'warn') beacon(level, msg, data);
    }
  }

  // --- przechwytywanie błędów przeglądarki
  window.addEventListener('error', (e) => log('error', `window.onerror: ${e.message}`, { file: e.filename, line: e.lineno, col: e.colno, stack: (e.error as Error | undefined)?.stack }));
  window.addEventListener('unhandledrejection', (e) => {
    const r: unknown = e.reason;
    log('error', `unhandledrejection: ${r instanceof Error ? r.message : String(r)}`, { stack: r instanceof Error ? r.stack : undefined });
  });
  for (const level of ['error', 'warn'] as const) {
    const orig = console[level].bind(console);
    console[level] = (...args: unknown[]) => { orig(...args); log(level, `console.${level}: ${args.map(String).join(' ')}`); };
  }
  document.addEventListener('visibilitychange', () => log('debug', `widoczność: ${document.visibilityState}`));

  // --- połączenie
  function connect(): void {
    opts.onStatus?.('connecting', retry);
    try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); }
    catch (e) { log('error', `new WebSocket: ${String(e)}`); scheduleReconnect(); return; }
    const opened = performance.now();
    ws.onopen = () => {
      retry = 0;
      opts.onStatus?.('open', 0);
      rawSend(opts.hello());
      while (queue.length) { const m = queue.shift(); if (m) rawSend(m); }
      log('debug', `połączono (${Math.round(performance.now() - opened)} ms)`);
      if (everOpen) void reloadIfNewBuild();
      everOpen = true;
      opts.onOpen?.();
    };
    ws.onmessage = (e: MessageEvent<string>) => {
      let raw: unknown;
      try { raw = JSON.parse(e.data); } catch { log('warn', 'niepoprawny JSON z serwera'); return; }
      const r = opts.schema.safeParse(raw);
      if (!r.success) {
        log('warn', `wiadomość od serwera niezgodna z protokołem: ${r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ').slice(0, 300)}`);
        return;
      }
      if (r.data.t === 'ping') { const ts = (r.data as unknown as { ts: number }).ts; rawSend({ t: 'pong', ts }); }
      try { opts.onMessage(r.data); } catch (err) { log('error', `obsługa ${r.data.t}: ${err instanceof Error ? err.message : String(err)}`, { stack: err instanceof Error ? err.stack : undefined }); }
    };
    ws.onerror = () => remember('warn', 'błąd WebSocket');
    ws.onclose = (e) => {
      opts.onStatus?.('closed', retry);
      if (e.code !== 1000 && e.code !== 1001) queue.push({ t: 'log', level: 'warn', msg: `ws zamknięty, kod ${e.code} ${e.reason}` });
      if (e.code === 4001) { opts.onReplaced?.(); return; }
      if (e.code === 4003) return; // odmowa (np. brak klucza hosta) – nie łączymy w kółko
      scheduleReconnect();
    };
  }
  function scheduleReconnect(): void {
    retry++;
    setTimeout(connect, Math.min(500 * retry, 3000));
  }
  connect();

  return {
    send(m) { if (!rawSend(m)) { remember('warn', `nie wysłano (brak połączenia): ${m.t}`); return false; } return true; },
    log,
    onDebug(fn) { debugListener = fn; fn(debugLines); },
  };
}

function safe(data: unknown): unknown {
  if (data === undefined) return undefined;
  try { return JSON.parse(JSON.stringify(data)) as unknown; } catch { return String(data); }
}

/** Token urządzenia: losowy, w sessionStorage (każda karta przeglądarki = osobny gracz; przeżywa odświeżenie). */
export function deviceToken(): string {
  const key = 'norma_token';
  let t = sessionStorage.getItem(key);
  if (!t || !/^[a-z0-9]{8,40}$/i.test(t)) {
    t = '';
    // crypto.randomUUID nie działa po http na telefonach (wymaga bezpiecznego kontekstu).
    while (t.length < 20) t += Math.random().toString(36).slice(2);
    t = t.slice(0, 20);
    sessionStorage.setItem(key, t);
  }
  return t;
}

export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`brak elementu #${id}`);
  return el as T;
};
