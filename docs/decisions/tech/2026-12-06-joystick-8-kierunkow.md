# Joystick na telefonie w 8 kierunkach: osie ekranu = dwa kierunki serwera na zmianę

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp
Dotyczy: src/client/phone/screens/stick.ts, src/client/phone/screens/dpad.ts, test/telefon.test.ts, e2e/telefon.spec.ts

Zastępuje: `2026-12-05-joystick-telefonu.md` (4 ćwiartki na skosach).

## Kontekst

Playtest na telefonach: „popraw joystick, żeby dało się chodzić po skosie”. Przy 4 ćwiartkach gałka prosto w górę
(granica ćwiartek) dawała jeden ze skosów planszy, a nie ruch „w górę ekranu”, który gracz widzi na TV.
Protokół zostaje bez zmian: `move` z jednym z 4 kierunków serwera (`up/down/left/right` = oś y/x mapy), serwer odrzuca
ruchy częstsze niż `moveCooldownMs` (70 ms, w zamieci ×1,4 = 98 ms) i odpowiada `bump`, gdy pole jest zajęte.

Ekran gry rysuje mapę izometrycznie (`render.ts`: ekran = ((x−y)·tw/2, (x+y)·th/2), th = tw/2), więc kierunek serwera
to na TV skos: `up` (y−1) = w górę-w prawo, `right` (x+1) = w dół-w prawo, `down` = w dół-w lewo, `left` = w górę-w lewo.
Suma dwóch sąsiednich skosów to ruch wzdłuż osi ekranu: `left`+`up` = (−1, −1) na mapie = (0, −th) na TV, czyli prosto w górę.

## Decyzja

- Wychylenie gałki dzielimy na 8 sektorów po 45° (kąt na ekranie telefonu, środki co 45°, zaczynając od „w prawo”).
- Sektory skośne (w górę-w prawo, w dół-w prawo, …) = jeden kierunek serwera, jak dotąd (`up`, `right`, `down`, `left`).
- Sektory osi ekranu = dwa sąsiednie kierunki serwera **na zmianę**:
  w górę = `left`+`up`, w prawo = `up`+`right`, w dół = `right`+`down`, w lewo = `down`+`left`.
  Tabela (`SECTOR_DIRS` w `stick.ts`) jest liczona z wzoru rzutu z `render.ts`, a `test/telefon.test.ts` sprawdza,
  że suma kroków każdego sektora idzie na TV w stronę wychylenia gałki.
- Wejście ze skosu w oś zaczyna od drugiego kierunku pary (bez dwóch kroków z rzędu w tę samą stronę).
- Krok zablokowany (serwer odpowiada `bump`) nie zmienia kolejności: następny idzie w drugi kierunek – elf ślizga się
  wzdłuż ściany.
- Histereza 8° za granicą sektora (sektor ma 45°, więc trzymany obejmuje 61°), martwa strefa 20% zasięgu.
- Czas: krok od razu po wejściu w sektor, pierwsze powtórzenie po 200 ms, potem co 150 ms – tak samo dla skosów
  i dla kroków na zmianę (każdy krok to osobny `move`); zmiana sektora odczekuje min. 110 ms od poprzedniego ruchu.
- Na podstawie joysticka: 4 duże strzałki na skosach i 4 mniejsze na osiach; świeci sektor, w którym jest gałka.

## Dlaczego

- Gracz patrzy na TV, nie na mapę: „gałka w górę = elf idzie w górę ekranu” jest naturalne, a skosy dalej działają
  dokładnie jak wcześniej (krok po kroku przy stacji).
- Bez zmiany protokołu i serwera: naprzemienne kroki to zwykłe `move`, serwer sprawdza każdy z osobna.
- 150 ms > 98 ms (cooldown w zamieci) z zapasem na drganie sieci: odrzucony krok (`too_fast`) zepsułby naprzemienność
  i elf zjechałby ze skosu. Szybsze kroki na osiach (np. 110 ms) odrzuciliśmy z tego powodu.
- Odrzucone: 8 kierunków w protokole (zmiana rdzenia i serwera), „ekran w górę = serwer `up`” (niezgodne z obrazem na TV).

## Konsekwencje

- Ruch po osi ekranu ma tę samą liczbę kroków na sekundę co po skosie, więc na TV jest wolniejszy w pionie
  (dwa kroki = jedno pole w górę ekranu). To świadome: serwer zna tylko pola.
- Nie „prostujcie” tabeli sektorów bez zmiany rysowania planszy (`render.ts`) – test jednostkowy to złapie.
- Gdy `moveCooldownMs` (albo mnożnik zamieci) przekroczy ~140 ms, trzeba podnieść `REPEAT_MS` w `dpad.ts`.
