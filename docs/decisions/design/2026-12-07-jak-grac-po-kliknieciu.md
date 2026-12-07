# Zasady w poczekalni pod przyciskiem „JAK GRAĆ” (widoczne od razu, można schować)

Data: 2026-12-07
Status: przyjęta
Autor: @jaqbp
Dotyczy: `public/host.html` (`#rulesBtn`, `#center.corner.closed`), `src/client/host/main.ts` (`syncRules`), `content/teksty/ekran.json`
(`ekran.zasady`), `content/teksty/fazy.json` (`fazy.lobby.zasady`)

## Kontekst

W poczekalni okienko z zasadami „JAK GRAĆ” stało stale w prawym górnym rogu planszy i zasłaniało jej część.
Człowiek: „zrób, żeby jak grać wyświetlało się po kliknięciu, ma być w prawym górnym” oraz „zmień w jak grać ikonkę
gwiazdki na ikonkę prezentu”; potem „zrób taką strzałeczkę, bardziej coś jak V”, a na koniec: „wróćmy do tego, co było,
że domyślnie się wyświetla, nie trzeba rozwijać”.

## Decyzja

- W poczekalni w prawym górnym rogu planszy stoi przycisk **„JAK GRAĆ”** z pikselową strzałką w kształcie **V**,
  a pod nim (prawa krawędź równo z przyciskiem) okienko z zasadami – **widoczne od razu**, bez klikania.
- Kliknięcie w przycisk chowa zasady (strzałka V w dół), drugie znowu je pokazuje (strzałka do góry).
  Stan jest tylko w przeglądarce TV (odświeżenie = zasady widoczne).
- Po kliknięciu przycisk oddaje fokus, więc **Enter dalej startuje partię**, a nie przełącza zasad.
- Zasada o podbieraniu prezentów ma ikonę **prezentu** zamiast gwiazdki (gwiazdka zostaje dla „ponad normę”).
- Poza poczekalnią przycisku nie ma; panele faz (wieczór, werdykt, Wigilia) pokazują się jak dotąd.

## Dlaczego

- Zasady mają być pod ręką od początku (człowiek wrócił do „widoczne od razu”); przycisk pozwala je schować, gdy zasłaniają rozgrzewkę.
- Gwiazdka kojarzy się z „ponad normę” (medal na pasku celu); podbieranie dotyczy prezentów.

## Konsekwencje

- Uzupełnia decyzję `2026-12-07-poczekalnia-plansza-na-zywo.md`: okienko zasad dalej stoi w rogu, tylko pod przyciskiem, którym można je schować.
- Serwer nie wie, czy zasady są rozwinięte (to tylko wygląd TV); `e2e/ekran.spec.ts` sprawdza zasady widoczne od razu pod
  przyciskiem, chowanie i ponowne pokazanie, strzałkę, ikonę prezentu i to, że Enter po kliknięciu dalej startuje.
