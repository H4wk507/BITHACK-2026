# shared/ – rzeczy wielokrotnego użytku

Właściciel: lider.

- Trafia tu **tylko** to, czego używają co najmniej 2 moduły.
- `components/` – wielokrotnego użytku węzły/sceny, `utils/` – funkcje pomocnicze,
  `assets/` – wspólne assety (fonty, shadery, theme).
- Zmiany wyłącznie addytywne: nie zmieniaj istniejących sygnatur ani zachowania,
  bo korzystają z nich cudze moduły.
- Przeniesienie czegoś z modułu do `shared/` to osobny, mały PR.
- `class_name` dozwolone, ale nazwy są globalne – wybieraj jednoznaczne.
- `shared/` nigdy nie odwołuje się do `res://modules/`.
