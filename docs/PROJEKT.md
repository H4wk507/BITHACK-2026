# NORMA: projekt gry (GDD)

**BITHACK 2026** · temat **„Wszystko ma swoją cenę”** · gra webowa: wspólny ekran (TV) + telefony jako kontrolery.
Specyfikacja techniczna: [`TECH.md`](TECH.md) · plan pracy: [`PLAN-PRACY.md`](PLAN-PRACY.md) · pomysły na później: [`DODATKI.md`](DODATKI.md).

## 1. Jednym zdaniem

Elfy codziennie zrzucają prezenty na wspólny stos, żeby wykonać plan Mikołaja, ale każdy może po cichu chować prezenty
do własnej daczy, a najłatwiej kraść wtedy, gdy inni patrzą w telefony, bo kopią węgiel.

## 2. Świat i ton

Biegun Północny jako kołchoz „Czerwona Gwiazdka”. Mikołaj zasiada w zarządzie Partii i wyznacza plan. Gracze to elfy-brygadziści.
Zima, gospodarka planowa, humor, pixel art w izometrii.

## 3. Gracze i sterowanie

| Kto | Ile | Urządzenie | Sterowanie |
|---|---|---|---|
| **Elfy** | 3–4 | telefon | krzyżak (ruch po mapie) + przycisk AKCJA; w kopalni minigierka dotykowa; wieczorem ekran z przyciskami |
| **Lud** | 0–∞ | telefon | tylko przyciski: wybór pogody na następny dzień |
| **Ekran gry** | 1 | laptop + TV/rzutnik | klawisze prowadzącego (`S` start, `P` pauza), reszta automatyczna |

Dołączenie: kod QR na ekranie gry, nick, kolor. Działa z dowolnej sieci (tunel). Kto dołączy, gdy miejsca elfów są zajęte, zostaje Ludem.

## 4. Mapa

- Siatka izometryczna 14×14, **losowana w każdej partii** (seed widoczny w panelu admina).
- Budynki: **Kopalnia**, **Kotłownia**, **Pakowalnia**, **Stos Mikołaja** i **dacza** każdego elfa (przy krawędziach mapy, w kolorze właściciela).
- Przeszkody: drzewa, skały, zamarznięte jezioro. Drogi łączą budynki.
- Gwarancja: z każdego miejsca startu da się dojść do każdego budynku.

## 5. Pętla dnia

```
DZIEŃ (90 s) ─▶ WIECZÓR (15 s) ─▶ WERDYKT (4 s) ─▶ następny dzień … ×4 ─▶ WIGILIA
                     │
                     └─ Lud wybiera pogodę na jutro
```

### 5.1 Dzień: praca

| Budynek | Co robisz | Efekt |
|---|---|---|
| **Kopalnia** | stajesz obok, AKCJA → na telefonie **minigierka** (3–5 s) | węgiel do rąk. **W tym czasie patrzysz w telefon, nie w TV.** Nad twoim elfem na TV widać ikonę ⛏️, więc wszyscy wiedzą, że nie patrzysz. |
| **Kotłownia** | AKCJA z węglem | ciepło +20 (maks. 100). Ciepło cały czas spada. |
| **Pakowalnia** | nic, działa sama | dopóki ciepło > 0, co 4 s wyrzuca prezent na kupkę obok (maks. 6). AKCJA przy pakowalni = podnieś prezent. Ciepło = 0: pakowalnia stoi. |
| **Stos Mikołaja** | AKCJA z prezentem | +1 do celu dnia |
| **Twoja dacza** | AKCJA z prezentem | +1 do **twojego worka** (punkty). Cudza dacza nic nie przyjmuje. |

- W rękach można nieść **jedną rzecz** (węgiel albo prezent), widać ją nad głową elfa.
- **Kradzież widać tylko wzrokiem:** ktoś musi zobaczyć na TV, jak idziesz z prezentem do swojej daczy. Gra nie pokazuje żadnych dowodów.
- Koniec dnia: rzeczy w rękach przepadają („zabiera Komisarz”), kupka przy pakowalni zostaje na jutro.

### 5.2 Cel dnia: jeden pasek, dwie kreski

Pasek na TV pokazuje prezenty na stosie i dwie kreski:

- **PLAN:** jeśli na koniec dnia stos jest niżej, **przegrywają wszyscy** (koniec gry).
- **ULEPSZENIE:** jeśli stos dojdzie do tej kreski, od jutra fabryka działa lepiej. Różnica to **nadwyżka**, którą najbardziej kusi ukraść.

| Dzień | Plan (4 elfy) | Górna kreska | Nagroda za górną kreskę |
|---|---|---|---|
| 1 | 10 | 15 | następne ulepszenie z kolejki |
| 2 | 12 | 16 | następne ulepszenie z kolejki |
| 3 | 13 | 18 | następne ulepszenie z kolejki |
| 4 | 15 | 20 | 🎁 **Premia Mikołaja**: +2 punkty dla każdego elfa |

**Kolejka ulepszeń** (każde zdobyte działa do końca gry; niezdobyte czeka na kolejny dzień):
1. 🔥 **lepszy piec**: ciepło spada o 25% wolniej,
2. 🏭 **szybsza taśma**: pakowalnia co 3 s zamiast 4,
3. ⛏️ **nowy kilof**: minigierki o stopień łatwiejsze.

Przy 3 elfach: plan i kreski × 0,95 (zaokrąglone w górę): 10/15, 12/16, 13/18, 15/19; przy 2 elfach × 0,8: 8/12, 10/13, 11/15, 12/16.
(Strojenie B6 symulacją botów: wąskim gardłem jest pakowalnia, wspólna dla wszystkich, więc mniej elfów robi niewiele mniej.)

### 5.3 Wieczór: kogo wydajesz?

- Telefon elfa: lista pozostałych elfów + „NIKOGO”. 15 s, można zmienić zdanie do końca.
- **Wydanie wymaga większości wszystkich elfów** (3 elfy: 2 głosy, 4 elfy: 3 głosy).
- Wydany **oddaje cały worek** (przepada). Każdy, kto głosował na kogoś, kto **dziś nic nie schował**, traci 1 punkt z worka.
- Nikt nie ma większości: nic się nie dzieje.
- TV pokazuje tylko, kto już zagłosował (bez treści głosów), a potem werdykt.
- W tym samym czasie **Lud** wybiera na telefonach pogodę na jutro (2 karty).

### 5.4 Wigilia: wynik

| Składnik | Punkty |
|---|---|
| worek (prezenty w daczy) | 1 za prezent |
| **Przodownik Pracy** (najwięcej wykopanego węgla w całej grze; remis: wszyscy z remisu) | +5 |
| **Premia Mikołaja** (dzień 4 do górnej kreski) | +2 dla każdego |

Wygrywa najwięcej punktów. Jeśli którykolwiek dzień nie wykonał planu: **Lista niegrzecznych**, przegrywają wszyscy.
Ekran końca **ujawnia worki** (kto ile schował), a telefony pokazują krótką ankietę (3 oceny 1–5).

## 6. Minigierki w kopalni

Losowana jedna przy każdej wizycie (nie ta sama dwa razy z rzędu). Ruch krzyżakiem przerywa minigierkę (bez węgla).

| Minigierka | Gest | Dzień 1 | Dzień 2 | Dzień 3–4 | Porażka |
|---|---|---|---|---|---|
| 🔌 **Podłącz lampy** | przeciągnij kabel do gniazda w tym samym kolorze | 3 kable | 4 | 5 | brak (źle podłączony kabel wraca) |
| 🔢 **Otwórz szyb** | tapnij liczby po kolei | 1–6 | 1–8 | 1–10 | pomyłka = od nowa |
| 🚃 **Wypchnij wagonik** | przeciągnij wagonik do prawej krawędzi, tapnij kamienie na torach | 1 kamień | 2 | 3 | wagonik staje przed kamieniem |
| 🪨 **Rozbij skałę** (zapasowa) | tapnij skałę N razy | 8 | 10 | 12 | brak |

Nowy kilof (ulepszenie) obniża poziom o jeden. Każda minigierka ma minimalny czas (1,5 s), poniżej którego serwer nie da węgla.

## 7. Losowość

### 7.1 Pogoda (na cały dzień)

Dzień 1 zawsze spokojny. Od dnia 2 Lud wybiera jedną z 2 losowych kart (bez Ludu: losowo, bez powtórzeń z rzędu).

| Pogoda | Efekt |
|---|---|
| 🥶 **Mróz** | ciepło spada 1,5× szybciej |
| 🌨️ **Zamieć** | elfy chodzą o 40% wolniej, na TV śnieżyca zasłania część mapy |
| 💧 **Odwilż** | ciepło spada o 40% wolniej, ale 3–5 pól jeziora pęka i staje się nieprzechodnie |

### 7.2 Mini-utrudnienia (w trakcie dnia)

Dzień 1: brak. Dzień 2: 1. Dni 3–4: 2. Losowy moment między 20. a 70. sekundą, ogłaszane komunikatem na TV.

| Utrudnienie | Co robi | Jak się bronić |
|---|---|---|
| ❄️ **Zaspa** | 1–2 pola drogi zablokowane | AKCJA ×3 przy zaspie (może kilku elfów razem) |
| ⚙️ **Awaria pakowalni** | pakowalnia stoi 15 s | przeczekać |
| 🪨 **Zawał w kopalni** | kopalnia nieczynna 10 s | nosić prezenty |
| 🧊 **Ślizgawica** | 3 pola: wejście = poślizg o 2 pola dalej | omijać |

## 8. „Wszystko ma swoją cenę”

| Decyzja | Cena |
|---|---|
| kopiesz węgiel (Przodownik +5) | nie widzisz, kto kradnie, a wszyscy widzą, że nie patrzysz |
| pilnujesz innych | nie pracujesz, ciepło spada |
| kradniesz | ryzyko wydania; za dużo = plan pada i przegrywają wszyscy |
| zostawiasz nadwyżkę na stosie | ulepszenie dla wszystkich (także złodziei) zamiast punktów dla siebie |
| oskarżasz | jeśli to niewinny, tracisz ty |

## 9. Ekrany

### Ekran gry (TV)
| Faza | Co widać |
|---|---|
| Lobby | mapa, kod QR, lista graczy i Ludu, 3 zdania zasad, „S = start” |
| Dzień | HUD: `DZIEŃ 2/4`, timer, **pasek celu z kreskami PLAN i ULEPSZENIE**, pasek ciepła, ikona pogody; na mapie elfy z rzeczami nad głową, ⛏️ nad kopiącymi, kupka prezentów przy pakowalni, rosnący stos, utrudnienia, komunikaty radia |
| Wieczór | wynik dnia (stos / plan / ulepszenie), „Głosy: 3/4”, karty pogody i głosy Ludu |
| Werdykt | kto wydany albo „nikt”, kto stracił punkt |
| Wigilia | tabela: worek, Przodownik, Premia, razem + ujawnienie worków; albo „Lista niegrzecznych” |

### Telefon elfa
| Faza | Ekran |
|---|---|
| Profil | nick, kolor, DOŁĄCZ (albo DOŁĄCZ JAKO LUD) |
| Lobby / Dzień | nagłówek (faza, czas, ręce, worek, cel dnia) + krzyżak + AKCJA z podpisem („KOP”, „DORZUĆ WĘGIEL”, „PODNIEŚ PREZENT”, „NA STOS”, „DO DACZY”) |
| Kopalnia | minigierka na cały ekran |
| Wieczór | „Kogo wydajesz?” lista + NIKOGO |
| Werdykt / Wigilia | karta z wynikiem; ankieta |

### Telefon Ludu
Lobby i dzień: „Patrz na ekran”. Wieczór: 2 karty pogody do wyboru. Koniec: wynik.

## 10. Przypadki brzegowe

| Sytuacja | Zasada |
|---|---|
| elf się rozłącza | elf stoi na mapie; po powrocie (to samo urządzenie) przejmuje go; w głosowaniu liczy się do „wszystkich elfów” tylko podłączony |
| ktoś dołącza w trakcie | zostaje Ludem do końca partii |
| remis w głosowaniu | brak większości = nic |
| 2 elfy | gra działa (do testów), plan × 0,8, większość = 2 |
| koniec dnia z rzeczą w rękach | rzecz przepada |
| minigierka w trakcie końca dnia | przerwana, bez węgla |

## 11. Liczby startowe (do strojenia symulacją)

| Parametr | Wartość |
|---|---|
| dni / długość dnia / wieczór / werdykt | 4 / 90 s / 15 s / 4 s |
| ciepło: start / maks. / spadek / za węgiel | 70 / 100 / 1,0 na s / +20 |
| pakowalnia: co ile / kupka maks. | 4 s (taśma: 3 s) / 6 |
| ruch: odstęp między krokami | 70 ms (zamieć: ×1,4) |
| minigierka: minimalny czas | 1,5 s |
| Przodownik / Premia / kara za zły głos | +5 / +2 / −1 |
