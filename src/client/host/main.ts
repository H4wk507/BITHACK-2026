// Ekran gry (TV): HUD, panel fazy, komunikaty, panel boczny (QR, gracze), klawisze prowadzącego, debug.
// Treść HUD-u i paneli opisuje serwer (fazy), więc nowa faza zwykle nie wymaga zmian tutaj.
import { COLORS } from '../../shared/constants.ts';
import { HostServerMessageSchema, type HostServerMessage, type HostState, type Problem, type QrInfo } from '../../shared/protocol.ts';
import type { Hud, Panel, Toast } from '../../shared/screens.ts';
import { $, createClient } from '../common/net.ts';
import { iconEl, setIconText } from '../common/icons.ts';
import { applyTexts } from '../common/teksty.ts';
import { t, T } from '../../shared/teksty.ts';
import type { IconId } from '../../shared/icons.ts';
import { loadAssets, type Assets } from './assets.ts';
import { createRenderer, type Renderer } from './render.ts';
import { buildMeter, buildTable, layoutMarks, panelTable, type PanelTable } from './widgets.ts';
import * as sound from './sound.ts';

// Muzyka w tle: pętla z pliku .wav z regulatorem głośności. Gra ją sound.ts (Web Audio): plik pobierany dopiero
// po pierwszym geście, przez fetch w całości (bez strumieniowania <audio>, które przerywa żądania), a M ją wycisza.
function initMusic(): void {
  sound.setFileMusic('assets/music/bg_tba.wav', 0.5);
  const volSlider = document.getElementById('musicVolume') as HTMLInputElement | null;
  const volVal = document.getElementById('musicVolumeVal');
  if (volSlider && volVal) {
    volSlider.addEventListener('input', () => {
      sound.setFileMusicVolume(volSlider.valueAsNumber / 100);
      volVal.textContent = `${volSlider.value}%`;
    });
  }
}

const canvas = $<HTMLCanvasElement>('c');
let state: HostState | null = null;
let stateAt = 0;
let problems: Problem[] = [];
let renderer: Renderer | null = null;
let assets: Assets | null = null;
let pendingMap: HostServerMessage & { t: 'world' } | null = null;
let showDebug = false;
const sigs = { hud: '', panel: '', side: '', toasts: '' };

const client = createClient<HostServerMessage>({
  who: 'host',
  schema: HostServerMessageSchema,
  hello: () => ({ t: 'hello', role: 'host', ua: navigator.userAgent, ...(keyParam() ? { key: keyParam()! } : {}) }),
  onStatus: (s) => { if (s !== 'open') flash(t('ekran.polaczenie.brak')); else $('banner').style.display = 'none'; },
  onMessage(msg) {
    switch (msg.t) {
      case 'world': boardDims = { w: msg.map.w, h: msg.map.h }; if (renderer) renderer.setWorld(msg.map); else pendingMap = msg; layoutToasts(); break;
      case 'state': state = msg.state; stateAt = performance.now(); trackNew(state); renderHud(state.hud, state); placeLobbyColumn(Boolean(state.lobby)); renderPanel(state.panel); renderToasts(state.toasts); renderSide(state); syncRandomMap(state); syncKick(state); sound.onState(state); break;
      case 'qr': renderQr(msg.qr); break;
      case 'problems': problems = msg.list; break;
      case 'problem': problems.push(msg.entry); if (problems.length > 30) problems.shift(); break;
      case 'snap': sendShot(); break;
      case 'error': client.log('warn', `serwer odrzucił: ${msg.msg}`); flash(msg.code === 'host_key' ? t('ekran.polaczenie.wymagaKlucza') : msg.msg); break;
      case 'ping': break;
    }
  },
});

function keyParam(): string | null { return new URLSearchParams(location.search).get('key'); }

function flash(text: string): void {
  const b = $('banner');
  b.textContent = text;
  b.style.display = 'block';
  window.clearTimeout(flashTimer);
  flashTimer = window.setTimeout(() => { b.style.display = 'none'; }, 3500);
}
let flashTimer = 0;

const fmt = (ms: number): string => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// ------------------------------------------------------------------ HUD
function renderHud(hud: Hud, s: HostState): void {
  setIconText($('hPhase'), s.phase.title);
  setIconText($('hSub'), hud.subtitle);
  $('pause').style.display = s.phase.paused ? 'block' : 'none';
  const sig = JSON.stringify(hud.meters);
  if (sig === sigs.hud) return;
  sigs.hud = sig;
  $('meters').replaceChildren(...hud.meters.map(buildMeter));
  layoutMarks($('meters'));
}
window.addEventListener('resize', () => layoutMarks($('meters')));

function tickClock(): void {
  if (!state) return;
  const ms = state.phase.remainingMs === null ? null : Math.max(0, state.phase.remainingMs - (state.phase.paused ? 0 : performance.now() - stateAt));
  $('hTime').textContent = ms === null ? '' : fmt(ms);
  $('hTimeBox').style.display = ms === null ? 'none' : ''; // faza bez limitu czasu (poczekalnia, Wigilia): bez pustej ramki
  $('hTime').classList.toggle('hurry', ms !== null && ms < 10_000);
}
setInterval(tickClock, 200);

// ------------------------------------------------------------------ panel fazy i komunikaty
function renderPanel(p: Panel | null): void {
  const sig = JSON.stringify(p);
  if (sig === sigs.panel) return;
  sigs.panel = sig;
  $('center').style.display = p ? 'block' : 'none';
  if (!p) { layoutToasts(); return; }
  const box = $('centerBox');
  const h = document.createElement('h2'); setIconText(h, p.title);
  const table = panelTable(p);
  if (table) { box.replaceChildren(...panelWithTable(h, p, table)); layoutToasts(); return; }
  const lines = p.lines.map((l) => { const d = document.createElement('div'); d.className = 'line'; setIconText(d, l); return d; });
  const rows = p.rows.map((r) => {
    const d = document.createElement('div'); d.className = 'rank';
    if (r.color) { const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = COLORS[r.color].hex; d.append(sw); }
    const a = document.createElement('span'); a.className = 'lab'; setIconText(a, r.label);
    const b = document.createElement('b'); setIconText(b, r.value);
    d.append(a, b);
    return d;
  });
  const foot = document.createElement('div'); foot.className = 'line muted'; setIconText(foot, p.footer);
  box.replaceChildren(h, ...lines, ...rows, ...(p.footer ? [foot] : []));
  layoutToasts();
}

/** Panel z tabelą (Wigilia): linie bez nagłówka kolumn, tabela, stopka. */
function panelWithTable(h: HTMLElement, p: Panel, t: PanelTable): HTMLElement[] {
  const lines = p.lines.filter((_, i) => i !== t.header).map((l) => { const d = document.createElement('div'); d.className = 'line'; setIconText(d, l); return d; });
  const foot = document.createElement('div'); foot.className = 'line muted'; setIconText(foot, p.footer);
  return [h, ...lines, buildTable(p, t), ...(p.footer ? [foot] : [])];
}

// Komunikaty radia: czytelne z 3 m. Element na id (nowe wjeżdżają z boku, stare zjeżdżają), najwyżej TOAST_MAX
// naraz, a gdy brak miejsca między HUD-em / panelem fazy a dołem ekranu – chowamy najstarsze (najnowszy zostaje zawsze).
const TOAST_MAX = 3;
const TOAST_ICON: Record<Toast['tone'], IconId> = { info: 'radio', warn: 'uwaga', good: 'ok' };
const toastEls = new Map<number, HTMLElement>();
/** Najwęższy komunikat przy krawędzi planszy (w em czcionki komunikatu): niżej tekst łamałby się na zbyt wiele linii. */
const TOAST_MIN_EM = 14; // przy mniejszym foncie (--fs-sm) komunikat szerszy: mniej linii, sięga dalej w poziomie
let boardDims: { w: number; h: number } | null = null;
/** Odstęp nad komunikatem (token --gap z host.html, 12 → 16 px) – liczony z CSS, żeby układ w JS zgadzał się z wyglądem. */
const toastGap = (el: HTMLElement): number => parseFloat(getComputedStyle(el).marginTop) || 0;

/**
 * Lewy wierzchołek rombu planszy w pikselach CSS (względem okna). Kopia wzoru `layout()` z render.ts
 * (TILE_W 32, HEADROOM 70, HUD_CSS_PX 96, kafel wyśrodkowany w `at(x, y)`) – e2e `ekran.spec.ts` sprawdza
 * na pikselach canvasa, że komunikaty nie wchodzą na planszę dalej, niż muszą, więc rozjazd wzorów wyjdzie w teście.
 */
function boardLeftCorner(): { x: number; y: number } | null {
  if (!boardDims) return null;
  const { w, h } = boardDims;
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.round(r.width * dpr), top = 96 * dpr, ch = Math.round(r.height * dpr) - top;
  const k = Math.max(1, Math.floor(Math.min((cw * 0.96) / (((w + h) * 32) / 2), (ch * 0.96) / (((w + h) * 32) / 4 + 70))));
  const tw = 32 * k, th = tw / 2;
  const ox = Math.round(cw / 2 - ((w - h) * tw) / 4);
  const oy = Math.round(top + (ch - ((w + h) * th) / 2 - 70 * k) / 2 + 70 * k + th / 2);
  return { x: r.left + (ox - (h * tw) / 2) / dpr, y: r.top + (oy + ((h - 1) * th) / 2) / dpr };
}

function renderToasts(list: Toast[]): void {
  const sig = list.map((t) => t.id).join(',');
  if (sig === sigs.toasts) return;
  sigs.toasts = sig;
  const shown = list.slice(-TOAST_MAX);
  const ids = new Set(shown.map((t) => t.id));
  for (const [id, el] of toastEls) if (!ids.has(id)) { toastEls.delete(id); dismissToast(el); }
  shown.forEach((t, i) => {
    if (toastEls.has(t.id)) return;
    const d = document.createElement('div');
    d.className = `toast ${t.tone}`;
    d.dataset.id = String(t.id);
    const ico = document.createElement('span'); ico.className = 'ico'; ico.append(iconEl(TOAST_ICON[t.tone]));
    const txt = document.createElement('span'); txt.className = 'txt'; setIconText(txt, t.text);
    d.append(ico, txt);
    // Starszy komunikat, który wrócił do limitu, wstawiamy przed nowszymi (najnowszy zawsze na dole).
    const newer = shown.slice(i + 1).map((x) => toastEls.get(x.id)).find((el) => el !== undefined);
    $('toasts').insertBefore(d, newer ?? null);
    toastEls.set(t.id, d);
  });
  layoutToasts();
}

function dismissToast(el: HTMLElement): void {
  el.classList.add('out');
  el.addEventListener('animationend', () => el.remove(), { once: true });
  window.setTimeout(() => el.remove(), 800); // gdy animacja wyłączona (prefers-reduced-motion)
}

/** Chowa najstarsze komunikaty, które nie mieszczą się pod HUD-em albo pod panelem fazy. */
/** Poczekalnia: „JAK GRAĆ” w rogu pod ramką POCZEKALNIA, ta sama szerokość (CSS --lobby-col); poza nią panel wraca na środek. */
function placeLobbyColumn(on: boolean): void {
  const center = $('center');
  center.classList.toggle('corner', on);
  $('stage').classList.toggle('lobby', on);
  if (!on) { center.style.top = ''; return; }
  const top = $('hPhaseBox').getBoundingClientRect().bottom - $('stage').getBoundingClientRect().top;
  center.style.top = `calc(${Math.round(top)}px + var(--gap))`;
}

function layoutToasts(): void {
  // Podpowiedź dźwięku (sound.ts, prawy dół planszy): komunikaty kończą się przed nią, a nie pod nią.
  const hint = document.getElementById('soundHint');
  const toasts = $('toasts');
  const tLeft = toasts.getBoundingClientRect().left;
  const hLeft = hint && hint.style.display !== 'none' ? hint.getBoundingClientRect().left : Infinity;
  toasts.style.maxWidth = Number.isFinite(hLeft) ? `min(860px, calc(100% - 2 * var(--safe-x)), ${Math.max(200, Math.floor(hLeft - tLeft - 12))}px)` : '';
  const live = [...$('toasts').querySelectorAll<HTMLElement>('.toast:not(.out)')];
  for (const el of live) el.classList.remove('over');
  const center = $('center');
  // Przy panelu fazy na środku liczy się miejsce pod panelem: komunikat zostaje szeroki i niski (bez schodków).
  // Panel w rogu (poczekalnia, lewa kolumna pod HUD-em): komunikaty dalej przy krawędzi planszy, ale nie wyżej niż jego dół.
  const shown = center.style.display === 'block';
  const mid = shown && !center.classList.contains('corner');
  hugBoard(mid ? [] : live, live);
  const box = $('toasts').getBoundingClientRect();
  const above = shown ? center.getBoundingClientRect().bottom : $('hud').getBoundingClientRect().bottom;
  let room = box.bottom - above - 12;
  let age = 0;
  for (let i = live.length - 1; i >= 0; i--) {
    const el = live[i];
    if (!el) continue;
    room -= el.offsetHeight + toastGap(el);
    if (room < 0 && i < live.length - 1) el.classList.add('over');
    else el.dataset.age = String(Math.min(age++, 2)); // starsze bledną (CSS), najnowszy najwyraźniejszy
  }
}

/**
 * „Schodki” wzdłuż lewej dolnej krawędzi planszy (iso 2:1): każdy komunikat jest najwyżej tak szeroki, jak wolne miejsce
 * na lewo od krawędzi na wysokości jego górnego brzegu (najnowszy na dole najszerszy, starsze wyżej węższe), ale nie
 * węższy niż TOAST_MIN_EM – plansza 14×14 zostawia w rogu za mało miejsca na 3 duże komunikaty, więc resztę zasłonięcia
 * łagodzi półprzezroczyste tło. Dwa przebiegi: szerokość zmienia łamanie tekstu, więc i wysokość.
 */
function hugBoard(live: HTMLElement[], all: HTMLElement[]): void {
  for (const el of all) el.style.maxWidth = '';
  const corner = boardLeftCorner();
  if (!corner || live.length === 0) return;
  const left = $('toasts').getBoundingClientRect().left; // nie el: w trakcie wjazdu element jest przesunięty
  for (let pass = 0; pass < 2; pass++) {
    let bottom = $('toasts').getBoundingClientRect().bottom;
    for (let i = live.length - 1; i >= 0; i--) {
      const el = live[i];
      if (!el) continue;
      const topY = bottom - el.offsetHeight;
      const free = corner.x + 2 * Math.max(0, topY - corner.y) - left - 12;
      const min = TOAST_MIN_EM * parseFloat(getComputedStyle(el).fontSize);
      el.style.maxWidth = `${Math.floor(Math.max(min, free))}px`;
      bottom = topY - toastGap(el);
    }
  }
}
window.addEventListener('resize', layoutToasts);
// Gest / M zmieniają podpowiedź dźwięku (sound.ts słucha w fazie przechwytywania, więc tu jest już nowa).
window.addEventListener('pointerdown', layoutToasts);
window.addEventListener('keydown', layoutToasts);

// ------------------------------------------------------------------ panel boczny
function renderQr(q: QrInfo): void {
  $('qr').innerHTML = q.svg; // SVG wygenerowane przez nasz serwer
  $('url').textContent = q.url.replace(/^https?:\/\//, '');
  $('net').textContent = T.ekran.siec.tunel[q.tunnel];
  $('net').className = q.tunnel === 'online' ? 'ok' : 'muted';
  $('lan').textContent = q.tunnel === 'online' ? t('ekran.siec.lan', { url: q.lanUrl.replace(/^http:\/\//, '') }) : '';
}

// Kto dołączył przed chwilą: elf i osoba z Ludu są „nowi” przez NEW_MS od pojawienia się w stanie (ramka na planszy,
// wyróżnienie na liście). Gracze obecni przy otwarciu ekranu nie są nowi. To tylko wygląd, więc liczy go ekran.
const NEW_MS = 8000;
const firstSeen = new Map<string, number>();
let seenAny = false;
/** Wjazd na listę (animacja) tylko przy pierwszym narysowaniu – lista przerysowuje się też przy zmianie pingu. */
const entered = new Set<string>();
const enterOnce = (id: string, fresh: boolean): string => { if (!fresh || entered.has(id)) return ''; entered.add(id); return ' enter'; };
const isNew = (id: string, now: number): boolean => now - (firstSeen.get(id) ?? -Infinity) < NEW_MS;

function trackNew(s: HostState): void {
  const now = performance.now();
  const ids = new Set([...s.players.map((p) => p.id), ...(s.lud ?? []).map((l) => l.id)]);
  for (const id of firstSeen.keys()) if (!ids.has(id)) firstSeen.delete(id);
  for (const id of ids) if (!firstSeen.has(id)) firstSeen.set(id, seenAny ? now : -Infinity);
  seenAny = true;
  renderer?.setHighlight(new Set(s.players.filter((p) => isNew(p.id, now)).map((p) => p.id)));
}

/** Sprite elfa w kolorze gracza (pierwsza klatka) jako avatar na liście; bez grafik – kwadracik koloru. */
function avatar(hex: string): HTMLElement {
  const sp = assets?.tinted('elf', hex);
  if (!sp) { const sw = document.createElement('div'); sw.className = 'sw'; sw.style.background = hex; return sw; }
  const c = document.createElement('canvas'); c.className = 'av'; c.width = sp.w; c.height = sp.h;
  c.getContext('2d')?.drawImage(sp.img, 0, 0, sp.w, sp.h, 0, 0, sp.w, sp.h);
  return c;
}

/** Najwięcej imion Ludu na liście (reszta jako „i jeszcze N”): pasek boczny ma też elfy i START. */
const LUD_MAX = 12;

function renderSide(s: HostState): void {
  const now = performance.now();
  const lud = s.lud ?? [];
  const lobby = s.lobby ?? null;
  const sig = JSON.stringify([s.players.map((p) => [p.id, p.nick, p.color, p.connected, p.rtt, p.isBot, isNew(p.id, now)]),
    lud.map((l) => [l.id, l.nick, l.connected, isNew(l.id, now)]), s.spectators, lobby, assets !== null]);
  if (sig === sigs.side) return;
  sigs.side = sig;
  const rows = s.players.map((p) => {
    const fresh = isNew(p.id, now);
    const row = document.createElement('div'); row.className = `p${p.connected ? '' : ' off'}${fresh ? ' new' : ''}${enterOnce(p.id, fresh)}`; row.dataset.pid = p.id;
    const n = document.createElement('div'); n.className = 'n'; n.textContent = p.nick;
    const st = document.createElement('div'); st.className = 's';
    st.textContent = fresh ? t('ekran.pasekBoczny.nowy') : p.isBot ? t('ekran.gracze.bot') : p.connected ? t('ekran.gracze.ping', { rtt: p.rtt ?? '–' }) : t('ekran.gracze.rozlaczony');
    row.append(avatar(COLORS[p.color].hex), n, st);
    return row;
  });
  // Wolne miejsca tylko w poczekalni (w trakcie partii elf już nie dołączy).
  const free = Array.from({ length: lobby ? Math.max(0, lobby.maxElves - s.players.length) : 0 }, () => {
    const d = document.createElement('div'); d.className = 'free'; d.textContent = t('ekran.pasekBoczny.wolneMiejsce'); return d;
  });
  $('players').replaceChildren(...rows, ...free);
  $('elvesCount').textContent = lobby ? `${s.players.length}/${lobby.maxElves}` : String(s.players.length);

  const count = s.lud ? lud.length : s.spectators;
  $('ludHead').style.display = lobby || count ? '' : 'none';
  $('ludCount').textContent = String(count);
  // Najnowsi na końcu listy; przy długiej liście zostają najnowsi, starsi idą do „i jeszcze N”.
  const shown = lud.length > LUD_MAX ? lud.slice(-(LUD_MAX - 1)) : lud;
  const names = shown.map((l) => {
    const fresh = isNew(l.id, now);
    const sp = document.createElement('span'); sp.className = (fresh ? 'new' : l.connected ? '' : 'off') + enterOnce(l.id, fresh);
    sp.textContent = fresh ? t('ekran.pasekBoczny.ludNowy', { nick: l.nick }) : l.nick;
    return sp;
  });
  const extra = lud.length - shown.length;
  const more = (cls: string, text: string): HTMLElement => { const d = document.createElement('span'); d.className = cls; d.textContent = text; return d; };
  $('lud').replaceChildren(...(extra > 0 ? [more('more', t('ekran.pasekBoczny.ludWiecej', { n: extra }))] : []), ...names,
    ...(lobby && count === 0 ? [more('none', t('ekran.pasekBoczny.ludPusto'))] : []));

  $('start').classList.toggle('on', lobby !== null);
  $('start').classList.toggle('ready', lobby?.canStart === true);
  $('startHint').textContent = lobby?.startHint ?? '';
}

/** Pole „losowa mapa (test)”: stan zawsze z serwera (odrzucona zmiana wraca sama); ukryte poza poczekalnią i bez generatora. */
function syncRandomMap(s: HostState): void {
  const on = s.lobby?.randomMap ?? null;
  $('randomMapBox').classList.toggle('on', on !== null);
  const input = $<HTMLInputElement>('randomMap');
  if (on !== null && input.checked !== on && document.activeElement !== input) input.checked = on;
}
const randomMapEl = document.getElementById('randomMap');
if (randomMapEl instanceof HTMLInputElement) randomMapEl.addEventListener('change', () => {
  client.send({ t: 'host_cmd', cmd: randomMapEl.checked ? 'random_map_on' : 'random_map_off' });
  randomMapEl.blur(); // spacja / S przy klawiszach prowadzącego nie przełączają pola
});

// ------------------------------------------------------------------ wyrzucanie gracza z lobby (myszką)
// Klik w gracza na liście bocznej w lobby = małe pytanie „Wyrzucić NICK? [TAK] [NIE]” → host_cmd kick.
// Tylko w lobby (serwer i tak odmówi w trakcie partii). Bez klawiatury: prowadzący klika myszką.
let kickPid: string | null = null;
const kickAsk = document.createElement('div');
const kickQ = document.createElement('div');

function setupKick(): void {
  kickAsk.id = 'kickAsk';
  kickAsk.className = 'px-panel px-panel--red';
  kickAsk.style.display = 'none';
  kickQ.className = 'q';
  const yes = document.createElement('button'); yes.className = 'px-btn px-btn--danger px-btn--sm'; yes.dataset.k = 'yes'; yes.textContent = t('ekran.wyrzucanie.tak');
  const no = document.createElement('button'); no.className = 'px-btn px-btn--sm'; no.dataset.k = 'no'; no.textContent = t('ekran.wyrzucanie.nie');
  const btns = document.createElement('div'); btns.className = 'btns'; btns.append(yes, no);
  kickAsk.append(kickQ, btns);
  document.body.append(kickAsk); // okienko przy kursorze (na dole listy przy 720p by się nie zmieściło)
  yes.addEventListener('click', () => { if (kickPid) client.send({ t: 'host_cmd', cmd: 'kick', pid: kickPid }); hideKick(); });
  no.addEventListener('click', hideKick);
  $('players').addEventListener('click', (e) => {
    if (state?.phase.id !== 'lobby' || !(e.target instanceof Element)) return;
    const pid = e.target.closest<HTMLElement>('.p')?.dataset.pid;
    const p = pid ? state.players.find((x) => x.id === pid) : undefined;
    if (!p) return;
    kickPid = p.id;
    kickQ.textContent = t('ekran.wyrzucanie.pytanie', { nick: p.nick });
    kickAsk.style.display = '';
    const r = kickAsk.getBoundingClientRect();
    kickAsk.style.left = `${Math.max(8, Math.min(e.clientX - r.width / 2, innerWidth - r.width - 8))}px`;
    kickAsk.style.top = `${Math.max(8, Math.min(e.clientY + 12, innerHeight - r.height - 8))}px`;
  });
}

function hideKick(): void { kickPid = null; kickAsk.style.display = 'none'; }

/** Lista klikalna tylko w lobby; pytanie znika, gdy partia ruszyła albo gracza już nie ma. */
function syncKick(s: HostState): void {
  const lobby = s.phase.id === 'lobby';
  $('players').classList.toggle('kickable', lobby);
  if (kickPid && (!lobby || !s.players.some((p) => p.id === kickPid))) hideKick();
}
setupKick();

// ------------------------------------------------------------------ klawisze prowadzącego
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 's') client.send({ t: 'host_cmd', cmd: 'next' });
  else if (k === 'p') client.send({ t: 'host_cmd', cmd: state?.phase.paused ? 'resume' : 'pause' });
  else if (k === 'd') { showDebug = !showDebug; $('debug').style.display = showDebug ? 'block' : 'none'; renderer?.setDebug(showDebug); }
  else if (k === 'f') { if (document.fullscreenElement) void document.exitFullscreen(); else document.documentElement.requestFullscreen().catch((err: Error) => client.log('warn', `fullscreen: ${err.message}`)); }
  else if (k === 'm') sound.toggleMute();
  else if (k === 'k') client.send({ t: 'host_cmd', cmd: 'kick_disconnected' });
  else if (k === 'r' && confirm(t('ekran.klawisze.resetPytanie'))) client.send({ t: 'host_cmd', cmd: 'reset' });
});

// ------------------------------------------------------------------ pętla
let fps = 0, frames = 0, fpsT = performance.now(), lastDebugAt = 0;
const drawErrors = new Set<string>();
function frame(now: number): void {
  requestAnimationFrame(frame);
  frames++;
  if (now - fpsT > 1000) { fps = frames; frames = 0; fpsT = now; }
  try { renderer?.draw(now, state); }
  catch (err) {
    const m = err instanceof Error ? err.message : String(err);
    if (!drawErrors.has(m)) { drawErrors.add(m); client.log('error', `błąd rysowania: ${m}`, { stack: err instanceof Error ? err.stack : undefined }); }
  }
  if (showDebug && now - lastDebugAt > 250) { lastDebugAt = now; renderDebug(now); }
}

function sendShot(): void {
  // Karta w tle nie dostaje requestAnimationFrame: rysujemy klatkę ręcznie.
  try { renderer?.draw(performance.now(), state); } catch (err) { client.log('error', `snap: ${String(err)}`); }
  client.send({ t: 'shot', data: canvas.toDataURL('image/jpeg', 0.8) });
}

function renderDebug(now: number): void {
  if (!state) return;
  const st = state.stats;
  const head = [
    `FPS ${fps} · stan sprzed ${Math.round(now - stateAt)} ms · faza ${state.phase.id} · takt serwera max ${st.tickMsMax} ms`,
    `połączenia ${st.conns} · wiad. ${st.msgsIn}↓ ${st.msgsOut}↑ · złe ${st.badMsgs} · za szybkie ${st.tooFast} · uptime ${st.uptimeS}s`,
    ...state.players.map((p) => `  ${p.nick.padEnd(12)} ${p.isBot ? 'BOT    ' : p.connected ? 'online ' : 'OFFLINE'} rtt ${String(p.rtt ?? '–').padStart(4)}  (${p.x},${p.y}) ${p.facing.padEnd(5)} ${p.carrySprite ?? ''} ${p.badge ?? ''}`),
    '', 'Punkty i pełny stan: /admin', `ostatnie problemy (${problems.length}):`,
  ].join('\n');
  const box = $('debug');
  box.replaceChildren(document.createTextNode(head + '\n'));
  for (const e of problems.slice(-10).reverse()) {
    const span = document.createElement('span');
    span.className = e.level === 'error' ? 'e' : 'w';
    span.textContent = `${e.ts.slice(11, 19)} ${e.level.toUpperCase()} [${e.src}] ${e.msg}\n`;
    box.append(span);
  }
}

applyTexts();
$('adminUrl').textContent = `${location.origin}/admin`;
loadAssets((level, msg) => client.log(level, msg))
  .then((a) => {
    assets = a;
    sigs.side = ''; // avatary elfów na liście z grafik
    if (state) renderSide(state);
    renderer = createRenderer(canvas, a, (level, msg) => client.log(level, msg));
    if (pendingMap) { renderer.setWorld(pendingMap.map); pendingMap = null; }
    requestAnimationFrame(frame);
  })
  .catch((err: unknown) => client.log('error', `nie wczytano grafik: ${err instanceof Error ? err.message : String(err)}`));

client.log('info', 'ekran gry załadowany', { w: innerWidth, h: innerHeight, dpr: devicePixelRatio });
initMusic();
