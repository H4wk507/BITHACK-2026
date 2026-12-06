// Elementy HUD-u i paneli ekranu gry czytelne z 3 m (E1, E3): pasek z kreskami i podpisami, kolor ciepła, tabela wyników.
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

/** Pasek ciepła = ton „warm” / „cold” (serwer przełącza je wg wartości), kolorujemy płynnie wg wypełnienia. */
const isHeat = (m: HudMeter): boolean => m.tone === 'warm' || m.tone === 'cold';

export function buildMeter(m: HudMeter): HTMLElement {
  const box = document.createElement('div');
  box.className = 'box meter';
  const ratio = m.max > 0 ? m.value / m.max : 0;
  const lbl = document.createElement('div');
  lbl.className = 'lbl';
  // „CEL DNIA · górna kreska: Drugi wagonik” → dwie linie obok dużej liczby (nic nie ucinamy w połowie zdania).
  const [head = '', ...rest] = m.label.split(SEP);
  const name = document.createElement('span'); name.className = 'name'; setIconText(name, head);
  if (rest.length) { const sub = document.createElement('span'); sub.className = 'sub'; setIconText(sub, rest.join(SEP)); name.append(sub); }
  const val = document.createElement('b'); val.className = 'val'; setIconText(val, m.text);
  lbl.append(name, val);
  const track = document.createElement('div'); track.className = 'track';
  const fill = document.createElement('div'); fill.className = `fill ${m.tone}`; fill.style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`;
  if (isHeat(m)) {
    box.classList.add('heat');
    const c = heatColor(ratio);
    fill.style.background = c;
    val.style.color = c;
  }
  track.append(fill);
  for (const mk of m.marks) {
    const line = document.createElement('div');
    line.className = `mark${m.value >= mk.at ? ' hit' : ''}`;
    line.style.left = `${Math.max(0, Math.min(100, (mk.at / m.max) * 100))}%`;
    const t = document.createElement('span'); t.className = 'mlbl';
    if (m.value >= mk.at) t.append(iconEl('ok'), ' ');
    appendIconText(t, mk.label);
    line.append(t);
    track.append(line);
  }
  box.append(lbl, track);
  return box;
}

/**
 * Podpisy kresek nad paskiem: nie wychodzą poza pasek (przy krawędzi wyrównane do kreski), a gdy dwa na siebie
 * nachodzą (np. PLAN tuż przed ULEPSZENIEM) – wcześniejszy kończy się na swojej kresce, a gdy to nie wystarcza, późniejszy schodzi pod pasek. Mierzymy raz po zmianie HUD-u i przy resize.
 */
export function layoutMarks(root: HTMLElement): void {
  for (const track of root.querySelectorAll<HTMLElement>('.track')) {
    track.classList.remove('low-row');
    const tb = track.getBoundingClientRect();
    const labels = [...track.querySelectorAll<HTMLElement>('.mlbl')];
    for (const l of labels) l.classList.remove('al', 'ar', 'low');
    const placed: { l: HTMLElement; r: DOMRect }[] = [];
    const GAP = 12; // najmniejszy odstęp między podpisami (z cieniem) – bliżej zlewają się w jeden napis
    labels
      .map((l) => ({ l, x: l.parentElement?.getBoundingClientRect().left ?? 0 }))
      .sort((a, b) => a.x - b.x)
      .forEach(({ l }) => {
        let r = l.getBoundingClientRect();
        if (r.left < tb.left) l.classList.add('al');
        else if (r.right > tb.right) l.classList.add('ar');
        r = l.getBoundingClientRect();
        const prev = placed[placed.length - 1];
        // Ciasno: najpierw poprzedni podpis kończy się na swojej kresce (zamiast stać na jej środku), a dopiero gdy i to
        // nie pomaga – późniejszy schodzi pod pasek. Dzięki temu oba zwykle zostają w jednym rzędzie nad paskiem.
        if (prev && r.left < prev.r.right + GAP && !prev.l.classList.contains('al')) {
          const before = prev.l.className;
          prev.l.classList.remove('al'); prev.l.classList.add('ar');
          const moved = prev.l.getBoundingClientRect();
          const prev2 = placed[placed.length - 2];
          if (r.left >= moved.right + GAP && moved.left >= tb.left && (!prev2 || moved.left >= prev2.r.right + GAP)) prev.r = moved;
          else prev.l.className = before;
        }
        if (prev && r.left < prev.r.right + GAP) { l.classList.add('low'); track.classList.add('low-row'); return; }
        placed.push({ l, r });
      });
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
