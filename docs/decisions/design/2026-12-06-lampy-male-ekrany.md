# Podłącz lampy: czytelne na małych telefonach, prościej w kolejnych dniach

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp
Dotyczy: `src/client/phone/minigames/lampy.ts`; zastępuje poziomy z `2026-12-05-lampy-czytelnosc.md` (reszta tamtej decyzji obowiązuje)

## Kontekst

Playtest na prawdziwych telefonach: „na małych telefonach ma być czytelne; możesz nieco uprościć minigierki,
żeby nie były tak trudne w kolejnych dniach”. Na 320×568 pola 4×4 / 5×5 były małe, a w poziomie (568×320)
plansza w ogóle się nie mieściła pod instrukcją. Właściciel zadania zlecił: większe pola i gniazda, grubsze kable,
instrukcja ≥ 14 px, bez wychodzenia poza ekran (pion i poziom), najwyżej 2 kable na poziomach 1–2 i 3 na poziomie 3,
mniejsza plansza, hojna tolerancja puszczenia kabla (dociągnięcie do gniazda).

## Decyzja

- Poziomy 1/2/3: **2 kable na 3×3, 2 kable na 3×4, 3 kable na 3×5** (zamiast 2/3/3 kabli na 4×4/4×4/5×5); ścieżki 3–5 pól.
- Wąska plansza obraca się do kształtu ekranu (wybierana orientacja z większymi polami); w poziomie instrukcja i licznik są
  z boku planszy, żeby plansza dostała całą wysokość.
- Puszczenie palca do ~1 pola od właściwego gniazda (albo koniec kabla tuż obok gniazda) dociąga kabel do gniazda.
  Dotknięcie do pół pola za krawędzią planszy liczy się jako skrajne pole.
- Kable grubsze (~40% pola), instrukcja krótsza: „Połącz kablem lampę z gniazdem o tym samym numerze” (16 px).

## Dlaczego

Wysokość pola gry w poziomie na 320×568 to ok. 160 px – plansza o boku 3 pól daje tam ~44–50 px na pole, 4 pola już nie.
Mniej kabli i krótsze ścieżki skracają minigierkę w późnych dniach; numer + kolor zostają (daltonizm).

## Konsekwencje

- Poziom 3 jest tylko odrobinę trudniejszy od 2 (dłuższa plansza, trzeci kabel). To świadome: minigierka ma kosztować chwilę uwagi.
- Nagłówek telefonu (obszar `telefon`) zajmuje w poziomie prawie połowę wysokości – przy dalszych skargach to tam jest zapas.
