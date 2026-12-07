# Grafiki (placeholdery do podmiany)

Wszystko tutaj to **proste grafiki zastępcze**. Przemalowujecie je w LibreSprite i zapisujecie **pod tą samą nazwą i w tym samym rozmiarze**: gra podchwyci je bez zmian w kodzie (odśwież ekran gry).

## Zasady (ważne dla proporcji)

- **Izometria 2:1**: kafel podłogi to romb **32×16 px**. Krawędzie rombu: 2 piksele w bok na 1 w górę/dół.
- **Nie zmieniaj rozmiaru płótna.** Jeśli musisz, popraw `anchor` w `manifest.json`.
- **anchor** = piksel, który ląduje w środku pola na planszy (dla budynków: środek podstawy). Na szablonach to **czerwony piksel**.
- Pixel art w skali 1:1: bez wygładzania, bez półprzezroczystych krawędzi. Tło przezroczyste. Eksport: PNG.
- **Magenta** `#FF00FF` (cień `#B400B4`) = kolor gracza: gra podmienia ją na kolor elfa (elf, dach daczy).
- Paleta: `_paleta.gpl` (LibreSprite: menu palety → Load Palette). Trzymajcie się jej, żeby było spójnie.

## Podgląd: http://localhost:8788/podglad

Strona dla grafików (tylko z komputera, na którym działa serwer – jak `/admin`), **bez startu gry**:

- **Mapa** – prawdziwy renderer TV na sztucznej planszy z każdym budynkiem i wariantem (`_kilof`, `_piec`, `_tasma`, `_awaria`), stosem 0–3,
  daczami w 4 kolorach + wolną, zaspami, ślizgawicą, lodem, przeręblem, skałą, drogą i elfami w 4 kolorach patrzącymi w obie strony
  (z węglem, prezentem, kilofem nad głową, paskiem). Skala 1×/2×/3× (1× = piksel w piksel), tło, siatka pól.
- **Galeria** – karta na każdy wpis z `manifest.json`: plik, rozmiar, anchor (czerwona kropka), klatki/fps, podgląd w kolorze gracza,
  graj/pauza/klatka +1 i ostrzeżenia: brak pliku, pasek niepodzielny przez `frames`, `tint` bez magenty, nietypowe płótno.
- **Na żywo** – zapisz PNG albo `manifest.json` w LibreSprite, a podgląd odświeży się sam w ~1 s.

## Rozmiary

| Co | Pliki | Płótno | anchor |
|---|---|---|---|
| podłoga (romb) | `tiles/*.png` (śnieg ×2, droga, lód, skała, przerębel, ślizgawica) | 32×16 | 16,8 |
| budynek 2×2 pola | `objects/kopalnia, kotlownia, pakowalnia, stos_0…3` (sprite `stos` = `stos_0`) + wersje `_piec`, `_tasma`, `_awaria`, `_kilof` | 64×72 | 32,56 |
| drzewo | `objects/tree.png` | 32×48 | 16,44 |
| dacza (dach magenta) | `objects/dacza.png` | 32×40 | 16,32 |
| zaspa | `objects/zaspa.png` | 32×24 | 16,16 |
| elf (magenta = kolor gracza) | `chars/elf.png` | 16×24 | 8,23 (stopy) |
| przedmiot nad głową (izometryczna bryłka) | `items/gift.png`, `items/coal.png` | 14×14 | 7,13 / 7,12 (dolny róg) |
| ikona (HUD, telefon, pogoda) | `icons/*.png` | 16×16 | 8,8 |

`stos_0` … `stos_3` = etapy stosu (pusty → pełny). Wersje `_piec`/`_tasma`/`_kilof` = budynek po ulepszeniu, `_awaria` = zepsuty.

## Animacje (pasek klatek)

Sprite może mieć kilka klatek: PNG to **poziomy pasek** klatek tej samej szerokości, ułożonych od lewej. Gra puszcza je w pętli
(każdy budynek z innym przesunięciem, więc dwa takie same nie mrugają razem). Kolor gracza (magenta) działa w każdej klatce.

```json
"kotlownia": { "file": "objects/kotlownia_anim.png", "anchor": [32, 72], "label": "KOTŁOWNIA", "frames": 4, "fps": 6 }
```

- `frames` = liczba klatek (domyślnie 1 = bez animacji), `fps` = klatki na sekundę (domyślnie 6; 4–8 wygląda „pikselowo”).
- Szerokość PNG **musi dzielić się** przez `frames` (budynek 64 px × 4 klatki = 256 px). Inaczej gra rysuje cały pasek jako jedną klatkę i zgłasza błąd w logu.
- `anchor` liczysz w **jednej klatce** (tak jak dla zwykłego sprite'a), nie w całym pasku.

**4 klatki w LibreSprite:**

1. Otwórz gotowy rysunek (np. `objects/kotlownia.png`). Zapisz kopię jako `.ase` (np. `_zrodla/kotlownia.ase`) – w nim pracujesz.
2. *Frame → New Frame* (`Alt+N`) trzy razy → masz 4 klatki (kopie). Zmieniaj każdą trochę (dym, ogień, taśma). Podgląd: `Enter` (play), czas klatki: *Frame Properties* (≈ 166 ms = 6 fps).
3. Potrzebujesz miejsca na dym/iskry nad budynkiem? *Sprite → Canvas Size* – dołóż piksele **u góry** i przesuń `anchor` w manifeście o tyle samo w dół (kotłownia: +16 px → `[32, 72]`).
4. *File → Export Sprite Sheet*: **Sheet Type: Horizontal Strip**, bez marginesów/odstępów (Border, Shape/Inner Padding = 0), bez *Trim* → zapisz PNG (np. `objects/kotlownia_anim.png`).
   Wynik: płótno **szerokość × 4** (np. 64×72 → 256×72).
5. W `manifest.json` ustaw `file`, `frames`, `fps` (i `anchor`, jeśli zmieniło się płótno). Odśwież ekran gry.

Przykład w repo: `objects/kotlownia_anim.png` (dym z komina) – generuje go `npm run placeholders` z **waszego** `objects/kotlownia.png`
(rysunek bez zmian w każdej klatce + dym nad kominem, płótno 64×88). Zmienisz `kotlownia.png` → `npm run placeholders` odświeży pasek.
Gdy narysujecie własną animację, zapiszcie ją jako `kotlownia_anim.png` i usuńcie wpis z `ANIMATIONS` w `tools/make-placeholders.ts`.

## Szablony (`_szablony/`)

Każdy rozmiar ma szablon z prowadnicami: **turkusowy romb** = podstawa na planszy (u budynku 2×2 także podział na 4 pola), **czerwony piksel** = anchor, szara linia = oś środka.

W LibreSprite: otwórz szablon → dodaj **nową warstwę** nad nim → rysuj → **ukryj warstwę szablonu** → *File → Save As / Export* jako PNG pod właściwą nazwą (np. `objects/kopalnia.png`). Źródła `.ase` możecie trzymać obok (np. `_zrodla/`).

Budynek wystaje ponad romb w górę (ściany, dach) – podstawa musi pokrywać romb, wyżej jest miejsce na wysokość.

## Nowa grafika

1. PNG w odpowiednim folderze. 2. Wpis w `manifest.json`: `"nazwa": { "file": "folder/plik.png", "anchor": [x, y] }` (opcjonalnie `"tint": true`, `"label": "PODPIS"`, animacja: `"frames": 4, "fps": 6`).
Odtworzenie placeholderów (nie nadpisuje waszych plików): `npm run placeholders`.

## Ikony do podmiany (interfejs zamiast emoji)

Pliki `icons/<id>.png`, **16×16**, anchor 8,8 (w `manifest.json` jako sprite `icon.<id>`). Na stronach: klasa `.px-ico px-ico--<id>` z `ui/pixel.css`,
w tekstach z serwera: token `[[id]]`. To placeholdery z `tools/make-placeholders.ts` (mapki ASCII w `UI_ICONS`) – przemalujcie i zapiszcie pod tą samą nazwą.
Rysujcie z konturem (`#140D06`): ikony stoją i na ciemnym tle, i na papierze (`.px-card`).

| id | co pokazuje | zastępuje emoji |
|---|---|---|
| `pauza` | dwie pionowe belki | ⏸ |
| `start` | zielony trójkąt „graj” | ▶ |
| `powrot` | żółta strzałka zawracająca | ↩ ⬅ |
| `zamknij` | czerwony krzyżyk | ✕ ✖ ❌ |
| `aparat` | aparat fotograficzny | 📷 📸 |
| `mapa` | złożona mapa z trasą i X | 🗺 |
| `uwaga` | żółty trójkąt z wykrzyknikiem | ⚠ |
| `muzyka` | dwie nuty | 🎵 🎶 |
| `ok` | zielony „ptaszek” | ✓ ✔ ✅ |
| `radio` | drewniane radio retro z zaokrągloną górą i złotą skalą (komunikaty radia) | 📻 |
| `kilof` | krępy stalowy kilof z grotem-półksiężycem i iskrami (zasady, plakietka nad elfem w minigierce, ulepszenie kopalni) | ⛏ |
| `wycisz` | głośnik z czerwonym X | 🔇 |
| `glosnik` | głośnik z falami dźwięku (dźwięk włączony) | 🔊 |
| `gwiazda` | czteroramienny złoty błysk z białym środkiem (zasady, korona zwycięzcy) | ⭐ ★ |
| `gwiazdka` | świąteczna gwiazdka z fasetkami (logo NORMA); `gwiazdka_migot.png` = pasek 4 klatek 64×16, klasa `.px-ico--gwiazdka-migot` | ⭐ (święta) |
| `prezent` | czerwony prezent ze złotą wstążką (przy liczbie celu dnia w HUD-zie, np. „9/12”) | 🎁 |
| `budzik` | czerwony budzik z dwoma złotymi dzwonkami (ramka czasu w HUD-zie; w ostatnich 10 s dnia się trzęsie) | ⏰ |
| `zebatka` | dwie zazębione zębatki: duża złota i mała czerwona (nagłówek USTAWIENIA w pasku bocznym ekranu gry) | ⚙ |
| `ptaszek` | gruby kremowy ptaszek z cieniem (medal NORMA na pasku celu dnia, gdy norma wykonana) | ✓ |
| `kokarda` | czerwona kokarda z otwartymi pętlami i złotym węzłem (środek linii pod logo NORMA i pod nagłówkami panelu na ekranie gry); węzeł w wierszach 5–8 | 🎀 |
| `zaspa` | kopiec śniegu z płatkami | ❄ (zaspa) |
| `awaria` | pęknięte koło zębate | ⚙ |
| `zawal` | spadające kamienie na kupce skał | 🪨 |
| `slizgawica` | kostka lodu | 🧊 |
| `pogoda_mroz` | płatek śniegu (karta pogody: mróz) | 🥶 ❄ |
| `pogoda_zamiec` | smugi wiatru ze śniegiem (zamieć) | 🌨 |
| `pogoda_odwilz` | kropla wody (odwilż) | 💧 |

## Fonty (`ui/fonts/`)

Pikselowe fonty z Google Fonts (github.com/google/fonts), licencja **SIL OFL 1.1** – tekst licencji obok każdego pliku (`*-OFL.txt`).
Tokeny i zasady użycia: `ui/STYL.md`.

| Plik | Font | Do czego |
|---|---|---|
| `Jersey15.woff2` | Jersey 15 | tekst (`--px-font`) |
| `Jersey20.woff2` | Jersey 20 | pogrubienie tekstu (rodzina „Jersey 15”, waga 700) |
| `Jersey10.woff2` | Jersey 10 | nagłówki, przyciski, liczby (`--px-font-head`) |
| `PixelifySans.woff2` | Pixelify Sans | zapas na znaki spoza Jerseya, teaser |

Podmiana fontu: `woff2` z polskimi znakami (ąćęłńóśźż ĄĆĘŁŃÓŚŹŻ) + plik licencji, potem `@font-face` i tokeny w `ui/pixel.css`.
