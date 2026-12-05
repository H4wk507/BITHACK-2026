// Rysowanie tekstów z tokenami ikon `[[id]]` (src/shared/icons.ts) w HTML: węzły tekstowe + <i class="px-ico px-ico--id">.
// Nigdy innerHTML – teksty mogą zawierać nicki graczy. Wygląd ikon: public/assets/ui/pixel.css (.px-ico).
import { splitIcons, type IconId } from '../../shared/icons.ts';

/** Element ikony: `<i class="px-ico px-ico--<id>" role="img" aria-label="<id>">`. */
export function iconEl(id: IconId): HTMLElement {
  const el = document.createElement('i');
  el.className = `px-ico px-ico--${id}`;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', id);
  return el;
}

/** Dopisuje do `el` tekst, w którym tokeny `[[id]]` stają się ikonami (nieznane tokeny zostają tekstem). */
export function appendIconText(el: HTMLElement, text: string): void {
  for (const part of splitIcons(text)) el.append(typeof part === 'string' ? document.createTextNode(part) : iconEl(part.icon));
}

/** Jak `appendIconText`, ale najpierw czyści zawartość `el` (zamiennik `el.textContent = text`). */
export function setIconText(el: HTMLElement, text: string): void {
  el.replaceChildren();
  appendIconText(el, text);
}
