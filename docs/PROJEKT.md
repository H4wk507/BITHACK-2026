# NORMA: projekt gry (GDD)

**BIT Festiwal 2026** · temat **„Wszystko ma swoją cenę”** · gra webowa: wspólny ekran (TV) + telefony jako kontrolery.
Specyfikacja techniczna: [`TECH.md`](TECH.md) · plan pracy: [`PLAN-PRACY.md`](PLAN-PRACY.md) · pomysły na później: [`DODATKI.md`](DODATKI.md).

## 1. Jednym zdaniem

Elfy codziennie zrzucają prezenty na wspólny stos, żeby wykonać normę Mikołaja, ale każdy może po cichu chować prezenty
do własnego domku, a najłatwiej kraść wtedy, gdy inni patrzą w telefony, bo kopią węgiel.

## 2. Świat i ton

Biegun Północny, fabryka prezentów Mikołaja. Mikołaj wyznacza dzienną normę, gracze to elfy.
Zima, humor, pixel art w izometrii.

## 3. Gracze i sterowanie

| Kto | Ile | Urządzenie | Sterowanie |
|---|---|---|---|
| **Elfy** | 3–4 | telefon (najwygodniej poziomo) | wirtualny joystick w 8 kierunkach (ruch po mapie) + przycisk AKCJA; w kopalni minigierka dotykowa; wieczorem ekran z przyciskami |
| **Widzowie** | 0–∞ | telefon | tylko przyciski: wybór pogody na następny dzień |
| **Ekran gry** | 1 | laptop + TV/rzutnik | klawisze prowadzącego (`Enter` start, `P` pauza, `M` dźwięk), w lobby klik w gracza na liście = wyrzuć; reszta automatyczna |

Dołączenie: kod QR na ekranie gry, nick, kolor. Działa z dowolnej sieci (tunel). Kto dołączy, gdy miejsca elfów są zajęte, zostaje widzem.
Sterowanie telefonem i wygląd: §12.

## 4. Mapa

- Siatka izometryczna 14×14. Domyślnie każda partia gra na stałej mapie wzorcowej (`content/pokaz.json`);
  pole „losowa mapa (test)” w poczekalni na TV (albo `MAP=losowa`) losuje nową mapę na każdą partię (seed widoczny w panelu admina).
- Budynki: **Kopalnia**, **Kotłownia**, **Pakowalnia**, **Stos Mikołaja** i **domek** każdego elfa (w kodzie: `dacza`; przy krawędziach mapy, w kolorze właściciela).
- Przeszkody: drzewa, skały, zamarznięte jezioro. Drogi łączą budynki.
- Gwarancja: z każdego miejsca startu da się dojść do każdego budynku.

## 5. Pętla dnia

```
DZIEŃ (90 s) ─▶ WIECZÓR (15 s) ─▶ WERDYKT (4 s) ─▶ następny dzień … ×4 ─▶ WIGILIA
                     │
                     └─ widzowie wybierają pogodę na jutro
```

### 5.1 Dzień: praca

| Budynek | Co robisz | Efekt |
|---|---|---|
| **Kopalnia** | stajesz obok, AKCJA → na telefonie **minigierka** (3–5 s) | węgiel do rąk. **W tym czasie patrzysz w telefon, nie w TV.** Nad twoim elfem na TV widać pikselową ikonę kilofa, więc wszyscy wiedzą, że nie patrzysz. |
| **Kotłownia** | AKCJA z węglem | ciepło +20 (maks. 100). Ciepło cały czas spada. |
| **Pakowalnia** | nic, działa sama | dopóki ciepło > 0, co 4 s wyrzuca prezent na kupkę obok (maks. 6). AKCJA przy pakowalni = podnieś prezent. Ciepło = 0: pakowalnia stoi. |
| **Stos Mikołaja** | AKCJA z prezentem | +1 do celu dnia |
| **Stos Mikołaja** (kradzież) | z pustymi rękami, stos ≥ 1: AKCJA 3× w ciągu 1,5 s (przycisk „UKRADNIJ 0/3” → „1/3” → „2/3”) | trzecie naciśnięcie: prezent ze stosu do rąk (stos −1); niesiesz go jak każdy inny, np. do swojego domku |
| **Twój domek** | AKCJA z prezentem | +1 do **twoich schowanych prezentów** (punkty). Cudzy domek nic nie przyjmuje. |

- W rękach można nieść **jedną rzecz** (węgiel albo prezent), widać ją nad głową elfa.
- **Kradzież widać tylko wzrokiem:** ktoś musi zobaczyć na TV, jak idziesz z prezentem do swojego domku albo podkradasz ze stosu. Gra nie pokazuje żadnych dowodów
  (kradzież ze stosu nie ma komunikatu, dźwięku ani znacznika na TV).
- Koniec dnia: rzeczy w rękach przepadają („zabiera Mikołaj”), kupka przy pakowalni zostaje na jutro.

### 5.2 Cel dnia: jeden pasek, dwie kreski

Pasek na TV pokazuje prezenty na stosie i dwie kreski:

- **NORMA:** jeśli na koniec dnia stos jest niżej, **przegrywają wszyscy** (koniec gry).
- **PONAD NORMĘ:** jeśli stos dojdzie do tej kreski, od jutra fabryka działa lepiej (ulepszenie; w ostatnim dniu Premia Mikołaja).
  Nagrodę pokazuje napis nad paskiem, np. „CEL DNIA · ponad normę: lepszy piec”. Różnica to **nadwyżka**, którą najbardziej kusi ukraść.

| Dzień | Norma (4 elfy) | Ponad normę | Nagroda za „ponad normę” |
|---|---|---|---|
| 1 | 10 | 15 | następne ulepszenie z kolejki |
| 2 | 12 | 16 | następne ulepszenie z kolejki |
| 3 | 13 | 18 | następne ulepszenie z kolejki |
| 4 | 15 | 20 | **Premia Mikołaja**: +2 punkty dla każdego elfa |

**Kolejka ulepszeń** (każde zdobyte działa do końca gry; niezdobyte czeka na kolejny dzień):
1. **lepszy piec**: ciepło spada o 25% wolniej,
2. **szybsza taśma**: pakowalnia co 3 s zamiast 4,
3. **nowy kilof**: minigierki o stopień łatwiejsze (minimum poziom 1, §6).

Przy 3 elfach: obie kreski × 0,95 (zaokrąglone w górę): 10/15, 12/16, 13/18, 15/19; przy 2 elfach × 0,8: 8/12, 10/13, 11/15, 12/16.
(Strojenie B6 symulacją botów, `npm run sim -- 200` z pogodą i utrudnieniami: norma wykonana w ok. 60% partii, „ponad normę” ok. 2× na partię.
Wąskim gardłem jest pakowalnia, wspólna dla wszystkich, więc mniej elfów robi niewiele mniej. Liczby: `balance.ts`, `goals` i `goalScale`.)

### 5.3 Wieczór: kogo wydajesz?

- Telefon elfa: lista pozostałych elfów + „NIKOGO”. 15 s, można zmienić zdanie do końca.
- **Wydanie wymaga większości wszystkich elfów** (3 elfy: 2 głosy, 4 elfy: 3 głosy).
- Wydany **oddaje wszystkie schowane prezenty** (przepadają). Każdy, kto głosował na kogoś, kto **dziś nic nie schował**, traci 1 schowany prezent (punkt).
- Nikt nie ma większości: nic się nie dzieje.
- Dzień poniżej normy: wieczór trwa 5 s i pokazuje tylko wynik dnia (bez głosowania), potem Wigilia z Listą niegrzecznych.
- TV pokazuje tylko, kto już zagłosował (bez treści głosów), a potem werdykt.
- W tym samym czasie **widzowie** wybierają na telefonach pogodę na jutro (2 karty, §7.1).

### 5.4 Wigilia: wynik

| Składnik | Punkty |
|---|---|
| prezenty schowane w domku | 1 za prezent |
| **Złoty Kilof** (najwięcej wykopanego węgla w całej grze; remis: wszyscy z remisu) | +5 |
| **Premia Mikołaja** (dzień 4 ponad normę) | +2 dla każdego |

Wygrywa najwięcej punktów. Jeśli któregokolwiek dnia norma nie została wykonana: **Lista niegrzecznych**, przegrywają wszyscy.
Ekran końca **ujawnia schowane prezenty** (kto ile schował), a telefony pokazują krótką ankietę (3 oceny 1–5).

## 6. Minigierki w kopalni

Kopalnia losuje jedną z trzech: **Podłącz lampy**, **Otwórz szyb**, **Wypchnij wagonik** (nie tę samą dwa razy z rzędu).
**Rozbij skałę** to minigierka zapasowa: jest w telefonie, ale kopalnia jej nie losuje. Ruch joystickiem przerywa minigierkę (bez węgla).
Wszystkie są czytelne od 320×568 w pionie i w poziomie (pola dotyku ≥ 64 px, tekst ≥ 14 px).

| Minigierka | Gest | Poziom 1 | Poziom 2 | Poziom 3 | Pomyłka |
|---|---|---|---|---|---|
| **Podłącz lampy** | przeciągnij kabel od lampy do gniazda z tym samym numerem i kolorem | 2 kable, plansza 3×3 | 2 kable, 3×4 | 3 kable, 3×5 | niedokończony kabel wraca; puszczenie ok. 1 pole od właściwego gniazda dociąga kabel |
| **Otwórz szyb** | tapnij liczby po kolei (następna liczba zawsze lekko świeci) | 1–5 | 1–6 | 1–7 | postęp zostaje; poziom 1: tylko wstrząs, poziomy 2–3: plansza zablokowana na 1 s |
| **Wypchnij wagonik** | tapnij tor, żeby przestawić zwrotnicę z kamienia na wolny tor, i przeciągnij wagonik do prawej krawędzi | 1 zwrotnica | 2 zwrotnice | 2 zwrotnice | na każdym poziomie 1 zwrotnica prowadzi na kamień; wagonik staje przed kamieniem |
| **Rozbij skałę** (zapasowa) | tapnij skałę N razy | 6 | 7 | 8 | brak |

**Poziom wg dnia** (`balance.minigameLevelByDay` = `[1, 1, 2, 2]`): dni 1–2 poziom 1, dni 3–4 poziom 2.
Nowy kilof (ulepszenie) obniża poziom o jeden, minimum 1 (z kilofem cała gra na poziomie 1). Poziom 3 zostaje w minigierkach, ale w zwykłej partii nie wypada.
Każda minigierka ma minimalny czas (1,5 s), poniżej którego serwer nie da węgla.

## 7. Losowość

### 7.1 Pogoda (na cały dzień)

Dzień 1 zawsze spokojny. Od dnia 2 obowiązuje pogoda wybrana poprzedniego wieczoru: widzowie głosują na jedną z 2 losowych kart
(można zmieniać zdanie do końca wieczoru; wygrywa większość, remis = losowo spośród remisujących). Bez widzów albo bez głosów: losowo,
bez powtórzenia dzisiejszej pogody. Kart nie ma w ostatni wieczór i po niewykonanej normie. Pogodę ogłasza radio na TV.

| Pogoda | Efekt | Na TV |
|---|---|---|
| **Mróz** | ciepło spada 1,5× szybciej | szron narasta na brzegach ekranu, chłodny odcień |
| **Zamieć** | elfy chodzą o 40% wolniej | gęsty śnieg z wiatrem i biała mgiełka |
| **Odwilż** | ciepło spada o 40% wolniej, ale 3–5 pól jeziora pęka i staje się przeręblem (nieprzechodnim) | ciepły odcień, krople, rysy na lodzie |

Pogoda działa jeden dzień: przerębel zamarza na starcie następnego dnia. Odwilż nie łamie pola, które odcięłoby elfa od budynku.

### 7.2 Mini-utrudnienia (w trakcie dnia)

Dzień 1: brak. Dzień 2: 1. Dni 3–4: 2 (nigdy dwa tego samego rodzaju naraz). Losowy moment między 20. a 70. sekundą,
ogłaszane komunikatem radia na TV (początek i koniec). Wszystko znika z końcem dnia.

| Utrudnienie | Co robi | Jak się bronić |
|---|---|---|
| **Zaspa** | 1–2 pola drogi zablokowane | AKCJA ×3 przy zaspie (może kilku elfów razem) |
| **Awaria pakowalni** | pakowalnia stoi 15 s | przeczekać |
| **Zawał w kopalni** | kopalnia nieczynna 10 s | nosić prezenty |
| **Ślizgawica** | 3 pola ślizgawicy (przechodnie, widać je na TV): wejście = poślizg o 2 pola dalej | omijać |

## 8. „Wszystko ma swoją cenę”

| Decyzja | Cena |
|---|---|
| kopiesz węgiel (Złoty Kilof +5) | nie widzisz, kto kradnie, a wszyscy widzą, że nie patrzysz |
| pilnujesz innych | nie pracujesz, ciepło spada |
| kradniesz | ryzyko wydania; za dużo = norma pada i przegrywają wszyscy |
| zostawiasz nadwyżkę na stosie | ulepszenie dla wszystkich (także złodziei) zamiast punktów dla siebie |
| oskarżasz | jeśli to niewinny, tracisz ty |

## 9. Ekrany

### Ekran gry (TV)
| Faza | Co widać |
|---|---|
| Lobby | mapa, kod QR, lista graczy i widzów (klik w gracza = „Wyrzucić?”), 3 zdania zasad, „Enter = start” |
| Dzień | HUD: po lewej `DZIEŃ 2/4` z ikoną pogody i pod nim budzik z czasem, na środku **pasek celu „9/12 🎁” z klockiem na każdy prezent i medalami progów NORMA i PONAD NORMĘ**, po prawej pierścień ciepła (bez liczb); na mapie elfy z rzeczami nad głową, ikona kilofa nad kopiącymi, kupka prezentów przy pakowalni, rosnący stos, utrudnienia, efekty pogody, komunikaty radia |
| Wieczór | wynik dnia (stos / norma / ponad normę), „Głosy: 3/4”, karty pogody i głosy widzów |
| Werdykt | kto wydany albo „nikt”, kto stracił punkt |
| Wigilia | tabela: prezenty, Złoty Kilof, Premia, razem + ujawnienie schowanych prezentów; albo „Lista niegrzecznych” |

### Telefon elfa
| Faza | Ekran |
|---|---|
| Profil | nick, kolor, DOŁĄCZ (albo DOŁĄCZ JAKO WIDZ) |
| Lobby / Dzień | nagłówek (faza, czas, ręce, twoje prezenty, cel dnia) + joystick + AKCJA z podpisem („KOP”, „DORZUĆ WĘGIEL”, „PODNIEŚ PREZENT”, „NA STOS”, „DO DOMKU”, „UKRADNIJ 0/3”) |
| Kopalnia | minigierka na cały ekran |
| Wieczór | „Kogo wydajesz?” lista + NIKOGO |
| Werdykt / Wigilia | karta z wynikiem; ankieta |

### Telefon widza
Lobby i dzień: „Patrz na ekran”. Wieczór: 2 karty pogody do wyboru. Koniec: wynik.

## 10. Przypadki brzegowe

| Sytuacja | Zasada |
|---|---|
| elf się rozłącza | elf stoi na mapie; po powrocie (to samo urządzenie) przejmuje go; w głosowaniu liczy się do „wszystkich elfów” tylko podłączony |
| ktoś dołącza w trakcie | zostaje widzem do końca partii |
| prowadzący chce usunąć gracza | tylko w lobby: klik w gracza na liście na TV albo „wyrzuć” w `/admin`; telefon dostaje komunikat i wraca do ekranu profilu (może dołączyć znowu). W trakcie partii się nie da (zepsułoby głosowanie i schowane prezenty) |
| restart serwera z nowym kodem | TV i telefony po powrocie połączenia same się przeładowują, telefon wraca do swojego elfa |
| remis w głosowaniu | brak większości = nic |
| 2 elfy | gra działa (do testów), norma × 0,8, większość = 2 |
| koniec dnia z rzeczą w rękach | rzecz przepada |
| minigierka w trakcie końca dnia | przerwana, bez węgla |

## 11. Liczby startowe (do strojenia symulacją)

| Parametr | Wartość |
|---|---|
| dni / długość dnia / wieczór / werdykt | 4 / 90 s / 15 s (po niewykonanej normie 5 s) / 4 s |
| ciepło: start / maks. / spadek / za węgiel | 70 / 100 / 1,0 na s / +20 |
| pakowalnia: co ile / kupka maks. | 4 s (taśma: 3 s) / 6 |
| ruch: odstęp między krokami | 70 ms (zamieć: ×1,4) |
| minigierka: minimalny czas / poziom wg dnia | 1,5 s / 1, 1, 2, 2 (kilof −1, min. 1) |
| pogoda: mróz / zamieć / odwilż | ciepło ×1,5 / ruch ×1,4 / ciepło ×0,6 + 3–5 pól przerębla |
| utrudnienia na dzień / okno | 0, 1, 2, 2 / 20–70 s; zaspa 1–2 pola, AKCJA ×3; awaria 15 s; zawał 10 s; ślizgawica 3 pola, poślizg 2 pola |
| kradzież ze stosu: naciśnięcia AKCJI / okno | 3 / 1,5 s (`stealTaps`, `stealTapWindowMs`) |
| Złoty Kilof / Premia / kara za zły głos | +5 / +2 / −1 |

## 12. Telefon, wygląd i dźwięk

**Sterowanie telefonem.** Wirtualny joystick (lewy kciuk) + duży przycisk AKCJA (prawy kciuk), podpis AKCJI zmienia się przy budynkach.
Joystick ma 8 kierunków: skosy gałki = jeden krok po skosie planszy izometrycznej (tak, jak wygląda to na TV), a gałka prosto
w górę / w dół / w bok = dwa sąsiednie skosy na zmianę, więc elf idzie na TV prosto w tę stronę. Krok od razu, przytrzymanie = kolejne kroki
(pierwsze powtórzenie po 0,2 s, potem co 0,15 s), puszczenie = stop. Dotyk obok podstawy przenosi joystick pod palec.

**Poziomo i małe ekrany.** Najwygodniej grać poziomo (joystick po lewej, AKCJA po prawej, nagłówek w jednej linii);
pion też działa, a profil podpowiada „obróć telefon poziomo”. Orientacji nie blokujemy. Wszystko mieści się od 320×568 w obu orientacjach.

**Wygląd.** Cały interfejs (TV, telefon, admin) jest pikselowy: wspólny styl `public/assets/ui/pixel.css`, fonty pikselowe
(Pixelify Sans, Jersey 10) i pikselowe ikony 16×16 zamiast emoji (`public/assets/icons/`). Emoji nie ma w grze w ogóle (pilnuje tego test).

**Dźwięk (ekran gry).** Muzyka w tle (pętla z pliku, suwak głośności) i krótkie efekty 8-bit: zmiana fazy, alarm (komunikat
ostrzegawczy radia), węgiel w rękach, dorzucenie do paska (stos, ciepło), zmiana pogody, werdykt. Kradzież nie ma dźwięku: widać ją tylko wzrokiem. Przeglądarka wymaga gestu: dźwięk rusza po pierwszym kliknięciu albo klawiszu na TV. `M` wycisza.
