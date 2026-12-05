# AGENTS.md – zasady dla agentów AI (i ludzi)

Gra imprezowa w **przeglądarce**: serwer **Node.js ≥ 20** (`ws`, `qrcode`), klienci w **czystym JavaScripcie**
(moduły ES, `<canvas>`, HTML/CSS), telefony jako kontrolery. **Bez frameworków, bundlerów i TypeScriptu.**
Priorytet: działająca, grywalna gra. Czystość kodu jest drugorzędna, ALE granice obszarów są nienaruszalne.

**Przed każdym zadaniem przeczytaj `GAME.md`** (czym jest gra, zakres, „NIE robimy”), a przy logice gry także `docs/PROJEKT.md`.

Lider: @<login> – człowiek, który decyduje o rdzeniu (`server/game/game.js`, `server/hub.js`, protokół),
`GAME.md`, strukturze repo i scala obszary w grę. „Zapytaj człowieka” = zapytaj osobę,
która dała ci zadanie; sprawy wspólne rozstrzyga lider.

## Mapa repo

- `GAME.md` – opis gry (stan aktualny). TYLKO DO ODCZYTU.
- `docs/PROJEKT.md` – pełne zasady gry; `docs/TECH.md` – architektura; `docs/PLAN-PRACY.md` – zadania.
- `server/` – serwer: `index.js` (HTTP, QR), `hub.js` (WebSocket, protokół), `tunnel.js`, `log.js`, `matchlog.js`, `config.js`. Obszar lidera.
- `server/game/game.js` – rdzeń gry (gracze, ruch, AKCJA, silnik faz, widoki). Obszar lidera.
- `server/game/balance.js` – WSZYSTKIE liczby gry.
- `server/game/stations/<nazwa>.js` – jedna stacja = jeden plik (szablon `_template.js`), rejestr `index.js`.
- `server/game/phases/<nazwa>.js` – jedna faza = jeden plik (szablon `_template.js`), rejestr `index.js`.
- `server/game/bots.js`, `tools/sim.js` – boty i symulacja balansu.
- `public/js/minigames/<nazwa>.js` – jedna minigierka telefonu = jeden plik (interfejs w `docs/TECH.md`).
- `public/js/phone.js` + `public/join.html` – telefon; `public/js/render.js` + `host.js` + `host.html` – ekran gry;
  `public/js/net.js` – połączenie i przechwytywanie błędów (wspólne).
- `public/assets/` + `manifest.json` – grafiki (zasady: `docs/assets.md`).
- `content/` – dane bez kodu. `test/` – testy. `tools/` – `verify.sh`, `sim.js`, `make-placeholders.js`.
- `docs/decisions/` – zapis decyzji: DLACZEGO coś działa tak, a nie inaczej. Jeden plik = jedna decyzja.
  `tech/` – techniczne, `design/` – o grze (gameplay, balans, „feel”, zakres).
- `.claude/skills/` – skille agentów (sekcja „Skille”). `.agents/skills` to symlink do tego folderu.

## Obszary

Obszar = jednostka pracy i własności (odpowiednik modułu). Nazwa obszaru = etykieta `mod:<obszar>`.

| Obszar | Pliki |
|---|---|
| `stacja-<nazwa>` | `server/game/stations/<nazwa>.js` (+ test w `test/game.test.js`) |
| `faza-<nazwa>` | `server/game/phases/<nazwa>.js` |
| `minigierka-<nazwa>` | `public/js/minigames/<nazwa>.js` |
| `mapa` | `server/game/mapgen.js`, `content/` |
| `pogoda` | `server/game/weather.js`, `server/game/hazards.js` |
| `boty` | `server/game/bots.js`, `tools/sim.js` |
| `telefon` | `public/js/phone.js`, `public/join.html` |
| `ekran` | `public/js/render.js`, `public/js/host.js`, `public/host.html` |
| `admin` | `public/admin.html`, `public/js/admin.js` |
| `grafika` | `public/assets/` |
| `rdzen` (lider) | `server/game/game.js`, `server/game/util.js`, rejestry `index.js`, `server/*.js`, `public/js/net.js` |

## Twarde zasady (MUST)

1. Pracujesz WYŁĄCZNIE w plikach obszaru wskazanego w zadaniu. Jeśli zadanie go nie wskazuje – zapytaj,
   zanim cokolwiek zmienisz. Wyjątki: nowy plik w `docs/decisions/` (zasada 10), test swojego obszaru
   w `test/game.test.js`, nowe klucze w `balance.js` (zasada 6).
2. Nowa stacja / faza / minigierka powstaje przez skopiowanie szablonu (`_template.js` albo wzór z `docs/TECH.md`)
   i jedną linię w rejestrze `index.js` (rejestr edytujesz tylko o tę linię).
3. Stacje i fazy NIE importują się nawzajem. Komunikacja wyłącznie przez:
   - API rdzenia (`g.eco`, `g.stat`, `g.emit`, `g.now`, `g.balance` …),
   - zdarzenia `g.emit('<nazwa>', {...})` i `g.bus.on(...)`,
   - dane w `balance.js` i `content/`.
4. Telefon nie zna zasad gry: pokazuje ekran przysłany przez serwer (`dpad` / `choice` / `card` / `minigame`).
   Logika gry tylko na serwerze.
5. Protokół (`server/hub.js`, `docs/protocol.md`) i rdzeń (`server/game/game.js`) są obszarem lidera.
   Jeśli potrzebujesz nowej wiadomości, pola w stanie albo metody rdzenia: ZATRZYMAJ SIĘ, opisz propozycję
   (nazwa, pola z typami, kto wysyła, kto odbiera) i poczekaj na decyzję człowieka.
6. `balance.js`: zmiany wyłącznie addytywne (nowe klucze). Zmiana istniejącej wartości = zmiana balansu:
   `npm run sim` przed i po, wynik w opisie PR.
7. Nie edytuj `server/*.js`, `server/game/game.js`, `public/js/net.js`, `package.json`,
   `AGENTS.md`, `GAME.md`, chyba że zadanie wprost tego wymaga.
8. Nie dodawaj zależności npm (dziś są tylko `ws` i `qrcode`). Nie commituj `node_modules/` ani `logs/`.
   Nie twórz symlinków – jedyny dozwolony to `.agents/skills`.
9. Nie refaktoruj niczego poza zakresem zadania.
10. Decyzje: zanim zmienisz coś w danym obszarze, przejrzyj `docs/decisions/`
    (`grep -ril "<obszar albo temat>" docs/decisions`) – nie cofaj zapisanych decyzji bez pytania.
    Gdy podejmujesz decyzję techniczną, której nie widać z kodu, a ktoś mógłby ją później
    „naprawić” (wybór podejścia, obejście błędu przeglądarki, kontrakt), dodaj plik
    `docs/decisions/tech/RRRR-MM-DD-opis.md` z `docs/decisions/_template.md`.
    Decyzji o grze (`design/`) NIE podejmujesz sam – zapytaj człowieka, a jego odpowiedź
    zapisz w `docs/decisions/design/`. Istniejących plików nie przepisuj: nowa decyzja
    zastępuje starą, a w starej zmieniasz tylko linię `Status`.

## Konwencje JavaScript

- Moduły ES (`import`/`export`), `const`/`let`, bez `var`. Node: `"type": "module"`.
- Nazwy plików `kebab-case` albo jedno słowo małymi literami; funkcje i zmienne `camelCase`.
- Teksty w grze i komentarze po polsku. Odmiana liczebników przez pomocnika (np. `prezenty(n)`).
- Wartości do strojenia w `balance.js`, nie magiczne liczby w kodzie.
- Wejście od klienta jest niezaufane: waliduj typy i zakresy na serwerze (wzór: `hub.js`, `game.move`).
- Każde ważne zdarzenie gry: `g.emit(...)` (trafia do dziennika meczu `logs/match-*.jsonl`).
- Pętla rysowania i takt serwera (20 Hz) są gorące: nic ciężkiego w środku (żadnych pełnych przebudów DOM co klatkę).
- Błędy w przeglądarce nie mogą wywrócić gry: `net.js` przechwytuje je i wysyła do logów serwera.

## Grafiki

- PNG pixel art w skali natywnej (kafel 32×16, izometria 2:1), magenta `#FF00FF` / `#B400B4` = kolor gracza.
- Podmiana = nowy PNG pod tą samą nazwą; nowa grafika = wpis w `public/assets/manifest.json` (`file`, `anchor`).
- Szczegóły: `docs/assets.md`. Placeholdery: `npm run placeholders`.

## Weryfikacja – przed każdym commitem

    tools/verify.sh

Sprawdza składnię JS, testy logiki (`npm test`) i smoke test całej gry przez sieć (`npm run smoke`).
Jeśli coś nie przechodzi – napraw, nie obchodź. Zielona weryfikacja ≠ dobra gra: na koniec
powiedz człowiekowi, co konkretnie ma sprawdzić, grając (np. „ekran gry + 2 telefony, wejdź do kopalni”).

## Git

- Branch: `<obszar>/<krótki-opis>`. Nigdy nie commituj na `main`.
- Małe PR-y, merge co 1–2 h. Tytuł PR: `[<obszar>] <co>`.
- Commity krótkie, w trybie rozkazującym (`Add coal minigame`).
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

1. naruszeń granic obszarów i zmian w rdzeniu, protokole, `package.json` bez uzgodnienia,
2. zaufania do klienta: logika gry w telefonie, brak walidacji wiadomości na serwerze,
3. crashy: `undefined` z mapy graczy, brak obsługi rozłączenia, dzielenie przez zero,
4. wycieków: timery i nasłuchiwacze bez sprzątania, rosnące tablice bez limitu,
5. kosztownych operacji w takcie serwera albo w pętli rysowania,
6. liczb w kodzie zamiast w `balance.js`.
   Raportuj tylko konkretne problemy z plikiem i linią.

## Kiedy pytać człowieka

- Zadanie wymaga zmiany w rdzeniu, protokole, `package.json` albo w cudzym obszarze.
- Nie wiadomo, jak coś ma działać lub „się czuć” w grze.
- Zmiana wymagałaby usunięcia lub dużej przebudowy istniejącego kodu.
