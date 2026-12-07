// Teksty w statycznym HTML (public/*.html): element z atrybutem data-t="klucz" dostaje tekst z content/teksty/*.json
// (src/shared/teksty.ts). Tekst wpisany w HTML zostaje tylko jako zapas, gdyby klucza zabrakło.
// data-t-attr="placeholder" (albo "title", "aria-label") wstawia tekst do atrybutu zamiast do treści elementu.
import { lookup, fill } from '../../shared/teksty.ts';
import { setIconText } from './icons.ts';

/** Podstawia teksty we wszystkich elementach [data-t] w `root`. */
export function applyTexts(root: ParentNode = document): void {
  for (const el of root.querySelectorAll<HTMLElement>('[data-t]')) {
    const key = el.dataset.t ?? '';
    const v = lookup(key);
    if (typeof v !== 'string') continue;
    const text = fill(v);
    const attr = el.dataset.tAttr;
    if (attr) el.setAttribute(attr, text);
    else setIconText(el, text);
  }
}
