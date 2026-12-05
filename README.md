# bithack-2026

Gra 2D na hackathon w Godocie. Repo jest podzielone na moduły, żeby kilka osób (i agentów AI)
mogło pracować równolegle bez konfliktów. **Zasady pracy: [AGENTS.md](AGENTS.md)** – przeczytaj
przed pierwszą zmianą. **Czym jest gra: [GAME.md](GAME.md).**

## Wymagania

- [Godot **4.7.2-stable**](https://godotengine.org/download/archive/) – wersja standardowa
  (bez .NET). Renderer: Compatibility.
- Bash: na Windowsie Git Bash.
- Windows: przed klonowaniem włącz **Tryb dewelopera** i `git config --global core.symlinks true`
  (repo ma jeden symlink: `.agents/skills`, patrz niżej).
- Opcjonalnie: [gdtoolkit](https://github.com/Scony/godot-gdscript-toolkit)
  (`pip install "gdtoolkit==4.*"`) – formatowanie i lint GDScript.

## Otwarcie projektu

1. Sklonuj repo.
2. Godot → Project Manager → **Import** → wskaż `project.godot`.
3. Uruchom (F5) – startuje `main/main.tscn`.

## Struktura

| Folder               | Co tam jest                                            | Kto edytuje        |
| -------------------- | ------------------------------------------------------ | ------------------ |
| `core/`              | kontrakty: `EventBus` (sygnały), `Groups` (grupy)      | lider              |
| `shared/`            | komponenty, narzędzia i assety używane przez ≥2 moduły | lider              |
| `modules/<moduł>/`   | kod, sceny i assety jednego modułu                     | właściciel modułu  |
| `modules/_template/` | wzorzec modułu (nieużywany w grze)                     | nikt               |
| `main/`              | składanie modułów w grę                                | lider              |
| `tools/`             | skrypty pomocnicze                                     | lider              |
| `docs/decisions/`    | zapis decyzji: dlaczego coś działa tak, a nie inaczej  | każdy (nowe pliki) |

## Nowy moduł

```bash
tools/new_module.sh <nazwa>     # np. tools/new_module.sh enemy_ai
```

Potem uzupełnij `modules/<nazwa>/README.md` (karta modułu) i zgłoś właściciela.
Każdy moduł ma scenę testową `modules/<nazwa>/test/<nazwa>_test.tscn`, która działa bez reszty gry.

## Weryfikacja (przed każdym commitem)

```bash
tools/verify.sh
```

Sprawdza granice modułów, formatowanie i lint (jeśli jest gdtoolkit) oraz importuje projekt
i uruchamia headless scenę główną i wszystkie sceny testowe modułów (jeśli jest Godot).
Logi Godota trafiają do `build/verify/`.

Jeśli `godot` nie jest w PATH, podaj ścieżkę w zmiennej `GODOT`:

```bash
# macOS
GODOT=/Applications/Godot.app/Contents/MacOS/Godot tools/verify.sh
# Windows (Git Bash) – użyj wersji *_console.exe, żeby było widać wyjście
GODOT=/c/Godot/Godot_v4.7.2-stable_win64_console.exe tools/verify.sh
```

## Zadania i skille agentów

- Zadania: GitHub Issues + board [SPRINT 0](https://github.com/users/H4wk507/projects/4).
  Zasady (etykiety, zależności, przekazanie pracy): `AGENTS.md`, sekcja „GitHub: issues i board”.
- Skille: `.claude/skills/` – opis w [.claude/skills/README.md](.claude/skills/README.md).
  `.agents/skills` to symlink do tego folderu, więc te same skille działają w Claude Code,
  Codexie, Gemini CLI, Copilocie i Cursorze.
