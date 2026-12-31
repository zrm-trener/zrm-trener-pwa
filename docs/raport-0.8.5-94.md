# Raport z builda testowego ZRM Trener `0.8.5-94` — raport końcowy, 31.12.2026, 19:51 (Europe/Warsaw)

- **Gałąź:** `feature/build-testowy-94`, wycięta z `feature/build-testowy-93` (`9d1d72e`)
- **Worktree:** `/workspace/zrm-trener/pwa-build-testowy-94`
- **Kod testowany:** `bd82574`; raport końcowy dodano kolejnym commitem; gałąź wypchnięta na `origin/feature/build-testowy-94`. Nie scalono do `main`, nie wgrano na live.
- **Commity:**
  - `12b6dea` numer builda
  - `9fafcb4` 11 kart od House'a 1:1, indeks, sw, manifest, dose-options
  - `a579c92` silnik: reguła (a) i 8 l/min na pokrętle
  - `f4ebbcd` testy reguły (a), pokrętła, duplicateExplanation, aktualizacja test-zmiany-93
  - `770e418` dostosowanie oczekiwań testów do nowych kart i reguły (a)
  - `bd82574` test formuly-85: pomijanie separatora po wycięciu formuły

## Stan

Build zamknięty do akceptacji. Druga pełna regresja zakończyła się: 118 z 118 zestawów ma kompletne logi, więc nie trzeba było powtarzać żadnego zestawu. Wynik łączny: **69624 PASS, 7 FAIL**; 113 zestawów bez FAIL. Wszystkie pozostałe FAIL dotyczą treści kart. Błędów silnika nie stwierdzono. Nie scalono do `main`, nie wgrano na live.

## 1. MD5 kart

22/22 plików (11 JSON + 11 MD) zgodnych z listą. Skopiowane 1:1. K06 zostaje v2.12, MD5 `7ce8b3eef3df8b238695169598d6daa5`, bez zmian. Pliki w `scenarios/` są identyczne ze źródłami w `tresci-medyczne/karty/`. Zapis: `md5-94.json`. Foldery źródłowe nietknięte.

Przepięte: `scenarios/index.json` (`file`, `minEngineBuild: 94`), `sw.js`, manifest `tools/md5-0.8.5-94.json`, odwołania `.md` w `js/dose-options.js`.

## 2. Silnik

**Reguła (a).** `drugCreditsGroup`: grupa zaliczona, gdy podano lek z grupy, a dawka i droga mają ocenę „poprawna” albo „niekrytyczna”. `tools/test-zmiany-94.mjs`: **147 PASS, 0 FAIL**.

| Grupa | poprawna | niekrytyczna | krytyczna | brak leku |
|---|---|---|---|---|
| K02 krok-3 pierwszy-rzut | zaliczona | zaliczona, tylko dose:niekrytyczny | niezaliczona + group:krytyczny | niezaliczona + group:krytyczny |
| K02 krok-5 adrenalina-2 | zaliczona | zaliczona, dose:niekrytyczny; dodatkowy group:niekrytyczny dotyczy drugiej wymaganej grupy plynoterapia, której nie podano | niezaliczona + group:krytyczny | niezaliczona + group:krytyczny |
| K03 krok-3 glukoza-iv | zaliczona | zaliczona, tylko dose:niekrytyczny | niezaliczona + group:krytyczny | niezaliczona + group:krytyczny |
| K03 krok-3v glukagon | zaliczona | zaliczona, tylko dose:niekrytyczny | niezaliczona + group:krytyczny | niezaliczona + group:krytyczny |
| K03 krok-5v glukoza-2 | zaliczona | zaliczona, tylko dose:niekrytyczny | niezaliczona + group:krytyczny | niezaliczona + group:krytyczny |
| K04 krok-5 przeciwplytkowy | zaliczona | zaliczona, tylko dose:niekrytyczny | brak takiej opcji w karcie | niezaliczona + group:krytyczny |
| K05 krok-3 benzo-iv | zaliczona | zaliczona, tylko dose:niekrytyczny | niezaliczona + group:krytyczny | niezaliczona + group:krytyczny |
| K05 krok-3v benzo-alt | zaliczona | zaliczona, tylko dose:niekrytyczny | niezaliczona + group:krytyczny | niezaliczona + group:krytyczny |
| K05 krok-5v benzo-2 | zaliczona | zaliczona, tylko dose:niekrytyczny | niezaliczona + group:krytyczny | niezaliczona + group:krytyczny |
| K07 krok-3 txa | zaliczona | zaliczona, tylko dose:niekrytyczny | brak takiej opcji w karcie | niezaliczona + group:krytyczny |

K02 `lp-14/d5`: tylko jeden błąd niekrytyczny dawki, bez „Brak leku z grupy”, scenariusz zaliczony (widać na zrzucie).

**Pokrętło tlenu.** Skala: 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 15, 25. Gdy lista `values` pasma nie wymienia 8, pasmo dla 8 wyznacza zakres min–max z karty (także w walidacji). Żadne urządzenie nie ma 8 poza wszystkimi zakresami min–max, czyli 8 nigdzie nie trafia w lukę. Pozostałe karty z pokrętłem przechodzą walidację.

| Karta | Krok | Urządzenie | Gdzie trafia 8 | Pasmo |
|---|---|---|---|---|
| K01 | krok-9 | bvm-sga | min–max | 4–9 poprawna |
| K01 | krok-9 | maska-rezerwuar | min–max | 0–9 błąd krytyczny |
| K01 | krok-9 | wasy | min–max | 0–25 błąd krytyczny |
| K02 | krok-4 | rezerwuar | min–max | 1–9 błąd niekrytyczny |
| K02 | krok-4 | nasal | min–max | 7–25 błąd niekrytyczny |
| K02 | krok-4 | nebulizator | min–max | 0–25 błąd niekrytyczny |
| K03 | krok-4 | rezerwuar | min–max | 1–9 błąd niekrytyczny |
| K03 | krok-4 | nasal | min–max | 7–25 błąd niekrytyczny |
| K03 | krok-4 | maska-prosta | min–max | 5–25 błąd niekrytyczny |
| K04 | krok-4 | bez-tlenu | min–max | 1–25 błąd niekrytyczny |
| K04 | krok-4 | nasal | min–max | 1–25 błąd niekrytyczny |
| K04 | krok-4 | rezerwuar | min–max | 1–25 błąd niekrytyczny |
| K04 | krok-4 | nebulizator | min–max | 0–25 błąd niekrytyczny |
| K05 | krok-4 | rezerwuar | min–max | 1–9 niekrytyczny |
| K05 | krok-4 | nasal | min–max | 7–25 niekrytyczny |
| K05 | krok-4 | maska-prosta | min–max | 5–25 niekrytyczny |
| K05 | krok-4v | rezerwuar | min–max | 1–9 niekrytyczny |
| K05 | krok-4v | nasal | min–max | 7–25 niekrytyczny |
| K05 | krok-4v | maska-prosta | min–max | 5–25 niekrytyczny |
| K05 | krok-7 | rezerwuar | min–max | 6–15 poprawna |
| K05 | krok-7 | nasal | min–max | 7–25 niekrytyczny |
| K05 | krok-7 | maska-prosta | min–max | 5–15 poprawna |
| K06 | krok-11 | bvm-maska | min–max | 4–9 poprawna |
| K06 | krok-11 | maska-biernie | min–max | 0–9 krytyczny |
| K06 | krok-11 | wasy | min–max | 0–25 krytyczny |
| K07 | krok-4 | rezerwuar | min–max | 1–9 niekrytyczny |
| K07 | krok-4 | nasal | min–max | 7–25 niekrytyczny |
| K07 | krok-4 | maska-prosta | min–max | 5–25 niekrytyczny |
| K08 | krok-4 | bvm | min–max | 1–12 niekrytyczny |
| K08 | krok-4 | rezerwuar | min–max | 1–25 krytyczny |
| K08 | krok-4 | nasal | min–max | 0–25 krytyczny |
| K08 | krok-4 | maska-prosta | min–max | 0–25 krytyczny |
| K08 | krok-4v | bvm | min–max | 1–12 niekrytyczny |
| K08 | krok-4v | rezerwuar | min–max | 1–25 krytyczny |
| K08 | krok-4v | nasal | min–max | 0–25 krytyczny |
| K08 | krok-4v | maska-prosta | min–max | 0–25 krytyczny |
| K08 | krok-7 | rezerwuar | values pasma | 1–8 niekrytyczny |
| K08 | krok-7 | nasal | min–max | 7–25 niekrytyczny |
| K08 | krok-7 | maska-prosta | min–max | 5–15 poprawna |
| K09 | krok-2 | nasal | min–max | 3–25 niekrytyczny |
| K09 | krok-2 | rezerwuar | min–max | 0–12 bez oceny |
| K09 | krok-2 | nebulizator | min–max | 6–9 poprawna |

K10–K12 nie mają pokrętła tlenu w tym zestawieniu.

**duplicateExplanation.** Wszystkie 8 grup: silnik zwraca dokładnie tekst `groups[].duplicateExplanation` jako wyjaśnienie błędu `duplicateGroup` (niekrytyczny). Omówienie w UI dopisuje `e.explanation` po etykiecie błędu (`js/screens/steps.js`, linia 844). Nie robiłem osobnych zrzutów tych 8 omówień.

- K02 krok-5 plynoterapia
- K04 krok-7 plynoterapia
- K04 krok-7 analgezja
- K05 krok-3v benzo-alt
- K05 krok-5v benzo-2
- K07 krok-5 krystaloid
- K08 krok-5v antidotum-alt
- K08 krok-5bv antidotum-alt

## 3. Testy zmian

- `tools/test-zmiany-93.mjs`: usunięte obejście dopisujące grupy `neurologia` i `badanie-urazowe`. **39 PASS, 0 FAIL**.
- K08: 8 l/min jest do wybrania i trafia w pasmo niekrytyczne 1–8.
- K04 krok-7 analgezja: oczekiwany tekst `duplicateExplanation`.
- K05 krok-w: pominięcie `w-lek-ratunkowy` daje błąd niekrytyczny.

## 4. Zmienione oczekiwania (było / jest / dlaczego)

| Test | Było | Jest | Dlaczego |
|---|---|---|---|
| test-zmiany-93 | obejście dopisujące grupy neurologia i badanie-urazowe w K07 krok-1 | obejście usunięte | K07 v2.14 ma te grupy |
| test-zmiany-93 | 8 l/min poza skalą K08 | 8 wybieralne, pasmo niekrytyczne 1–8 | decyzja o pokrętle i karta K08 v2.13 |
| test-zmiany-93 | K04 krok-7 analgezja: pusty opis drugiego leku | oczekiwany duplicateExplanation | House dodał tekst |
| test-zmiany-93 | K02 d5 i K09 b2: grupa niezaliczona przy dawce niekrytycznej | grupa zaliczona | reguła (a) |
| ampularium-zgodnosc | K02 krok-3: pola tylko Nazwa, Stężenie, Opis z karty; dawka i droga ukryte | pola dawki i drogi jak w innych krokach | K02 krok-3 ma podkrok dawki od v2.13 |
| ampularium-93 | to samo dla K02 krok-3; lp-01 i lp-30 „brak pozycji” | dawka i droga widoczne; lp-01 i lp-30 sprawdzane jako opcje lp-14/d5 i lp-14/d6 także dla plików v2.13 i v2.14 | jw.; lista wersji kończyła się na v2.12 |
| k02-nebulizacja | wynik identyczny z silnikiem -82 | dopuszczona różnica wyłącznie z reguły (a): krytyczna nebulizacja d6 nie zalicza grupy pierwszy-rzut i daje krytyczny „Brak leku z grupy”; reszta stanu nadal porównywana | reguła (a): krytyczna dawka nie zalicza grupy |
| lista-lekow | lista kontrolna zaliczona tylko przy dokładnej opcji z mapowania; „inna dawka nie daje ✓”; pierwszeństwo JSON: opcja z mapowania nie zalicza po podmianie | zaliczenie wg reguły (a): lek z grupy i ocena poprawna albo niekrytyczna | reguła (a) |
| lista-lekow | porównanie z -83 wymaga identycznych błędów | dopuszczona różnica wyłącznie w błędach „Brak leku z grupy” o ciężkości zgodnej z missingCritical; punkty, stageDelta, passed i pozostałe błędy muszą być identyczne | 54 różnice względem -83 to tylko dodane lub usunięte błędy grup |
| lista-lekow | parser reviewNote brał „t1 Po recenzji ChatGPT…” jako id opcji i test się wywracał | id opcji to pierwszy wyraz | dopisek w reviewNote K05 po mapowaniu |
| lista-lekow | 4 pozycje bez podkroku dawki | 3 | K09 lp-06 ma podkrok dawki od v5.22 |
| osl-k02-k09 | sterownik nie klikał AVPU w K09 krok-1 | klika a-avpu, gdy grupa przytomnosc jest wymagana | AVPU wymagane od v5.22; bez tego pełna ścieżka była niepełna |
| porownanie-dawki | OLD_ROOT = build -93, który wywracał się na wadliwej K07 v2.13 | OLD_ROOT = silnik -93 z kartami -94 (`testy/build-testowy-94/silnik-93-karty-94`), czyli porównanie samego silnika | ścieżka starego builda; różnice treści kart nie są zmianą silnika |
| sw-mieszanie | oczekiwany build 92 | oczekiwany build 94 | numer builda |
| nowe-tresci-86 | minEngineBuild 93 | minEngineBuild 94 | numer builda |
| blokada-dawki | sprawdzenie dwóch leków bez dawki także w K07 krok-7 | pomijane, gdy selection.maxItems = 1 | K07 krok-7 pozwala wybrać tylko jeden lek; test wywracał się na braku przycisku |
| blokada-dawki | 250 podkroków, 47 poprawnych | 251 podkroków, 48 poprawnych | K09 lp-06 ma podkrok dawki od v5.22 |
| przekazanie-91 | K12 B: w „Wzorcowym przekazaniu” dopisek „błąd krytyczny” i zdanie „Prawidłowo:” | raport B widoczny, bez „błąd krytyczny” i bez „Prawidłowo:”; zdanie „Prawidłowo:” jest w sampleReportNote | K12 v1.16 przeniosła te zdania do sampleReportNote, niewidocznego dla ucznia |
| karta-wiarygodnosci (harness) | lista zatwierdzonych kart bez wydań po -91; APP_BUILD 92; 141 wpisów | dopisane karty z sekcji DH-63 i wcześniejszych wydań -92/-93 oraz K12 v1.13; APP_BUILD 94; 164 wpisy | nowe karty są na liście windows-do-skopiowania.md z MD5 |
| formuly-85 | po wycięciu formuły test szukał zdania zaczynającego się od pozostałej kropki, np. „. (Uwaga źródłowa: ERC 2025 ALS…)” | test pomija tylko początkowy separator pozostały po wycięciu formuły i nadal sprawdza całe zdanie | oba zdania „Uwaga źródłowa…” w K09 krok-3 były w całości wyświetlane; błąd był w porównaniu |

## 5. Regresja

Pierwsza pełna regresja: 14 zadań z niezerowym kodem. Po poprawkach ponownie uruchomione pojedynczo i zielone: ampularium-zgodnosc 318/0, ampularium-93 171/0, blokada-dawki 283/0, nowe-tresci 248/0, przekazanie-91 116/0, k02-nebulizacja 82/0, lista-lekow 6179/0, osl-k02-k09 110/0, karta-wiarygodnosci 563/0, porownanie-dawki 1496/0. osl-audio w pierwszej regresji 47/1 (krok-1b A podstawa-p: nagranie nie było w stanie „playing”), a przy ponownym uruchomieniu osobno 48/0; wygląda na zależność od obciążenia, nie zmieniano testu.

### Druga pełna regresja — wynik końcowy

19:35–19:50 (Europe/Warsaw). **69624 PASS, 7 FAIL** w 118 zestawach. Wszystkie mają kompletne wyniki. Sumę policzono z podsumowań wszystkich zestawów, także tych z innym formatem podsumowania (`wielokrotny-87`, `lek-wycofany-87`, `zrodla-87`, `zmiany-93`, `zmiany-94`). Zestaw `formuly-85` uruchomił się w tym przebiegu już po poprawce `bd82574`. `osl-audio` w tym przebiegu: 48 PASS, 0 FAIL.

#### FAIL wynikające z treści kart (7)

| Zestaw | Liczba | Opis |
|---|---:|---|
| slowa-ucznia | 2 | „recenzenta” w K09 krok-3 `items[43].doseStep.options[0].explanation` oraz w K10 krok-2 `items[24].explanation`. Testu nie wyłączano. |
| wyjasnienia-86 | 2 | Nalokson w K08 krok-5v i krok-5bv „dwa-leki”, lp-35n/n1. Omówienie scala wyjaśnienia obu dróg i usuwa powtórzone zdanie „Kolejną dawkę podaje się po 2–3 minutach…”, więc test nie znajduje pełnego tekstu dawki w jednym ciągu. |
| formuly-85 | 1 | K09 krok-z: brak źródła pozycji `z-ryzyko`. Opis niżej. |
| wielokrotny-87 | 1 | K09 krok-z: ta sama pozycja `z-ryzyko` ma własne wyjaśnienie, więc test sprawdzający, że krok bez wyjaśnień pozycji pozostaje bez zmian, zgłasza FAIL. Ten sam FAIL był w logu builda -93 (K09 v5.22). |
| zrodla-87 | 1 | K10 nzk-3: krok zawiera formułę „ERC i PRC nie zatwierdziły tego materiału” (źródła opcji a i b), a ogólna formuła `sourceFormula` karty K10 ma wariant „ERC i Polska Rada Resuscytacji (PRC) nie zatwierdziły tego materiału”. Ten sam FAIL był w logu builda -93. |

`wielokrotny-87` i `zrodla-87` wypisują FAIL, ale kończą się kodem 0, dlatego wcześniejszy raport pośredni, oparty na kodach wyjścia, pominął te dwa FAIL. Nie wyłączano ani nie zmieniano tych testów.

**FAIL silnika lub testów: 0.**

#### Rozstrzygnięcie formuly-85

- **K09 krok-3, 2 FAIL — błąd porównania w teście.** Po wycięciu formuły test oczekiwał tekstu zaczynającego się od „. (Uwaga źródłowa: …)”. Uczeń widział pełne zdanie. Poprawiono `tools/test-formuly-85.mjs` (`bd82574`): test pomija tylko początkowy separator i nadal wymaga całego zdania. Wynik: 24555 PASS, 1 FAIL.
- **K09 krok-z, 1 FAIL — kwestia karty, uwaga dla House'a.** Karta `scenarios/09-zaostrzenie-pochp-v5.23.json`, pozycja `z-ryzyko` („Wyjaśnienie ryzyka ponownego pogorszenia…”), ma `required: true` i źródło „GOLD 2025 / BTS 2017; dobra praktyka komunikacji z pacjentem.”, ale `nodes.krok-z.requiredItemIds` zawiera tylko `z-poz`, `z-alarm` i `z-inhal`. Silnik przy pominięciu korzysta z `requiredItemIds`, więc nie zgłasza pominięcia `z-ryzyko` i nie pokazuje jego wyjaśnienia ani źródła. Po dopisaniu `z-ryzyko` do listy, tylko w pamięci, omówienie pokazało to źródło i niekrytyczny błąd pominięcia. To jedyna taka niespójność w aktualnych kartach. Propozycja dla House'a: dopisać `z-ryzyko` do `requiredItemIds` i uspójnić ogólne wyjaśnienie kroku, które wymienia tylko trzy zalecenia. Karty nie zmieniano. Test `wielokrotny-87` dla K09 krok-z pozostaje osobnym przypadkiem: krok ma wyjaśnienie pozycji, co włącza rozszerzone omówienie.

#### Inne uwagi dla House'a

- K10 nzk-3: ujednolicić formułę ERC/PRC w źródłach opcji a i b z ogólną formułą karty.

**ESC 2023 w K04 krok-5.** 8 pozycji: metoprolol lp-32 d1–d4 i atropina lp-04 d1–d4 mają na końcu wyjaśnienia formułę „Oparte na wytycznych ESC 2023 (ostre zespoły wieńcowe) oraz, w zakresie zatrzymania krążenia, ERC 2025; ESC, ERC i Polska Rada Resuscytacji (PRC) nie zatwierdziły tego materiału.” Do potwierdzenia przez Pawła. Test „jeden wariant formuły ERC/PRC” w wyjasnienia-86 nie zgłosił żadnego FAIL, więc tej formuły nie łamie. Wcześniejsze FAIL „formuła na końcu” dla tych 8 pozycji z builda -93 zniknęły.

## 6. Zrzuty (360 px, jasny motyw)

- `/workspace/zrm-trener/screenshots-pwa/build-testowy-94/k07-krok1-otwiera-sie-360-light-0.8.5-94.png`
- `/workspace/zrm-trener/screenshots-pwa/build-testowy-94/k08-krok7-pokretlo-8-360-light-0.8.5-94.png`
- `/workspace/zrm-trener/screenshots-pwa/build-testowy-94/k02-omowienie-lp14-d5-360-light-0.8.5-94.png`

## Zewnętrzny zestaw testów

`run.py`, `osl/nowe-k02-k09.mjs` i `inne/dedup/test-karta-wiarygodnosci-0.8.5-72.mjs` (podobnie jak `sw-mieszanie.mjs`) zawsze były poza repozytorium. Leżą w katalogach `/workspace/zrm-trener/testy/build-testowy-NN/` każdego builda, co najmniej od -90; historia repo ich nie zawiera. Zostawiono je w `/workspace/zrm-trener/testy/build-testowy-94/`.

## Pozostałe

- Do decyzji House'a: poprawki treści kart wymienione wyżej.
- Nie wykonano osobnych zrzutów omówień z `duplicateExplanation` w UI (sprawdzone na poziomie silnika i kodu renderowania).

### Wyniki wszystkich zestawów

| Zestaw | PASS | FAIL |
|---|---:|---:|
| osl-scenariusze-360-light-1 | 90 | 0 |
| osl-scenariusze-360-light-2 | 52 | 0 |
| osl-scenariusze-360-light-3 | 52 | 0 |
| osl-scenariusze-360-light-4 | 45 | 0 |
| osl-scenariusze-360-light-5 | 8 | 0 |
| osl-scenariusze-360-light-6 | 13 | 0 |
| osl-scenariusze-360-dark-1 | 90 | 0 |
| osl-scenariusze-360-dark-2 | 52 | 0 |
| osl-scenariusze-360-dark-3 | 52 | 0 |
| osl-scenariusze-360-dark-4 | 45 | 0 |
| osl-scenariusze-360-dark-5 | 8 | 0 |
| osl-scenariusze-360-dark-6 | 13 | 0 |
| osl-scenariusze-390-light-1 | 90 | 0 |
| osl-scenariusze-390-light-2 | 52 | 0 |
| osl-scenariusze-390-light-3 | 52 | 0 |
| osl-scenariusze-390-light-4 | 45 | 0 |
| osl-scenariusze-390-light-5 | 8 | 0 |
| osl-scenariusze-390-light-6 | 13 | 0 |
| osl-scenariusze-390-dark-1 | 90 | 0 |
| osl-scenariusze-390-dark-2 | 52 | 0 |
| osl-scenariusze-390-dark-3 | 52 | 0 |
| osl-scenariusze-390-dark-4 | 45 | 0 |
| osl-scenariusze-390-dark-5 | 8 | 0 |
| osl-scenariusze-390-dark-6 | 13 | 0 |
| osl-tapy-360 | 166 | 0 |
| osl-overrides | 195 | 0 |
| osl-nauka-qa2 | 366 | 0 |
| osl-nauka-regresja | 416 | 0 |
| osl-audio | 48 | 0 |
| osl-etykiety-320 | 218 | 0 |
| osl-etykiety-360 | 218 | 0 |
| osl-etykiety-390 | 218 | 0 |
| osl-etykiety-1280 | 218 | 0 |
| krit-390-light-01 | 15 | 0 |
| krit-390-light-02 | 15 | 0 |
| krit-390-light-03 | 15 | 0 |
| krit-390-light-04 | 15 | 0 |
| krit-390-light-05 | 24 | 0 |
| krit-390-light-06 | 24 | 0 |
| krit-390-light-07 | 24 | 0 |
| krit-390-light-08 | 24 | 0 |
| krit-390-light-09 | 21 | 0 |
| krit-390-light-10 | 21 | 0 |
| krit-390-light-11 | 19 | 0 |
| krit-390-light-12 | 16 | 0 |
| krit-390-light-13 | 23 | 0 |
| krit-390-dark-01 | 15 | 0 |
| krit-390-dark-02 | 15 | 0 |
| krit-390-dark-03 | 15 | 0 |
| krit-390-dark-04 | 15 | 0 |
| krit-390-dark-05 | 24 | 0 |
| krit-390-dark-06 | 24 | 0 |
| krit-390-dark-07 | 24 | 0 |
| krit-390-dark-08 | 24 | 0 |
| krit-390-dark-09 | 21 | 0 |
| krit-390-dark-10 | 21 | 0 |
| krit-390-dark-11 | 19 | 0 |
| krit-390-dark-12 | 16 | 0 |
| krit-390-dark-13 | 23 | 0 |
| krit-360-light-01 | 15 | 0 |
| krit-360-light-02 | 15 | 0 |
| krit-360-light-03 | 15 | 0 |
| krit-360-light-04 | 15 | 0 |
| krit-360-light-05 | 24 | 0 |
| krit-360-light-06 | 24 | 0 |
| krit-360-light-07 | 24 | 0 |
| krit-360-light-08 | 24 | 0 |
| krit-360-light-09 | 21 | 0 |
| krit-360-light-10 | 21 | 0 |
| krit-360-light-11 | 19 | 0 |
| krit-360-light-12 | 16 | 0 |
| krit-360-light-13 | 23 | 0 |
| krit-360-dark-01 | 15 | 0 |
| krit-360-dark-02 | 15 | 0 |
| krit-360-dark-03 | 15 | 0 |
| krit-360-dark-04 | 15 | 0 |
| krit-360-dark-05 | 24 | 0 |
| krit-360-dark-06 | 24 | 0 |
| krit-360-dark-07 | 24 | 0 |
| krit-360-dark-08 | 24 | 0 |
| krit-360-dark-09 | 21 | 0 |
| krit-360-dark-10 | 21 | 0 |
| krit-360-dark-11 | 19 | 0 |
| krit-360-dark-12 | 16 | 0 |
| krit-360-dark-13 | 23 | 0 |
| leki-chipy | 330 | 0 |
| karta-wiarygodnosci | 563 | 0 |
| regresja | 114 | 0 |
| start-responsywny | 41 | 0 |
| osl-k02-k09 | 110 | 0 |
| bramka-banery | 82 | 0 |
| szybki-quiz | 108 | 0 |
| ampularium-zgodnosc | 318 | 0 |
| sw-update | 185 | 0 |
| sw-mieszanie | 135 | 0 |
| ampularium-93 | 172 | 0 |
| drabina-dalej | 126 | 0 |
| osl-e2e-leki-wewnetrzne | 79 | 0 |
| torba-puste-pola | 108 | 0 |
| timeout-kara | 236 | 0 |
| disclaimer | 70 | 0 |
| blokada-dawki | 283 | 0 |
| porownanie-dawki | 1496 | 0 |
| leki-rozwazane | 3575 | 0 |
| lista-lekow | 6179 | 0 |
| k02-nebulizacja | 82 | 0 |
| slowa-ucznia | 25 | 2 |
| nowe-tresci | 248 | 0 |
| formuly-85 | 24555 | 1 |
| wyjasnienia-86 | 20879 | 2 |
| symbole-91 | 79 | 0 |
| przekazanie-91 | 116 | 0 |
| puste-zrodla-88 | 644 | 0 |
| zmiany-94 | 147 | 0 |
| zmiany-93 | 39 | 0 |
| wielokrotny-87 | 163 | 1 |
| lek-wycofany-87 | 449 | 0 |
| zrodla-87 | 3761 | 1 |
| **Razem** | **69624** | **7** |
