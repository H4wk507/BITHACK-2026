// Elementy HUD-u i paneli ekranu gry czytelne z 3 m (E1, E3): cel dnia z medalami progów, kolor ciepła, tabela wyników.
// Tylko rysowanie tego, co przysłał serwer – bez zasad gry.
import { COLORS } from '../../shared/constants.ts';
import type { HudMeter, Panel } from '../../shared/screens.ts';
import { appendIconText, iconEl, setIconText } from '../common/icons.ts';

const SEP = ' · ';

// ------------------------------------------------------------------ HUD: pasek

/** Kolor paska ciepła wg wartości: zimny niebieski → pomarańcz → czerwień. */
const HEAT_STOPS: [number, number, number][] = [[62, 142, 208], [247, 107, 21], [229, 72, 77]];
export function heatColor(ratio: number): string {
  const r = Math.max(0, Math.min(1, ratio)) * (HEAT_STOPS.length - 1);
  const i = Math.min(HEAT_STOPS.length - 2, Math.floor(r));
  const a = HEAT_STOPS[i], b = HEAT_STOPS[i + 1];
  if (!a || !b) return 'rgb(62, 142, 208)';
  const t = r - i;
  const c = a.map((v, k) => Math.round(v + ((b[k] ?? v) - v) * t));
  return `rgb(${c.join(', ')})`;
}

/** Miernik ciepła = ton „warm” / „cold” (serwer przełącza je wg wartości): rysujemy go jako pierścień, kolor wg wypełnienia. */
const isHeat = (m: HudMeter): boolean => m.tone === 'warm' || m.tone === 'cold';

// ------------------------------------------------------------------ HUD: pierścień ciepła (decyzja: docs/decisions/design/2026-12-07-hud-budzik-pierscien.md)

/** Rozmiar pierścienia w pikselach rysunku (na ekranie skala całkowita: 2× przy 1280, 3× przy 1920). */
export const RING_PX = 32;
/** Poniżej tego wypełnienia zamiast płomienia śnieżynka – fabryka marznie. */
const RING_COLD = 0.15;
const FLAME = ['.....y.....', '....yy.....', '....yyo....', '...yyoo....', '...yoooy...', '..yoorooy..', '..yorrroy..', '.yorrRrroy.', '.yorRRRroy.', '.yorRRRroy.', '..yorRroy..', '...yoooy...'];
const FLAME_INK: Record<string, string> = { y: '#ffd34d', o: '#ff9a1f', r: '#e0442b', R: '#ffef9a' };

/** Pierścień ciepła: wypełnia się zgodnie z ruchem wskazówek od góry, w środku płomień rośnie z ciepłem (przy mrozie śnieżynka). */
export function drawHeatRing(cv: HTMLCanvasElement, ratio: number): void {
  const c = cv.getContext('2d');
  if (!c) return;
  const N = RING_PX, cx = N / 2, cy = N / 2;
  const h = Math.max(0, Math.min(1, ratio));
  c.clearRect(0, 0, N, N);
  const px = (x: number, y: number, col: string): void => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };
  const color = heatColor(h);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
    if (d > 15.6) continue;
    let turn = Math.atan2(dy, dx) + Math.PI / 2; // 0 = góra, zgodnie z ruchem wskazówek
    if (turn < 0) turn += Math.PI * 2;
    const on = turn / (Math.PI * 2) <= h && h > 0;
    const gloss = d > 13.4 && dy < 0; // połysk na górnej krawędzi pierścienia
    if (d > 14.6) px(x, y, '#000');
    else if (d > 10.2) { px(x, y, on ? color : gloss ? '#4a3620' : '#3A2A18'); if (on && gloss) px(x, y, '#ffffff59'); }
    else if (d > 9.6) px(x, y, '#000');
    else px(x, y, '#1F150B');
  }
  if (h <= RING_COLD) {
    const ice = '#bfe6ff';
    for (let i = -4; i <= 4; i++) { px(cx + i, cy, ice); px(cx, cy + i, ice); }
    for (let i = -3; i <= 3; i++) { px(cx + i, cy + i, ice); px(cx + i, cy - i, ice); }
    px(cx, cy, '#ffffff');
    return;
  }
  const sc = 0.55 + 0.5 * h, rows = FLAME.length, cols = FLAME[0]?.length ?? 0;
  const left = Math.round(cx - (cols * sc) / 2), top = 23 - Math.round(rows * sc);
  for (let yy = 0; yy < Math.round(rows * sc); yy++) for (let xx = 0; xx < Math.round(cols * sc); xx++) {
    const ink = FLAME_INK[FLAME[Math.floor(yy / sc)]?.[Math.floor(xx / sc)] ?? '.'];
    if (ink) px(left + xx, top + yy, ink);
  }
}

function buildHeatRing(m: HudMeter, ratio: number): HTMLElement {
  const box = document.createElement('div');
  box.className = 'box meter heat';
  box.title = m.text; // liczby nie pokazujemy (decyzja), ale zostają dla myszki i czytników
  const cv = document.createElement('canvas');
  cv.className = 'ring';
  cv.width = RING_PX; cv.height = RING_PX;
  cv.dataset['fill'] = String(Math.round(ratio * 100));
  drawHeatRing(cv, ratio);
  const name = document.createElement('span'); name.className = 'name'; setIconText(name, m.label);
  box.append(cv, name);
  return box;
}

/** Pierwszy wiersz miernika: nazwa (i nagroda w drugiej linii) po lewej, duża liczba po prawej. */
function buildLabel(m: HudMeter): HTMLElement {
  const lbl = document.createElement('div');
  lbl.className = 'lbl';
  // „CEL DNIA · ponad normę: Drugi wagonik” → dwie linie obok dużej liczby (nic nie ucinamy w połowie zdania).
  const [head = '', ...rest] = m.label.split(SEP);
  const name = document.createElement('span'); name.className = 'name'; setIconText(name, head);
  if (rest.length) { const sub = document.createElement('span'); sub.className = 'sub'; setIconText(sub, rest.join(SEP)); name.append(sub); }
  const val = document.createElement('b'); val.className = 'val'; setIconText(val, m.text);
  lbl.append(name, val);
  return lbl;
}

export function buildMeter(m: HudMeter): HTMLElement {
  const ratio = m.max > 0 ? m.value / m.max : 0;
  if (isHeat(m)) return buildHeatRing(m, ratio);
  if (m.marks.length > 0) return buildGoal(m);
  const box = document.createElement('div');
  box.className = 'box meter';
  const track = document.createElement('div'); track.className = 'track';
  const fill = document.createElement('div'); fill.className = `fill ${m.tone}`; fill.style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`;
  track.append(fill);
  box.append(buildLabel(m), track);
  return box;
}

// ------------------------------------------------------------------ HUD: cel dnia z medalami (decyzja: docs/decisions/design/2026-12-07-cel-dnia-medale.md)

/**
 * Cel z progami: pasek z klocków – jeden klocek = jeden prezent – pocięty progami na odcinki (do normy, ponad normę, nad górną kreską).
 * Między odcinkami stoi medal progu: liczba, a po osiągnięciu ptaszek (ostatni próg: gwiazda). Podpisy progów pod medalami.
 * Medal zajmuje miejsce między odcinkami (nie zasłania klocków), więc próg wypada dokładnie na granicy klocków.
 */
function buildGoal(m: HudMeter): HTMLElement {
  const box = document.createElement('div');
  box.className = 'box meter goal';
  const marks = [...m.marks].sort((a, b) => a.at - b.at);
  const total = Math.max(1, Math.round(m.max));
  const lit = Math.max(0, Math.min(total, Math.floor(m.value)));
  const bar = document.createElement('div'); bar.className = 'gbar'; bar.dataset['cells'] = String(total);
  const lbls = document.createElement('div'); lbls.className = 'mlbls';
  let from = 0;
  const seg = (to: number, i: number): void => {
    if (to <= from) return;
    const s = document.createElement('div');
    // Pierwszy odcinek w kolorze tonu (brąz → zielony po normie), dalsze złote; za ostatnim progiem – jaśniejsze złoto.
    s.className = `seg ${i === 0 ? m.tone : i >= marks.length ? 'gold over' : 'gold'}`;
    for (let k = from; k < to; k++) { const c = document.createElement('i'); c.className = k < lit ? 'cell on' : 'cell'; s.append(c); }
    bar.append(s);
    from = to;
  };
  marks.forEach((mk, i) => {
    seg(Math.max(0, Math.min(total, Math.round(mk.at))), i);
    const hit = mk.reached === true || m.value >= mk.at;
    const top = marks.length > 1 && i === marks.length - 1;
    const st = hit ? (top ? ' gold' : ' hit') : '';
    const med = document.createElement('div'); med.className = `med${st}`; med.dataset['at'] = String(mk.at);
    if (hit) med.append(iconEl(top ? 'gwiazda' : 'ptaszek')); else med.textContent = String(mk.at);
    bar.append(med);
    const l = document.createElement('span'); l.className = `mlbl${st}`; appendIconText(l, mk.label);
    lbls.append(l);
  });
  seg(total, marks.length);
  box.append(buildLabel(m), bar, lbls);
  return box;
}

/**
 * Rozkład paska celu w pikselach: wszystkie klocki tej samej, całkowitej szerokości (przegródki równo co prezent),
 * pasek kończy się równo z liczbą celu po prawej. Resztę szerokości (mniej niż jeden klocek na prezent) dostają marginesy medali.
 * Podpisy: każdy pod środkiem swojego medalu, nie wychodzi za pasek; gdy dwa by się stykały, wcześniejszy ustępuje w lewo.
 * Liczymy raz po zmianie HUD-u i przy resize.
 */
export function layoutMarks(root: HTMLElement): void {
  for (const bar of root.querySelectorAll<HTMLElement>('.gbar')) {
    const cells = Math.max(1, Number(bar.dataset['cells'] ?? 1));
    const segs = [...bar.querySelectorAll<HTMLElement>('.seg')];
    const meds = [...bar.querySelectorAll<HTMLElement>('.med')];
    const sc = segs[0] ? getComputedStyle(segs[0]) : null;
    const div = sc ? parseFloat(sc.columnGap) || 0 : 0; // przegródka między klockami
    const bw = sc ? parseFloat(sc.borderLeftWidth) || 0 : 0;
    bar.style.paddingLeft = '0px';
    const W = bar.clientWidth;
    const medW = meds[0]?.offsetWidth ?? 0;
    const fixed = meds.length * medW + segs.reduce((a, s) => a + 2 * bw + Math.max(0, s.children.length - 1) * div, 0);
    const cw = Math.max(2, Math.floor((W - fixed) / cells));
    const spare = Math.max(0, W - fixed - cw * cells);
    const lastIsMed = bar.lastElementChild?.classList.contains('med') ?? false;
    const slots = meds.length * 2 - (lastIsMed ? 1 : 0);
    const per = slots > 0 ? Math.floor(spare / slots) : 0;
    bar.style.setProperty('--cw', `${cw}px`);
    bar.style.setProperty('--mx', `${per}px`);
    bar.style.paddingLeft = `${spare - per * slots}px`;

    const lbls = bar.nextElementSibling;
    if (!(lbls instanceof HTMLElement)) continue;
    const labels = [...lbls.querySelectorAll<HTMLElement>('.mlbl')];
    const br = bar.getBoundingClientRect();
    const GAP = 12; // najmniejszy odstęp między podpisami – bliżej zlewają się w jeden napis
    const w = labels.map((l) => l.offsetWidth);
    const x = meds.map((md, i) => {
      const r = md.getBoundingClientRect();
      return Math.max(0, Math.min(W - (w[i] ?? 0), r.left + r.width / 2 - br.left - (w[i] ?? 0) / 2));
    });
    for (let i = x.length - 2; i >= 0; i--) x[i] = Math.min(x[i] ?? 0, (x[i + 1] ?? 0) - GAP - (w[i] ?? 0));
    for (let i = 0; i < x.length; i++) x[i] = Math.max(i === 0 ? 0 : (x[i - 1] ?? 0) + (w[i - 1] ?? 0) + GAP, x[i] ?? 0);
    labels.forEach((l, i) => { l.style.left = `${Math.round(x[i] ?? 0)}px`; });
  }
}

// ------------------------------------------------------------------ panel: tabela wyników

export type PanelTable = { header: number; cols: string[] };

/**
 * Panel jest tabelą, gdy któraś linia to nagłówek „a · b · c” (np. „worek · Przodownik · Premia · razem”),
 * a wartość każdego wiersza ma tyle samo części rozdzielonych „ · ”. Inaczej – zwykły panel.
 */
export function panelTable(p: Panel): PanelTable | null {
  if (p.rows.length === 0) return null;
  for (let i = p.lines.length - 1; i >= 0; i--) {
    const cols = (p.lines[i] ?? '').split(SEP);
    if (cols.length < 2) continue;
    if (p.rows.every((r) => r.value.split(SEP).length === cols.length)) return { header: i, cols };
  }
  return null;
}

const NUMERIC = /^[\s+−–\-]*\d/;

export function buildTable(p: Panel, t: PanelTable): HTMLTableElement {
  const table = document.createElement('table');
  table.className = 'tbl';
  const head = document.createElement('tr');
  const corner = document.createElement('th'); corner.className = 'who';
  head.append(corner, ...t.cols.map((c, i) => {
    const th = document.createElement('th'); th.className = `num${i === t.cols.length - 1 ? ' tot' : ''}`; setIconText(th, c); return th;
  }));
  const thead = document.createElement('thead'); thead.append(head);
  const tbody = document.createElement('tbody');
  p.rows.forEach((r, ri) => {
    const tr = document.createElement('tr');
    if (ri === 0) tr.className = 'first';
    const td = document.createElement('td'); td.className = 'who';
    const who = document.createElement('div'); td.append(who);
    if (r.color) { const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = COLORS[r.color].hex; who.append(sw); }
    const nm = document.createElement('span'); nm.className = 'nm'; setIconText(nm, r.label); who.append(nm);
    if (ri === 0) { const cr = document.createElement('span'); cr.className = 'crown'; cr.append(iconEl('gwiazda')); who.append(cr); }
    const cells = r.value.split(SEP).map((v, i, all) => {
      const td = document.createElement('td');
      const nil = !NUMERIC.test(v);
      td.className = `num${i === all.length - 1 ? ' tot' : ''}${nil ? ' nil' : ''}`;
      setIconText(td, v);
      return td;
    });
    tr.append(td, ...cells);
    tbody.append(tr);
  });
  table.append(thead, tbody);
  return table;
}
