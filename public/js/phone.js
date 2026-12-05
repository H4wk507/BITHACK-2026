// Kontroler na telefonie. Profil (nick, kolor) jest lokalny; resztę ekranów wybiera serwer:
// 'dpad' (krzyżak + AKCJA z podpisem), 'choice' (lista przycisków), 'card' (komunikat).
import { createClient, randomToken } from './net.js';

const $ = (id) => document.getElementById(id);

// Token w sessionStorage: przeżywa odświeżenie i wygaszenie ekranu; każda karta to osobny gracz (testy na laptopie).
const token = sessionStorage.getItem('norma_token') || randomToken();
sessionStorage.setItem('norma_token', token);
$('nick').value = sessionStorage.getItem('norma_nick') || '';

const st = { colors: [], taken: [], selColor: sessionStorage.getItem('norma_color'), joined: false, screen: null, endsAt: null, myColor: null };

const client = createClient({
  role: 'player',
  who: `phone:${token.slice(0, 6)}`,
  onStatus: (s, retry) => {
    $('dot').className = `dot ${s}`;
    $('status').textContent = { open: 'połączono', connecting: retry ? `łączę ponownie (${retry})…` : 'łączenie…', closed: 'rozłączono' }[s];
  },
  onMessage,
});

if (new URLSearchParams(location.search).has('debug')) {
  $('debug').style.display = 'block';
  client.onDebug((lines) => { $('debug').textContent = lines.join('\n'); });
}

const show = (id) => { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); };

function onMessage(msg) {
  switch (msg.t) {
    case '_open': client.hello({ token }); break;
    case 'lobby':
      st.colors = msg.colors; st.taken = msg.taken;
      $('count').textContent = `Graczy: ${msg.count}/${msg.maxPlayers}` + (msg.phase !== 'lobby' ? ' · partia trwa, dołączysz w następnej' : '');
      if (!st.joined) { show('s-profile'); renderColors(); }
      break;
    case 'joined':
      st.joined = true;
      sessionStorage.setItem('norma_nick', msg.you.nick);
      sessionStorage.setItem('norma_color', msg.you.color);
      $('err').textContent = '';
      show('s-game');
      break;
    case 'screen': renderScreen(msg.screen); break;
    case 'error':
      $('err').textContent = msg.msg;
      client.log('warn', `błąd od serwera: ${msg.code} ${msg.msg}`);
      if (msg.code === 'not_joined') { st.joined = false; show('s-profile'); }
      break;
    case 'full': message('Gra pełna', `Wszystkie ${msg.maxPlayers} miejsca są zajęte.`); break;
    case 'bump': buzz([30, 40, 30]); shake($('c-dpad').style.display !== 'none' ? $('dpad') : $('s-game')); break;
    case 'buzz': buzz(msg.ms); break;
    case 'reset': st.joined = false; sessionStorage.removeItem('norma_color'); st.selColor = null; show('s-profile'); break;
    case '_replaced': message('Otwarte gdzie indziej', 'Ten gracz steruje teraz z innej karty lub urządzenia. Odśwież, żeby przejąć.'); break;
    case 'ping': if (msg.rtt != null) $('ping').textContent = `${msg.rtt} ms`; break;
  }
}

function message(title, text) { $('msgTitle').textContent = title; $('msgText').textContent = text; show('s-msg'); }

// ---------------------------------------------------------------- ekrany z serwera
const ITEM = { coal: '⬛ węgiel', gift: '🎁 prezent' };

function renderScreen(s) {
  st.screen = s;
  st.joined = true;
  show('s-game');
  const h = s.header;
  const color = st.colors.find((c) => c.id === h.color)?.hex ?? colorFallback(h.color);
  document.documentElement.style.setProperty('--me', color);
  $('hPhase').textContent = h.title;
  $('hInv').textContent = `${h.day ? `dzień ${h.day}/${h.days} · ` : ''}${h.carry ? ITEM[h.carry] : 'puste ręce'} · worek ${h.sack}`;
  st.endsAt = h.remainingMs == null ? null : performance.now() + h.remainingMs;
  tickTimer();

  for (const c of ['dpad', 'choice', 'card']) $(`c-${c}`).style.display = c === s.kind ? (c === 'dpad' ? 'contents' : 'flex') : 'none';
  if (s.kind === 'dpad') {
    $('act').textContent = s.label ?? 'AKCJA';
    $('act').classList.toggle('off', /PEŁNE|ZAMARZ|CUDZA|POTRZEBNY|PUDŁO/.test(s.label ?? ''));
    $('hint').textContent = s.hint ?? '';
  } else if (s.kind === 'choice') {
    releaseAll();
    $('chTitle').textContent = s.title ?? '';
    $('chText').textContent = s.text ?? '';
    const box = $('options');
    box.className = s.row ? 'row' : '';
    box.replaceChildren(...s.options.map((o) => {
      const b = document.createElement('button');
      if (o.color) { const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = colorFallback(o.color); b.append(sw); }
      b.append(document.createTextNode(o.label));
      if (s.selected === o.id) b.classList.add('sel');
      b.addEventListener('click', () => { client.send({ t: 'choose', id: o.id }); buzz(20); });
      return b;
    }));
  } else if (s.kind === 'card') {
    releaseAll();
    $('cardTitle').textContent = s.title ?? '';
    $('cardText').textContent = s.text ?? '';
  }
}

function colorFallback(id) {
  return st.colors.find((c) => c.id === id)?.hex
    ?? { red: '#e5484d', blue: '#3e8ed0', green: '#46a758', yellow: '#f5c518', purple: '#8e4ec6', orange: '#f76b15', pink: '#e93d82', cyan: '#12a594' }[id] ?? '#888';
}

function tickTimer() {
  $('hTime').textContent = st.endsAt == null ? '' : `${Math.max(0, Math.ceil((st.endsAt - performance.now()) / 1000))}`;
}
setInterval(tickTimer, 250);

// ---------------------------------------------------------------- profil
function renderColors() {
  const box = $('colors');
  box.replaceChildren();
  for (const c of st.colors) {
    const b = document.createElement('button');
    b.style.background = c.hex;
    b.title = c.name;
    b.disabled = st.taken.includes(c.id);
    if (b.disabled && st.selColor === c.id) st.selColor = null;
    if (st.selColor === c.id) b.classList.add('sel');
    b.addEventListener('click', () => { st.selColor = c.id; renderColors(); });
    box.append(b);
  }
  validate();
}
function validate() { $('go').disabled = !($('nick').value.trim() && st.selColor); }
$('nick').addEventListener('input', validate);
$('nick').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('nick').blur(); });
$('go').addEventListener('click', () => {
  if (!client.send({ t: 'profile', nick: $('nick').value, color: st.selColor })) $('err').textContent = 'Brak połączenia z serwerem, próbuję ponownie…';
});

// ---------------------------------------------------------------- krzyżak i AKCJA
// Przytrzymanie strzałki powtarza krok: pierwszy od razu, kolejne co REPEAT_MS po krótkiej przerwie.
const REPEAT_DELAY_MS = 260;
const REPEAT_MS = 150;
const held = new Map();

function press(btn, pointerId) {
  release(pointerId);
  btn.classList.add('down-pressed');
  const fire = () => { client.send({ t: 'move', dir: btn.dataset.dir }); buzz(6); };
  fire();
  const h = { btn, timer: setTimeout(function again() { fire(); h.timer = setTimeout(again, REPEAT_MS); }, REPEAT_DELAY_MS) };
  held.set(pointerId, h);
}
function release(pointerId) {
  const h = held.get(pointerId);
  if (!h) return;
  clearTimeout(h.timer);
  h.btn.classList.remove('down-pressed');
  held.delete(pointerId);
}
function releaseAll() { for (const id of [...held.keys()]) release(id); }

for (const btn of document.querySelectorAll('#dpad .dir')) {
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch {} press(btn, e.pointerId); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, (e) => release(e.pointerId));
}
const act = $('act');
act.addEventListener('pointerdown', (e) => { e.preventDefault(); act.classList.add('down-pressed'); client.send({ t: 'tap' }); buzz(12); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) act.addEventListener(ev, () => act.classList.remove('down-pressed'));
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
window.addEventListener('blur', releaseAll);
document.addEventListener('touchmove', (e) => { if (e.target.closest('#s-game')) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => { if (e.target.closest('#s-game')) e.preventDefault(); });

// Klawiatura (test na laptopie): strzałki = krzyżak w układzie planszy, spacja = AKCJA, 1-9 = wybór.
window.addEventListener('keydown', (e) => {
  if (!$('s-game').classList.contains('on')) return;
  const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
  if (dir) { e.preventDefault(); client.send({ t: 'move', dir }); }
  if (e.key === ' ') { e.preventDefault(); client.send({ t: 'tap' }); }
  const n = Number(e.key);
  if (n >= 1 && st.screen?.kind === 'choice' && st.screen.options[n - 1]) client.send({ t: 'choose', id: st.screen.options[n - 1].id });
});

function buzz(pattern) { try { navigator.vibrate?.(pattern); } catch {} }
function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

client.log('info', 'kontroler załadowany', { w: innerWidth, h: innerHeight, dpr: devicePixelRatio, touch: 'ontouchstart' in window });
