# Grafiki: jak podmienić placeholdery na własne

Instrukcja dla LibreSprite (rozmiary, szablony, paleta): [`public/assets/README.md`](../public/assets/README.md).

Wszystkie grafiki są w `public/assets/`, a ich spis w `public/assets/manifest.json`.
Obecne pliki to proste placeholdery z `tools/make-placeholders.ts`. Podmieniacie je, zapisując własny PNG **pod tą samą nazwą**. Kod nie wymaga zmian.

## Zasady

| Zasada | Wartość |
|---|---|
| Format | PNG z przezroczystością |
| Skala | piksele natywne, bez powiększania (gra sama skaluje ×2, ×3…) |
| Kafel podłoża | romb 32×16 px (izometria 2:1) |
| Kolor gracza | czysta magenta `#FF00FF` (kolor gracza) i `#B400B4` (cień koloru gracza) |
| Kontur | ciemny, 1 px: czytelność na śniegu |

## Pliki

| Nazwa w grze | Plik | Rozmiar | `anchor` |
|---|---|---|---|
| `ground.snow_a`, `ground.snow_b`, `ground.road`, `ground.ice`, `ground.rock` | `tiles/*.png` | 32×16 | 16,8 (środek rombu) |
| `tree` | `objects/tree.png` | 32×48 | 16,44 |
| `kopalnia`, `kotlownia`, `pakowalnia`, `magazyn` (stos) – 2×2 pola | `objects/<nazwa>.png` | 64×72 | 32,56 (środek podstawy) |
| `dacza` (dach w magencie = kolor właściciela) | `objects/dacza.png` | 32×40 | 16,32 |
| `zaspa`, `skrzynka` (przykład) | `objects/*.png` | 32×24 / 24×24 | 16,16 / 12,20 |
| `elf` (magenta = kolor gracza) | `chars/elf.png` | 16×24 | 8,23 |
| `item.coal`, `item.gift` (nad głową) | `items/*.png` | 8×8 | 4,8 |

Pola wpisu w `manifest.json`: `file`, `anchor`, opcjonalnie `tint: true` (magenta → kolor gracza) i `label` (podpis pod obiektem na mapie).
Manifest jest walidowany schematem przy starcie ekranu gry; błąd trafia do logów serwera.

**anchor** to piksel obrazka, który ląduje w środku pola na planszy (dla obiektów na kilka pól: w środku ich podstawy).
Zmieniasz rozmiar obrazka? Popraw `anchor` w `manifest.json`.

## Nowa grafika

1. Zapisz PNG w `public/assets/<folder>/`.
2. Dopisz wpis w `manifest.json`: `"nazwa": { "file": "folder/plik.png", "anchor": [x, y] }`. Dla postaci w kolorze gracza dodaj `"tint": true`.
3. Odśwież ekran gry. Brakujący plik nie wywraca gry: pojawia się różowy prostokąt i wpis w logach.

Placeholdery da się odtworzyć: `npm run placeholders` (nie nadpisuje istniejących plików, `npm run placeholders -- --force` nadpisuje). Generator: `tools/make-placeholders.ts`.
