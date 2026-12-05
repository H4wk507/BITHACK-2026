// Ekran z komunikatem (wynik, „patrz na ekran gry”).
import type { CardScreen } from '../../../shared/screens.ts';
import { setIconText } from '../../common/icons.ts';
import { $ } from '../../common/net.ts';

export function renderCard(s: CardScreen): void {
  // Tokeny [[id]] w tekście od serwera = pikselowe ikony.
  setIconText($('cardTitle'), s.title);
  setIconText($('cardText'), s.text);
}
