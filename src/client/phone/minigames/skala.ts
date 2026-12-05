// Zapasowa „Rozbij skałę”: tapnij skałę N razy (8/10/12), skała pęka wizualnie.
// Decyzja: docs/decisions/design/2026-12-05-minigierki-z-decyzja.md (bez zmian względem PROJEKT.md §6).
import type { MinigameDef } from './types.ts';

const HITS = [8, 10, 12] as const;
const CRACKS = 6; // ile rys widać przy prawie rozbitej skale
/** Serwer odrzuca wynik szybszy niż balance.minigameMinMs (1,5 s). Szybkie tapanie mieści się w ~1 s, więc wynik czeka. */
const MIN_DONE_MS = 1600;

export const skala: MinigameDef = {
  id: 'skala',
  title: 'ROZBIJ SKAŁĘ',
  mount(root, ctx) {
    const lvl = Math.min(3, Math.max(1, Math.round(ctx.level)));
    const need = HITS[lvl - 1] ?? 8;
    let hits = 0;
    const startedAt = performance.now();
    let doneTimer: ReturnType<typeof setTimeout> | null = null;
    root.innerHTML = '';

    const info = document.createElement('div');
    info.className = 'mg-info';
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 200 200');
    svg.style.cssText = 'position:absolute; left:50%; top:52%; width:min(80%, 60vh); translate:-50% -50%; touch-action:none; transition:scale .06s;';
    const rock = document.createElementNS(NS, 'polygon');
    rock.setAttribute('points', '30,150 22,95 55,40 110,22 160,48 182,105 165,160 95,182');
    rock.setAttribute('fill', '#8A8F98');
    rock.setAttribute('stroke', '#5b5f66');
    rock.setAttribute('stroke-width', '6');
    svg.append(rock);

    // Rysy: losowe łamane od środka, odsłaniane z każdym uderzeniem.
    const cracks: SVGPolylineElement[] = [];
    for (let i = 0; i < CRACKS; i++) {
      const a = (i / CRACKS) * Math.PI * 2 + ctx.rng() * 0.6;
      const pts: string[] = ['100,100'];
      for (let s = 1; s <= 3; s++) {
        const r = 24 * s + ctx.rng() * 10;
        const j = (ctx.rng() - 0.5) * 0.5;
        pts.push(`${(100 + Math.cos(a + j) * r).toFixed(1)},${(100 + Math.sin(a + j) * r).toFixed(1)}`);
      }
      const pl = document.createElementNS(NS, 'polyline');
      pl.setAttribute('points', pts.join(' '));
      pl.setAttribute('fill', 'none');
      pl.setAttribute('stroke', '#1f150b');
      pl.setAttribute('stroke-width', '5');
      pl.setAttribute('stroke-linejoin', 'round');
      pl.style.display = 'none';
      cracks.push(pl);
      svg.append(pl);
    }
    root.append(info, svg);
    const showInfo = (): void => { info.textContent = `Uderzenia: ${hits} / ${need}`; };

    let bounce: ReturnType<typeof setTimeout> | null = null;
    const onTap = (e: PointerEvent): void => {
      e.preventDefault();
      if (hits >= need) return;
      hits++;
      ctx.buzz(15);
      const visible = Math.floor((hits / need) * CRACKS);
      cracks.forEach((c, i) => { c.style.display = i < visible ? '' : 'none'; });
      svg.style.scale = '0.94';
      if (bounce !== null) clearTimeout(bounce);
      bounce = setTimeout(() => { svg.style.scale = '1'; bounce = null; }, 60);
      if (hits >= need) {
        rock.setAttribute('fill', '#46A758');
        info.textContent = 'ROZBITA!';
        doneTimer = setTimeout(() => ctx.done(), Math.max(0, MIN_DONE_MS - (performance.now() - startedAt)));
        return;
      }
      showInfo();
    };
    svg.addEventListener('pointerdown', onTap);
    showInfo();
    return () => {
      svg.removeEventListener('pointerdown', onTap);
      if (bounce !== null) clearTimeout(bounce);
      if (doneTimer !== null) clearTimeout(doneTimer);
    };
  },
};
