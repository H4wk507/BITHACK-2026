# Koncepcja gry: NORMA (stos, dacze, kopalnia z minigierkami, cel dnia z ulepszeniem)

Data: 2026-12-05
Status: przyjęta
Autor: zespół (decyzja człowieka, zapisana przez agenta)
Dotyczy: GAME.md, docs/PROJEKT.md, server/game/

## Kontekst

Temat hackathonu: „Wszystko ma swoją cenę”. Format stały: wspólny ekran, ruch po mapie, wielu graczy, telefony jak w Jackboxie.
Przetestowane i odrzucone warianty (archiwum: `docs/archiwum/`): poszlaki na ekranie, nerwy/stres, wyprawy, tajny zdrajca,
licytacje „Czarny rynek”, dym z komina i mgła, tajne wieczorne wpłaty.

## Decyzja

- Elfy zrzucają prezenty na **wspólny stos** (plan) albo do **własnej daczy** (punkty).
- **Kopanie węgla to minigierka na telefonie** (3 do wyboru, losowane: lampy, szyb, wagonik) – odciąga wzrok od ekranu, co daje okazję do przekrętów.
  Kotłownia i pakowalnia działają automatycznie. Najwięcej węgla = **Przodownik Pracy +5**.
- **Cel dnia na jednym pasku:** kreska PLAN (poniżej = wszyscy przegrywają) i kreska ULEPSZENIE (nadwyżka = ulepszenie fabryki od jutra;
  ostatni dzień: Premia +2 dla każdego). Plan rośnie co dzień, także ostatniego.
- **Wieczór:** tylko głosowanie, kogo wydać (większość; wydany traci worek; głos na niewinnego −1). Bez poszlak – liczy się to, co ktoś zobaczył.
- **Losowość:** mapa co partię, pogoda (mróz, zamieć, odwilż) wybierana przez Lud, mini-utrudnienia (zaspa, awaria, zawał, ślizgawica).
- 3–4 elfy + Lud, 4 dni, ok. 8–10 min. Szczegóły i liczby: `docs/PROJEKT.md`.

## Dlaczego

- Prostota: jedna pętla (kop → grzej → noś), jedna decyzja (stos czy dacza), jedno głosowanie.
- Temat w mechanice: każda decyzja ma widoczną cenę (uwaga, ryzyko, plan, punkty).
- Minigierka na telefonie wykorzystuje format (prywatny ekran) i tworzy naturalne okienka na kradzież.

## Konsekwencje

- Nie dodajemy poszlak, dymu, mgły, nerwów ani zdrajcy bez nowej decyzji (rozszerzenia: `docs/DODATKI.md`).
- Balans liczb w `balance.js`, strojony symulacją (cel: plan wykonany w 50–75% partii).
