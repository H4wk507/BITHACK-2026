# Jakość testów mierzymy mutacjami; refaktor zabezpiecza lokalny złoty wzorzec, a sieć – test huba w procesie

Data: 2026-12-05
Status: przyjęta
Autor: Piotr Skowroński
Dotyczy: test/mutacje.ts, test/wzorzec.ts, test/rdzen-hub.test.ts, test/rdzen-gra.test.ts, test/README.md

## Kontekst

Pokrycie linii testami logiki wynosiło ~97%, a mimo to celowe błędy w rdzeniu (`game.ts`) przechodziły w 25 na 40
przypadków, a w sieci (`hub.ts`) w 9 na 10. Pokrycie było wysokie, bo partie botów przechodzą przez prawie cały kod,
ale niewiele asercji sprawdzało wynik. Przed refaktorem rdzenia potrzebujemy testów, które naprawdę łapią zmianę zachowania.

## Decyzja

- Siłę testów mierzymy **testami mutacyjnymi** (`npx tsx test/mutacje.ts <plik>`): własny skrypt bez zależności npm
  (Stryker odpada: zasada „bez nowych zależności”). Nie jest częścią `npm test` ani CI – trwa minuty.
- **Złoty wzorzec** (`npx tsx test/wzorzec.ts zapisz` → refaktor → `npx tsx test/wzorzec.ts`) nagrywa pełne partie
  botów do `logs/wzorzec/` i NIE jest commitowany.
- Sieć (`hub.ts`) testujemy **w procesie**: prawdziwy serwer HTTP i klienci `ws`, gra na udawanym zegarze, pętle huba
  na `mock.timers` z `node:test` (bez osobnego procesu i bez czekania na prawdziwe 50 ms).
- Testy rdzenia nie zakładają konkretnej fazy: faza z AKCJĄ to ta, do której prowadzi `start()`, minigierka – kopalnia.

## Dlaczego

- Commitowany snapshot partii zmieniałby się przy każdej zmianie balansu czy fazy. Przy kilkunastu równoległych PR-ach
  byłby ciągłym konfliktem i ktoś w końcu „aktualizowałby” go bez patrzenia. Lokalny wzorzec na czas jednej zmiany
  daje to samo zabezpieczenie bez tego kosztu.
- Test huba w osobnym procesie (jak smoke) byłby wolny i niedeterministyczny. `mock.timers` daje takt na żądanie,
  więc test sprawdza, KTO dostaje JAKĄ wiadomość, w mniej niż 1 s.
- Mutacje pokazują dziury, których pokrycie nie pokazuje. Część mutacji jest równoważna (nic nie zmienia),
  więc wynik czyta człowiek, a nie próg w CI.

## Konsekwencje

- `test/rdzen-hub.test.ts` podmienia `setInterval` i `console.log` na czas swojego pliku (każdy plik testów to osobny
  proces `node --test`, więc nie wpływa to na inne testy).
- Wzorzec obejmuje tylko to, co robią boty. Kod, którego boty nie dotykają (np. ankieta, Lud, pauza, rozłączenia), muszą
  pilnować testy jednostkowe.
- Narzędzie mutacji zmienia plik źródłowy na czas pomiaru. Po `kill -9` przywróć plik: `git checkout <plik>`
  (kopia jest też w `logs/mutacje/`).
