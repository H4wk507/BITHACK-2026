# Skille agentów w .claude/skills/, symlink .agents/skills dla innych narzędzi

Data: 2026-12-05
Status: przyjęta
Autor: lider
Dotyczy: .claude/skills/, .agents/skills, AGENTS.md, README.md

## Kontekst

Zespół używa kilku narzędzi agentowych: Claude Code, Codex, Gemini CLI, GitHub Copilot, Cursor.
Każde czyta skille projektu z innego miejsca (stan na 2026-12):

| Narzędzie   | Foldery skilli w repo                                        |
| ----------- | ------------------------------------------------------------ |
| Claude Code | `.claude/skills/`                                            |
| Codex       | `.agents/skills/`                                            |
| Gemini CLI  | `.gemini/skills/`, `.agents/skills/`                         |
| Copilot     | `.github/skills/`, `.claude/skills/`, `.agents/skills/`      |
| Cursor      | `.cursor/skills/`, `.agents/skills/`, `.claude/skills/`      |

Wcześniej ustaliliśmy „bez symlinków” (tech/2026-12-05-repo-hygiene.md), bo część zespołu
może być na Windowsie.

## Decyzja

- Jedyne źródło skilli: `.claude/skills/` (prawdziwy folder).
- `.agents/skills` to symlink do `../.claude/skills` – jedyny symlink w repo.
- Skille z mattpocock/skills (`grill-me`, `grilling`, `to-tickets`) kopiujemy bez zmian,
  z plikiem `LICENSE` (MIT). Konfigurację `to-tickets` trzymamy w `AGENTS.md`.
- Nie używamy `/setup-matt-pocock-skills` ani `/handoff`.

## Dlaczego

- Symlink zamiast kopii: decyzja zespołu – jedno źródło, zero synchronizacji.
- `.claude/skills/` jako prawdziwy folder, a symlink po stronie `.agents/`: gdy symlink się
  zepsuje (Windows), dalej działają Claude Code, Copilot i Cursor (czytają `.claude/skills/`);
  odpadają tylko Codex i Gemini CLI.
- Jeden symlink pokrywa wszystkie pięć narzędzi – nie trzeba `.github/skills`, `.cursor/skills`
  ani `.gemini/skills`.
- `/setup-matt-pocock-skills` dopisałby sekcję do `CLAUDE.md` (który ma zawierać tylko
  `@AGENTS.md`) i zakłada `GLOSSARY.md` + `docs/adr/` – mamy `GAME.md` + `docs/decisions/`.
- `/handoff`: stan niedokończonej pracy zapisujemy jako komentarz w issue
  (tech/2026-12-05-github-workflow.md), więc osobny skill nie jest potrzebny.

## Konsekwencje

- Windows: przed klonowaniem włącz Tryb dewelopera i `git config --global core.symlinks true`
  (albo „Enable symbolic links” w instalatorze Git for Windows). Bez tego `.agents/skills`
  będzie plikiem tekstowym – `tools/verify.sh` ostrzega o tym.
- Copilot i Cursor czytają oba foldery, więc mogą pokazać każdy skill dwa razy. To kosmetyka.
- Nowy skill: tylko folder w `.claude/skills/` – symlink obejmie go sam.
