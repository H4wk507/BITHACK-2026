# Co commitujemy i jak działają narzędzia

Data: 2026-12-05
Status: zastąpiona przez tech/2026-12-05-repo-hygiene-web.md (wcześniej: punkt „bez symlinków” zastąpiony przez tech/2026-12-05-agent-skills.md)
Autor: lider
Dotyczy: .gitignore, .gitattributes, tools/, pliki *.uid

## Kontekst

Godot 4.4+ trzyma UID-y zasobów w plikach `*.uid` obok skryptów i w nagłówkach `.tscn`.
Część zespołu pracuje na Windowsie.

## Decyzja

- Commitujemy `*.uid` i `*.import`. Nie commitujemy `.godot/` (cache, odtwarza się sam).
- Bez Git LFS, bez symlinków, końce linii LF (`.gitattributes`), binaria oznaczone jako `binary`.
- `tools/new_module.sh` kopiuje wzorzec bez plików `*.uid`/`*.import` i usuwa `uid="uid://..."`
  ze skopiowanych `.tscn`.
- `tools/verify.sh` szuka w logu Godota `SCRIPT ERROR`, `ERROR:` i `Parse Error`.
- Skrypty są w bashu działającym też w Git Bash (bez `sed -i` i flag tylko z GNU).

## Dlaczego

- Bez `*.uid` w repo każdy klon nadaje inne UID-y i referencje między scenami się rozjeżdżają.
- Skopiowane UID-y byłyby duplikatami wzorca – Godot zgłasza błąd i myli zasoby.
  Bez nich Godot nada nowe przy następnym imporcie.
- Godot w trybie headless zwraca kod 0 nawet przy błędach skryptów, więc jedyny pewny sygnał to log.
- LFS i symlinki sprawiają problemy na Windowsie i przy szybkim onboardingu na hackathonie.

## Konsekwencje

- Po utworzeniu modułu otwórz projekt albo uruchom `tools/verify.sh` i zacommituj nowe `*.uid`.
- Nie zmieniaj ręcznie istniejących `uid` w `.tscn`.
- Duże assety binarne ładujemy wprost do gita – pilnujmy rozmiaru.
