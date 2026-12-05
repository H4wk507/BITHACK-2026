# GAME.md – opis gry

> Jedno źródło prawdy o tym, **jaka to gra**. Opisuje stan aktualny – gdy wizja się zmienia,
> popraw ten plik, a powód zapisz w `docs/decisions/design/`.
> Edytuje: lider (po uzgodnieniu z zespołem). Agenci AI: tylko do odczytu.
> Wypełnij w pierwszych 1–2 godzinach. Czego jeszcze nie wiemy – wpisz `?`, nie zgaduj.

## W jednym zdaniu

<Gracz robi X, żeby osiągnąć Y, a przeszkadza mu Z.>

- Tytuł roboczy: <…>
- Temat hackathonu: <temat> – nasza interpretacja: <…>
- Gatunek: <np. arena shooter, platformówka, puzzle>

## Główna pętla gry

<Co gracz robi w kółko, krok po kroku – 3–5 punktów.>

1. <…>
2. <…>
3. <…>

Długość jednej rozgrywki: <np. 2–5 min>

## Sterowanie

| Akcja    | Klawiatura | Pad | Mysz |
| -------- | ---------- | --- | ---- |
| <ruch>   | <WASD>     | <…> | <…>  |
| <akcja>  | <…>        | <…> | <…>  |
| Pauza    | Esc        | <…> | –    |
| Restart  | <R>        | <…> | –    |

## Wygrana, przegrana, wynik

- Wygrana: <… albo „brak – gra na wynik”>
- Przegrana: <…>
- Po przegranej: <np. ekran z wynikiem, restart jednym klawiszem>
- Wynik / punkty: <za co, jak pokazany>

## Ekrany

- [ ] Ekran startowy (tytuł, „naciśnij …”, sterowanie)
- [ ] Gra + HUD – HUD pokazuje: <…>
- [ ] Pauza
- [ ] Przegrana / wygrana (wynik, restart)
- [ ] <…>

## Styl

- Grafika: <np. pixel art 16×16 / płaskie kształty / …>
- Paleta: <4–6 kolorów w hex>
- Font: <nazwa + licencja>
- Muzyka: <nastrój, tempo, np. „szybkie chiptune, napięcie rośnie z czasem”>
- Dźwięki: <charakter, np. „krótkie, retro (sfxr)”>
- Inspiracje: <2–3 gry + co konkretnie z nich bierzemy>

## Zakres

### Musi być (MVP – grywalne od początku do końca na ~6. godzinę)

- [ ] <…>

### Fajnie, jeśli zdążymy (w tej kolejności)

1. <…>

### NIE robimy

<Świadome cięcia – agent nie dodaje tego „przy okazji”.>

- <np. multiplayer>
- <np. zapis gry>
- <np. menu ustawień>

## Wymagania hackathonu

- Na czym grają jurorzy: <przeglądarka / Windows / …>
- Gdzie oddajemy: <np. itch.io + link do repo>
- Termin oddania: <data, godzina>
- Gotowe assety / assety z AI: <dozwolone? wymagane źródła?>
- Kryteria oceny: <…>

## Moduły

<Podział pracy. Szczegóły każdego modułu: `modules/<moduł>/README.md`.>

| Moduł     | Właściciel | Odpowiada za |
| --------- | ---------- | ------------ |
| <player>  | @<login>   | <…>          |
