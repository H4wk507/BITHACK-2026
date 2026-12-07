// „Wypchnij wagonik”: tor ma 1–2 zwrotnice (rozwidlenie na dwa tory, na jednym kamień).
// Tapnięcie toru przestawia zwrotnicę na ten tor; przeciągnij wagonik do prawej krawędzi.
// Na torze z kamieniem wagonik staje przed kamieniem. Zwrotnicy, na której stoi wagonik, nie da się przestawić.
// Zwrotnica, która prowadzi na kamień, ma pulsującą ramkę na wolnym torze (tam tapnąć).
// Decyzje: docs/decisions/design/2026-12-05-minigierki-z-decyzja.md, docs/decisions/design/2026-12-06-wagonik-male-ekrany.md
import { t } from '../../../shared/teksty.ts';
import type { MinigameDef } from './types.ts';

/** Poziom 1/2/3: liczba zwrotnic i ile z nich na start prowadzi na kamień (playtest: później nie trudniej niż 2 zwrotnice, 1 kamień). */
const LEVELS = [{ segs: 1, wrong: 1 }, { segs: 2, wrong: 1 }, { segs: 2, wrong: 1 }] as const;
// Pozycje na torze: 0 = lewa krawędź, 1 = prawa.
const START_ZONE = 0.2;
const END_ZONE = 0.12;
const WAGON_START = 0.08;
const FINISH_AT = 0.95;
/** Część odcinka zajęta przez rozjazd na początku i zjazd na końcu. */
const FORK = 0.3;
/** Gdzie na odcinku leży kamień (ułamek odcinka). */
const ROCK_AT = 0.5;
/** Piksel pixel artu: ok. 4 px CSS na piksel płótna (mniej na niskiej planszy). Wymiary niżej w pikselach płótna. */
const PIXEL = 4;
const PIXEL_MIN = 2;
/** Minimalny cel dotyku w px CSS (ramka „TAP”, chwyt wagonika). */
const TOUCH = 64;
/** Rozstaw torów (odległość od osi) w pikselach płótna: min i max. */
const LANE_MIN = 8;
const LANE_MAX = 16;
/** Pikseli płótna nad osią toru potrzebnych na wagonik z węglem i pod nią na kamień/dźwignię, plus margines. */
const ABOVE = 18;
const BELOW = 7;
const WAGON_W = 15;
const WAGON_H = 10;
/** Rozstaw szyn (połowa) w pikselach płótna. */
const GAUGE = 2;
/** Serwer odrzuca wynik szybszy niż balance.minigameMinMs (1,5 s); poziom 1 da się przejść w ~1 s, więc wynik czeka. */
const MIN_DONE_MS = 1600;
const RAIL_ON = '#F3E6C8';
const RAIL_OFF = '#5A4128';
const TIE_ON = '#7A5530';
const TIE_OFF = '#3A2A18';

/** Kamień 9×7: k = kontur, l/m/d = jasny/średni/ciemny szary. */
const ROCK = [
  '..kkkkk..',
  '.kllmmmk.',
  'kllmmmmmk',
  'klmmmmmdk',
  'kmmmmmddk',
  'kmmdddddk',
  '.kkkkkkk.',
];
const ROCK_COL: Record<string, string> = { k: '#000', l: '#C9CDD3', m: '#8A8F98', d: '#5A5E66' };

/** Style minigierki: tylko pod .wg (wstrzykiwane przy montażu, usuwane przy sprzątaniu). Pixel art: ostre rogi, twarde cienie. */
const CSS = `
.wg { position:absolute; inset:0; display:flex; flex-direction:column; font-family:var(--px-font, ui-monospace, Menlo, Consolas, monospace); }
.wg * { border-radius:0; }
.wg-help { flex:0 0 auto; padding:8px 10px 2px; font-size:16px; line-height:1.25; color:var(--ink, #F3E6C8); }
.wg-help b { color:var(--me, #FFB000); font-weight:bold; }
.wg-help.win { color:var(--me, #FFB000); font-family:var(--px-font-head, var(--px-font, ui-monospace, Menlo, monospace)); font-size:28px; }
/* Telefon w poziomie (niski ekran): instrukcja w kolumnie z lewej, cała wysokość dla toru. */
@media (orientation:landscape) and (max-height:520px) {
  .wg { flex-direction:row; }
  .wg-help { flex:0 0 26%; align-self:center; padding:4px 4px 4px 10px; }
  .wg-help.win { font-size:24px; }
}
.wg-board { flex:1; min-height:0; position:relative; overflow:hidden; }
.wg canvas { position:absolute; left:0; top:0; display:block; touch-action:none; image-rendering:pixelated; image-rendering:crisp-edges; }
.wg-tap { position:absolute; pointer-events:none; display:none; border:4px dashed var(--me, #FFB000);
  box-shadow:var(--px-shadow, 4px 4px 0 #000); animation:wg-pulse 0.8s steps(2, jump-none) infinite; }
.wg-tap.on { display:block; }
.wg-tap span { position:absolute; left:50%; transform:translateX(-50%); padding:0 6px; background:var(--me, #FFB000); color:var(--bg, #140D06);
  font-family:var(--px-font-head, var(--px-font, ui-monospace, Menlo, monospace)); font-size:20px; line-height:1.2; white-space:nowrap; }
.wg-tap.up span { top:-4px; }
.wg-tap.down span { bottom:-4px; }
@keyframes wg-pulse { from { opacity:1; } to { opacity:.45; } }
`;

export const wagonik: MinigameDef = {
  id: 'wagonik',
  title: t('minigierki.wagonik.tytul'),
  mount(root, ctx) {
    const lvl = Math.min(3, Math.max(1, Math.round(ctx.level)));
    const cfg = LEVELS[lvl - 1] ?? LEVELS[0];
    const segs = cfg.segs;
    // rock[i]: tor z kamieniem (0 = górny, 1 = dolny); sw[i]: tor ustawiony na zwrotnicy.
    // Dokładnie cfg.wrong zwrotnic prowadzi na start na kamień (trzeba je przestawić), reszta na wolny tor.
    const rock: number[] = [];
    for (let i = 0; i < segs; i++) rock.push(ctx.rng() < 0.5 ? 0 : 1);
    const order = Array.from({ length: segs }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.rng() * (i + 1));
      const a = order[i], b = order[j];
      if (a === undefined || b === undefined) continue;
      order[i] = b; order[j] = a;
    }
    const wrongSet = new Set(order.slice(0, cfg.wrong));
    const sw: number[] = rock.map((r, i) => (wrongSet.has(i) ? r : 1 - r));

    root.innerHTML = '';
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    const wrap = document.createElement('div');
    wrap.className = 'wg';
    const help = document.createElement('div');
    help.className = 'wg-help';
    // Podpowiedź z wyróżnionym fragmentem: {wolnyTor} w tekście → <b>wolny tor</b> (bez HTML-a w content/teksty).
    const MARK = '\u0000';
    const [before = '', after = ''] = t('minigierki.wagonik.podpowiedz', { wolnyTor: MARK }).split(MARK);
    const hl = document.createElement('b');
    hl.textContent = t('minigierki.wagonik.wolnyTor');
    help.append(before, hl, after);
    const board = document.createElement('div');
    board.className = 'wg-board';
    const canvas = document.createElement('canvas');
    board.append(canvas);
    // Ramki „tapnij tu”: po jednej na zwrotnicę (rysowane w DOM, żeby pulsowały animacją CSS bez pętli w JS).
    const taps = Array.from({ length: segs }, () => {
      const d = document.createElement('div');
      d.className = 'wg-tap';
      const s = document.createElement('span');
      s.textContent = t('minigierki.wagonik.ramkaTapnij');
      d.append(s);
      board.append(d);
      return d;
    });
    wrap.append(help, board);
    root.append(wrap);
    const c2d = canvas.getContext('2d');

    const segW = (1 - START_ZONE - END_ZONE) / segs;
    const segStart = (i: number): number => START_ZONE + i * segW;
    let wx = WAGON_START;
    let dragging = false;
    let moved = false;
    /** Palec, który pcha wagonik (inne palce nie przerywają przeciągania). */
    let pid: number | null = null;
    const startedAt = performance.now();
    let doneTimer: ReturnType<typeof setTimeout> | null = null;
    let grabOffset = 0;
    let finished = false;
    let blockedAt: number | null = null; // odcinek, na którego kamieniu wagonik ostatnio stanął
    /** Geometria w pikselach płótna; px = ile pikseli CSS ma jeden piksel płótna. */
    let geo = { pad: 4, width: 1, cy: 0, lane: 16, px: PIXEL };

    const toPx = (x: number): number => Math.round(geo.pad + x * geo.width);
    const fromPx = (px: number): number => (px - geo.pad) / geo.width;
    const laneY = (l: number): number => geo.cy + (l === 0 ? -geo.lane : geo.lane);
    const segOf = (x: number): number | null => {
      const i = Math.floor((x - START_ZONE) / segW);
      return i >= 0 && i < segs ? i : null;
    };
    /** Wysokość toru l odcinka i w punkcie x (rozjazd → tor → zjazd). */
    const laneTrackY = (i: number, l: number, x: number): number => {
      const f = (x - segStart(i)) / segW;
      const ly = laneY(l);
      if (f < FORK) return geo.cy + (ly - geo.cy) * (f / FORK);
      if (f > 1 - FORK) return ly + (geo.cy - ly) * ((f - (1 - FORK)) / FORK);
      return ly;
    };
    /** Wysokość toru w punkcie x przy obecnych zwrotnicach. */
    const trackY = (x: number): number => {
      const i = segOf(x);
      return i === null ? geo.cy : laneTrackY(i, sw[i] ?? 0, x);
    };
    const halfW = (): number => WAGON_W / 2 / geo.width;
    /** Najdalej, dokąd wagonik dojedzie z pozycji x (pierwszy kamień przed nim na ustawionym torze). */
    const maxX = (from: number): { x: number; seg: number | null } => {
      for (let i = 0; i < segs; i++) {
        if (sw[i] !== rock[i]) continue;
        // Odcinek, na który wagonik już wjechał, nie blokuje: jego zwrotnica była zablokowana od wjazdu (locked).
        if (from >= segStart(i)) continue;
        // Tor z kamieniem: wagonik czeka przed rozjazdem, cały na głównym torze, więc zwrotnica nie jest zablokowana.
        return { x: segStart(i) - halfW() - 1 / geo.width, seg: i };
      }
      return { x: 1, seg: null };
    };
    /** Zwrotnica jest zablokowana, gdy jakakolwiek część wagonika jest na jej odcinku
     *  (inaczej dałoby się przestawić tor pod wagonikiem i przejechać przez kamień). */
    const locked = (i: number): boolean => wx + halfW() > segStart(i) && wx - halfW() < segStart(i) + segW;

    /** Ramki „tapnij tu”: na wolnym torze zwrotnicy, która teraz prowadzi na kamień. */
    const updateTaps = (): void => {
      taps.forEach((d, i) => {
        const r = rock[i] ?? 0;
        const show = !finished && sw[i] === r && !locked(i) && segStart(i) + segW > wx;
        d.classList.toggle('on', show);
        if (!show) return;
        const free = 1 - r;
        // Ramka (w px CSS): prawie cały odcinek wszerz, co najmniej TOUCH wzwyż, wewnątrz swojej połowy planszy.
        const x0 = toPx(segStart(i) + segW * 0.06) * geo.px, x1 = toPx(segStart(i) + segW * 0.94) * geo.px;
        const cyCss = geo.cy * geo.px, bh = board.clientHeight;
        const h = Math.max(TOUCH, Math.round(geo.lane * 1.2) * geo.px);
        const mid = laneY(free) * geo.px;
        const top = free === 0 ? Math.max(0, Math.min(mid - h / 2, cyCss - h)) : Math.min(bh - h, Math.max(mid - h / 2, cyCss));
        d.className = `wg-tap on ${free === 0 ? 'up' : 'down'}`;
        d.style.left = `${x0}px`;
        d.style.width = `${Math.max(TOUCH, x1 - x0)}px`;
        d.style.top = `${Math.round(top)}px`;
        d.style.height = `${h}px`;
      });
    };

    const draw = (): void => {
      if (!c2d) return;
      // Płótno w niskiej rozdzielczości (całkowita liczba pikseli urządzenia na piksel), skalowane bez wygładzania.
      // Na niskiej planszy (telefon w poziomie) mniejszy piksel, żeby wagonik i oba tory się zmieściły.
      const dpr = window.devicePixelRatio || 1;
      let px = PIXEL, lw = 0, lh = 0, laneFit = 0;
      for (let p = PIXEL; p >= PIXEL_MIN; p--) {
        px = Math.max(1, Math.round(p * dpr)) / dpr;
        lw = Math.floor(board.clientWidth / px);
        lh = Math.floor(board.clientHeight / px);
        laneFit = Math.floor((lh - ABOVE - BELOW) / 2);
        if (laneFit >= 10) break;
      }
      if (lw <= 0 || lh <= 0) return; // ukryty albo za mały ekran: nic do narysowania
      if (canvas.width !== lw || canvas.height !== lh) {
        canvas.width = lw;
        canvas.height = lh;
        canvas.style.width = `${lw * px}px`;
        canvas.style.height = `${lh * px}px`;
      }
      c2d.setTransform(1, 0, 0, 1, 0, 0);
      c2d.clearRect(0, 0, lw, lh);
      // Oś toru tak, żeby wagonik (nad górnym torem) i kamień (pod dolnym) były wyśrodkowane w pionie.
      const lane = Math.max(LANE_MIN, Math.min(LANE_MAX, laneFit, Math.round(lw * 0.14)));
      geo = { pad: 3, width: lw - 6, cy: Math.round(lh / 2 + (ABOVE - BELOW) / 2), lane, px };
      const rect = (x: number, y: number, w: number, h: number, col: string): void => {
        c2d.fillStyle = col;
        c2d.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      };

      // Wyjście z kopalni: zielona strefa i linia mety w szachownicę.
      const fx = toPx(FINISH_AT);
      c2d.globalAlpha = 0.25;
      const zone = geo.lane * 2 + 10;
      rect(fx, geo.cy - zone, lw - fx, zone * 2, '#2E8B57');
      c2d.globalAlpha = 1;
      for (let y = geo.cy - zone; y < geo.cy + zone; y += 2) {
        rect(fx, y, 2, 2, Math.floor(y / 2) % 2 === 0 ? '#000' : RAIL_ON);
      }

      /** Tor wzdłuż funkcji y(x) od xa do xb: podkłady co 4 piksele i dwie szyny (bez dziur na skosach). */
      const track = (xa: number, xb: number, yOf: (x: number) => number, on: boolean): void => {
        const a = toPx(xa), b = toPx(xb);
        const ys: number[] = [];
        for (let x = a; x <= b; x++) ys.push(Math.round(yOf(fromPx(x))));
        for (let x = a; x <= b; x++) {
          if ((x - a) % 4 !== 1) continue;
          const y = ys[x - a] ?? geo.cy;
          rect(x, y - GAUGE - 1, 2, GAUGE * 2 + 3, on ? TIE_ON : TIE_OFF);
        }
        for (const off of [-GAUGE, GAUGE]) {
          for (let x = a; x <= b; x++) {
            const y = ys[x - a] ?? geo.cy;
            const prev = ys[x - a - 1] ?? y;
            const top = Math.min(y, prev), h = Math.abs(y - prev) + 1;
            if (on) rect(x, top + off + 1, 1, h, '#000'); // cień szyny
            rect(x, top + off, 1, h, on ? RAIL_ON : RAIL_OFF);
          }
        }
      };
      const flat = (): number => geo.cy;
      track(0, START_ZONE, flat, true);
      track(1 - END_ZONE, 1, flat, true);
      // Najpierw tory nieustawione (ciemne), potem ustawiona trasa (jasna) na wierzchu.
      for (const pass of [false, true]) {
        for (let i = 0; i < segs; i++) {
          for (const l of [0, 1]) {
            if ((sw[i] === l) !== pass) continue;
            track(segStart(i), segStart(i) + segW, (x) => laneTrackY(i, l, x), pass);
          }
        }
      }

      for (let i = 0; i < segs; i++) {
        const r = rock[i] ?? 0;
        // Kamień: pikselowy głaz na torze; na ustawionej trasie z czerwoną ramką (blokuje przejazd).
        const s = geo.lane >= 12 ? 2 : 1;
        const rx = toPx(segStart(i) + ROCK_AT * segW) - Math.floor((9 * s) / 2);
        const ry = laneY(r) - 7 * s + GAUGE + 1;
        const blocking = sw[i] === r;
        if (blocking) { // czerwona ramka (bez wypełnienia): ten kamień jest na trasie
          const col = blockedAt === i ? '#C8372D' : '#7A1F19';
          const w = 9 * s + 4, h = 7 * s + 4;
          rect(rx - 2, ry - 2, w, 1, col);
          rect(rx - 2, ry + h - 3, w, 1, col);
          rect(rx - 2, ry - 2, 1, h, col);
          rect(rx + w - 3, ry - 2, 1, h, col);
        }
        ROCK.forEach((row, yy) => {
          for (let xx = 0; xx < row.length; xx++) {
            const col = ROCK_COL[row[xx] ?? '.'];
            if (col) rect(rx + xx * s, ry + yy * s, s, s, col);
          }
        });
        // Zwrotnica: dźwignia na rozjeździe (kwadrat w kolorze gracza, szary, gdy stoi na niej wagonik).
        const kx = toPx(segStart(i)) - 1, ky = geo.cy + (sw[i] === 0 ? -GAUGE - 6 : GAUGE + 3);
        rect(kx - 1, ky - 1, 5, 5, '#000');
        rect(kx, ky, 3, 3, locked(i) ? '#A67C4E' : RAIL_ON);
      }

      // Wagonik: skrzynia z węglem na dwóch kołach.
      const x = toPx(wx), y = Math.round(trackY(wx)) - GAUGE;
      const left = x - Math.floor(WAGON_W / 2), topY = y - WAGON_H - 1;
      const body = finished ? '#2E8B57' : '#FFB000';
      const bodyDark = finished ? '#1F5E3B' : '#B57A00';
      rect(left + 2, topY - 3, 4, 3, '#2B2B2B'); // węgiel
      rect(left + 5, topY - 4, 4, 4, '#2B2B2B');
      rect(left + 8, topY - 2, 3, 2, '#2B2B2B');
      rect(left + 6, topY - 4, 1, 1, '#6A6A6A');
      rect(left, topY, WAGON_W, WAGON_H - 1, '#000');
      rect(left + 1, topY + 1, WAGON_W - 2, WAGON_H - 3, body);
      rect(left + 1, topY + WAGON_H - 4, WAGON_W - 2, 2, bodyDark);
      rect(left + 3, topY + 2, 1, 1, bodyDark); // nity
      rect(left + WAGON_W - 4, topY + 2, 1, 1, bodyDark);
      for (const wxp of [left + 2, left + WAGON_W - 5]) {
        rect(wxp, y - 2, 3, 3, '#000');
        rect(wxp + 1, y - 1, 1, 1, '#8A8F98');
      }
      // Podpowiedź ruchu: strzałki przed wagonikiem, dopóki gracz go nie ruszył.
      if (!moved && !finished) {
        for (let k = 0; k < 3; k++) {
          const ax = left + WAGON_W + 3 + k * 4;
          for (let d = 0; d < 3; d++) {
            rect(ax + d, topY + 1 + d, 1, 1, '#FFB000');
            rect(ax + d, topY + 5 - d, 1, 1, '#FFB000');
          }
        }
      }
      updateTaps();
    };

    const local = (e: PointerEvent): { x: number; y: number } => {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) / geo.px, y: (e.clientY - r.top) / geo.px };
    };

    const onDown = (e: PointerEvent): void => {
      if (finished || dragging) return;
      const pt = local(e);
      e.preventDefault();
      // Złap wagonik (duży margines na palec: co najmniej TOUCH px CSS w każdą stronę razem).
      const grab = TOUCH / 2 / geo.px;
      if (Math.abs(pt.x - toPx(wx)) < Math.max(WAGON_W, grab) && Math.abs(pt.y - (trackY(wx) - WAGON_H / 2)) < Math.max(WAGON_H + 6, grab)) {
        dragging = true;
        pid = e.pointerId;
        grabOffset = fromPx(pt.x) - wx;
        try { canvas.setPointerCapture(e.pointerId); } catch { /* bez przechwycenia też działa */ }
        return;
      }
      // Tapnięcie toru: przestaw zwrotnicę odcinka na tor po tej stronie.
      const i = segOf(fromPx(pt.x));
      if (i === null) return;
      if (locked(i)) { ctx.buzz(10); return; }
      const lane = pt.y < geo.cy ? 0 : 1;
      if (sw[i] !== lane) { sw[i] = lane; ctx.buzz(15); if (blockedAt === i) blockedAt = null; }
      draw();
    };
    const onMove = (e: PointerEvent): void => {
      if (!dragging || e.pointerId !== pid) return;
      const want = Math.max(WAGON_START, Math.min(1, fromPx(local(e).x) - grabOffset));
      const lim = maxX(wx);
      if (want > lim.x) {
        wx = Math.max(wx, lim.x);
        if (blockedAt !== lim.seg) { blockedAt = lim.seg; ctx.buzz([60, 30, 60]); }
      } else {
        wx = want;
      }
      if (wx > WAGON_START + 0.01) moved = true;
      if (wx >= FINISH_AT) {
        finished = true;
        dragging = false;
        help.className = 'wg-help win';
        help.textContent = t('minigierki.wagonik.sukces');
        ctx.buzz([30, 40, 60]);
        doneTimer = setTimeout(() => ctx.done(), Math.max(0, MIN_DONE_MS - (performance.now() - startedAt)));
      }
      draw();
    };
    const onUp = (e: PointerEvent): void => {
      if (e.pointerId !== pid) return;
      dragging = false;
      pid = null;
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    const ro = new ResizeObserver(draw);
    ro.observe(board);
    draw();
    return () => {
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      if (doneTimer !== null) clearTimeout(doneTimer);
      style.remove();
    };
  },
};
