# AGENTS.md – zasady dla agentów AI (i ludzi)

Gra imprezowa w **przeglądarce**, cały kod w **TypeScript** (tryb `strict`): serwer Node.js ≥ 20.6 (uruchamiany przez `tsx`, `ws`, `qrcode`),
klienci budowani przez `esbuild` (`<canvas>` + HTML/CSS), telefony jako kontrolery. Walidacja danych z zewnątrz: **zod**.
**Bez frameworków UI i bez nowych zależności npm bez decyzji.**
Priorytet: działająca, grywalna gra. Czystość kodu jest drugorzędna, ALE granice obszarów i typy są nienaruszalne.

**Przed każdym zadaniem przeczytaj `GAME.md`** (czym jest gra, zakres, „NIE robimy”), a przy logice gry także `docs/PROJEKT.md`.
API rdzenia i struktura: `docs/TECH.md`. Jak dodać stację / fazę / minigierkę: `docs/rozbudowa.md`. Zadania: `docs/PLAN-PRACY.md`.

Lider: @<login> – człowiek, który decyduje o rdzeniu (`src/server/game/game.ts`, `types.ts`, `src/server/hub.ts`, `src/shared/*`),
`GAME.md`, strukturze repo i scala obszary w grę. „Zapytaj człowieka” = zapytaj osobę, która dała ci zadanie; sprawy wspólne rozstrzyga lider.

## Mapa repo

- `GAME.md` – opis gry (stan aktualny). TYLKO DO ODCZYTU.
- `docs/` – `PROJEKT.md` (zasady), `TECH.md` (technika i API), `PLAN-PRACY.md` (zadania), `rozbudowa.md`, `protocol.md`, `assets.md`.
- `src/shared/` – typy, stałe i schematy zod wspólne dla serwera i klientów (`protocol.ts`, `screens.ts`, `map.ts`, `constants.ts`). Obszar lidera.
- `src/server/` – `main.ts`, `http.ts`, `hub.ts` (WebSocket, protokół), `tunnel.ts`, `log.ts`, `matchlog.ts`, `config.ts`. Obszar lidera.
- `src/server/game/game.ts`, `types.ts`, `util.ts` – rdzeń gry. Obszar lidera.
- `src/server/game/ids.ts`, `vars.ts`, `events.ts`, `balance.ts` – listy id, stan z typami, zdarzenia, liczby (zmiany addytywne, zasada 6).
- `src/server/game/stations/<typ>.ts` – jedna stacja = jeden plik (szablon `_template.ts`), rejestr `index.ts`.
- `src/server/game/phases/<id>.ts` – jedna faza = jeden plik (szablon `_template.ts`), rejestr `index.ts`.
- `src/server/game/bots.ts`, `map.ts` (+ generator), `tools/sim.ts` – boty, mapa, symulacja balansu.
- `src/client/phone/` – telefon: `main.ts`, `screens/*`, `minigames/<id>.ts` (szablon `_template.ts`, rejestr `index.ts`).
- `src/client/host/` – ekran gry: `main.ts` (HUD, panele, klawisze), `render.ts` (plansza), `assets.ts`. `src/client/admin/` – panel admina.
- `src/client/common/net.ts` – połączenie, walidacja wiadomości, przechwytywanie błędów (obszar lidera).
- `public/` – `host.html`, `join.html`, `admin.html`, `assets/` (PNG + `manifest.json`), `build/` (generowane, nie commitujemy).
- `content/` – dane bez kodu (mapa zapasowa). `test/` – testy. `tools/` – `verify.sh`, `build-client.ts`, `dev.ts`, `sim.ts`, `make-placeholders.ts`.
- `docs/decisions/` – zapis decyzji: DLACZEGO coś działa tak, a nie inaczej. Jeden plik = jedna decyzja.
  `tech/` – techniczne, `design/` – o grze (gameplay, balans, „feel”, zakres).
- `.claude/skills/` – skille agentów (sekcja „Skille”). `.agents/skills` to symlink do tego folderu.

## Obszary

Obszar = jednostka pracy i własności (odpowiednik modułu). Nazwa obszaru = etykieta `mod:<obszar>`.

| Obszar | Pliki |
|---|---|
| `stacja-<typ>` | `src/server/game/stations/<typ>.ts` (+ test w `test/`) |
| `faza-<id>` | `src/server/game/phases/<id>.ts` |
| `minigierka-<id>` | `src/client/phone/minigames/<id>.ts` |
| `mapa` | `src/server/game/map.ts`, `src/server/game/mapgen.ts`, `content/` |
| `pogoda` | `src/server/game/weather.ts`, `src/server/game/hazards.ts` |
| `boty` | `src/server/game/bots.ts`, `tools/sim.ts` |
| `telefon` | `src/client/phone/main.ts`, `src/client/phone/screens/*`, `public/join.html` |
| `ekran` | `src/client/host/*`, `public/host.html` |
| `admin` | `src/client/admin/*`, `public/admin.html` |
| `grafika` | `public/assets/`, `tools/make-placeholders.ts` |
| `testy` | `test/*` (poza testem własnego obszaru, który pisze właściciel) |
| `rdzen` (lider) | `src/shared/*`, `src/server/*.ts`, `src/server/game/{game,types,util}.ts`, rejestry `index.ts`, `src/client/common/*`, `package.json`, `tsconfig*.json` |

## Twarde zasady (MUST)

1. Pracujesz WYŁĄCZNIE w plikach obszaru wskazanego w zadaniu. Jeśli zadanie go nie wskazuje – zapytaj, zanim cokolwiek zmienisz.
   Wyjątki: nowy plik w `docs/decisions/` (zasada 10), test swojego obszaru w `test/`, addytywne wpisy w `ids.ts`, `vars.ts`,
   `events.ts`, `balance.ts` i jedna linia w rejestrze `index.ts` dla Twojej stacji / fazy / minigierki.
2. Nowa stacja / faza / minigierka powstaje przez skopiowanie szablonu (`_template.ts`) – kroki w `docs/rozbudowa.md`.
3. Stacje i fazy NIE importują się nawzajem. Komunikacja wyłącznie przez API rdzenia (`g`), zdarzenia (`g.emit` / `g.bus.on`),
   stan w `vars.ts` i liczby w `balance.ts`.
4. Telefon i ekran gry nie znają zasad: rysują to, co przysłał serwer (`PhoneScreen`, `HostState`). Logika gry tylko na serwerze.
5. Rdzeń i protokół są obszarem lidera. Jeśli potrzebujesz nowej wiadomości, pola w `HostState`/`PhoneScreen` albo metody `Game`:
   ZATRZYMAJ SIĘ, opisz propozycję (nazwa, typy, kto wysyła, kto odbiera) i poczekaj na decyzję człowieka.
6. `ids.ts`, `vars.ts`, `events.ts`, `balance.ts`: zmiany wyłącznie addytywne (nowe klucze z wartością domyślną).
   Zmiana istniejącej wartości w `balance.ts` = zmiana balansu: `npm run sim` przed i po, wynik w opisie PR.
7. Nie edytuj `src/shared/*`, `src/server/*.ts`, `src/server/game/{game,types,util}.ts`, `src/client/common/*`, `package.json`,
   `tsconfig*.json`, `AGENTS.md`, `GAME.md`, chyba że zadanie wprost tego wymaga.
8. Nie dodawaj zależności npm. Nie commituj `node_modules/`, `logs/`, `public/build/`. Nie twórz symlinków – jedyny dozwolony to `.agents/skills`.
9. Nie refaktoruj niczego poza zakresem zadania.
10. Decyzje: zanim zmienisz coś w danym obszarze, przejrzyj `docs/decisions/`
    (`grep -ril "<obszar albo temat>" docs/decisions`) – nie cofaj zapisanych decyzji bez pytania.
    Gdy podejmujesz decyzję techniczną, której nie widać z kodu, a ktoś mógłby ją później „naprawić”, dodaj plik
    `docs/decisions/tech/RRRR-MM-DD-opis.md` z `docs/decisions/_template.md`.
    Decyzji o grze (`design/`) NIE podejmujesz sam – zapytaj człowieka, a jego odpowiedź zapisz w `docs/decisions/design/`.
    Istniejących plików nie przepisuj: nowa decyzja zastępuje starą, a w starej zmieniasz tylko linię `Status`.

## Konwencje TypeScript

- Tryb `strict` + `noUncheckedIndexedAccess`: indeks tablicy/rekordu może być `undefined` – obsłuż to, nie wyciszaj.
- **Zakaz `any`** i `as any`. Dane z zewnątrz (WebSocket, HTTP, pliki JSON) tylko przez schemat zod (`safeParse`).
- Typy z schematów: `z.infer<typeof Schema>`; nie duplikuj ręcznie typów, które ma schemat.
- Definicje stacji / faz: `export const nazwa = { … } satisfies StationDef` (albo z adnotacją typu).
- Importy z rozszerzeniem `.ts`; importy samych typów przez `import type`.
- Nieużywane parametry z prefiksem `_` (`noUnusedParameters`).
- Teksty w grze i komentarze po polsku. Odmiana liczebników: `plural(n, 'prezent', 'prezenty', 'prezentów')` z `util.ts`.
- Wartości do strojenia w `balance.ts`, stan w `vars.ts` – nie magiczne liczby ani pola „na boku”.
- Każde ważne zdarzenie gry: `g.emit(...)` (typ z `events.ts`, trafia do dziennika meczu `logs/match-*.jsonl`).
- Takt serwera (20 Hz) i pętla rysowania są gorące: nic ciężkiego w środku.

## Grafiki

- PNG pixel art w skali natywnej (kafel 32×16, izometria 2:1), magenta `#FF00FF` / `#B400B4` = kolor gracza.
- Podmiana = nowy PNG pod tą samą nazwą; nowa grafika = wpis w `public/assets/manifest.json` (`file`, `anchor`, opcjonalnie `tint`, `label`).
- Szczegóły: `docs/assets.md`. Placeholdery: `npm run placeholders`.

## Weryfikacja – przed każdym commitem

    tools/verify.sh

Sprawdza typy (`npm run typecheck`: serwer i klient osobno), testy logiki (`npm test`) i smoke test całej gry przez sieć (`npm run smoke`).
Jeśli coś nie przechodzi – napraw, nie obchodź. Zielona weryfikacja ≠ dobra gra: na koniec
powiedz człowiekowi, co konkretnie ma sprawdzić, grając (np. „ekran gry + 2 telefony, wejdź do kopalni”).

## Git

- Branch: `<obszar>/<krótki-opis>`. Nigdy nie commituj na `main`.
- Małe PR-y, merge co 1–2 h. Tytuł PR: `[<obszar>] <co>`.
- Commity krótkie, w trybie rozkazującym (`Add coal minigame`). W opisie PR: ID zadania z `docs/PLAN-PRACY.md`.
- Konflikty: zachowaj obie zmiany, potem `tools/verify.sh`.

## GitHub: issues i board

Repo `H4wk507/BITHACK-2026`, board „SPRINT 0”: https://github.com/users/H4wk507/projects/4
(kolumny `TODO → In progress → Review → Done`). Używaj `gh` – repo wykrywa sam z `git remote`.

- **Jedno issue = jeden obszar.** Pierwsza linia treści: `**Obszar:** <obszar>` (lista w sekcji „Obszary”).
  Funkcja dotykająca kilku obszarów to: issue na kontrakt dla lidera (wiadomość w protokole, metoda rdzenia,
  zdarzenie) + osobne issue na każdy obszar, zablokowane przez kontrakt. Obszar robisz i testujesz na
  atrapach (test jednostkowy, boty, `/admin`) – nie czekasz na inne obszary.
- **Treść:** co ma działać z perspektywy gracza + sekcja „Gotowe, gdy:” z checklistą
  (zawsze z punktem `tools/verify.sh przechodzi`).
- **Etykiety:** `mod:<obszar>`, `tech`, `design`. Brakującą etykietę obszaru utwórz:
  `gh label create "mod:<obszar>" --color 5319E7`.
- **Zależności** – natywne relacje GitHuba, nie tekst w treści:
  `gh issue create ... --blocked-by 1,2` albo `gh issue edit 3 --add-blocked-by 1`.
  Otwarte blokady: `gh api 'repos/{owner}/{repo}/issues/<n>' --jq .issue_dependencies_summary.blocked_by`
  (0 = można zaczynać). Grupowanie: `gh issue create --parent <n>` (sub-issue).
- **Zakładanie issues:** tylko gdy człowiek o to prosi (albo przez `/to-tickets`).
  Na boardzie lądują same (automatyzacja), w kolumnie `TODO`.
- **Start pracy:** nie bierz issue z otwartymi blokadami. Przypisz się:
  `gh issue edit <n> --add-assignee @me`. Kolumnę `In progress` ustawia człowiek.
- **PR:** w opisie `Closes #<n>` – po merge'u issue się zamyka i przechodzi do `Done`.
- **Przekazanie pracy:** kończysz sesję, a zadanie nie jest skończone → komentarz w issue
  (`gh issue comment <n> --body-file <plik>`): co zrobione, co zostało, ślepe uliczki,
  następny krok, nazwa brancha. Kto przejmuje, zaczyna od `gh issue view <n> --comments`.
  Stan pracy idzie do issue, a nie do `docs/` – w `docs/decisions/` są tylko trwałe decyzje.

## Skille

Folder: `.claude/skills/` (opis: `.claude/skills/README.md`). `.agents/skills` to symlink –
te same skille widzą Codex, Gemini CLI, Copilot i Cursor.

- `/grill-me` – przesłuchanie planu rundami pytań. Do wypełniania `GAME.md` i przed większą funkcją.
- `/to-tickets` – plan → issues z natywnymi blokadami. Konfiguracja dla tego repo
  (NIE uruchamiaj `/setup-matt-pocock-skills`):
  - tracker: GitHub Issues tego repo, zasady jak w sekcji „GitHub: issues i board”,
  - etykiety: `mod:<obszar>` / `tech` / `design` zamiast `ready-for-agent`,
  - „pionowy wycinek” = coś grywalnego od początku do końca, ale ticket nie przekracza granicy
    obszaru – funkcję między obszarami dziel na kontrakt + tickety obszarów (jak wyżej),
  - słownik i decyzje: `GAME.md`, `docs/PROJEKT.md` i `docs/decisions/` (nie ma `GLOSSARY.md` ani `docs/adr/`),
  - gotowa lista zadań: `docs/PLAN-PRACY.md`.
- `/adversarial-review` – po skończeniu zmiany, przed otwarciem PR.

## Code review (gdy poproszono)

Przejrzyj `git diff main...HEAD` pod kątem:

1. naruszeń granic obszarów i zmian w rdzeniu, `src/shared/*`, protokole, `package.json` bez uzgodnienia,
2. typów: `any`, `as` obchodzące typy, dane z zewnątrz bez schematu zod, nieobsłużone `undefined`,
3. zaufania do klienta: logika gry w telefonie, wynik minigierki przyjęty bez weryfikacji serwera,
4. crashy: brak obsługi rozłączenia, dzielenie przez zero, pusta lista w `rng.pick`,
5. wycieków: timery i nasłuchiwacze bez sprzątania (minigierki!), rosnące tablice bez limitu,
6. kosztownych operacji w takcie serwera albo w pętli rysowania,
7. liczb w kodzie zamiast w `balance.ts`.
   Raportuj tylko konkretne problemy z plikiem i linią.

## Kiedy pytać człowieka

- Zadanie wymaga zmiany w rdzeniu, `src/shared/*`, protokole, `package.json` albo w cudzym obszarze.
- Nie wiadomo, jak coś ma działać lub „się czuć” w grze.
- Zmiana wymagałaby usunięcia lub dużej przebudowy istniejącego kodu.
