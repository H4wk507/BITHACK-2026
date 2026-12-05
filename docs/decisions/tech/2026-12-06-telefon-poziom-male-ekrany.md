# Telefon: poziom jako wygodny układ, małe ekrany

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp
Dotyczy: public/join.html, src/client/phone/main.ts, e2e/telefon.spec.ts

## Kontekst

Playtest: „żeby dało się grać poziomo, bo pionowo jest męczące; na małych telefonach ma być czytelne”.
Najmniejsze wspierane ekrany: 320×568 (iPhone SE 1), 360×640, 375×667 – w obu orientacjach.

## Decyzja

- Poziom: belka połączenia (`.bar`) na ekranie gry jest schowana, a stan połączenia pokazuje kwadracik na początku
  nagłówka (`body[data-net]`, ustawiane w `main.ts`). Nagłówek ma jedną cienką linię (faza · informacja z wielokropkiem · czas).
  Joystick przy lewym brzegu (pod lewym kciukiem), AKCJA przy prawym, podpowiedź pośrodku; nic się nie przewija.
- Pion działa jak dotąd; informacja w nagłówku ma najwyżej 2 linie (dalej wielokropek).
- Orientacji NIE blokujemy. Na profilu w pionie jest tylko dyskretna podpowiedź „obróć telefon poziomo”.
- `env(safe-area-inset-*)` na `body` (viewport-fit=cover): wycięcie aparatu w poziomie nie zasłania joysticka ani AKCJI.
- Minimum: tekst ≥ 14 px, joystick i AKCJA ≥ 64 px (w praktyce dużo więcej); pilnuje tego e2e „małe telefony” na 6 rozmiarach.

## Dlaczego

- W poziomie każdy piksel wysokości to większy joystick i przycisk – druga belka (status + ping) kosztowała ~30 px.
- Blokada orientacji (Screen Orientation API) działa tylko w trybie pełnoekranowym i nie na iOS; podpowiedź wystarczy.

## Konsekwencje

- Nie przywracajcie `.bar` w poziomie bez sprawdzenia `telefon-maly-*-poziom.png` na 320×568.
- Ping w poziomie nie jest widoczny (tylko kolor połączenia).
