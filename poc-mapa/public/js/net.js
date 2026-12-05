// Wspólne dla hosta i telefonu: połączenie WebSocket z automatycznym powrotem
// oraz przechwytywanie WSZYSTKICH błędów przeglądarki i wysyłanie ich do serwera.

export function createClient({ role, who, onMessage, onStatus }) {
  let ws = null;
  let retry = 0;
  const queue = [];           // logi czekające, aż połączenie wróci
  const debugLines = [];      // ostatnie logi do panelu debug na ekranie
  let debugListener = null;

  function remember(level, msg) {
    debugLines.push(`${new Date().toLocaleTimeString()} ${level.toUpperCase()} ${msg}`);
    if (debugLines.length > 40) debugLines.shift();
    debugListener?.(debugLines);
  }

  function rawSend(obj) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj));
      return true;
    }
    return false;
  }

  function beacon(items) {
    // Zapasowa droga, gdy WebSocket leży: zwykły POST na /log.
    try {
      const body = JSON.stringify(items.map((i) => ({ ...i, who })));
      if (!navigator.sendBeacon?.('/log', new Blob([body], { type: 'application/json' }))) {
        fetch('/log', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
      }
    } catch { /* nie ma już gdzie zgłosić */ }
  }

  function log(level, msg, data) {
    remember(level, msg);
    const item = { t: 'log', level, msg: String(msg), data: safe(data) };
    if (!rawSend(item)) {
      queue.push(item);
      if (queue.length > 50) queue.shift();
      if (level === 'error' || level === 'warn') beacon([item]);
    }
  }

  // --- przechwytywanie błędów
  window.addEventListener('error', (e) => {
    log('error', `window.onerror: ${e.message}`, { file: e.filename, line: e.lineno, col: e.colno, stack: e.error?.stack });
  });
  window.addEventListener('unhandledrejection', (e) => {
    log('error', `unhandledrejection: ${e.reason?.message ?? e.reason}`, { stack: e.reason?.stack });
  });
  for (const level of ['error', 'warn']) {
    const orig = console[level].bind(console);
    console[level] = (...args) => { orig(...args); log(level, `console.${level}: ${args.map(String).join(' ')}`); };
  }
  document.addEventListener('visibilitychange', () => log('debug', `visibility: ${document.visibilityState}`));

  // --- połączenie
  function connect() {
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
    onStatus?.('connecting', retry);
    try {
      ws = new WebSocket(url);
    } catch (err) {
      log('error', `new WebSocket rzucił wyjątek: ${err.message}`);
      return scheduleReconnect();
    }
    const opened = Date.now();
    ws.onopen = () => {
      retry = 0;
      onStatus?.('open');
      onMessage({ t: '_open' });
      while (queue.length) rawSend(queue.shift());
      log('debug', `połączono (${Date.now() - opened} ms)`);
    };
    ws.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { log('warn', 'niepoprawny JSON z serwera', { raw: String(e.data).slice(0, 120) }); return; }
      if (msg.t === 'ping') { rawSend({ t: 'pong', ts: msg.ts }); onMessage(msg); return; }
      try { onMessage(msg); }
      catch (err) { log('error', `błąd obsługi wiadomości ${msg.t}: ${err.message}`, { stack: err.stack }); }
    };
    ws.onerror = () => { remember('warn', 'ws error'); };
    ws.onclose = (e) => {
      onStatus?.('closed', retry);
      // 1000/1001 to normalne zamknięcie strony. Inne kody zapisujemy, żeby wyłapać problemy sieci.
      if (e.code !== 1000 && e.code !== 1001) queue.push({ t: 'log', level: 'warn', msg: `ws zamknięty, kod ${e.code} ${e.reason}`, data: { retry } });
      if (e.code === 4001) { onMessage({ t: '_replaced' }); return; } // inne okno przejęło gracza
      scheduleReconnect();
    };
  }

  function scheduleReconnect() {
    retry++;
    const delay = Math.min(500 * retry, 3000);
    setTimeout(connect, delay);
  }

  connect();

  return {
    send(obj) {
      if (!rawSend(obj)) { remember('warn', `nie wysłano (brak połączenia): ${obj.t}`); return false; }
      return true;
    },
    log,
    onDebug(fn) { debugListener = fn; fn(debugLines); },
    hello(extra = {}) { rawSend({ t: 'hello', role, ua: navigator.userAgent, ...extra }); },
  };
}

function safe(data) {
  if (data === undefined) return undefined;
  try { return JSON.parse(JSON.stringify(data)); } catch { return String(data); }
}

export function randomToken() {
  // crypto.randomUUID nie działa po http na telefonach (wymaga bezpiecznego kontekstu), więc Math.random.
  let t = '';
  while (t.length < 20) t += Math.random().toString(36).slice(2);
  return t.slice(0, 20);
}
