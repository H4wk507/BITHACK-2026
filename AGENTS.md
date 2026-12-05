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
