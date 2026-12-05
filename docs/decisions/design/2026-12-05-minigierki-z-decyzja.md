# Minigierki w kopalni: krótka decyzja zamiast samego przerywacza

Data: 2026-12-05
Status: przyjęta
Autor: @kriskros341
Dotyczy: `src/client/phone/minigames/{lampy,szyb,wagonik,skala}.ts`, `docs/PROJEKT.md` §6

## Kontekst

Minigierki z `PROJEKT.md` §6 były czystymi przerywaczami (dopasuj kolor, tapnij po kolei, przeciągnij, klikaj).
Ich rola w grze to koszt uwagi: kopiący patrzy w telefon, a nie na TV. Przy ok. 15 wizytach w kopalni na partię
szybko się nudzą, a jury ocenia grywalność i oryginalność.

## Decyzja

Każda minigierka zostaje w limicie 3–5 s i jednym geście, ale dostaje odrobinę myślenia:

- **Podłącz lampy:** kable prowadzone po kratce i nie mogą się krzyżować (jak Flow). Kable wchodzące na zajęte pole
  się zatrzymują; puszczony niedokończony kabel wraca. Poziomy 1/2/3: 3 kable (4×4), 4 kable (5×5), 5 kabli (5×5).
- **Otwórz szyb:** pomyłka = **kara 2 s** (plansza zablokowana), postęp zostaje (zamiast resetu od 1).
  Od poziomu 3 jedna liczba-wabik: pęknięta kopia, której tapnięcie też daje karę.
- **Wypchnij wagonik:** zamiast tapania kamieni gracz przestawia zwrotnice (tapnięcie toru) na tor bez kamienia
  i przeciąga wagonik do prawej krawędzi. Wagonik staje przed kamieniem. 1/2/3 zwrotnice.
- **Rozbij skałę:** bez zmian (zapasowa).

## Dlaczego

Decyzja człowieka (właściciela zadania) po przeglądzie minigierek. Prawdziwe łamigłówki odrzucone: wydłużyłyby kopanie
i zepsuły tempo dnia. Kara 2 s zamiast resetu: pomyłka boli, ale nie zabija minuty na jednej minigierce.

## Konsekwencje

- Czas minigierki dalej ok. 3–5 s (boty: `botMinigameMs`).
- Wynik liczy telefon; serwer sprawdza tylko czas i odległość (bez zmian).
- Poziom z serwera przycinany do 1–3 (kilof może dać 0).
