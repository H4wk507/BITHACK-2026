// Ekran z komunikatem (wynik, „patrz na ekran gry”).
import type { CardScreen } from '../../../shared/screens.ts';
import { $ } from '../../common/net.ts';

export function renderCard(s: CardScreen): void {
  $('cardTitle').textContent = s.title;
  $('cardText').textContent = s.text;
}
