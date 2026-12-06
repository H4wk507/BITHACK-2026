# NORMA

**BITHACK 2026** · temat **„Wszystko ma swoją cenę”** · gra imprezowa w przeglądarce: wspólny ekran (TV/rzutnik) + telefony jako piloty.

Elfy Mikołaja z kołchozu „Czerwona Gwiazdka” muszą codziennie wykonać plan: kopią węgiel, palą w kotłowni i noszą prezenty na wspólny stos.
Każdy może jednak po cichu schować prezent do własnej daczy, a najłatwiej kraść wtedy, gdy inni patrzą w telefony, bo kopią węgiel w minigierce.
Wieczorem elfy głosują, kogo wydać, a jeśli przez kradzieże stos nie dobije do planu, przegrywają wszyscy.

![Ekran gry w trakcie dnia: HUD z celem dnia (PLAN / ULEPSZENIE) i ciepłem, elf w kopalni z kilofem nad głową](docs/media/ekran-gry.png)

**Teaser: http://localhost:8788/teaser (z dźwiękiem)** · 45 s „zwiastun kinowy”: stary film w sepii, zgrzyt płyty, chiptune i NORMA.
Start kliknięciem albo spacją, `R` = od nowa, `?lagodnie` = wersja łagodniejsza (PODWĘDZI zamiast PODPIERDOLI).
Nagranie [`docs/media/teaser.webm`](docs/media/teaser.webm) jest **bez dźwięku** (Playwright nagrywa sam obraz); muzyka i efekty
są syntezowane w przeglądarce, więc pełna wersja jest tylko na stronie. Nowe nagranie: `npx tsx tools/teaser-video.ts` przy włączonym serwerze.

[![Teaser NORMY: klatka z planszą i napisem „KTO PODPIERDOLI NAJWIĘCEJ?”](docs/media/teaser.png)](docs/media/teaser.webm)

## Dlaczego „Wszystko ma swoją cenę”

W NORMIE każda decyzja coś kosztuje i gracz to czuje na własnej skórze:

| Decyzja | Cena |
|---|---|
| **kopiesz węgiel** (minigierka na telefonie, licznik do Przodownika Pracy +5) | patrzysz w telefon, a nie na TV, więc nie widzisz, kto kradnie; nad twoim elfem wisi kilof, więc wszyscy wiedzą, że nie patrzysz |
| **pilnujesz innych** | nie pracujesz, a ciepło w kotłowni spada |
| **chowasz prezent do daczy** | ryzyko, że ktoś zobaczył i wyda cię wieczorem (tracisz cały worek) |
| **zostawiasz nadwyżkę na stosie** | ulepszenie fabryki dla wszystkich (także złodziei) zamiast punktów dla siebie |
| **głosujesz na niewinnego** | tracisz 1 punkt |
| **za dużo kradzieży** | stos poniżej planu = **Lista niegrzecznych**, przegrywają wszyscy |

Gra nie pokazuje żadnych dowodów kradzieży: widać ją tylko wzrokiem, na wspólnym ekranie.

![Kradzież: Kasia kopie węgiel (kilof nad głową = patrzy w telefon), a Igor z prezentem skręca do swojej daczy](docs/media/kradziez.gif)

## Uruchomienie w minutę

Wymagania: [Node.js](https://nodejs.org/) ≥ 20.6. Do gry z dowolnej sieci: [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
(macOS: `brew install cloudflared`, bez konta); bez niego `npm run lan` (ta sama sieć Wi-Fi).

```bash
npm install
npm start          # buduje klientów, startuje serwer i tunel, pokazuje kod QR
```

1. Otwórz `http://localhost:8788/host` na laptopie podłączonym do TV, `F` = pełny ekran.
2. Gracze skanują kod QR telefonem (nic nie instalują), wybierają nick i kolor. Kto przyjdzie za późno, zostaje **Ludem**.
3. `S` na ekranie gry = start. Mniej niż 4 osoby? Dodaj boty w `http://localhost:8788/admin`.

Przydatne zmienne: `SEED=123 npm start` (powtarzalne losowanie, te same mapy kolejnych partii),
`MAP=fallback npm start` (zawsze stała mapa `content/map.json` zamiast losowej), `SPEED=10` (szybszy czas gry).

## Jak grać

**Role.** 3–4 **elfy** sterują postaciami na mapie z telefonu (joystick w 8 kierunkach + przycisk AKCJA, podpis zmienia się przy budynkach;
najwygodniej poziomo).
Pozostali to **Lud**: patrzą na TV i wybierają pogodę na kolejny dzień.

**Dzień (90 s).** Kopalnia (AKCJA → krótka minigierka na telefonie) → węgiel → kotłownia (ciepło) → pakowalnia sama robi prezenty,
dopóki jest ciepło → niesiesz prezent na **stos Mikołaja** (wspólny plan) albo do **swojej daczy** (twoje punkty).
Pasek na TV ma dwie kreski: **PLAN** (poniżej = wszyscy przegrywają) i **ULEPSZENIE** (nadwyżka = lepsza fabryka od jutra).
Minigierki w kopalni: **Podłącz lampy**, **Otwórz szyb**, **Wypchnij wagonik** (plus zapasowa **Rozbij skałę**), w dniach 3–4 odrobinę trudniejsze.
Od dnia 2 obowiązuje **pogoda** (mróz, zamieć, odwilż), a w trakcie dnia radio ogłasza **utrudnienia** (zaspa, awaria pakowalni, zawał, ślizgawica).

**Wieczór (15 s).** Elfy głosują na telefonach, kogo wydać (albo NIKOGO). Lud wybiera jedną z dwóch kart pogody na jutro.

**Werdykt.** Wydanie wymaga większości wszystkich elfów. Wydany oddaje cały worek; kto zagłosował na elfa, który tego dnia nic nie schował, traci 1 punkt.

**Wigilia (po 4 dniach).** Wynik = prezenty w worku + **Przodownik Pracy** (+5 za najwięcej węgla) + **Premia Mikołaja**
(+2 dla każdego, jeśli 4. dzień dobił do górnej kreski). Ekran końca ujawnia worki, telefony pokazują krótką ankietę, `S` = nowa partia na nowej mapie.

Pełne zasady z liczbami: [`docs/PROJEKT.md`](docs/PROJEKT.md), skrót: [`docs/KONCEPCJA.md`](docs/KONCEPCJA.md).

![Telefon: joystick + AKCJA (poziomo) i minigierka w kopalni](docs/media/telefon.png)

### Jak to wygląda

| Poczekalnia: kod QR i zasady w 3 zdaniach | Wieczór: TV pokazuje tylko, ile osób zagłosowało |
|---|---|
| ![Poczekalnia z kodem QR](docs/media/lobby.png) | ![Wieczór na ekranie gry](docs/media/wieczor.png) |

| Głosowanie elfa | Lud wybiera pogodę | Wigilia na telefonie | Joystick w pionie |
|---|---|---|---|
| ![Głosowanie na telefonie](docs/media/telefon-glosowanie.png) | ![Karty pogody Ludu](docs/media/telefon-pogoda.png) | ![Ankieta po Wigilii](docs/media/telefon-wigilia.png) | ![Joystick w pionie przy kopalni](docs/media/telefon-krzyzak.png) |

Minigierki w kopalni (losowane, z każdym dniem trudniejsze):

![Minigierki rozwiązywane na telefonie: lampy, szyb, wagonik](docs/media/minigierki.gif)

| Podłącz lampy | Otwórz szyb | Wypchnij wagonik |
|---|---|---|
| ![Podłącz lampy](docs/media/minigierka-lampy.png) | ![Otwórz szyb](docs/media/minigierka-szyb.png) | ![Wypchnij wagonik](docs/media/minigierka-wagonik.png) |

Werdykt (TV + telefon) i Wigilia (ujawnione worki, ranking):

![Werdykt na ekranie gry i na telefonie](docs/media/werdykt.png)

![Wigilia: wyniki](docs/media/wigilia.png)

Zrzuty robi automatycznie `npx tsx tools/media.ts` (serwer + ekran gry 1920×1080 + telefony w Playwright, partia z 2 botami).

## Stan prac

Stan na `main` z 6.12.2026 rano.

| Element | Stan |
|---|---|
| telefony przez QR z dowolnej sieci, lobby z zasadami, wyrzucanie gracza z lobby (klik na TV albo `/admin`) | gotowe |
| sterowanie: joystick w 8 kierunkach + AKCJA, wygodny układ poziomy, małe telefony od 320×568 | gotowe |
| losowa mapa w każdej partii (generator z seeda, sprawdzanie osiągalności) | gotowe |
| kopalnia + 3 minigierki (+ zapasowa), kotłownia (ciepło), pakowalnia (automatyczne prezenty), stos, dacze, kilof nad kopiącym elfem | gotowe |
| faza Dzień z celem dnia (PLAN / ULEPSZENIE) i kolejką ulepszeń, Wieczór z głosowaniem, Werdykt, Wigilia z punktami i ankietą | gotowe |
| pogoda (mróz, zamieć, odwilż) z efektami na TV, wybór pogody przez Lud, utrudnienia (zaspa, awaria, zawał, ślizgawica) | gotowe |
| boty grające w NORMĘ, balans strojony symulacją (plan wykonany w ok. 60% partii) | gotowe |
| pikselowy interfejs (TV, telefon, admin) z pikselowymi ikonami zamiast emoji | gotowe |
| muzyka w tle i efekty dźwiękowe na TV (`M` = wycisz) | gotowe |
| strony same przeładowują się po restarcie serwera z nowym kodem | gotowe |
| mapa bez siatki, budynki jako prawdziwy pixel art, teren wokół planszy | w trakcie |
| własne grafiki zamiast placeholderów, test na iPhonie i Androidzie, nagranie i slajdy | w trakcie |

## Technika w skrócie

- **TypeScript od serwera po telefon** (tryb `strict`), bez frameworków UI: Node.js + `ws` na serwerze, `<canvas>` + HTML/CSS w kliencie, `esbuild`.
- **Serwer jest jedynym źródłem prawdy.** Telefon i TV tylko rysują to, co przysłał serwer; każda wiadomość z zewnątrz przechodzi przez schemat **zod**.
- **Telefony jako kontrolery** przez kod QR i tunel Cloudflare: działa z dowolnej sieci, bez instalowania aplikacji.
- **Minigierki weryfikowane przez serwer:** wynik liczy się tylko dla bieżącego podejścia, po minimalnym czasie i przy stacji, więc nie da się „wyklikać” węgla z konsoli.
- **Losowe mapy z seeda:** generator izometrycznej wioski 14×14 z gwarancją, że z każdego startu da się dojść do każdego budynku; ten sam seed = ta sama mapa.

  ![Cztery losowe mapy z różnych seedów](docs/media/mapy.png)
- **Boty i symulator balansu:** boty uzupełniają brakujących graczy, `npm run sim -- 200` rozgrywa 200 partii samych botów.
- **Testy:** testy logiki i kontraktów (każda stacja i faza), niezmienniki partii botów, smoke test całej gry przez sieć,
  e2e w prawdziwej przeglądarce (Playwright: ekran gry + telefony, każda minigierka). CI na każdy PR, a strażnik zasad
  (`npm run rules`) pilnuje granic modułów, typów i tego, że zmiana kodu przychodzi z testem.
- **Rozbudowa przez pliki:** jedna stacja / faza / minigierka = jeden plik z szablonu, bez dotykania rdzenia ([`docs/rozbudowa.md`](docs/rozbudowa.md)).

## Zespół i podziękowania

<!-- TODO (zespół): imiona, nicki GitHub, kto za co odpowiadał -->

| Osoba | Rola |
|---|---|
| … | logika gry, rdzeń |
| … | mapa, pogoda, boty |
| … | telefon, minigierki |
| … | ekran gry, grafika, prezentacja |

Fonty: Pixelify Sans i Jersey 10 (SIL OFL 1.1, licencje w `public/assets/ui/fonts/`). Efekty dźwiękowe i druga warstwa muzyki
są syntezowane w przeglądarce (Web Audio, bez plików). Grafiki i muzyka z pliku (`public/assets/music/bg.wav`): <!-- TODO (zespół): źródła i licencje (wymóg regulaminu) -->.
Wideo z partii: <!-- TODO (zespół): link do nagrania mp4 -->. Plan prezentacji: [`docs/PREZENTACJA.md`](docs/PREZENTACJA.md).

---

# Dla deweloperów

**Zasady pracy: [AGENTS.md](AGENTS.md)**, przeczytaj przed pierwszą zmianą. **Czym jest gra: [GAME.md](GAME.md).**

## Wymagania

- [Node.js](https://nodejs.org/) **≥ 20.6**. Reszta (TypeScript, esbuild, tsx, zod) instaluje się przez `npm install`.
- Do gry z dowolnej sieci: `cloudflared` (jak wyżej). Bez niego działa tryb sieci lokalnej (`npm run lan`).
- Bash do `tools/verify.sh` (na Windowsie Git Bash).
- Telefony: dowolna współczesna przeglądarka (Safari 15+, Chrome 90+), nic nie instalujemy.

## Uruchomienie

```bash
npm install
npm start        # buduje klientów + serwer z tunelem: telefony z dowolnej sieci
npm run lan      # tylko ta sama sieć Wi-Fi
npm run dev      # praca nad kodem: przebudowa klientów i restart serwera przy zmianie (bez tunelu)
```

| Adres | Co |
|---|---|
| `http://localhost:8788/host` | ekran gry (TV): plansza, HUD, kod QR |
| `http://localhost:8788/admin` | panel admina (tylko z tego komputera) |
| `http://localhost:8788/teaser` | 45-sekundowy zwiastun z dźwiękiem (klik / spacja = start, `R` = od nowa) |
| kod QR z ekranu gry | telefony graczy (elf albo Lud) |

Ekran gry: `S` start / nowa partia, `P` pauza, `M` wycisz dźwięk, `D` nakładka debug, `F` pełny ekran, `K` usuń rozłączonych, `R` reset.
W lobby klik w gracza na liście po prawej = „Wyrzucić?”. Dźwięk rusza po pierwszym kliknięciu albo klawiszu (wymóg przeglądarki).

## Struktura

```
src/shared/          typy, stałe i schematy zod wspólne dla serwera i klientów (protokół, ekrany, mapa)
src/server/          serwer: HTTP, WebSocket, tunel, logi, dziennik meczu
src/server/game/     rdzeń gry (game.ts) + stacje/ + fazy/ + vars/events/balance/ids + boty + mapa/generator + pogoda/utrudnienia
src/client/phone/    telefon: profil, ekrany (joystick), minigierki/
src/client/host/     ekran gry: HUD, panele, plansza, efekty pogody, dźwięk
src/client/admin/    panel admina
public/              strony HTML, grafiki i styl pikselowy (assets/, assets/ui/pixel.css), zbudowany JS (build/, generowany)
content/             mapa zapasowa
test/                testy logiki, protokołu, mapy + smoke test przez sieć
e2e/                 testy w przeglądarce (Playwright)
tools/               verify.sh, check-rules.ts, build-client.ts, dev.ts, sim.ts, make-placeholders.ts
```

Szczegóły i API rdzenia: [`docs/TECH.md`](docs/TECH.md). Kto co edytuje: [`AGENTS.md`](AGENTS.md), sekcja „Obszary”.

## Dokumentacja

| Plik | Co |
|---|---|
| [`docs/KONCEPCJA.md`](docs/KONCEPCJA.md) | gra w 2 minuty |
| [`docs/PROJEKT.md`](docs/PROJEKT.md) | pełne zasady gry (GDD) |
| [`docs/TECH.md`](docs/TECH.md) | stack, struktura, API rdzenia, mapowanie gry na kod |
| [`docs/PLAN-PRACY.md`](docs/PLAN-PRACY.md) | granularne zadania dla zespołu (etapy, kamienie milowe) |
| [`docs/protocol.md`](docs/protocol.md) | wiadomości WebSocket i API `/admin` |
| [`docs/rozbudowa.md`](docs/rozbudowa.md) | jak dodać stację, fazę, minigierkę, zdarzenie |
| [`docs/assets.md`](docs/assets.md) | jak podmienić grafiki |
| [`docs/DODATKI.md`](docs/DODATKI.md) | rozszerzenia na później |
| [`docs/PREZENTACJA.md`](docs/PREZENTACJA.md) | plan 7-minutowej prezentacji dla jury i checklista pokazu |
| [`docs/decisions/`](docs/decisions/) | zapis decyzji technicznych i projektowych |

## Weryfikacja (przed każdym commitem)

```bash
tools/verify.sh           # reguły, typy, testy logiki, smoke test przez sieć, e2e w przeglądarce
tools/verify.sh --quick   # reguły, typy, testy logiki (kilka sekund)
npm run sim -- 200        # balans: 200 partii samych botów
```

## Debugowanie

| Narzędzie | Do czego |
|---|---|
| konsola serwera + `logs/game-RRRR-MM-DD.log` | wszystkie logi: serwer, ekran TV i telefony (błędy JS, rozłączenia, odrzucone wiadomości) |
| `logs/match-<id>.jsonl` / `logs/summary-<id>.json` | dziennik partii (każde zdarzenie + pozycje co sekundę) / podsumowanie graczy |
| `/admin` | podgląd na żywo + pomiń fazę, pauza, boty, teleport, punkty, wyrzucenie z lobby, prędkość, nowa mapa, zrzut ekranu TV |
| `D` na ekranie gry | pola zablokowane, strefy stacji, współrzędne, stan elfów |
| `/join?debug` | logi na ekranie telefonu |
| `npm run dev` | przebudowa i restart przy zmianie; otwarte TV i telefony przeładują się same po powrocie połączenia |
| `SEED=123 npm start` / `SPEED=10 npm start` | powtarzalne losowanie / szybszy czas gry |
| `MAP=fallback npm start` | stała mapa `content/map.json` (tak działają smoke, e2e i CI) |

## Playtest (checklista)

1. `tools/verify.sh` zielone. `npm start`, ekran gry na TV (`F`), obok `/admin` na laptopie.
2. Gracze skanują QR, wybierają nick i kolor (mniej niż 4 osoby: boty z `/admin`).
3. `S` = start. Nie tłumaczymy zasad, obserwator notuje pytania.
4. Po partii ankieta na telefonach; wyniki w `logs/summary-*.json` i w logu serwera.

## Zadania i skille agentów

- Zadania: GitHub Issues + board [SPRINT 0](https://github.com/users/H4wk507/projects/4).
  Zasady (etykiety, zależności, przekazanie pracy): `AGENTS.md`, sekcja „GitHub: issues i board”.
- Skille: `.claude/skills/` – opis w [.claude/skills/README.md](.claude/skills/README.md).
  `.agents/skills` to symlink do tego folderu, więc te same skille działają w Claude Code,
  Codexie, Gemini CLI, Copilocie i Cursorze.
