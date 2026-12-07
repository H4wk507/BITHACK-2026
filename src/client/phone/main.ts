// Telefon: profil (nick, kolor, elf albo Lud) i ekrany przysyłane przez serwer.
import { COLOR_IDS, COLORS, NICK_MAX, type ColorId, type Role } from '../../shared/constants.ts';
import { PhoneServerMessageSchema, type PhoneServerMessage } from '../../shared/protocol.ts';
import type { PhoneScreen } from '../../shared/screens.ts';
import { t } from '../../shared/teksty.ts';
import { iconEl, setIconText } from '../common/icons.ts';
import { $, createClient, deviceToken } from '../common/net.ts';
import { applyTexts } from '../common/teksty.ts';
import { renderCard } from './screens/card.ts';
import { renderChoice } from './screens/choice.ts';
import { setupDpad } from './screens/dpad.ts';
import { holdsScreens, renderMinigame, unmountMinigame } from './screens/minigame.ts';

applyTexts(); // teksty strony (data-t w join.html) z content/teksty/telefon.json
const token = deviceToken();
(document.getElementById('nick') as HTMLInputElement).value = sessionStorage.getItem('norma_nick') ?? '';

/** Kolor zapamiętany w przeglądarce (sprawdzony, a nie rzutowany: mogą tam być stare dane). */
function savedColor(): ColorId | null {
  const c = sessionStorage.getItem('norma_color');
  return COLOR_IDS.find((id) => id === c) ?? null;
}
const st: { colors: { id: ColorId; hex: string; name: string }[]; taken: ColorId[]; selColor: ColorId | null; joined: boolean; screen: PhoneScreen | null; endsAt: number | null; pausedMs: number | null } = {
  colors: [], taken: [], selColor: savedColor(), joined: false, screen: null, endsAt: null, pausedMs: null,
};

const buzz = (p: number | number[]): void => { try { navigator.vibrate?.(p); } catch { /* brak wibracji */ } };
const show = (id: string): void => { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); };

const client = createClient<PhoneServerMessage>({
  who: `phone:${token.slice(0, 6)}`,
  schema: PhoneServerMessageSchema,
  hello: () => ({ t: 'hello', role: 'player', token, ua: navigator.userAgent }),
  onStatus: (s, retry) => {
    $('dot').className = `dot ${s}`;
    document.body.dataset.net = s; // w poziomie belka jest schowana: stan połączenia pokazuje nagłówek (join.html)
    $('status').textContent = s === 'open' ? t('telefon.polaczenie.polaczono')
      : s === 'connecting' ? (retry ? t('telefon.polaczenie.laczePonownie', { n: retry }) : t('telefon.polaczenie.laczenie'))
      : t('telefon.polaczenie.rozlaczono');
  },
  onReplaced: () => message(t('telefon.polaczenie.otwarteGdzieIndziejTytul'), t('telefon.polaczenie.otwarteGdzieIndziejTekst')),
  onMessage,
});
const dpad = setupDpad(client, buzz);

if (new URLSearchParams(location.search).has('debug')) {
  $('debug').style.display = 'block';
  client.onDebug((lines) => { $('debug').textContent = lines.join('\n'); });
}

function onMessage(msg: PhoneServerMessage): void {
  switch (msg.t) {
    case 'lobby':
      // Serwer nas nie zna (nowe urządzenie, reset, usunięcie): wracamy do profilu.
      st.joined = false;
      st.colors = msg.colors;
      st.taken = msg.taken;
      $('count').textContent = msg.phase !== 'lobby'
        ? t('telefon.dolacz.licznikElfowPartiaTrwa', { n: msg.elves, max: msg.maxElves })
        : t('telefon.dolacz.licznikElfow', { n: msg.elves, max: msg.maxElves });
      $('go').style.display = msg.canJoinAsElf ? '' : 'none';
      unmountMinigame();
      show('s-profile');
      renderColors();
      break;
    case 'joined':
      st.joined = true;
      sessionStorage.setItem('norma_nick', msg.nick);
      sessionStorage.setItem('norma_color', msg.color);
      $('err').textContent = '';
      show('s-game');
      break;
    case 'screen': renderScreen(msg.screen); break;
    case 'error':
      $('err').textContent = msg.msg;
      client.log('warn', `błąd od serwera: ${msg.code} ${msg.msg}`);
      break;
    case 'full': $('err').textContent = t('telefon.dolacz.brakMiejsc', { max: msg.maxElves }); break;
    case 'bump': buzz([30, 40, 30]); shake($('s-game')); break;
    case 'buzz': buzz(msg.ms); break;
    case 'reset': st.joined = false; sessionStorage.removeItem('norma_color'); st.selColor = null; unmountMinigame(); show('s-profile'); break;
    case 'ping': if (msg.rtt !== null) $('ping').textContent = t('telefon.polaczenie.ping', { ms: msg.rtt }); break;
  }
}

function message(title: string, text: string): void { $('msgTitle').textContent = title; $('msgText').textContent = text; show('s-msg'); }

/** Ekran od serwera, który przyszedł w trakcie animacji sukcesu minigierki (rysowany po niej; liczy się najnowszy). */
let heldScreen: PhoneScreen | null = null;
const flushHeld = (): void => { const s = heldScreen; heldScreen = null; if (s) renderScreen(s); };

function renderScreen(s: PhoneScreen): void {
  if (holdsScreens()) { heldScreen = s; return; }
  heldScreen = null;
  st.screen = s;
  st.joined = true;
  show('s-game');
  const h = s.header;
  document.documentElement.style.setProperty('--me', COLORS[h.color].hex);
  setIconText($('hPhase'), h.title);
  setIconText($('hInfo'), h.info);
  st.endsAt = h.remainingMs === null ? null : performance.now() + h.remainingMs;
  st.pausedMs = h.paused ? h.remainingMs : null; // pauza: zegar stoi
  tickTimer();
  for (const k of ['dpad', 'choice', 'card', 'minigame'] as const) $(`c-${k}`).style.display = k === s.body.kind ? 'flex' : 'none';
  if (s.body.kind !== 'minigame') unmountMinigame();
  if (s.body.kind !== 'dpad') dpad.releaseAll();
  switch (s.body.kind) {
    case 'dpad': dpad.render(s.body); break;
    case 'choice': renderChoice(s.body, client, buzz); break;
    case 'card': renderCard(s.body); break;
    case 'minigame': renderMinigame(s.body, client, buzz, flushHeld); break;
  }
}

function tickTimer(): void {
  if (st.pausedMs !== null) {
    const txt = ` ${Math.ceil(st.pausedMs / 1000)}`;
    if ($('hTime').textContent !== txt || !$('hTime').querySelector('.px-ico')) $('hTime').replaceChildren(iconEl('pauza'), txt);
    return;
  }
  $('hTime').textContent = st.endsAt === null ? '' : `${Math.max(0, Math.ceil((st.endsAt - performance.now()) / 1000))}`;
}
setInterval(tickTimer, 250);

// ------------------------------------------------------------------ profil
function renderColors(): void {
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
const nickInput = $<HTMLInputElement>('nick');
nickInput.maxLength = NICK_MAX;
function validate(): void {
  const ok = nickInput.value.trim().length > 0 && st.selColor !== null;
  $<HTMLButtonElement>('go').disabled = !ok;
  $<HTMLButtonElement>('goLud').disabled = !ok;
}
nickInput.addEventListener('input', validate);
nickInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') nickInput.blur(); });
const join = (role: Role): void => {
  if (!st.selColor) return;
  if (!client.send({ t: 'profile', nick: nickInput.value, color: st.selColor, role })) $('err').textContent = t('telefon.dolacz.brakPolaczenia');
};
$('go').addEventListener('click', () => join('elf'));
$('goLud').addEventListener('click', () => join('lud'));

// ------------------------------------------------------------------ blokady gestów i klawiatura (test na laptopie)
document.addEventListener('touchmove', (e) => { if ((e.target as HTMLElement).closest('#s-game')) e.preventDefault(); }, { passive: false });
// iPhone Safari ignoruje user-scalable=no (od iOS 10), więc blokujemy powiększanie sami:
// gesty szczypania (gesture*) i dotyk dwoma palcami; podwójne tapnięcie wyłącza touch-action w join.html
// (manipulation na całej stronie, none na ekranie gry).
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
// Podwójne tapnięcie: touch-action:none na całym ekranie gry (join.html) + blokada domyślnego dblclick.
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
// Gdyby iPhone jednak coś powiększył lub przewinął (obrót, powrót do karty, klawiatura): wracamy do skali 1 i (0, 0).
// Podmiana treści meta viewport (na równoważną) zmusza Safari do ponownego przeliczenia skali.
const viewportMeta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
let viewportFlip = false;
function resetZoom(): void {
  if (document.activeElement instanceof HTMLInputElement) return; // nie przeszkadzamy w pisaniu nicku
  if (viewportMeta) {
    viewportFlip = !viewportFlip;
    viewportMeta.content = viewportMeta.content.replace(/maximum-scale=1(\.0)?/, viewportFlip ? 'maximum-scale=1.0' : 'maximum-scale=1');
  }
  window.scrollTo(0, 0);
}
window.addEventListener('orientationchange', () => { resetZoom(); setTimeout(resetZoom, 300); });
window.addEventListener('pageshow', resetZoom);
document.addEventListener('visibilitychange', () => { if (!document.hidden) resetZoom(); });
window.visualViewport?.addEventListener('resize', () => {
  if ($('s-game').classList.contains('on') && (window.visualViewport?.scale ?? 1) > 1.01) resetZoom();
});
document.addEventListener('contextmenu', (e) => { if ((e.target as HTMLElement).closest('#s-game')) e.preventDefault(); });
window.addEventListener('keydown', (e) => {
  if (!$('s-game').classList.contains('on')) return;
  const dir = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as const)[e.key as 'ArrowUp'];
  if (dir) { e.preventDefault(); client.send({ t: 'move', dir }); }
  if (e.key === ' ') { e.preventDefault(); client.send({ t: 'action' }); }
  const n = Number(e.key);
  const body = st.screen?.body;
  if (n >= 1 && body?.kind === 'choice') { const o = body.options[n - 1]; if (o) client.send({ t: 'choose', id: o.id }); }
});

function shake(el: HTMLElement): void { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

client.log('info', 'telefon załadowany', { w: innerWidth, h: innerHeight, dpr: devicePixelRatio, touch: 'ontouchstart' in window });
