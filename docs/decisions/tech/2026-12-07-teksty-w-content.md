# Teksty gry w content/teksty/*.json, a nie w kodzie

Data: 2026-12-07
Status: przyjęta
Autor: @jaqbp
Dotyczy: content/teksty/, src/shared/teksty.ts, src/client/common/teksty.ts, wszystkie fazy, stacje, telefon, ekran gry, minigierki

## Kontekst

Teksty dla gracza (zasady, komunikaty, podpowiedzi) były rozrzucone po ~30 plikach, często sklejane z kawałków
w template stringach. Poprawienie nienaturalnie brzmiącego zdania wymagało szukania go w kodzie.

## Decyzja

- Każdy tekst, który widzi gracz (ekran gry, telefon, minigierki, strony dla gracza), jest w `content/teksty/<część>.json`.
  Kod używa klucza: `t('fazy.lobby.zaMaloElfow', { min, n })`, listy: `tl(...)`, klucze z danych: `tDynamic(...)`.
- Zmienne w tekście: `{nazwa}`, liczba z odmianą: `{n|prezent|prezenty|prezentów}`, ikony jak dotąd `[[id]]`.
- Statyczny HTML: atrybut `data-t="klucz"` + `applyTexts()` z `src/client/common/teksty.ts`.
- Poza zakresem: logi, komunikaty dla programisty, panel `/admin`, podgląd grafik.
- JSON, a nie plik TS: da się go edytować bez znajomości kodu i później z panelu w przeglądarce.
  Typy kluczy daje `resolveJsonModule` (zły klucz = błąd kompilacji).
- Zmiennych z JSON nie da się otypować, więc pilnuje ich `test/rdzen-teksty.test.ts`: porównuje `{zmienne}`
  w tekście z polami obiektu przekazanego w kodzie. Dlatego zmienne podajemy zawsze literałem obiektu `{ a, b: x }`.

## Dlaczego

Rozważone: zostawić teksty w kodzie i dać skrypt wyciągający je do pliku i z powrotem (kruche, bez podglądu);
jeden wielki plik (łatwiej o konflikty między obszarami: stąd jeden plik na część gry).

## Konsekwencje

- Nowy tekst dla gracza = nowy klucz w `content/teksty/`, nie literał w kodzie.
- Test nie przepuści tekstu, którego nikt nie używa, ani zgubionej / dopisanej zmiennej.
- Testy porównujące dokładny tekst mogą wymagać aktualizacji po edycji tekstu – to zamierzone.
