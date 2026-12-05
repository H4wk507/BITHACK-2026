# Wypchnij wagonik: małe telefony i prostsze późniejsze dni

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp
Dotyczy: `src/client/phone/minigames/wagonik.ts`; zastępuje `2026-12-05-wagonik-czytelnosc.md` (część o poziomach)

## Kontekst

Playtest: „czytelne na małych telefonach; prościej, nie tak trudno w późniejsze dni”. Na 320×568 w poziomie
plansza miała ok. 100 px wysokości – wagonik i górny tor wychodziły poza ekran, ramki „TAP” miały ok. 60 px szerokości.
Właściciel zadania zlecił: poziom 2–3 najwyżej 2 zwrotnice z 1 kamieniem na trasie, cele dotyku ≥ 64 px,
tor i wagonik mieszczą się na 320×568, 360×640, 375×667 w pionie i poziomie, instrukcja ≥ 14 px.

## Decyzja

- Poziomy 1/2/3: **1 zwrotnica (1 na kamień), 2 zwrotnice (1 na kamień), 2 zwrotnice (1 na kamień)** –
  poziom 3 nie jest już trudniejszy od 2.
- Ramka „TAP” ma co najmniej 64 × 64 px CSS i obejmuje prawie cały odcinek; chwyt wagonika co najmniej 64 px.
- Rozstaw torów i rozmiar piksela płótna (4 → 3 → 2 px CSS) dobierane do wysokości planszy, tor wyśrodkowany razem z wagonikiem.
- W poziomie na niskim ekranie instrukcja stoi w kolumnie z lewej, tor ma całą wysokość. Instrukcja krótsza, 16 px.

## Dlaczego

Prośba z playtestu; poziom 3 = poziom 2 daje przewidywalny, krótki czas na każdym dniu.

## Konsekwencje

- Wagonik nie rośnie w trudności z poziomem – trudność dnia muszą nieść inne elementy gry.
