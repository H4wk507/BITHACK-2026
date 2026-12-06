# Swobodny (ciągły) ruch elfów z kolizją

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp
Dotyczy: src/server/game/game.ts (ruch), src/server/game/util.ts (moveCircle), src/shared/protocol.ts (`stick`, `fx/fy`), telefon (joystick), ekran (render.ts)

## Kontekst

Elfy chodziły po polach: telefon wysyłał `move` z kierunkiem co 150 ms, serwer przesuwał elfa o całe pole, TV
interpolował między polami. Właściciel chce normalnego, ciągłego ruchu z działającymi kolizjami – bez psucia zasad,
które stoją na polach (sąsiedztwo stacji, podnoszenie, lód, zaspy, głosy, boty, symulator).

## Decyzja

- **Pozycja ciągła na serwerze**: `p.px, p.py` (pola, ułamki; pole (x, y) = kwadrat [x, x+1) × [y, y+1), środek = x + 0,5).
  **Pole elfa dla logiki = `floor(px, py)` = `p.x, p.y`** – stacje, fazy, pogoda i boty działają bez zmian.
- **Wejście**: nowa wiadomość `stick {x, y}` – wychylenie w osiach mapy, |v| ≤ 1 (analogowe), ponawiana przez telefon
  co ~100 ms; `(0, 0)` albo brak wiadomości przez `stickTimeoutMs` = stop (zgubione puszczenie, rozłączenie).
- **Prędkość**: pełne wychylenie = 1 pole na `moveStepMs` (150 ms) × `moveCooldownMult` (zamieć). 150 ms to dotychczasowe
  rzeczywiste tempo trzymanego joysticka (REPEAT_MS telefonu) – `moveCooldownMs` (70 ms) był tylko zabezpieczeniem przed
  spamem; 1 pole na 70 ms (14 pól/s) przyspieszyłoby grę ponad dwukrotnie.
- **Całkowanie w takcie serwera** (20 Hz, dt z zegara gry × SPEED), pod-kroki ≤ 0,2 pola (< promień), więc brak przenikania
  także przy SPEED=10.
- **Kolizja**: koło o promieniu `elfRadius` (0,3) z każdym zablokowanym polem (AABB: skała, woda, obiekty `blocking`,
  pola z `blockTile`) i brzegiem mapy. Po każdym pod-kroku wypchnięcie od najbliższego punktu pola (minimalny wektor) –
  przy ścianie zostaje składowa styczna (ślizg), róg budynku elf obchodzi łukiem, nie ma zaczepiania o szwy między polami.
  Pole, w którym leży sam środek koła (zaspa wyrosła pod elfem), jest pomijane – elf może z niego zejść.
- **Elf ↔ elf: brak kolizji** (przenikają). Najprostsze i odporne: nikt nikogo nie zablokuje w wąskim przejściu,
  nie ma drgań przy przepychaniu. Krok `move` (boty) dalej nie wchodzi na pole zajęte przez elfa.
- **`move(dir)` zostaje** (boty, tools/sim.ts, testy, stary telefon): pole zmienia się od razu jak dawniej (odstęp, `bump`),
  a pozycja ciągła dojeżdża po prostej do środka nowego pola (bot w `botGlideMs`, człowiek w `moveStepMs`). Tak samo po
  każdej zmianie `p.x/p.y` z zewnątrz (poślizg ślizgawicy, test) – w trakcie dojeżdżania joystick czeka (poślizg = utrata
  kontroli). Teleport i start partii stawiają elfa od razu na środku pola. Dlatego symulacja botów się nie zmienia.
- **Uderzenie** (`lastBumpAt`, animacja na TV): gdy przy wychylonym joysticku elf przejechał < 25% zamierzonej drogi,
  najczęściej co `stickBumpEveryMs`.
- **TV**: `PlayerView.fx/fy` (addytywne, opcjonalne; ten sam układ co `x/y`, liczba całkowita = środek pola); renderer
  interpoluje między stanami (20/s).

## Dlaczego

- Pole = floor pozycji zachowuje wszystkie zasady i testy oparte na polach; zmiana jest w jednym miejscu rdzenia.
- Koło + wypychanie od najbliższego punktu daje gładki ślizg i obchodzenie rogów bez specjalnych przypadków (prostokąt
  elfa zaczepiałby o rogi).
- Odrzucone: fizyka po stronie klienta / przewidywanie (zasada 4: logika tylko na serwerze; 20 Hz + interpolacja wystarcza
  w sieci lokalnej), kolizje elf–elf (blokowanie przejść, drgania – niepotrzebne w grze imprezowej).

## Konsekwencje

- Nie ustawiaj `p.px/p.py` poza rdzeniem; zmiana `p.x/p.y` wprost jest dozwolona (elf dojedzie do środka pola).
- Nowe przeszkody to dalej pola (`blocking`, `blockTile`) – kolizja je widzi bez zmian.
- Telefon wysyła `stick` (wektor w osiach mapy, przeliczony z ekranu przez rzut izometryczny); `move` zostaje dla zgodności.
