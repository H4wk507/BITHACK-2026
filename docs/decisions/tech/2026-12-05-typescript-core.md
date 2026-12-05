# TypeScript + zod w całym repo, rdzeń gry oddzielony od mechanik

Data: 2026-12-05
Status: przyjęta
Autor: zespół (decyzja człowieka, zapisana przez agenta)
Dotyczy: src/, package.json, tsconfig*.json, tools/, test/, AGENTS.md

## Kontekst

Prototyp w czystym JavaScripcie działał, ale code review znalazło błędy wynikające z braku typów i walidacji
(np. kierunek ruchu `constructor` psujący postać, komendy admina bez sprawdzania parametrów). Zespół chce budować grę od nowa
na pewnym fundamencie, z podziałem pracy na wiele osób i agentów.

## Decyzja

- Cały kod w **TypeScript** (tryb `strict`, `noUncheckedIndexedAccess`), importy z rozszerzeniem `.ts`.
- **zod** waliduje każde wejście z zewnątrz: wiadomości WebSocket (serwer), wiadomości od serwera (klienci), mapę, manifest grafik, komendy admina.
  Typy protokołu powstają ze schematów (`z.infer`), w jednym miejscu (`src/shared/`).
- Serwer uruchamiany przez **tsx** (bez kroku kompilacji), klienci budowani przez **esbuild** do `public/build/`,
  typy sprawdza `tsc` (TypeScript 7) osobno dla serwera i klienta.
- Repo zawiera **rdzeń** (silnik faz i stacji, minigierki, ekrany sterowane przez serwer, sieć, logi, testy) i jeden przykład;
  mechaniki gry budujemy jako osobne pliki stacji, faz i minigierek (`docs/PLAN-PRACY.md`).
- Stan gry, zdarzenia, liczby i listy id mają typy w osobnych plikach (`vars.ts`, `events.ts`, `balance.ts`, `ids.ts`);
  kompilator pilnuje, żeby każde id miało definicję w rejestrze.

## Dlaczego

- Typy + schematy łapią całe klasy błędów przed uruchomieniem (literówki w polach, złe dane od klienta, niespójny protokół).
- Wspólne schematy dla serwera i klientów = jeden kontrakt; zmiana protokołu od razu pokazuje wszystkie miejsca do poprawy.
- tsx i esbuild nie wymagają konfiguracji i działają szybko; brak frameworków zostaje (lekko, mało do zepsucia na sali).
- Odrzucone: zostanie przy JS (brak typów), framework UI (niepotrzebny przy kilku ekranach), osobne paczki monorepo (zbędna złożoność na 24 h).

## Konsekwencje

- Nowe zależności: `zod` (runtime), `typescript`, `tsx`, `esbuild`, `@types/*` (dev). Inne zależności tylko po decyzji.
- `tools/verify.sh` = `typecheck` + `test` + `smoke`.
- Zakaz `any`; dane z zewnątrz tylko przez schemat. Konwencje: `AGENTS.md`, sekcja „Konwencje TypeScript”.
- Klient działa w przeglądarkach Safari 15+ / Chrome 90+ (cel esbuild).
