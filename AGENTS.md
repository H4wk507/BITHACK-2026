# AGENTS.md – zasady dla agentów AI (i ludzi)

Gra 2D na hackathon w **Godot 4.7.2-stable** (bez .NET, tylko GDScript), renderer Compatibility.
Używaj API Godota 4.x. NIE używaj składni z Godota 3 (`KinematicBody2D`, `yield`,
`export var`, `onready var` bez `@`) – to częsty błąd modeli.
Priorytet: działająca, grywalna gra. Czystość kodu jest drugorzędna, ALE granice modułów
są nienaruszalne.

**Przed każdym zadaniem przeczytaj `GAME.md`** – czym jest gra, styl, zakres i lista „NIE robimy”.

Lider: @<login> – człowiek, który decyduje o kontraktach (`core/`), `shared/`, `main/`,
`project.godot`, `GAME.md` i scala moduły w grę. „Zapytaj człowieka” = zapytaj osobę,
która dała ci zadanie; sprawy wspólne rozstrzyga lider.

## Mapa repo

- `GAME.md` – opis gry (stan aktualny). TYLKO DO ODCZYTU.
- `core/` – kontrakty między modułami: `EventBus` (sygnały), `Groups` (nazwy grup). TYLKO DO ODCZYTU.
- `shared/` – komponenty, narzędzia i assety używane przez ≥2 moduły.
- `modules/<moduł>/` – kod, sceny i assety jednego modułu. Karta modułu: `modules/<moduł>/README.md`.
- `modules/_template/` – wzorzec. Nie edytuj, nie używaj w grze.
- `main/` – składanie modułów w grę. Edytuje tylko lider.
- `tools/` – `new_module.sh`, `check_module_boundaries.sh`, `verify.sh`.
- `docs/decisions/` – zapis decyzji: DLACZEGO coś działa tak, a nie inaczej. Jeden plik = jedna decyzja.
  `tech/` – techniczne, `design/` – o grze (gameplay, balans, „feel”, zakres).
- `.claude/skills/` – skille agentów (sekcja „Skille”). `.agents/skills` to symlink do tego folderu.

## Twarde zasady (MUST)

1. Pracujesz WYŁĄCZNIE w `modules/<moduł>/` wskazanym w zadaniu. Jeśli zadanie go nie
   wskazuje – zapytaj, zanim cokolwiek zmienisz. Wyjątek: możesz dodać NOWY plik
   w `docs/decisions/` (zasada 10).
2. Nowy moduł tworzysz tylko przez `tools/new_module.sh <nazwa>`, nigdy ręcznie.
3. NIGDY nie odwołuj się do `res://modules/<inny_moduł>/` (preload, load, ExtResource,
   instancjonowanie sceny). `tools/check_module_boundaries.sh` to wykrywa.
4. Komunikacja między modułami tylko przez:
   - `EventBus` – zdarzenia („coś się stało”) i prośby (`*_requested`),
   - grupy z `Groups` – znajdowanie węzłów innych modułów w trakcie gry,
   - `shared/` – wspólny kod i assety.
5. `core/` jest tylko do odczytu. Jeśli potrzebujesz nowego sygnału albo grupy: ZATRZYMAJ SIĘ,
   opisz propozycję (nazwa, parametry z typami, kto emituje, kto słucha) i poczekaj na
   decyzję człowieka.
6. `shared/`: tylko rzeczy używane przez ≥2 moduły. Zmiany wyłącznie addytywne – nie zmieniaj
   istniejących sygnatur ani zachowania. Przeniesienie czegoś z modułu do `shared/` to
   osobny, mały PR.
7. Nie edytuj `main/`, `core/`, `project.godot` (Input Map, warstwy fizyki, autoloady),
   `AGENTS.md`, `GAME.md`, chyba że zadanie wprost tego wymaga. Potrzebujesz nowej akcji
   wejścia albo warstwy fizyki? Zaproponuj ją człowiekowi, tak jak sygnał.
8. Nie dodawaj addonów ani zależności. Nie commituj `.godot/`. Pliki `*.uid` i `*.import` commituj.
   Nie twórz symlinków – jedyny dozwolony to `.agents/skills`.
9. Nie refaktoruj niczego poza zakresem zadania.
10. Decyzje: zanim zmienisz coś w danym obszarze, przejrzyj `docs/decisions/`
    (`grep -ril "<moduł albo temat>" docs/decisions`) – nie cofaj zapisanych decyzji bez pytania.
    Gdy podejmujesz decyzję techniczną, której nie widać z kodu, a ktoś mógłby ją później
    „naprawić” (wybór podejścia, obejście błędu Godota, kontrakt), dodaj plik
    `docs/decisions/tech/RRRR-MM-DD-opis.md` z `docs/decisions/_template.md`.
    Decyzji o grze (`design/`) NIE podejmujesz sam – zapytaj człowieka, a jego odpowiedź
    zapisz w `docs/decisions/design/`. Istniejących plików nie przepisuj: nowa decyzja
    zastępuje starą, a w starej zmieniasz tylko linię `Status`.

## Konwencje GDScript

- Statyczne typowanie wszędzie (`var speed: float = 200.0`, typy parametrów i zwracane).
- `snake_case` dla plików, folderów, funkcji, zmiennych; `PascalCase` dla nazw węzłów.
- `class_name` tylko w `core/` i `shared/`. W modułach unikaj; jeśli konieczne – prefiks
  modułu (`InventorySlot`, nie `Slot`), bo nazwy klas są globalne.
- Wartości do strojenia jako `@export`, nie magiczne liczby.
- Węzeł znaleziony przez grupę może być `null` – zawsze to obsłuż.
- Sygnały łącz w `_ready`. Nie wykonuj ciężkich operacji co klatkę (np. `get_nodes_in_group`
  w `_process` → zapamiętaj wynik).

## Sceny i assety

- Edytując `.tscn` jako tekst: zachowaj poprawny format, nie zmieniaj istniejących `uid`
  ani id zasobów. Po edycji uruchom `tools/verify.sh`.
- Każdy moduł ma `test/<moduł>_test.tscn`, który działa BEZ innych modułów (zależności
  zastępuj atrapami). Utrzymuj go w działaniu.
- Assety modułu tylko w `modules/<moduł>/assets/`; wspólne w `shared/assets/`.

## Weryfikacja – przed każdym commitem

    tools/verify.sh

Jeśli coś nie przechodzi – napraw, nie obchodź. Zielona weryfikacja ≠ dobra gra: na koniec
powiedz człowiekowi, co konkretnie ma sprawdzić, grając.

## Git

- Branch: `<moduł>/<krótki-opis>`. Nigdy nie commituj na `main`.
- Małe PR-y, merge co 1–2 h. Tytuł PR: `[<moduł>] <co>`.
- Commity krótkie, w trybie rozkazującym (`Add dash ability`).
- Konflikty: zachowaj obie zmiany, potem `tools/verify.sh`.

## GitHub: issues i board

Repo `H4wk507/BITHACK-2026`, board „SPRINT 0”: https://github.com/users/H4wk507/projects/4
(kolumny `TODO → In progress → Review → Done`). Używaj `gh` – repo wykrywa sam z `git remote`.

- **Jedno issue = jeden obszar:** `modules/<moduł>/` albo obszar lidera (`core/`, `main/`,
  `project.godot`). Pierwsza linia treści: `**Moduł:** modules/<moduł>/`.
  Funkcja dotykająca kilku modułów to: issue na kontrakt dla lidera (sygnał/grupa w `core/`)
  + osobne issue na każdy moduł, zablokowane przez kontrakt. Moduł robisz i testujesz na
  atrapach w swojej scenie testowej – nie czekasz na inne moduły.
- **Treść:** co ma działać z perspektywy gracza + sekcja „Gotowe, gdy:” z checklistą
  (zawsze z punktem `tools/verify.sh przechodzi`).
- **Etykiety:** `mod:<moduł>`, `tech`, `design`. Brakującą etykietę modułu utwórz:
  `gh label create "mod:<moduł>" --color 5319E7`.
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
  - etykiety: `mod:<moduł>` / `tech` / `design` zamiast `ready-for-agent`,
  - „pionowy wycinek” = coś grywalnego od początku do końca, ale ticket nie przekracza granicy
    modułu – funkcję między modułami dziel na kontrakt + tickety modułów (jak wyżej),
  - słownik i decyzje: `GAME.md` i `docs/decisions/` (nie ma `GLOSSARY.md` ani `docs/adr/`).
- `/adversarial-review` – po skończeniu zmiany, przed otwarciem PR.

## Code review (gdy poproszono)

Przejrzyj `git diff main...HEAD` pod kątem:

1. naruszeń granic modułów i zmian w `core/`, `main/`, `shared/`, `project.godot` bez uzgodnienia,
2. crashy: `null` z grup, nieistniejące ścieżki `$Node`, dzielenie przez zero,
3. wycieków: węzły bez `queue_free`, sygnały do usuniętych obiektów,
4. kosztownych operacji w `_process` / `_physics_process`,
5. składni z Godota 3.
   Raportuj tylko konkretne problemy z plikiem i linią.

## Kiedy pytać człowieka

- Zadanie wymaga zmiany w `core/`, `main/`, `project.godot` albo w cudzym module.
- Nie wiadomo, jak coś ma działać lub „się czuć” w grze.
- Zmiana wymagałaby usunięcia lub dużej przebudowy istniejącego kodu.
