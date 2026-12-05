# Rozbij skałę: małe telefony i mniej uderzeń (6 / 7 / 8)

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp
Dotyczy: `src/client/phone/minigames/skala.ts`, zastępuje `2026-12-05-skala-czytelniej-latwiej.md` (liczba uderzeń)

## Kontekst

Kolejny playtest: „czytelna na małych telefonach; prostsza, nie tak trudna w późniejsze dni”.
Na 320×568 w poziomie skała była mała (ograniczona wysokością pod licznikiem), a podpis „UDERZENIA” miał 12 px.

## Decyzja

Decyzja człowieka (właściciela zadania):

- Liczba uderzeń na poziomach 1/2/3: **6 / 7 / 8** (było 8/9/10).
- Skała i licznik mieszczą się na 320×568, 360×640, 375×667 pionowo i poziomo; tekst co najmniej 14 px.
- W poziomie licznik, instrukcja i pasek są w kolumnie po lewej, skała zajmuje całą wysokość po prawej.

Reszta (wygląd, rysy, okruchy, rozpad na połówki) bez zmian względem poprzedniej decyzji.

## Dlaczego

Późne dni mają być krótkie i nie męczyć; 8 tapnięć mieści się w ~2 s nawet z patrzeniem w TV.

## Konsekwencje

- `docs/PROJEKT.md` §6 nadal podaje stare liczby dla skały – do poprawienia przez właściciela dokumentu.
