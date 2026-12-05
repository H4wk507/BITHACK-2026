// Ekran wyboru (głosowanie, pogoda, ankieta): lista dużych przycisków.
import { COLORS } from '../../../shared/constants.ts';
import type { ChoiceScreen } from '../../../shared/screens.ts';
import { $, type NetClient } from '../../common/net.ts';

export function renderChoice(s: ChoiceScreen, client: NetClient, buzz: (ms: number) => void): void {
  $('chTitle').textContent = s.title;
  $('chText').textContent = s.text;
  const box = $('options');
  box.className = s.layout === 'row' ? 'row' : '';
  box.replaceChildren(...s.options.map((o) => {
    const b = document.createElement('button');
    b.className = 'px-btn px-btn--alt';
    if (o.color) { const sw = document.createElement('span'); sw.className = 'sw px-swatch'; sw.style.background = COLORS[o.color].hex; b.append(sw); }
    b.append(document.createTextNode(o.label));
    if (s.selected === o.id) b.classList.add('sel', 'is-sel');
    b.addEventListener('click', () => { client.send({ t: 'choose', id: o.id }); buzz(20); });
    return b;
  }));
}
