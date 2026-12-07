# Nowe ikony: zębatka, radio, gwiazdka, kilof

Data: 2026-12-07
Status: przyjęta
Autor: @jaqbp
Dotyczy: `tools/make-placeholders.ts` (`UI_ICONS`), `public/assets/icons/{zebatka,radio,gwiazda,kilof}.png`, `public/assets/README.md`

## Kontekst

Właściciel chciał ładniejszych ikon w miejsce pierwszych placeholderów. Do każdej ikony dostał po kilka propozycji 16×16
(podgląd w powiększeniu i w rozmiarze z gry) i wybrał.

## Decyzja

Decyzja człowieka (2026-12-07):

- `zebatka` (nagłówek USTAWIENIA): dwie zazębione zębatki – duża złota i mała czerwona (jak kokardki),
- `radio` (komunikaty „info”, zasady): drewniane radio retro z zaokrągloną górą, jasną maskownicą i złotą skalą,
- `gwiazda` (zasady, korona zwycięzcy): czteroramienny złoty błysk z białym środkiem,
- `kilof` (zasady, plakietka nad elfem w minigierce, ulepszenie kopalni): krępy stalowy kilof – grot w kształcie
  półksiężyca (gruby w środku, ostre szpice) w prawym górnym rogu, przebity grubym drewnianym trzonkiem, iskry spod szpica.
  Odrzucone: cienki łuk przy końcu trzonka (wyglądał jak kosa / łuk ze strzałą), czerwona owijka na rękojeści.

## Dlaczego

Decyzja właściciela (wygląd). Nazwy plików zostały te same, więc kod, CSS i manifest się nie zmieniają.

## Konsekwencje

Zmiana rysunku = edycja wierszy w `UI_ICONS`, usunięcie starego PNG i `npm run placeholders` (generator nie nadpisuje istniejących plików).
