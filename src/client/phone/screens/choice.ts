// Ekran wyboru (głosowanie, pogoda, ankieta): lista dużych przycisków.
import { COLORS } from '../../../shared/constants.ts';
import type { ChoiceScreen } from '../../../shared/screens.ts';
import { appendIconText, setIconText } from '../../common/icons.ts';
import { $, type NetClient } from '../../common/net.ts';

export function renderChoice(s: ChoiceScreen, client: NetClient, buzz: (ms: number) => void): void {
  // Tokeny [[id]] w tekstach od serwera (np. pogoda dla Ludu) = pikselowe ikony.
  setIconText($('chTitle'), s.title);
  setIconText($('chText'), s.text);
  const box = $('options');
  box.className = s.layout === 'row' ? 'row' : '';
  box.replaceChildren(...s.options.map((o) => {
    const b = document.createElement('button');
    b.className = 'px-btn px-btn--alt';
    if (o.color) { const sw = document.createElement('span'); sw.className = 'sw px-swatch'; sw.style.background = COLORS[o.color].hex; b.append(sw); }
    appendIconText(b, o.label);
    if (s.selected === o.id) b.classList.add('sel', 'is-sel');
    b.addEventListener('click', () => { client.send({ t: 'choose', id: o.id }); buzz(20); });
    return b;
  }));
}
