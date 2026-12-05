# Wypchnij wagonik: czytelniejszy wygląd i łatwiejszy poziom 3

Data: 2026-12-05
Status: zastąpiona przez 2026-12-06-wagonik-male-ekrany.md (poziomy)
Autor: @jaqbp
Dotyczy: `src/client/phone/minigames/wagonik.ts`, poziomy z `docs/PROJEKT.md` §6 i `2026-12-05-minigierki-z-decyzja.md`

## Kontekst

Playtest na prawdziwych telefonach: „Minigierki fajne, ale poprawić UI i wygląd ogólnie; popraw czytelność;
niech nie będą aż takie trudne na koniec”. Na poziomie 3 (3 zwrotnice) tor na telefonie w pionie był ciasny,
a gracze nie wiedzieli, co można tapnąć. Właściciel zadania zlecił: czytelny tor, wyraźne zwrotnice (pulsująca ramka),
wyraźne kamienie, instrukcja w jednej linii, feedback po sukcesie, poziom 3 wyraźnie łatwiejszy; spójny pixel art.

## Decyzja

- Poziomy 1/2/3: **1 zwrotnica (1 na kamień), 2 zwrotnice (1 na kamień), 2 zwrotnice (obie na kamień)**
  (zamiast 1/2/3 zwrotnic z losową liczbą błędnych).
- Zwrotnica, która teraz prowadzi na kamień, ma pulsującą ramkę „TAP” na wolnym torze; kamień na trasie ma czerwoną ramkę.
- Ustawiona trasa: jasne szyny z podkładami; nieustawione tory: ciemne. Strzałki przed wagonikiem, dopóki gracz go nie ruszy.
- Sukces: „WYJECHAŁ!”, zielony wagonik, wibracja. Pixel art: płótno w niskiej rozdzielczości, ostre rogi, twarde cienie.

## Dlaczego

Liczba zwrotnic do przestawienia jest teraz stała na poziom (przewidywalny czas), a poziom 3 różni się od 2 tylko tym,
że obie zwrotnice trzeba przestawić. Trzy odcinki na szerokości telefonu dawały za krótkie, nieczytelne rozjazdy.

## Konsekwencje

- Tabela w `docs/PROJEKT.md` §6 (1/2/3 kamienie) jest nieaktualna dla wagonika – do poprawienia przez właściciela dokumentu.
- Ramka „TAP” podpowiada rozwiązanie – to świadome: minigierka ma kosztować uwagę, a nie być łamigłówką.
