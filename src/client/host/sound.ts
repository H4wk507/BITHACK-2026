// Dźwięk ekranu gry (E6): krótkie efekty 8-bit i cicha muzyka w tle, syntezowane Web Audio API (bez plików i bez zależności).
// Ekran nie zna zasad: efekty wynikają z porównania kolejnych stanów HostState (zmiana fazy, nowy komunikat, węgiel w rękach…).
// Przeglądarka nie pozwala grać bez gestu: AudioContext powstaje dopiero po pierwszym kliknięciu / klawiszu na TV.
// Przycisk z ikoną głośnika (prawy dół planszy) albo klawisz M wycisza / włącza (zapamiętane w localStorage). Każdy efekt wysyła też zdarzenie `norma:sound` (podgląd w testach e2e).
import type { HostState } from '../../shared/protocol.ts';
import { iconEl } from '../common/icons.ts';
import { t } from '../../shared/teksty.ts';

export type Cue = 'faza' | 'alarm' | 'kopanie' | 'stos' | 'kradziez' | 'pogoda' | 'werdykt' | 'ponadNorme';

const MUTE_KEY = 'norma.mute';
const MASTER_GAIN = 0.35;
const MUSIC_GAIN = 0.05; // muzyka bardzo cicho – ma nie zagłuszać prowadzącego
const CUE_GAP_MS = 180; // ten sam efekt najwyżej co tyle (stan przychodzi 20× na sekundę)
const METER_JUMP = 0.02; // skok paska o ≥ 2% maksimum w jednym stanie = coś dorzucono (wolny spadek, np. stygnięcie, ciszej)
const THEFT_RE = /kradzie|ukrad|złodziej|zwędzi|podprowadzi/i;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfx: GainNode | null = null; // efekty (suwak „Efekty”); muzyka idzie osobno (musicBus, fileGain)
let sfxVol = 1;
let noiseBuf: AudioBuffer | null = null;
let muted = readMuted();
let prev: HostState | null = null;
let paused = false;
const lastCueAt = new Map<Cue, number>();
const hint = makeHint();

function readMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}
function saveMuted(): void {
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* prywatne okno – trudno */ }
}

// ------------------------------------------------------------------ przycisk dźwięku (sama ikona)
// Głośnik z falami = gra; przekreślony = cisza (wyciszony albo jeszcze przed pierwszym gestem). Klik przełącza.
function makeHint(): HTMLButtonElement {
  const el = document.createElement('button');
  el.id = 'soundHint';
  el.type = 'button';
  Object.assign(el.style, {
    position: 'fixed', right: '339px', bottom: '12px', // prawy dół planszy, obok panelu bocznego (aside 320 px) – nie na komunikatach
    // Pikselowy przycisk jak reszta ekranu: kwadratowe rogi, gruba ramka, twardy cień; ≥ 44 px pod palec / mysz.
    zIndex: '50', width: '48px', height: '48px', padding: '0', display: 'grid', placeItems: 'center', borderRadius: '0', border: '3px solid #000',
    background: 'var(--panel, #1F150B)', boxShadow: 'inset 0 0 0 2px var(--edge, #3A2A18), 4px 4px 0 #000', cursor: 'pointer',
  });
  el.addEventListener('click', () => { toggleMute(); el.blur(); }); // blur: spacja / Enter nie przełączają przy klawiszach prowadzącego
  const mount = (): void => { document.body.append(el); };
  if (document.body) mount(); else window.addEventListener('DOMContentLoaded', mount, { once: true });
  return el;
}
function updateHint(): void {
  const on = ctx !== null && !muted;
  const ico = iconEl(on ? 'glosnik' : 'wycisz');
  Object.assign(ico.style, { width: '32px', height: '32px' }); // 16×16 w skali 2 – ostre piksele
  hint.replaceChildren(ico);
  const label = on ? t('ekran.dzwiek.wycisz') : t('ekran.dzwiek.wlacz');
  hint.title = label;
  hint.setAttribute('aria-label', label);
  hint.dataset.on = on ? '1' : '0';
}
updateHint();

// ------------------------------------------------------------------ odblokowanie po geście
function unlock(): void {
  if (ctx) return;
  const Ctor = window.AudioContext;
  if (typeof Ctor !== 'function') return;
  try {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_GAIN;
    master.connect(ctx.destination);
    sfx = ctx.createGain();
    sfx.gain.value = sfxVol;
    sfx.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    void ctx.resume().catch(() => undefined);
  } catch { ctx = null; master = null; sfx = null; return; }
  window.removeEventListener('pointerdown', onGesture, true);
  window.removeEventListener('keydown', onGesture, true);
  updateHint();
  syncMusic();
}
function onGesture(e: Event): void {
  // M jako pierwszy klawisz i klik w przycisk dźwięku obsługuje toggleMute() (włącza dźwięk zamiast od razu go wyciszać).
  if (e instanceof KeyboardEvent && e.key.toLowerCase() === 'm') return;
  if (e.target instanceof Element && e.target.closest('#soundHint')) return;
  unlock();
}
window.addEventListener('pointerdown', onGesture, true);
window.addEventListener('keydown', onGesture, true);

/** Klawisz M: wycisz / włącz. Przed pierwszym gestem – włącza dźwięk. */
export function toggleMute(): void {
  if (!ctx) { muted = false; unlock(); }
  else muted = !muted;
  saveMuted();
  if (master && ctx) master.gain.setValueAtTime(muted ? 0 : MASTER_GAIN, ctx.currentTime);
  updateHint();
  syncMusic();
}

// ------------------------------------------------------------------ synteza
type Wave = OscillatorType;
function tone(freq: number, at: number, dur: number, wave: Wave, vol: number, slideTo?: number, out?: AudioNode): void {
  if (!ctx || !master) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(freq, at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out ?? sfx ?? master);
  o.start(at);
  o.stop(at + dur + 0.02);
}
function noise(at: number, dur: number, vol: number, filterFrom: number, filterTo: number, q = 1): void {
  if (!ctx || !master || !noiseBuf) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(filterFrom, at);
  f.frequency.exponentialRampToValueAtTime(filterTo, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.05, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(sfx ?? master);
  src.start(at);
  src.stop(at + dur + 0.02);
}

const N = (semi: number): number => 440 * 2 ** ((semi - 9) / 12) * 2; // semi 0 = C5

const SYNTH: Record<Cue, (t: number) => void> = {
  // zmiana fazy: wesoły pasaż w górę
  faza: (t) => { [0, 4, 7, 12].forEach((s, i) => tone(N(s), t + i * 0.08, 0.14, 'square', 0.25)); },
  // komunikat ostrzegawczy: syrena dwutonowa
  alarm: (t) => { for (let i = 0; i < 3; i++) { tone(880, t + i * 0.24, 0.12, 'square', 0.3); tone(660, t + i * 0.24 + 0.12, 0.12, 'square', 0.3); } },
  // węgiel w rękach: metaliczne „dzyń” kilofa
  kopanie: (t) => { noise(t, 0.04, 0.5, 4000, 3000, 2); tone(1900, t, 0.12, 'triangle', 0.35, 1300); tone(2850, t + 0.01, 0.08, 'square', 0.1); },
  // pasek HUD-u w górę (stos, ciepło): „bloop”
  stos: (t) => { tone(330, t, 0.1, 'square', 0.25, 660); tone(N(7), t + 0.09, 0.1, 'square', 0.2); },
  // stos doszedł do kreski „ponad normę” (serwer: marks[].reached): fanfara – pasaż w górę i trzymany akord
  ponadNorme: (t) => {
    [0, 4, 7, 12, 16].forEach((s, i) => tone(N(s), t + i * 0.07, 0.12, 'square', 0.25));
    for (const s of [12, 16, 19]) tone(N(s), t + 0.4, 0.55, 'square', 0.18);
    tone(N(0) / 2, t + 0.4, 0.55, 'triangle', 0.4);
  },
  // kradzież: skradające się zejście chromatyczne
  kradziez: (t) => { [12, 11, 10, 9, 3].forEach((s, i) => tone(N(s) / 2, t + i * 0.07, 0.09, 'sawtooth', 0.18)); },
  // zmiana pogody: szum wiatru przelatujący przez filtr
  pogoda: (t) => { noise(t, 1.2, 0.45, 300, 2400, 3); noise(t + 0.3, 0.9, 0.25, 2000, 400, 4); },
  // werdykt: werbel narastający + uderzenie
  werdykt: (t) => {
    let at = t;
    for (let i = 0; i < 14; i++) { noise(at, 0.05, 0.15 + i * 0.03, 1800, 1500, 1); at += 0.09 - i * 0.004; }
    tone(110, at, 0.5, 'square', 0.4, 55);
    noise(at, 0.35, 0.6, 900, 200, 0.7);
  },
};

export function play(cue: Cue): void {
  const now = performance.now();
  if (now - (lastCueAt.get(cue) ?? -Infinity) < CUE_GAP_MS) return;
  lastCueAt.set(cue, now);
  const audible = !!ctx && !muted;
  window.dispatchEvent(new CustomEvent('norma:sound', { detail: { cue, audible } }));
  if (!audible || !ctx) return;
  try { SYNTH[cue](ctx.currentTime + 0.01); } catch { /* dźwięk nigdy nie psuje ekranu */ }
}

// ------------------------------------------------------------------ muzyka w tle: cichy arpeggiator (pętla 4 akordy)
const CHORDS = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]]; // C – a – F – G
const STEP_S = 0.16;
let musicTimer = 0;
let musicNext = 0;
let musicStep = 0;
let musicBus: GainNode | null = null;

/** Głośność melodii (arpeggiatora) z suwaka „Muzyka”: 50% = MUSIC_GAIN, 0% = cisza (melodia stoi). */
const arpGain = (): number => (MUSIC_GAIN / MASTER_GAIN) * (fileMusicVol / 0.5);
function syncMusic(): void {
  syncFileMusic();
  const want = !!ctx && !muted && !paused && fileMusicVol > 0;
  if (want && !musicTimer && ctx && master) {
    musicBus = ctx.createGain();
    musicBus.gain.value = arpGain();
    musicBus.connect(master);
    musicNext = ctx.currentTime + 0.1;
    musicTimer = window.setInterval(scheduleMusic, 100);
  } else if (!want && musicTimer) {
    window.clearInterval(musicTimer);
    musicTimer = 0;
    musicBus?.disconnect();
    musicBus = null;
  }
}
// ------------------------------------------------------------------ muzyka z pliku (main.ts: bg_tba.wav)
// Pobierana dopiero po geście i bez wyciszenia, w całości (fetch → decodeAudioData), pętla przez `master`, więc M ją wycisza.
// Błąd pobrania / dekodowania = brak muzyki z pliku (ostrzeżenie w konsoli), gra toczy się dalej.
let fileMusicUrl: string | null = null;
let fileMusicVol = 0.5;
let fileGain: GainNode | null = null;
let fileState: 'idle' | 'loading' | 'playing' | 'failed' = 'idle';

/** Ustaw plik muzyki w tle i głośność 0..1 (jak `<audio>.volume`); zagra po geście. Suwak „Muzyka” = cała muzyka: plik i melodia. */
export function setFileMusic(url: string, volume: number): void {
  fileMusicUrl = url;
  setFileMusicVolume(volume);
  syncFileMusic();
}
/** Głośność efektów 0..1 (suwak „Efekty” w USTAWIENIACH): 100% = pełna głośność efektów, 0% = same efekty cicho, muzyka gra dalej. */
export function setSfxVolume(volume: number): void {
  sfxVol = Math.min(1, Math.max(0, volume));
  if (sfx && ctx) sfx.gain.setValueAtTime(sfxVol, ctx.currentTime);
}
export function setFileMusicVolume(volume: number): void {
  fileMusicVol = Math.min(1, Math.max(0, volume));
  if (fileGain) fileGain.gain.value = fileMusicVol / MASTER_GAIN;
  if (musicBus) musicBus.gain.value = arpGain();
  syncMusic(); // 0% zatrzymuje melodię, powrót z 0% ją wznawia
}
function syncFileMusic(): void {
  if (!ctx || !master || muted || !fileMusicUrl || fileState !== 'idle') return;
  fileState = 'loading';
  const c = ctx;
  const out = master;
  fetch(fileMusicUrl)
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
    .then((data) => c.decodeAudioData(data))
    .then((buf) => {
      fileGain = c.createGain();
      fileGain.gain.value = fileMusicVol / MASTER_GAIN; // master ściszy o MASTER_GAIN – suwak = głośność bezwzględna
      fileGain.connect(out);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(fileGain);
      src.start();
      fileState = 'playing';
    })
    .catch((err: unknown) => {
      fileState = 'failed';
      console.warn(`muzyka w tle niedostępna: ${err instanceof Error ? err.message : String(err)}`);
    });
}

function scheduleMusic(): void {
  if (!ctx || !musicBus) return;
  while (musicNext < ctx.currentTime + 0.3) {
    const chord = CHORDS[Math.floor(musicStep / 8) % CHORDS.length] ?? [0, 4, 7];
    const pat = [0, 1, 2, 1, 0, 1, 2, 3];
    const idx = pat[musicStep % 8] ?? 0;
    const semi = idx === 3 ? (chord[0] ?? 0) + 12 : chord[idx] ?? 0;
    tone(N(semi), musicNext, STEP_S * 0.9, 'square', 0.5, undefined, musicBus);
    if (musicStep % 4 === 0) tone(N((chord[0] ?? 0) - 24), musicNext, STEP_S * 3.5, 'triangle', 0.8, undefined, musicBus);
    musicNext += STEP_S;
    musicStep++;
  }
}

// ------------------------------------------------------------------ efekty z różnicy stanów
/** Wołane przy każdym stanie z serwera: porównuje z poprzednim i gra efekty. */
export function onState(s: HostState): void {
  const p = prev;
  prev = s;
  if (paused !== s.phase.paused) { paused = s.phase.paused; syncMusic(); }
  if (!p) return; // pierwszy stan po połączeniu: nic nie „wydarzyło się”

  if (s.phase.id !== p.phase.id) play(s.phase.id === 'werdykt' ? 'werdykt' : 'faza');

  const oldToasts = new Set(p.toasts.map((t) => t.id));
  for (const t of s.toasts) {
    if (oldToasts.has(t.id)) continue;
    if (THEFT_RE.test(t.text)) play('kradziez');
    else if (t.tone === 'warn') play('alarm');
  }

  const before = new Map(p.players.map((pl) => [pl.id, pl.carrySprite]));
  if (s.players.some((pl) => pl.carrySprite === 'item.coal' && before.has(pl.id) && before.get(pl.id) !== 'item.coal')) play('kopanie');

  if (s.phase.id === p.phase.id) {
    s.hud.meters.forEach((m, i) => {
      const o = p.hud.meters[i];
      if (!o || o.label !== m.label) return;
      // Serwer oznaczył kreskę jako osiągniętą („ponad normę”, raz na dzień) = fanfara zamiast zwykłego „bloop”.
      if (m.marks.some((k, j) => k.reached === true && o.marks[j]?.reached !== true)) play('ponadNorme');
      else if (m.value - o.value >= METER_JUMP * m.max) play('stos');
    });
  }

  if (s.weatherFx !== p.weatherFx) play('pogoda');
}
