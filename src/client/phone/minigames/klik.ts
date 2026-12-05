// PRZYKŁAD minigierki: tapnij cel N razy (cel skacze po ekranie). Do usunięcia, gdy powstaną prawdziwe.
import type { MinigameDef } from './types.ts';

export const klik: MinigameDef = {
  id: 'klik',
  title: 'TAPNIJ SKRZYNKĘ',
  mount(root, ctx) {
    const need = 4 + ctx.level * 2;
    let left = need;
    root.innerHTML = '';
    const info = document.createElement('div');
    info.className = 'mg-info';
    const btn = document.createElement('button');
    btn.className = 'mg-target';
    btn.textContent = '📦';
    root.append(info, btn);
    const place = (): void => {
      btn.style.left = `${10 + ctx.rng() * 60}%`;
      btn.style.top = `${15 + ctx.rng() * 55}%`;
      info.textContent = `Zostało: ${left}`;
    };
    const onTap = (e: PointerEvent): void => {
      e.preventDefault();
      left--;
      ctx.buzz(15);
      if (left <= 0) { ctx.done(); return; }
      place();
    };
    btn.addEventListener('pointerdown', onTap);
    place();
    return () => btn.removeEventListener('pointerdown', onTap);
  },
};
