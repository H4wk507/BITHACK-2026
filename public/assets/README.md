# Grafiki (placeholdery do podmiany)

Wszystko tutaj to **proste grafiki zastępcze**. Przemalowujecie je w LibreSprite i zapisujecie **pod tą samą nazwą i w tym samym rozmiarze**: gra podchwyci je bez zmian w kodzie (odśwież ekran gry).

## Zasady (ważne dla proporcji)

- **Izometria 2:1**: kafel podłogi to romb **32×16 px**. Krawędzie rombu: 2 piksele w bok na 1 w górę/dół.
- **Nie zmieniaj rozmiaru płótna.** Jeśli musisz, popraw `anchor` w `manifest.json`.
- **anchor** = piksel, który ląduje w środku pola na planszy (dla budynków: środek podstawy). Na szablonach to **czerwony piksel**.
- Pixel art w skali 1:1: bez wygładzania, bez półprzezroczystych krawędzi. Tło przezroczyste. Eksport: PNG.
- **Magenta** `#FF00FF` (cień `#B400B4`) = kolor gracza: gra podmienia ją na kolor elfa (elf, dach daczy).
- Paleta: `_paleta.gpl` (LibreSprite: menu palety → Load Palette). Trzymajcie się jej, żeby było spójnie.

## Rozmiary

| Co | Pliki | Płótno | anchor |
|---|---|---|---|
| podłoga (romb) | `tiles/*.png` (śnieg ×2, droga, lód, skała, przerębel, ślizgawica) | 32×16 | 16,8 |
| budynek 2×2 pola | `objects/kopalnia, kotlownia, pakowalnia, stos_0…3` (sprite `stos` = `stos_0`) + wersje `_piec`, `_tasma`, `_awaria`, `_kilof` | 64×72 | 32,56 |
| drzewo | `objects/tree.png` | 32×48 | 16,44 |
| dacza (dach magenta) | `objects/dacza.png` | 32×40 | 16,32 |
| zaspa | `objects/zaspa.png` | 32×24 | 16,16 |
| elf (magenta = kolor gracza) | `chars/elf.png` | 16×24 | 8,23 (stopy) |
| przedmiot nad głową | `items/coal.png`, `items/gift.png` | 8×8 | 4,8 |
| ikona (HUD, telefon, pogoda) | `icons/*.png` | 16×16 | 8,8 |

`stos_0` … `stos_3` = etapy stosu (pusty → pełny). Wersje `_piec`/`_tasma`/`_kilof` = budynek po ulepszeniu, `_awaria` = zepsuty.

## Szablony (`_szablony/`)

Każdy rozmiar ma szablon z prowadnicami: **turkusowy romb** = podstawa na planszy (u budynku 2×2 także podział na 4 pola), **czerwony piksel** = anchor, szara linia = oś środka.

W LibreSprite: otwórz szablon → dodaj **nową warstwę** nad nim → rysuj → **ukryj warstwę szablonu** → *File → Save As / Export* jako PNG pod właściwą nazwą (np. `objects/kopalnia.png`). Źródła `.ase` możecie trzymać obok (np. `_zrodla/`).

Budynek wystaje ponad romb w górę (ściany, dach) – podstawa musi pokrywać romb, wyżej jest miejsce na wysokość.

## Nowa grafika

1. PNG w odpowiednim folderze. 2. Wpis w `manifest.json`: `"nazwa": { "file": "folder/plik.png", "anchor": [x, y] }` (opcjonalnie `"tint": true`, `"label": "PODPIS"`).
Odtworzenie placeholderów (nie nadpisuje waszych plików): `npm run placeholders`.
