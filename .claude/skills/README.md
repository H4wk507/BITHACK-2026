# Skille agentów

Jedno źródło: ten folder (`.claude/skills/`). `.agents/skills` to symlink do niego –
dzięki temu te same skille widzą Claude Code, Codex, Gemini CLI, Copilot i Cursor.
Szczegóły i powód: `docs/decisions/tech/2026-12-05-agent-skills.md`.

| Skill                | Skąd                                                        | Do czego                                         |
| -------------------- | ----------------------------------------------------------- | ------------------------------------------------ |
| `adversarial-review` | własny                                                      | `/adversarial-review` – wrogi review diffa       |
| `grill-me`           | [mattpocock/skills](https://github.com/mattpocock/skills)   | `/grill-me` – przesłuchanie planu (np. GAME.md)  |
| `grilling`           | mattpocock/skills                                           | silnik `grill-me`                                |
| `to-tickets`         | mattpocock/skills                                           | `/to-tickets` – plan → issues z blokadami        |

Skille z mattpocock/skills: commit `4536c43243015826ff5a107fa6379f3f2419ae6c`, licencja MIT
(plik `LICENSE` w każdym z nich). Skopiowane bez zmian – konfigurację dla `to-tickets`
(tracker, etykiety, podział na moduły) zawiera `AGENTS.md`, sekcja „GitHub: issues i board”.

Nowy skill: dodaj folder `<nazwa>/SKILL.md` tutaj – symlink obejmie go automatycznie.
