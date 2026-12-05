# Joystick na telefonie: skosy = kierunki planszy izometrycznej

Data: 2026-12-05
Status: zastąpiona przez 2026-12-06-joystick-8-kierunkow.md
Autor: @jaqbp
Dotyczy: src/client/phone/screens/dpad.ts, public/join.html, src/client/phone/main.ts

## Kontekst

Playtest: „sterowanie do poprawy – joystick ma być fajny, jak w grach mobilnych”. Krzyżak (4 przyciski) zastąpiliśmy
wirtualnym joystickiem. Protokół zostaje bez zmian: `move` z jednym z 4 kierunków serwera (`up/down/left/right` = oś y/x mapy),
serwer odrzuca ruchy częstsze niż `moveCooldownMs` (70 ms, w zamieci ×1,4).

Ekran gry rysuje mapę izometrycznie (`render.ts`: ekran = ((x−y)·tw/2, (x+y)·th/2)), więc kierunki serwera są na ekranie
skosami: `up` = w górę-w prawo, `right` = w dół-w prawo, `down` = w dół-w lewo, `left` = w górę-w lewo.

## Decyzja

- Wychylenie gałki dzielimy na 4 ćwiartki wokół skosów ekranu: ćwiartka = kierunek, w którym elf idzie **na ekranie gry**
  (gałka w górę-w prawo → `up`, w dół-w prawo → `right` itd.). Na podstawie joysticka są narysowane 4 strzałki na skosach.
- Granica ćwiartek (np. gałka prosto w górę) ma histerezę 12°: trzymany kierunek nie przełącza się od drżenia kciuka.
- Martwa strefa 20% zasięgu gałki.
- Trzymanie: `move` od razu po wejściu w kierunek, pierwsze powtórzenie po 200 ms (krótkie pchnięcie = dokładnie jeden krok),
  potem co 150 ms; zmiana kierunku odczekuje min. 110 ms od poprzedniego ruchu. Puszczenie = stop.
- Dotyk poza podstawą (w lewym polu) przenosi podstawę pod palec (joystick „pływający”), po puszczeniu wraca na miejsce.

## Dlaczego

- „Ekran w górę = serwer `up`” (obrót o 45°) jest niezgodny z tym, co gracz widzi na TV: pchnięcie w górę ruszałoby elfa
  w górę-w prawo. Tak samo działał stary krzyżak (obrócony o 45°), więc gracze już znają skosy.
- 150 ms > 98 ms (cooldown w zamieci): serwer nie odpowiada `too_fast`, a ruch jest płynny (~6–7 pól/s).

## Konsekwencje

- Nie „prostujcie” mapowania na ekranowe góra/dół/lewo/prawo bez zmiany rysowania planszy.
- Gdy zmieni się `moveCooldownMs` (albo mnożnik zamieci) powyżej ~140 ms, trzeba podnieść `REPEAT_MS` w `dpad.ts`.
