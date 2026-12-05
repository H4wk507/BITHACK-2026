// Ekran TV: połączenie, HUD, panele faz, panel boczny, klawisze, debug. Plansza rysowana w render.js.
import { createClient } from './net.js';
import { loadAssets } from './assets.js';
import { createRenderer } from './render.js';

const $ = (id) => document.getElementById(id);
const canvas = $('c');

let world = null;
let state = null;
let stateAt = 0;
let problems = [];
let renderer = null;
let showDebug = false;
let panelSig = '';
let centerSig = '';

const client = createClient({
  role: 'host',
  who: 'host',
  onStatus(s) {
    $('banner').style.display = s === 'open' ? 'none' : 'block';
    $('banner').textContent = 'Brak połączenia z serwerem, łączę ponownie…';
  },
  onMessage(msg) {
    switch (msg.t) {
      case '_open': client.hello({ key: new URLSearchParams(location.search).get('key') ?? undefined }); break;
      case 'world': world = msg; renderer?.setWorld(world); panelSig = ''; break;
      case 'state': state = msg; stateAt = performance.now(); renderHud(); renderPanel(); renderCenter(); break;
      case 'qr': renderQr(msg); break;
      case 'problems': problems = msg.list; break;
      case 'problem': problems.push(msg.entry); if (problems.length > 30) problems.shift(); break;
      case 'snap': sendShot(); break;
      case 'error':
        client.log('warn', `serwer odrzucił: ${msg.msg}`);
        flash(msg.code === 'host_key' ? 'Ekran gry wymaga klucza: dopisz ?key=… z konsoli serwera' : msg.msg);
        break;
    }
  },
});

function flash(text) {
  $('banner').textContent = text;
  $('banner').style.display = 'block';
  clearTimeout(flash.t);
  flash.t = setTimeout(() => { $('banner').style.display = 'none'; }, 3500);
}

// ---------------------------------------------------------------- HUD i panele
const fmt = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const hexOf = (id) => world?.colors.find((c) => c.id === id)?.hex ?? '#888';

function renderHud() {
  const { phase, eco, day, days } = state;
  $('hPhase').textContent = phase.title;
  $('hDay').textContent = day ? `dzień ${day}/${days} do Wigilii` : 'czekamy na graczy';
  $('pause').style.display = phase.paused ? 'block' : 'none';
  $('planTxt').textContent = `${eco.stored}/${eco.planTarget}`;
  $('planFill').style.width = `${Math.min(100, (eco.stored / Math.max(1, eco.planTarget)) * 100)}%`;
  $('heatTxt').textContent = eco.heat <= 0 ? 'ZAMARZŁO' : `${Math.round(eco.heat)}%`;
  $('heatFill').style.width = `${(eco.heat / eco.heatMax) * 100}%`;
  $('heatFill').classList.toggle('cold', eco.heat <= 0);
}

function tickClock() {
  if (!state) return;
  const ms = state.phase.remainingMs == null ? null : Math.max(0, state.phase.remainingMs - (state.phase.paused ? 0 : performance.now() - stateAt));
  $('hTime').textContent = ms == null ? '' : fmt(ms);
  $('hTime').classList.toggle('hurry', ms != null && ms < 10_000);
}
setInterval(tickClock, 200);

function renderCenter() {
  const { phase, view } = state;
  const box = $('centerBox');
  let sig = phase.id;
  const lines = [];
  if (phase.id === 'lobby') {
    lines.push(['h2', 'POCZEKALNIA'], ['line', 'Zeskanujcie kod i wybierzcie kolor. Możecie już pochodzić po wiosce.'],
      ['line', 'Kopalnia → węgiel → kotłownia (ciepło) → pakowalnia → prezent → MAGAZYN (plan) albo TWOJA DACZA (worek).'],
      ['line', view?.canStart ? 'Naciśnij S, żeby zacząć.' : `Potrzeba co najmniej ${view?.minPlayers ?? 2} graczy.`]);
    sig += view?.canStart;
  } else if (phase.id === 'inspekcja') {
    lines.push(['h2', `INSPEKCJA KOMISARZA`], ...view.clues.map((c, i) => ['line' + (i ? ' sus' : ''), `• ${c}`]),
      ['line', `Głosy: ${view.voted.length}/${view.total}. Głosujcie na telefonach.`]);
    sig += view.clues.join() + view.voted.length;
  } else if (phase.id === 'wynik') {
    const r = view.result;
    lines.push(['h2', 'WERDYKT'], ['line', r?.text ?? ''], ['line', `Plan: ${view.stored}/${view.planTarget}. ${view.nextDay ? 'Zaraz kolejny dzień.' : 'Nadchodzi Wigilia…'}`]);
    sig += r?.text;
  } else if (phase.id === 'koniec') {
    lines.push(['h2', view.planOk ? 'WIGILIA: PLAN WYKONANY!' : 'WIGILIA: PLAN NIEWYKONANY'],
      ['line', view.planOk ? 'Wygrywa największy worek:' : 'Cała brygada trafia na listę niegrzecznych. Worki:'],
      ...view.ranking.map((r, i) => ['rank', `${i + 1}. ${r.nick} · worek ${r.sack}`, r.color]),
      ['line', 'S = nowa partia']);
    sig += JSON.stringify(view.ranking.map((r) => r.sack));
  }
  if (sig === centerSig) return;
  centerSig = sig;
  $('center').style.display = lines.length ? 'block' : 'none';
  box.replaceChildren(...lines.map(([cls, text, color]) => {
    const el = document.createElement(cls === 'h2' ? 'h2' : 'div');
    if (cls !== 'h2') el.className = cls;
    if (color) { const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = hexOf(color); el.append(sw); }
    el.append(document.createTextNode(text));
    return el;
  }));
}

function renderQr(msg) {
  $('qr').innerHTML = msg.svg; // SVG wygenerowane przez nasz serwer
  $('url').textContent = msg.url.replace(/^https?:\/\//, '');
  $('net').textContent = {
    online: 'ONLINE: działa z dowolnej sieci, także z danych komórkowych',
    starting: 'Uruchamiam tunel… na razie tylko ta sama sieć Wi-Fi',
    error: 'Tunel nie działa: tylko ta sama sieć Wi-Fi (szczegóły: klawisz D)',
    off: 'Tylko ta sama sieć Wi-Fi (tunel wyłączony)',
  }[msg.tunnel] ?? '';
  $('net').className = msg.tunnel === 'online' ? 'ok' : 'muted';
  $('lan').textContent = msg.tunnel === 'online' ? `W tej samej sieci szybciej: ${msg.lanUrl.replace(/^http:\/\//, '')}` : '';
}

function renderPanel() {
  if (!world) return;
  const sig = state.players.map((p) => `${p.id}${p.nick}${p.color}${p.connected}${p.rtt}`).join('|');
  if (sig === panelSig) return;
  panelSig = sig;
  const box = $('players');
  box.replaceChildren();
  for (const p of state.players) {
    const row = document.createElement('div');
    row.className = 'p' + (p.connected ? '' : ' off');
    const sw = document.createElement('div'); sw.className = 'sw'; sw.style.background = hexOf(p.color);
    const n = document.createElement('div'); n.className = 'n'; n.textContent = p.nick;
    const s = document.createElement('div'); s.className = 's'; s.textContent = p.isBot ? 'bot' : p.connected ? `${p.rtt ?? '–'} ms` : 'rozłączony';
    row.append(sw, n, s);
    box.append(row);
  }
  for (let i = state.players.length; i < world.maxPlayers; i++) {
    const row = document.createElement('div'); row.className = 'p empty'; row.textContent = `wolne miejsce ${i + 1}`; box.append(row);
  }
}

// ---------------------------------------------------------------- klawisze
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  const cmd = (c) => client.send({ t: 'host_cmd', cmd: c });
  if (k === 's') cmd('next');
  else if (k === 'p') cmd(state?.phase.paused ? 'resume' : 'pause');
  else if (k === 'd') { showDebug = !showDebug; $('debug').style.display = showDebug ? 'block' : 'none'; renderer?.setDebug(showDebug); }
  else if (k === 'f') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch((err) => client.log('warn', `fullscreen: ${err.message}`)); }
  else if (k === 'k') cmd('kick_disconnected');
  else if (k === 'r' && confirm('Zresetować grę i wyrzucić wszystkich graczy?')) cmd('reset');
});

// ---------------------------------------------------------------- pętla
let fps = 0, frames = 0, fpsT = performance.now(), lastDebugAt = 0;
const drawErrors = new Set();
function frame(now) {
  requestAnimationFrame(frame);
  frames++;
  if (now - fpsT > 1000) { fps = frames; frames = 0; fpsT = now; }
  try { renderer?.draw(now, state, stateAt); }
  catch (err) {
    if (!drawErrors.has(err.message)) { drawErrors.add(err.message); client.log('error', `błąd rysowania: ${err.message}`, { stack: err.stack }); }
  }
  if (showDebug && now - lastDebugAt > 250) { lastDebugAt = now; renderDebug(now); }
}

function sendShot() {
  // Karta w tle nie dostaje requestAnimationFrame, więc rysujemy klatkę ręcznie.
  try { renderer?.draw(performance.now(), state, stateAt); } catch (err) { client.log('error', `snap: ${err.message}`); }
  client.send({ t: 'shot', data: canvas.toDataURL('image/jpeg', 0.8) });
}

function renderDebug(now) {
  if (!state) return;
  const st = state.stats;
  const head = [
    `FPS ${fps} · stan sprzed ${Math.round(now - stateAt)} ms · faza ${state.phase.id} · takt serwera max ${st.tickMsMax} ms`,
    `połączenia ${st.conns} · wiad. przych. ${st.msgsIn} · wych. ${st.msgsOut} · złe ${st.badMsgs} · za szybkie ${st.tooFast} · uptime ${st.uptimeS}s`,
    `ciepło ${state.eco.heat.toFixed(1)} · wyprodukowano ${state.eco.produced} · magazyn ${state.eco.stored}/${state.eco.planTarget} · węgiel do kotłowni ${state.eco.coalDelivered}`,
    ...state.players.map((p) => `  ${p.nick.padEnd(12)} ${p.isBot ? 'BOT    ' : p.connected ? 'online ' : 'OFFLINE'} rtt ${String(p.rtt ?? '–').padStart(4)}  (${p.x},${p.y}) ${p.facing.padEnd(5)} ręce: ${p.carry ?? '-'}  kop ${p.mineProgress}/${p.minePerCoal}`),
    '', 'Worki i pełne statystyki: /admin', `ostatnie problemy (${problems.length}):`,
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

$('adminUrl').textContent = `${location.origin}/admin`;
loadAssets((level, msg) => client.log(level, msg))
  .then((assets) => {
    renderer = createRenderer(canvas, assets, (level, msg) => client.log(level, msg));
    if (world) renderer.setWorld(world);
    requestAnimationFrame(frame);
  })
  .catch((err) => client.log('error', `nie wczytano grafik: ${err.message}`, { stack: err.stack }));

client.log('info', 'ekran gry załadowany', { w: innerWidth, h: innerHeight, dpr: devicePixelRatio });
