# NORMA: „Wyprawy” w duchu Darkest Dungeon: dwa plany

**Cel zmian:** każda partia inna (losowa mapa), każdy dzień trudniejszy (przeszkody), publiczność (Lud) wpływa na grę,
a obok wspólnego planu każdy ma **tajny cel osobisty**. Bazą jest obecny `poc-mapa/` (ruch, stacje, inspekcja, logi, boty).

## Co bierzemy z Darkest Dungeon i jak to tłumaczymy na elfy

| Darkest Dungeon | NORMA | Cena („wszystko ma swoją cenę”) |
|---|---|---|
| **Stres** bohatera, przy 100 załamanie (czasem cnota) | pasek **Nerwów** elfa: rośnie od zimna, ciemności, przeszkód, oskarżeń | im ciężej pracujesz, tym bliżej załamania |
| Załamania (paranoja, egoizm…) | **Załamania**: Kleptoman (sam kradnie), Paranoik (widzi fałszywe poszlaki), Leń (wolniejszy), Panikarz (losowe kroki) | utrata kontroli nad postacią na chwilę |
| Cnoty (rzadko) | **Stachanowiec**: cały dzień podwójne tempo | |
| Pochodnia: mniej światła = więcej łupów i niebezpieczeństw | **Ciepło kotłowni = światło**: przy niskim cieple mapa ciemnieje, rośnie ryzyko, ale kuriozja dają więcej | oszczędzasz węgiel kosztem ryzyka |
| Kuriozja (skrzynie, ołtarze: ryzyko albo nagroda) | **Znaleziska** na mapie: porzucone sanie, kapliczka, skrzynka z Zachodu. AKCJA = los | może być prezent, może być +30 nerwów |
| Coraz trudniejsze lochy | **Dyrektor trudności**: co dzień większy budżet przeszkód | |
| Narrator | **Radio Moskwa**: krótkie komunikaty na TV (zdarzenia, załamania, wpadki) | klimat i humor |

## Wspólne elementy obu planów

### Losowa mapa co partię (seed)
Generator: siatka 16×16, kolejno: woda i skały (szum), stacje z minimalnymi odległościami, dacze przy krawędziach,
drogi łączące stacje (BFS), drzewa i znaleziska. **Walidacja:** każda stacja osiągalna z każdego miejsca startu; inaczej losuj od nowa.
Ten sam seed = ta sama mapa (powtarzalne błędy, widać w `/admin`).

### Dzień coraz trudniejszy: Dyrektor
Każdy dzień dostaje **budżet trudności** (np. 2, 4, 7). Dyrektor kupuje za niego przeszkody z listy:

| Przeszkoda | Koszt | Co robi | Jak się bronić |
|---|---|---|---|
| Zaspy | 1 | pola zablokowane śniegiem | AKCJA ×3 = odkopane (współpraca) |
| Pęknięty lód | 2 | kafle pękają po 2 przejściach | inna trasa |
| Awaria stacji | 2 | kopalnia albo pakowalnia stoi | naprawa: przynieś węgiel |
| Zamieć | 3 | ciepło spada 2×, mniej widać | częściej do kotłowni |
| Wilki | 3 | NPC goni elfa z prezentem i go zabiera | chodzić parami, nie zostawać samemu |
| Rewizor | 3 | dodatkowa inspekcja w środku dnia | nie kraść, gdy chodzi po mapie |

### Lud (publiczność z telefonów)
Osoby ponad limit graczy (albo widzowie, sala jury) dołączają jako **Lud**. Między dniami dostają 3 karty od Dyrektora
(np. „Zamieć”, „Wilki”, „Dostawa z Zachodu: +2 węgla”) i głosują, która wchodzi. W trakcie dnia mają 1 żeton na „plotkę”
(dodatkowa poszlaka na inspekcji). Lud nie może wybrać czegoś spoza budżetu, więc nie zepsuje gry, ale ją pokieruje.

### Cele: wspólny i osobiste
- **Główny:** plan Mikołaja (prezenty w magazynie) do Wigilii. Niewykonany = przegrywają wszyscy.
- **Osobisty (tajny, na telefonie, losowany na start):**
  „Miej 5 prezentów w daczy”, „Doprowadź do wydania gracza X”, „Przynieś najwięcej węgla”, „Zbadaj 3 znaleziska”,
  „Skończ z nerwami poniżej 50”, „Nie oskarżaj nikogo przez całą grę”.
- **Wynik:** jeśli plan wykonany: punkty = worek + 5 za cel osobisty. Cele ujawniają się na ekranie końca, co daje dużo „aaa, to dlatego!”.

---

## Plan 1 · „Lekkie wyprawy” (dokładamy do obecnego PoC, niskie ryzyko)

**Zakres:** losowa mapa, Dyrektor z 4 przeszkodami (zaspy, awaria, zamieć, rewizor), Lud głosuje na 1 z 3 kart, cele osobiste,
nerwy jako prosty pasek z **jednym** skutkiem (przy 100 elf przez 15 s jest wolniejszy). Bez załamań, bez wilków, bez światła.
Zostaje: stacje, kradzież do daczy, inspekcja. 4 dni zamiast 3 (więcej eskalacji).

| ID | Zadanie | Gotowe, gdy | Czas |
|---|---|---|---|
| P1 | Generator mapy z seedem + walidacja osiągalności + test | 100 seedów = 100 poprawnych map | 2 h |
| P2 | Dyrektor: budżet na dzień, losowanie przeszkód, komunikat radia na TV | dzień 4 wyraźnie trudniejszy niż 1 | 1,5 h |
| P3 | Przeszkody: zaspy (stacja „odkop”), awaria (stacja wymaga naprawy) | testy jednostkowe | 1,5 h |
| P4 | Przeszkody: zamieć (flaga), rewizor (mini-inspekcja w trakcie dnia) | testy jednostkowe | 1,5 h |
| P5 | Lud: rola widza, faza „Głos Ludu” między dniami (ekran `choice`), wynik na TV | 3 telefony-widzowie wybierają kartę | 1,5 h |
| P6 | Cele osobiste: losowanie, karta na telefonie, sprawdzanie na końcu, ekran ujawnienia | cele widać na ekranie końca | 1,5 h |
| P7 | Nerwy: pasek nad elfem, źródła (zimno, oskarżenie, pudło), odpoczynek przy kotłowni | widać i działa | 1 h |
| P8 | Grafiki zastępcze: zaspa, zepsuta stacja, rewizor; boty omijają przeszkody | symulacja bez błędów | 1 h |
| P9 | `npm run sim`: strojenie budżetu, smoke test z Ludem | plan udaje się w 40–70% | 1 h |

**Razem ok. 13 h** (4 osoby: ok. 3,5 h). Ryzyko: niskie, wszystko to nowe moduły na istniejącym silniku.

## Plan 2 · „Pełne wyprawy” (bliżej Darkest Dungeon, więcej frajdy, większe ryzyko)

**Zakres:** wszystko z Planu 1 **plus** pełne nerwy z załamaniami i cnotą, ciepło jako światło (ciemność na mapie),
znaleziska ryzyko/nagroda, wilki (NPC), pęknięty lód, Radio Moskwa jako narrator, Lud z żetonem plotki.

| ID | Zadanie | Gotowe, gdy | Czas |
|---|---|---|---|
| P1–P9 | jak w Planie 1 | | 13 h |
| Q1 | Załamania (4) i cnota (1): losowanie przy 100 nerwów, efekty w ruchu i AKCJI, komunikat radia | każde da się wywołać z `/admin` | 3 h |
| Q2 | Światło: promień widoczności zależny od ciepła (maska na TV), ciemność zwiększa szanse znalezisk | czytelne na rzutniku | 2 h |
| Q3 | Znaleziska: 4 typy, tabela losowań w `content/curios.json` | wynik w dzienniku meczu | 1,5 h |
| Q4 | Wilki: NPC z prostym ściganiem (BFS), zabiera niesioną rzecz, odstrasza je drugi elf obok | boty i ludzie sobie radzą | 2,5 h |
| Q5 | Pęknięty lód: stan kafli, rysowanie pęknięć | widać i działa | 1 h |
| Q6 | Radio Moskwa: kolejka komunikatów z szablonami tekstów | 30+ tekstów, bez powtórek w partii | 1 h |
| Q7 | Lud: żeton plotki w trakcie dnia | plotka trafia do poszlak | 1 h |

**Razem ok. 25 h** (4 osoby: ok. 6,5 h). Ryzyko: średnie. Najtrudniejsze: wilki, światło i balans załamań.

---

## Rekomendacja

**Najpierw Plan 1**, playtest, a potem dokładamy z Planu 2 w kolejności: **Q1 (załamania)** → Q3 (znaleziska) → Q6 (radio)
→ Q2 (światło) → Q4 (wilki). Załamania dają najwięcej Darkest Dungeon za najmniej pracy; wilki i światło dopiero, gdy reszta jest stabilna.

**Kryteria playtestu:** czy dzień 4 jest odczuwalnie trudniejszy niż 1; czy Lud czuje, że coś zmienił; czy cele osobiste
zmieniają zachowanie (dziennik: kradzieże, oskarżenia); czy druga partia na nowej mapie jest „inna”.
