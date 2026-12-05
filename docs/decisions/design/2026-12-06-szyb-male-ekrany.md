# Otwórz szyb: małe ekrany i łatwiej (5/6/7, kara 1 s, podpowiedź zawsze)

Data: 2026-12-06
Status: przyjęta
Autor: @jaqbp
Dotyczy: `src/client/phone/minigames/szyb.ts`, `docs/PROJEKT.md` §6, zmienia część o szybie w `2026-12-05-szyb-czytelniej-latwiej.md`

## Kontekst

Playtest na prawdziwych telefonach: „na małych telefonach ma być czytelne; możesz nieco uprościć minigierki,
żeby nie były tak trudne w kolejnych dniach”. Na 320×568 i w poziomie (pole minigierki ok. 540×160 px)
nagłówek zajmował ponad połowę wysokości, a kafelki wystawały poza pole.

## Decyzja

Decyzja człowieka (właściciela zadania) po playteście:

- Poziomy 1/2/3: **5 / 6 / 7 liczb** (było 6/7/8).
- Kara za pomyłkę: **poziom 1 – bez blokady** (tylko wstrząs, czerwony kafelek, wibracja), **poziomy 2–3 – 1 s** (było 2/2/1 s).
- Podpowiedź (następna liczba świeci) **na każdym poziomie**.
- Czytelność od 320×568 w pionie i w poziomie: kafelki ≥ 64 px, duże liczby, napisy ≥ 14 px, nic nie wystaje.
  Pion: „NASTĘPNA” nad planszą 3 kolumny; poziom: „NASTĘPNA” z boku, plansza 4×2 (bardzo niskie pole chowa linię instrukcji).

## Dlaczego

Poziom 1 to teraz dni 1–2 (`2026-12-06-latwiejsze-dni.md`) – nowi gracze mają się nauczyć zasady, a nie czekać na karę.
Pomyłka dalej jest widoczna i odczuwalna. Na 2–3 1 s wystarcza, żeby nie opłacało się tapać na oślep.

## Konsekwencje

- Zastępuje część o szybie w `2026-12-05-szyb-czytelniej-latwiej.md` (liczby, kara, podpowiedź tylko do poziomu 2).
- `docs/PROJEKT.md` §6 jest nieaktualny dla szybu – do poprawienia przez właściciela dokumentu.
- Pilnuje tego `e2e/minigierka-szyb.spec.ts` (6 rozmiarów ekranu, pion i poziom).
