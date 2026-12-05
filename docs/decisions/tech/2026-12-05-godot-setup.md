# Godot 4.7.2, GDScript, renderer Compatibility, 1280×720

Data: 2026-12-05
Status: zastąpiona przez tech/2026-12-05-web-stack.md
Autor: lider
Dotyczy: project.godot

## Kontekst

Zespół ma różne systemy (macOS, Windows) i sprzęt. Gra może trafić do przeglądarki.

## Decyzja

- Godot `4.7.2-stable`, wersja standardowa, tylko GDScript (bez .NET/C#).
- Renderer `Compatibility` (`gl_compatibility`, także dla mobile).
- Rozdzielczość bazowa 1280×720, stretch `canvas_items`, aspect `expand`.
- Brak akcji wejścia (Input Map) i nazw warstw fizyki w scaffoldzie.

## Dlaczego

- Jedna przypięta wersja: różne wersje edytora przepisują `.tscn`/`project.godot` i robią szum w diffach.
- GDScript bez .NET: zero dodatkowego toolchainu, eksport Web działa, modele AI znają go dobrze.
- Compatibility działa na słabym sprzęcie i jest jedynym rendererem dla eksportu Web.
  Gra 2D nie potrzebuje Forward+.
- `canvas_items` + `expand`: ostra grafika 2D i UI w dowolnych proporcjach okna.
- Input Map i warstwy fizyki zależą od gatunku gry – dodamy, gdy będzie wiadomo, co robimy.

## Konsekwencje

- Nie używaj funkcji dostępnych tylko w Forward+/Mobile (np. część efektów post-process).
- Wszyscy muszą mieć dokładnie 4.7.2 – inną wersją nie zapisuj scen.
