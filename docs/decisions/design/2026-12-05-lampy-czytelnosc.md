# Podłącz lampy: czytelniejszy wygląd i łatwiejszy poziom 3

Data: 2026-12-05
Status: przyjęta
Autor: @jaqbp
Dotyczy: `src/client/phone/minigames/lampy.ts`, poziomy z `docs/PROJEKT.md` §6 i `2026-12-05-minigierki-z-decyzja.md`

## Kontekst

Playtest na prawdziwych telefonach: „Minigierki fajne, ale poprawić UI i wygląd ogólnie; popraw czytelność;
niech nie będą aż takie trudne na koniec”. Poziom 3 (5 kabli na 5×5) zajmował nowicjuszowi wyraźnie więcej niż 3–5 s.
Właściciel zadania zlecił: łatwiejszy poziom 3 (mniej kabli / mniejsza plansza, ~4–6 s dla nowicjusza), szybkie poziomy 1–2,
oraz spójny pixel art w całym UI.

## Decyzja

- Poziomy 1/2/3: **2 kable (4×4), 3 kable (4×4), 3 kable (5×5)** (zamiast 3/4/5).
- Każdy kolor ma numer (1, 2, 3) na lampie i gnieździe – rozróżnialne także przy daltonizmie; kolory: bursztyn, błękit, róż.
- Jednolinijkowa instrukcja i licznik postępu (np. 1/3) nad planszą; podłączona lampa zapala się z rozbłyskiem i wibracją.
- Pixel art: płótno w niskiej rozdzielczości (~4 px CSS na piksel) skalowane bez wygładzania, ostre rogi, twarde cienie.

## Dlaczego

Poziom 3 ma dalej być trochę trudniejszy od 2 (większa plansza, dłuższe kable), ale bez wielu kabli, które blokują się nawzajem –
to one wydłużały czas. Alternatywa „4 kable na 5×5” była na granicy 6 s dla nowicjusza.

## Konsekwencje

- Tabela w `docs/PROJEKT.md` §6 (3/4/5 kabli) jest nieaktualna dla lamp – do poprawienia przez właściciela dokumentu.
- Boty (`botMinigameMs`) bez zmian: minigierka jest krótsza, a nie dłuższa.
