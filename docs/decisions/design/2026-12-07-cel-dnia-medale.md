# Cel dnia na TV: pasek z klocków po prezencie, medale na progach

Data: 2026-12-07
Status: przyjęta
Autor: @jaqbp
Dotyczy: `public/host.html` (`.gbar`, `.med`, `.mlbls`, `--med`, `--gl`), `src/client/host/widgets.ts` (`buildGoal`, `layoutMarks`),
ikona `ptaszek`, `e2e/ekran.spec.ts` (`checkGoalBar`)

## Kontekst

Pasek celu dnia miał przegródki co 5% (20 klocków), a kreski NORMA / PONAD NORMĘ stały w dowolnym miejscu, więc często
trafiały w środek klocka; podpisy nad kreskami zderzały się ze sobą i trzeba było je spychać pod pasek. Człowiek chciał,
żeby pasek był ciekawszy i „lepiej działał, jeśli chodzi o checkpointy”. Z trzech makiet (pola po prezencie, dwie strefy
z flagami, szlak z punktami kontrolnymi) wybrał dwie strefy, a z trzech ich wariacji (chorągiewki, medale, nagłówki stref) –
**medale na progach (B2)**: „upewnij się, że licznik jest zawsze równo i kreseczki ładnie się pokrywają tam, gdzie mają”.
Potem: zielony pikselowy ptaszek w medalu mu się nie podobał – z trzech wariantów (gruby kremowy ptaszek, order na wstążce,
kokarda) wybrał **gruby kremowy ptaszek**, i poprosił o **grubsze linie w całym pasku**.

## Decyzja

- Pasek celu składa się z klocków: **jeden klocek = jeden prezent**. Klocki mają tę samą, całkowitą szerokość w pikselach
  (liczy ją `layoutMarks`), więc przegródki są ostre i równe.
- Progi (kreski z serwera, `HudMeter.marks`) tną pasek na odcinki: do normy (brąz, po normie zielony), ponad normę (złoty)
  i – gdy stos przerośnie górny próg – dalszy odcinek jaśniejszego złota.
- **Między odcinkami stoi medal progu**: kwadrat z liczbą (12), po osiągnięciu normy z **grubym kremowym ptaszkiem**
  (ikona `ptaszek`, nie zielona `ok`), a ostatni próg ze złotą gwiazdą. Medal zajmuje miejsce między klockami, nie zasłania
  żadnego – próg wypada dokładnie na granicy klocka N i N+1.
- **Grube linie**: obrys odcinków, przegródki między klockami, obrys medali i ich cień mają `--gl` = 4 px przy 1280, 6 px przy 1920
  (reszta HUD-u zostaje przy 3 px).
- Podpisy progów (NORMA, PONAD NORMĘ) są zwykłym tekstem pod medalami; gdy podpis nie mieści się pod medalem, dosuwa się do
  końca paska, a gdy dwa by się stykały, wcześniejszy ustępuje w lewo.
- Pasek zaczyna się równo z napisem „CEL DNIA” i **kończy równo z liczbą celu „9/12 🎁”**; resztę szerokości (mniej niż piksel
  na klocek) dostają marginesy medali.
- Medal ma bok 32 px przy 1280 i 48 px przy 1920 (`--med`), ikona w środku jest o 16 px mniejsza – skala całkowita.
- Mierniki bez progów (gdyby jakaś faza je przysłała) zostają zwykłym paskiem `.track`.

## Dlaczego

- Klocek na prezent sprawia, że brakujące prezenty widać bez czytania liczb, a próg zawsze trafia między klocki.
- Medale są większe i czytelniejsze z kanapy niż cienkie kreski; zmiana liczby w ptaszek / gwiazdę to wyraźny moment
  „mamy to” (razem z fanfarą przy PONAD NORMĘ). Kremowy ptaszek odcina się od zielonego medalu, zielony ginął.
- Podpisy pod paskiem w jednym rzędzie nie zderzają się z liczbą celu i nie potrzebują drugiego rzędu.
- Odrzucone: chorągiewki (B1) – wyższy HUD, flagi blisko siebie przy małej różnicy progów; nagłówki stref (B3) – nad krótkim
  złotym odcinkiem mieści się tylko „PONAD”; order i kokarda w medalu – order za drobny przy 32 px, kokardy człowiek nie wybrał.

## Konsekwencje

- Zastępuje część decyzji `2026-12-07-hud-budzik-pierscien.md` o podpisach kresek (kończą się na kresce) – reszta tamtej
  decyzji (budzik, pierścień ciepła, prezent przy liczbie) obowiązuje.
- `e2e/ekran.spec.ts` (`checkGoalBar`) pilnuje: klocek na prezent, równe całkowite klocki, przegródki i obrysy ≥ 4 px,
  medal między klockiem progu a następnym, koniec paska równo z liczbą, podpis pod medalem.
- Ikona `ok` (zielony ptaszek) zostaje w innych miejscach (np. komunikaty „Brawo!”) – zmiana dotyczy tylko medalu.
- Bardzo duży cel (dziesiątki prezentów) zmniejsza klocki; poniżej 2 px przestałyby być czytelne – przy obecnym balansie
  (cel ≤ 20, stos rzadko ponad 30) to nie grozi.
