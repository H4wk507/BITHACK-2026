// SZABLON NOWEJ MINIGIERKI.
// 1. Skopiuj jako minigames/<id>.ts, zmień id, title i eksport.
// 2. Dopisz w minigames/index.ts.
// 3. Na serwerze stacja uruchamia ją: g.startMinigame(p, obj, '<id>', poziom).
// Zasady: 3–5 s, jeden prosty gest, duże elementy (palec, nie mysz), Pointer Events (pointerdown/move/up), bez bibliotek.
import type { MinigameDef } from './types.ts';

export const template: MinigameDef = {
  id: 'moja_minigierka',
  title: 'ZRÓB TO',
  mount(root, ctx) {
    root.innerHTML = '';
    const btn = document.createElement('button');
    btn.className = 'mg-target';
    btn.textContent = 'GOTOWE';
    btn.style.left = '35%';
    btn.style.top = '40%';
    const onTap = (): void => ctx.done();
    btn.addEventListener('pointerdown', onTap);
    root.append(btn);
    return () => btn.removeEventListener('pointerdown', onTap);
  },
};
