# Poczekalnia „plansza na żywo”

Data: 2026-12-07
Status: przyjęta; zasady w rogu pod przyciskiem „JAK GRAĆ” (można schować) – zob. `2026-12-07-jak-grac-po-kliknieciu.md`
Autor: @jaqbp
Dotyczy: src/server/game/phases/lobby.ts, src/client/host/*, public/host.html, HostState (`lud`, `lobby`)

## Kontekst

Poczekalnia na TV była dużym panelem z zasadami na środku planszy. Lista elfów była mała w pasku bocznym,
a Lud widać było tylko jako liczbę. Nie było widać, kto właśnie dołącza.

## Decyzja

Człowiek wybrał wariant B z trzech makiet (A – tablica obecności na cały ekran, B – plansza na żywo, C – karty zegarowe):

- plansza zostaje widoczna (rozgrzewka), zasady w małym okienku „JAK GRAĆ” w prawym górnym rogu,
- pasek boczny: mały kod QR z instrukcją, ELFY n/max z avatarami (sprite w kolorze gracza) i wolnymi miejscami,
  LUD z imionami, zielony przycisk START (przygaszony, gdy za mało elfów),
- dołączenie elfa albo osoby z Ludu = komunikat radia, a świeżo dołączony jest wyróżniony (ramka na planszy,
  „NOWY!” na liście) przez kilka sekund.

## Dlaczego

Wariant B zachowuje rozgrzewkę na mapie (gracze widzą swojego elfa od razu) i najmniej zmienia ekran gry.
A i C zasłaniały planszę.

## Konsekwencje

- Pasek boczny ma stałe 320 px: przy szerszym plansza na TV 1280 px spada do mniejszej skali.
- Skróty klawiszy i muzyka są pod listami; przy 720 px w poczekalni z pełną listą trzeba przewinąć pasek.
