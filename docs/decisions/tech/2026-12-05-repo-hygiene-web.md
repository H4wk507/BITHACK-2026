# Co commitujemy i jak działają narzędzia (wersja webowa)

Data: 2026-12-05
Status: przyjęta; narzędzia w TypeScript wg tech/2026-12-05-typescript-core.md
Autor: zespół (decyzja człowieka, zapisana przez agenta)
Dotyczy: .gitignore, .editorconfig, .gitattributes, tools/, package.json

## Kontekst

Poprzednia decyzja (`2026-12-05-repo-hygiene.md`) dotyczyła plików Godota (`*.uid`, `*.import`, `.godot/`) i skryptów modułów.

## Decyzja

- Nie commitujemy `node_modules/` ani `logs/` (dzienniki meczów, zrzuty ekranu). `package-lock.json` commitujemy.
- Bez Git LFS; końce linii LF (`.gitattributes` bez zmian), binaria (PNG, dźwięki) oznaczone jako `binary`.
- Jedyny symlink: `.agents/skills` (bez zmian względem `2026-12-05-agent-skills.md`).
- Narzędzia: `tools/verify.sh` (bash, działa w Git Bash), `tools/sim.js` (symulacja botów), `tools/make-placeholders.js` (grafiki zastępcze, bez zależności).
- Wcięcia w JS/JSON/HTML/CSS: 2 spacje (`.editorconfig`).

## Dlaczego

- Logi są duże i lokalne; `node_modules` odtwarza `npm install`.
- Narzędzia w Node.js i bashu działają na macOS i Windowsie bez dodatkowych instalacji.

## Konsekwencje

- Przed commitem: `tools/verify.sh`.
