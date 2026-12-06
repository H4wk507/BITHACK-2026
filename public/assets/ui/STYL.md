# Styl pikselowy UI (TV, telefon, admin)

Cały interfejs ma wyglądać jak sprite'y z `public/assets/`: twarde krawędzie, kolory z `_paleta.gpl`, font pikselowy.
Wspólny arkusz: **`public/assets/ui/pixel.css`**, wzornik wszystkich komponentów: **`/assets/ui/pokaz.html`** (otwórz przy włączonym serwerze).

> Ten plik leży tutaj, a nie w `docs/`, bo `docs/` nie należy do obszaru `grafika` (`npm run rules`).

## Podłączenie

```html
<link rel="stylesheet" href="assets/ui/pixel.css">   <!-- przed własnym <style> strony -->
<body class="px-ui">                                  <!-- font, tło, kolor tekstu, zero zaokrągleń -->
```

Własne style strony mogą nadpisywać rozmiary – **kolory, ramki i cienie bierz z tokenów**, nie wpisuj nowych hexów.

## Fonty (SIL OFL 1.1, licencje w `fonts/*-OFL.txt`)

| Token | Font | Do czego |
|---|---|---|
| `--px-font` | Jersey 15 (400), pogrubienie 700 = Jersey 20; zapas: Pixelify Sans | tekst, opisy, toasty, pola, napisy na planszy |
| `--px-font-head` | Jersey 10 | nagłówki, przyciski, liczby w HUD-zie, plakietki |

Wszystkie mają polskie znaki (ąćęłńóśźż ĄĆĘŁŃÓŚŹŻ). Tekst to Jersey 15, a nie Pixelify Sans: w Pixelify „C”, „O” i „0” to prawie
ten sam zaokrąglony kwadrat, a „e”/„c”/„o” zlewają się przy 20–28 px na TV. Jersey 15 ma otwarte C, węższe 0 i jest z tej samej rodziny co nagłówki. Emoji i symbole (`✓ ★ ✕ ⚠`) nie są w fontach i wyglądają obco – **zamiast nich ikony `.px-ico`** (niżej).
Pixel font wygląda najlepiej w rozmiarach będących wielokrotnością 4 px (16, 20, 24, 32, 48…).

## Tokeny

| Grupa | Tokeny |
|---|---|
| tło | `--bg` #140D06, `--bg-2` #1F150B (panel), `--bg-3` #2A1C0E (tor paska), `--line` #3A2A18 (ramka) |
| tekst | `--ink` #F3E6C8, `--dim` #A67C4E |
| akcent | `--amber` #FFB000, `--gold` #FFD34D, `--fire` #FF7A1A |
| stany | `--red` #C8372D / `--red-dark` (źle, Partia), `--green` #2E8B57 (dobrze), `--water` #3E7DB8 (zimno), `--ice`, `--snow`, `--coal`, `--black` |
| gracz | `--me` – kolor gracza; ustaw w JS: `document.documentElement.style.setProperty('--me', hex)` |
| siatka | `--px` = 4px (jednostka), `--px-bw` ramka, `--px-shadow` = 4px 4px 0 #000, `--px-shadow-sm` = 2px 2px 0 #000, `--px-bevel` (wypukłość przycisku) |

## Komponenty

| Klasa | Co | Warianty |
|---|---|---|
| `.px-title` | nagłówek (Jersey, amber, cień czerwony + czarny) | `--sm` |
| `.px-btn` | przycisk wypukły, ≥ 44 px; wciśnięty (`:active`, `.is-down`, `.down-pressed`) zjeżdża o 2 px i traci cień; `:disabled` / `.is-off` = szara szachownica | `--alt`, `--danger`, `--good`, `--me`, `--sm`, `--block`, `.is-sel` |
| `.px-panel` | okno z ramką i cieniem; `.px-panel__head` = pasek tytułowy | `--accent`, `--red`, `--glass` (półprzezroczyste nad planszą) |
| `.px-card` | kartka papieru (karta zdarzenia, dekret) | `--stamp` (czerwony pasek u góry) |
| `.px-bar` | miernik: `.px-bar__fill` (szerokość w %), `.px-bar__mark` (kreska, `left` w %, `.is-hit`) | `--good`, `--warm`, `--cold`, `--bad`, albo własny `--bar-fill` |
| `.px-badge` | plakietka (stan, rola) | `--red`, `--good`, `--dim`, `--me` |
| `.px-input` | pole tekstowe | `--sm` |
| `.px-toast` | komunikat; `.px-toast__ico` = ramka ikony | `--warn`, `--good`, `--in` (wjazd klatkami) |
| `.px-table` | tabela (admin, wyniki) | – |
| `.px-swatch` | kwadracik koloru gracza (`style.background` albo `--me`) | – |
| `.px-ico` | ikona pikselowa 16×16 zamiast emoji, rozmiar 1em; `<i class="px-ico px-ico--<id>" role="img" aria-label="<id>">` | `--<id>` (lista w `../README.md`, „Ikony do podmiany”), `--2x`, `--3x` |

Utility: `.px-notch` / `.px-notch-2` (schodkowe rogi, `--px-c` = schodek), `.px-drop` (cień przez filtr – dla rodzica elementu z notch),
`.px-dither` (szachownica 2×2 zamiast przezroczystości), `.px-head` (font nagłówków), `.px-dim`, `.px-pixelated`.
`canvas` i `img` dostają `image-rendering: pixelated` globalnie.

## Rób / nie rób

- ✅ Ramki 2–4 px (`--px-bw`, `calc(var(--px) / 2)`), cienie twarde (`--px-shadow`), rogi kwadratowe lub schodkowe.
- ✅ Kolory tylko z tokenów (= paleta grafik). Kolor gracza przez `--me`.
- ✅ Animacje „klatkami”: `steps(n)` zamiast płynnego `ease`.
- ✅ Zachowaj rozmiary czytelne z 3 m na TV (E1/E3) – font pikselowy jest węższy, raczej zwiększaj niż zmniejszaj.
- ❌ `border-radius`, rozmyte `box-shadow` / `text-shadow`, gradienty płynne (dozwolone: twarde pasy jak w `.px-bar__fill`).
- ❌ `clip-path` (`.px-notch`) razem z `box-shadow` na tym samym elemencie – cień zostanie obcięty; użyj `.px-drop` na rodzicu.
- ❌ Emoji w interfejsie – ikona `.px-ico--<id>`, a w tekstach z serwera token `[[id]]` (np. `[[kilof]] 3`).
- ❌ Nowe fonty z internetu w runtime (gra działa offline w LAN) – tylko pliki z `fonts/`.

## Zrzuty do obejrzenia po zmianie

1. `/assets/ui/pokaz.html` – desktop 1280×900 i telefon 412×915 (wszystkie komponenty, polskie znaki).
2. Ekran gry (TV): lobby z QR i listą graczy, HUD z miernikami w trakcie dnia, panel Wigilii (tabela), toasty.
3. Telefon (Pixel 7, iPhone 13): profil (nick, kolory), sterowanie, wybór, karta, minigierka.
4. Admin: sterowanie, gracze, zdarzenia.
