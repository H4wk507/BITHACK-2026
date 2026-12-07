# Logo NORMA bez gwiazdek, linia pod nagłówkami ciągła z kokardą

Data: 2026-12-07
Status: przyjęta
Autor: @jaqbp
Dotyczy: `public/host.html` (`#logo`, `h1::after`, `#center h2::after`), `public/assets/icons/kokarda.png`, `tools/make-placeholders.ts`

## Kontekst

Pod logo NORMA w panelu bocznym i pod nagłówkami panelu środkowego (wieczór, werdykt, Wigilia) była bursztynowa
linia przerywana, a logo miało po bokach migoczące gwiazdki.

## Decyzja

- Logo to sam napis NORMA, bez gwiazdek, 1,5× większy niż wcześniej (54 px zamiast 36 px).
- Linia pod logo i pod nagłówkami panelu jest ciągła, 6 px zamiast 4 px, czerwona (jak wstęga
  w komunikatach – wszędzie, gdzie jest kokarda), a na jej środku jest kokarda
  pixel art (`icons/kokarda.png`, 16×16 w skali 3 = 48 px), jakby wstążka była zawiązana na środku.
- Kokarda: wariant C z trzech propozycji (A – klasyczna czerwona, B – złota, C – czerwona z otwartymi pętlami
  i złotym węzłem). Właściciel najpierw wybrał B, potem zmienił zdanie na C.

## Dlaczego

Decyzja właściciela (wygląd). Czerwona kokarda ze złotym węzłem kojarzy się z prezentem i odcina się od bursztynowej linii.

## Konsekwencje

- Węzeł kokardy (wiersze 5–8 ikony) musi wypadać na linii: linia 6 px leży na y = 18–24 px elementu `::after`
  (48 px). Zmiana rysunku kokardy = sprawdzić to położenie.
- Rozmiar logo ustawia `#logo` (selektor z id), bo `.px-title` (2em) wygrywa z regułą `h1`.
- Ikony `gwiazdka` / `gwiazdka_migot` zostają w zasobach (mogą się przydać gdzie indziej), ale nie ma ich w logo.
- Kokarda dokłada ok. 25 px wysokości pod logo i pod nagłówkiem panelu.
