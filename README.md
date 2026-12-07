# NORMA

Gra imprezowa w przeglądarce: elfy razem wykonują normę prezentów, ale każdy po cichu podkrada je do własnego domku.

**BIT Festiwal 2026** · temat **„Wszystko ma swoją cenę”** · wspólny ekran (TV/rzutnik) + telefony jako piloty, nic do instalowania.

![Ekran gry w trakcie dnia](docs/media/ekran-gry.png)

## Jak grać

- **Dołączenie:** ekran gry na TV, gracze skanują kod QR telefonem, wybierają nick i kolor. 3–4 osoby grają elfami,
  pozostali to widzowie, którzy wybierają pogodę na kolejny dzień.
- **Dzień (90 s):** kopiesz węgiel w kopalni, palisz w kotłowni, pakowalnia robi prezenty, a ty niesiesz je
  na wspólny **stos** (norma dnia) albo po cichu do **swojego domku** (twoje punkty).
  Z pustymi rękami możesz też podkraść prezent ze stosu (AKCJA 3× szybko).
- **Kopanie = minigierka na telefonie.** Dostajesz węgiel i punkty, ale patrzysz w telefon, a nie na TV,
  więc nie widzisz, kto kradnie. Kradzież widać tylko wzrokiem, gra nie pokazuje dowodów.
- **Wieczór:** głosowanie na telefonach, **kogo wydajesz** (albo nikogo). Wydany traci wszystkie schowane prezenty,
  a głos na niewinnego kosztuje 1 punkt.
- **Wigilia (po 4 dniach):** ranking z ujawnieniem schowanych prezentów. Jeśli którykolwiek dzień nie dobił do normy,
  przegrywają wszyscy.

Każdy wybór ma cenę: kopanie kosztuje uwagę, kradzież ryzyko i wspólną normę, nadwyżka na stosie daje ulepszenie
dla wszystkich (także złodziei) zamiast punktów dla ciebie.

![Kradzież: jeden elf kopie (kilof nad głową), drugi niesie prezent do swojego domku](docs/media/kradziez.gif)

![Minigierki w kopalni: lampy, szyb, wagonik](docs/media/minigierki.gif)

| Telefon | Głosowanie | Wigilia |
|---|---|---|
| ![Telefon: joystick i AKCJA](docs/media/telefon.png) | ![Głosowanie na telefonie](docs/media/telefon-glosowanie.png) | ![Wyniki Wigilii](docs/media/wigilia.png) |

Pełne zasady z liczbami: [`docs/PROJEKT.md`](docs/PROJEKT.md).

## Uruchomienie

Wymagania: [Node.js](https://nodejs.org/) ≥ 20.6. Do gry z dowolnej sieci:
[`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) (macOS: `brew install cloudflared`, bez konta).

```bash
npm install
npm start           # buduje klientów, startuje serwer i tunel
npm run lan         # bez tunelu: telefony w tej samej sieci Wi-Fi
MAP=losowa npm start # losowa mapa co partię (domyślnie stała mapa wzorcowa content/pokaz.json;
                    # w poczekalni przełącza to pole „losowa mapa (test)”)
```

Serwer wypisuje adresy:

| Adres | Co |
|---|---|
| `http://localhost:8788/host` | ekran gry na TV (kod QR dla telefonów) |
| `…/join` | telefony graczy (adres z tunelu albo z sieci lokalnej, ten sam co w kodzie QR) |
| `http://localhost:8788/admin` | panel prowadzącego, np. boty, gdy brakuje graczy |
| `http://localhost:8788/teaser` | zwiastun z dźwiękiem (klik albo spacja = start) |

Port zajęty? `PORT=8789 npm start`.

**Klawisze na ekranie gry:** `Enter` start / nowa partia, `P` pauza, `D` debug, `F` pełny ekran, `M` wycisz,
`R` reset, `K` usuń rozłączonych.

## Zespół

Jakub Pietrasik, Piotr Skowroński, Krzysztof Czuba, Bartosz Smolarz.

## Technologia

TypeScript (serwer i klienci), Node.js + WebSocket, serwer jako jedyne źródło prawdy, walidacja wiadomości przez zod,
budowanie esbuild, testy e2e w Playwright. Szczegóły: [`docs/TECH.md`](docs/TECH.md), zasady pracy: [`AGENTS.md`](AGENTS.md).

## Licencje

Fonty Pixelify Sans i Jersey (SIL OFL 1.1), licencje w [`public/assets/ui/fonts/`](public/assets/ui/fonts/).
