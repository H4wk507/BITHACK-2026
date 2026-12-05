// Krzyżak (ruch) + AKCJA. Przytrzymanie strzałki powtarza krok. Krzyżak obrócony o 45° jak plansza izometryczna.
import type { DpadScreen } from '../../../shared/screens.ts';
import type { Dir } from '../../../shared/constants.ts';
import { $, type NetClient } from '../../common/net.ts';

const REPEAT_DELAY_MS = 260;
const REPEAT_MS = 150;

export function setupDpad(client: NetClient, buzz: (ms: number) => void): { render(s: DpadScreen): void; releaseAll(): void } {
  const held = new Map<number, { btn: HTMLElement; timer: number }>();

  const release = (pointerId: number): void => {
    const h = held.get(pointerId);
    if (!h) return;
    clearTimeout(h.timer);
    h.btn.classList.remove('down-pressed');
    held.delete(pointerId);
  };
  const releaseAll = (): void => { for (const id of [...held.keys()]) release(id); };

  for (const btn of document.querySelectorAll<HTMLElement>('#dpad .dir')) {
    const dir = btn.dataset.dir as Dir;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch { /* starsze przeglądarki */ }
      release(e.pointerId);
      btn.classList.add('down-pressed');
      const fire = (): void => { client.send({ t: 'move', dir }); buzz(6); };
      fire();
      const h = { btn, timer: 0 };
      const again = (): void => { fire(); h.timer = window.setTimeout(again, REPEAT_MS); };
      h.timer = window.setTimeout(again, REPEAT_DELAY_MS);
      held.set(e.pointerId, h);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) btn.addEventListener(ev, (e) => release(e.pointerId));
  }

  const act = $('act');
  act.addEventListener('pointerdown', (e) => { e.preventDefault(); act.classList.add('down-pressed'); client.send({ t: 'action' }); buzz(12); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) act.addEventListener(ev, () => act.classList.remove('down-pressed'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
  window.addEventListener('blur', releaseAll);

  return {
    render(s) {
      act.textContent = s.label ?? 'AKCJA';
      act.classList.toggle('off', !s.actionEnabled);
      $('hint').textContent = s.hint;
    },
    releaseAll,
  };
}
