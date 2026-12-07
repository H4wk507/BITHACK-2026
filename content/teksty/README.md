# Teksty gry

Wszystko, co gracz czyta na ekranie gry i na telefonie, jest w tym folderze. Żeby poprawić zdanie, zmień je tutaj,
a nie w kodzie.

| Plik | Co w nim jest |
|---|---|
| `fazy.json` | poczekalnia (zasady gry), dzień, wieczór (głosowanie), werdykt, Wigilia |
| `stacje.json` | kopalnia, kotłownia, pakowalnia, stos, domek (klucz `dacza`), zaspa: podpisy i komunikaty |
| `pogoda.json` | pogoda i utrudnienia |
| `gra.json` | ogólne komunikaty gry (dołączanie, kolory, błędy dla gracza) |
| `telefon.json` | ekrany telefonu i strona dołączania |
| `minigierki.json` | podpowiedzi i komunikaty w minigierkach |
| `ekran.json` | ekran gry (TV): kod QR, sieć, komunikaty |

## Jak edytować

- Zmieniaj tylko tekst w cudzysłowie po prawej stronie dwukropka. Nazwy po lewej (klucze) są używane w kodzie.
- `{n}`, `{nick}` itp. to **zmienne**: gra wstawia w to miejsce liczbę albo imię. Możesz je przesunąć w zdaniu,
  ale nie usuwaj ich ani nie zmieniaj nazw.
- `{n|prezent|prezenty|prezentów}` to liczba z odmianą: gra wypisze „1 prezent”, „3 prezenty”, „5 prezentów”.
  Formy zmieniasz w kolejności: 1, 2–4, 5+.
- `[[kilof]]` to ikona pikselowa (lista w `src/shared/icons.ts`).
- Cudzysłów wewnątrz tekstu pisz jako „…” (polskie cudzysłowy), a nie `"`.
- Bez emoji: telefony rysują je kolorowo. Zamiast nich użyj ikon `[[id]]`.

## Uwaga

- Dźwięk kradzieży na ekranie gry rozpoznaje komunikat po słowach „kradzie”, „ukrad”, „złodziej”, „zwędzi”, „podprowadzi”
  (`THEFT_RE` w `src/client/host/sound.ts`). Przeredagowany komunikat o kradzieży musi zawierać któreś z nich.
- Ikony pogody i utrudnień (`{ikona}` w `pogoda.json`) są wstawiane w kodzie.
- Część testów porównuje dokładny tekst. Po zmianie zdania test może wskazać, gdzie zaktualizować oczekiwany tekst.

Po zmianie: `npm run dev` przeładuje grę sam, a przy `npm start` odśwież strony.
Sprawdzenie: `npm test`. Test `test/rdzen-teksty.test.ts` powie, jeśli zgubisz zmienną albo zepsujesz plik.
