# Otwórz szyb: czytelniej i łatwiej na poziomie 3

Data: 2026-12-05
Status: zastąpiona w części o liczbach, karze i podpowiedzi przez 2026-12-06-szyb-male-ekrany.md
Autor: @jaqbp
Dotyczy: `src/client/phone/minigames/szyb.ts`, `docs/PROJEKT.md` §6, zmienia część o szybie w `2026-12-05-minigierki-z-decyzja.md`

## Kontekst

Playtest na prawdziwych telefonach: „Minigierki fajne, ale poprawić UI i wygląd ogólnie; popraw czytelność;
niech nie będą aż takie trudne na koniec”. Szyb na poziomie 3 (10 liczb + pęknięty wabik + kara 2 s) był
dla nowych graczy za długi i za łatwo było się pomylić.

## Decyzja

Decyzja człowieka (właściciela zadania) po playteście:

- Poziomy 1/2/3: **6 / 7 / 8 liczb** (było 6/8/10).
- **Bez liczby-wabika** na żadnym poziomie.
- Kara za pomyłkę: **2 s na poziomach 1–2, 1 s na poziomie 3** (widoczne odliczanie i pasek), postęp zostaje.
- Podpowiedź: na poziomach 1–2 następna liczba lekko świeci; na poziomie 3 bez podświetlenia (to jedyne utrudnienie).
- Zawsze widać „NASTĘPNA: n”, pasek postępu i jedną linię instrukcji („Tapnij liczby po kolei”).

## Dlaczego

Cel: ok. 4–6 s dla nowego gracza także na końcu gry. Wabik był niewidoczny na małym ekranie i karał za coś,
czego gracz nie umiał zauważyć. Krótsza kara na poziomie 3 równoważy brak podpowiedzi.

## Konsekwencje

- `docs/PROJEKT.md` §6 (1–6 / 1–8 / 1–10, „pomyłka = od nowa”) jest nieaktualny dla szybu – do poprawienia przez właściciela dokumentu.
- Czas bota (`botMinigameMs`) bez zmian – minigierka nie jest dłuższa niż wcześniej.
