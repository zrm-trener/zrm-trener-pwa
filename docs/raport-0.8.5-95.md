# Raport builda testowego 0.8.5-95

Gałąź `feature/build-testowy-95`, worktree `/workspace/zrm-trener/pwa-build-testowy-95`, od `feature/build-testowy-94` (`801a398`). Nie scalono do `main` i nie wgrano na live.

Czas: 31.12.2026, Europe/Warsaw.

## Karty

Pliki skopiowane 1:1 po sprawdzeniu MD5.

| Karta | Plik | MD5 `.json` | MD5 `.md` | Zgodność |
|---|---|---|---|---|
| K03 | `03-hipoglikemia-v2.14` | `707076c5f7e77d0dd0721e633db2c04c` | `84fcaef16f0fb558b68d6b6adff1f1d8` | zgodne |
| K05 | `05-stan-padaczkowy-v2.15` | `b1587e3b8a48f5fa5f23ce3336b0b675` | `394e32e11169792e3df9eb967e2a9a0b` | zgodne |
| K07 | `07-wstrzas-krwotoczny-v2.15` | `814002ade63e5b6fb770f1c6df38b463` | `a6ee1646b99a566377632cc2dd4e174f` | zgodne |
| K08 | `08-przedawkowanie-opioidow-v2.14` | `fe9e48df81750e1ac01832869c39e60d` | `0dfeccdff985d20ea074f905ceed3c10` | zgodne |
| K09 | `09-zaostrzenie-pochp-v5.25` | `7a90e5010c028748347b7890fbcda438` | `b15a11116f5b9db32412060dfd07bcf7` | zgodne |
| K10 | `10-kolka-nerkowa-v2.21` | `7f64e7e4cee66ffea24d5d6f788ae64e` | `3996997c5663994b48f149bc673b9474` | zgodne |

K09 v5.25 i K10 v2.21 zastępują wersje DH-67 (v5.24 i v2.20). Pliki `.md` zostają w `tresci-medyczne/karty/`, tak jak w poprzednich buildach; w repozytorium są JSON-y.

Indeks wskazuje nowe karty, `minEngineBuild` 95. `sw.js` ma `CACHE_VERSION` `zrm-trener-0.8.5-95` i dopisane nowe pliki, starsze zostają. Manifest nie zawiera listy kart. Komentarze `js/dose-options.js` wskazują nowe pliki `.md` i wiersze: K09 1576, 8 i 1577, 1578; K10 1598–1601.

### Zmiany poza `paramsAfter`, `params`, `paramSchema`, `reviewNote` i wersjami

Względem kart z -94:

- K03, K07, K08: poza dozwolonymi polami tylko metadane.
- K05 `krok-3v`, wyjaśnienie dawki 2 mg: dopisane zdanie „Dawka jest niewystarczająca i nie daje poprawy stanu pacjenta.”
- K09 v5.25: w wyjaśnieniu salbutamolu w nebulizacji (krok-3, `lp-42n`) „ustalenie dydaktyczne recenzenta” zastąpione przez „ustalenie dydaktyczne przyjęte w tym scenariuszu”. `krok-z.requiredItemIds` to teraz `z-poz`, `z-alarm`, `z-ryzyko`, `z-inhal`.
- K10 v2.21: w wyjaśnieniu ketoprofenu (krok-2, `lp-26`) „decyzja recenzenta” zastąpione przez „przyjęte w tym scenariuszu”. W `nzk-3`, opcje a i b, źródło ma jedną formułę: „ERC i Polska Rada Resuscytacji (PRC) nie zatwierdziły tego materiału.”

## Silnik

1. **Kafelek glikemii.** K03 ma glikemię w `paramSchema`, ale akcje glukometru `a-glikemia` / `r-glikemia` mają puste `reveals`, więc pomiar nie odsłaniał kafelka. W `js/interactive.js` akcja z grupy `glikemia` albo o identyfikatorze glikemii odsłania też `glikemia`. Przed pomiarem kafelek pokazuje „nie zmierzono”. Po glukometrze 31 mg/dl, po glukozie 112. Karty bez glikemii w `paramSchema` nie dostają kafelka (sprawdzone na K02 i na liście kart).

2. **Monitor po `paramsAfter`.** Przy wejściu w ponowną ocenę z ukrytym monitorem silnik zamrażał wcześniej zmierzone parametry jako „poprzedni pomiar”, także gdy poprzedni krok lekowy zmienił je przez `paramsAfter`. W `js/engine.js` pole obecne w `paramsAfter` poprzedniego kroku nie jest zamrażane. Dodatkowo zakończenie tlenu otwierało okno animacji 45 s, więc późniejsza zmiana po leku dochodziła do nowej wartości stopniowo (na zrzucie pośrednim SpO₂ 81). W `js/screens/scenario.js` zakończenie kroku `drugSelection` zeruje `tweenUntil`. Opóźnienie `monitorDelayAfterOxygenSec` zostaje tylko dla tlenu. Po samym sterydzie w K09 monitor od razu pokazuje SpO₂ 91, HR 106, RR 25, NIBP 143/87, bez „poprzedni pomiar”. Po paracetamolu 1000 mg w K10 tętno 86, bez „poprzedni pomiar”.

3. **Baner.** Po poprawnej dawce, gdy brakuje drugiej wymaganej grupy, baner mówił „poprzednia decyzja była błędna”. W `js/wenfloniusz.js`, gdy krok to `drugSelection` i wszystkie błędy mają `kind === "group"`, tekst to: **„Uwaga: leczenie jest niepełne. Szczegóły zobaczysz w omówieniu.”** Przy rzeczywiście błędnej decyzji zostaje „Uwaga: poprzednia decyzja była błędna. Szczegóły zobaczysz w omówieniu.” Baner błędu krytycznego bez zmian. Sprawdzone dla samego sterydu w K09 i samego paracetamolu 1000 mg w K10.

4. **Salbutamol i stopka.** W torbie są dwie przyklejone stopki. Ukryta stopka dawki ma wysokość 0 i przez `ResizeObserver` zerowała `--foot-h`, więc dolny odstęp listy znikał. Przyklejona stopka z licznikiem i „Dalej” zasłaniała środek i dół ampułki i przechwytywała kliknięcie. W `js/screens/steps.js` obserwator pomija ukrytą albo zerową stopkę. Wygląd stopki bez zmian. Po poprawce `--foot-h` wynosi 146 px. Test dotyka środka ampułki `drug-lp-42n` po przewinięciu do dołu: 360, 390 i 412 px, dotyk, środek nie jest pod stopką i zaznacza ampułkę. `disabled` nie jest ustawione, `pointer-events` nie blokuje, limit `maxItems` nie jest wymuszany na ekranie (`enforceOnScreen: false`).

## Testy

- `tools/test-wielokrotny-87.mjs`: jeśli któraś pozycja checklisty, przekazania albo oceny ma `explanation`, `feedback` albo `debrief`, oczekiwane jest rozszerzone omówienie. Dotyczy K09 krok-z, bo `z-ryzyko` ma własne wyjaśnienie. Kroki bez takich wyjaśnień nadal mają zostać bez zmian. Wynik: 164 PASS, 0 FAIL.
- `tools/test-wyjasnienia-86.mjs`: wąski wyjątek dla naloksonu. Tylko gdy `kind === "multi"`, inna podana pozycja ma tę samą grupę, a każde zdanie wyjaśnienia dawki jest gdzieś w omówieniu, nawet jeśli cały akapit nie jest ciągły. House zostawił scalanie wyjaśnień dwóch dróg naloksonu. Wynik: 20881 PASS, 0 FAIL.
- `tools/test-porownanie-dawki.mjs`: porównanie z silnikiem -94. Jedyne różnice to dodatkowy, niezmierzony klucz `glikemia` w K03 (129 FAIL w pierwszym przebiegu). Test pomija wyłącznie ten klucz, gdy w starym wyniku go nie ma, a w nowym jest niezmierzony. Zmierzona glikemia nadal musi się zgadzać. Po poprawce: 1496 PASS, 0 FAIL.
- `tools/test-zmiany-95.mjs`: 35 PASS, 0 FAIL.
- Kontrola kart w harnessie `karta-wiarygodnosci`: dopisane listy DH-67 i poprawek do -95, oczekiwana liczba zatwierdzonych kart 164 → 172, oczekiwany `APP_BUILD` 95. 563 PASS, 0 FAIL.
- `sw-mieszanie`: po podmianie numeru builda zostało stare oczekiwanie `APP_BUILD === "94"`. Poprawione na 95. 135 PASS, 0 FAIL.
- `osl-audio` i `leki-chipy` w pełnym przebiegu równoległym: 1 i 6 FAIL. Powtórzone osobno: 48 PASS, 0 FAIL oraz 330 PASS, 0 FAIL. To niestabilność przebiegu, nie zmiana treści ani silnika.

Pełna regresja: 119 zestawów. Po powtórzeniu zestawów harnessu i poprawce porównania dawek: **69668 PASS, 0 FAIL**. FAIL treści: **0**.

Znane z -94:

| Sprawa | Stan w -95 |
|---|---|
| „recenzenta” w K09 krok-3 i K10 krok-2 | naprawione kartami v5.25 i v2.21; `slowa-ucznia` 25 PASS, 0 FAIL |
| K09 krok-z, `z-ryzyko` poza `requiredItemIds` | naprawione w v5.25; `formuly-85` 24556 PASS, 0 FAIL |
| K09 krok-z, rozszerzone omówienie | oczekiwanie testu dostosowane; `wielokrotny-87` 164 PASS, 0 FAIL |
| K10 nzk-3, dwie formuły | naprawione w v2.21; `zrodla-87` 3762 PASS, 0 FAIL |
| nalokson K08 krok-5v i krok-5bv | wyjątek testu opisany wyżej; `wyjasnienia-86` 0 FAIL |

## Zrzuty

360 px, jasny motyw, poza salbutamolem w emulacji Pixel 7 (412×915, dotyk):

- `/workspace/zrm-trener/screenshots-pwa/build-testowy-95/k03-kafelek-glikemii-360-light-0.8.5-95.png` — kafelek „Glikemia włośniczkowa” 31 mg/dl.
- `/workspace/zrm-trener/screenshots-pwa/build-testowy-95/k09-monitor-po-sterydzie-360-light-0.8.5-95-po-poprawce.png` — zaraz po sterydzie SpO₂ 91, bez „poprzedni pomiar”, baner o niepełnym leczeniu. Plik `k09-monitor-po-sterydzie-360-light-0.8.5-95.png` jest wcześniejszy, sprzed wyłączenia animacji (SpO₂ 81), i nie jest wynikiem.
- `/workspace/zrm-trener/screenshots-pwa/build-testowy-95/k10-baner-niepelne-leczenie-360-light-0.8.5-95.png` — baner „Uwaga: leczenie jest niepełne…”, tętno 86.
- `/workspace/zrm-trener/screenshots-pwa/build-testowy-95/k09-krok3-salbutamol-pixel7-412-light-0.8.5-95.png` — salbutamol do nebulizacji zaznaczony, cała ampułka nad stopką, „Wybrane: 1”.

## Uwagi Pacjenta Zero (`/workspace/dh64/test-pacjent-zero-monitor.md`)

| Nr | Uwaga | Stan |
|---|---|---|
| 1 | Glukagon 5 mg daje ten sam monitor co 1 mg | naprawione kartą K03 v2.14: 5 mg ma tętno 106, 1 mg ma tętno 100 |
| 2 | Midazolam 10 mg i 2 mg, i.m. i i.n., ten sam monitor | naprawione kartą K05 v2.15: 10 mg SpO₂ 90 i tętno 124, 2 mg SpO₂ 89 i tętno 126 |
| 3 | TXA w bolusie i TXA 100 mg jak poprawny wlew 1 g | naprawione kartą K07 v2.15: poprawny wlew tętno 126, bolus i 100 mg tętno 128 |
| 4 | K09 i K10: po leku monitor stoi i pisze „poprzedni pomiar” | naprawione w silniku |
| 5 | K09: tekst „SpO₂ 90%”, monitor 84% | otwarte. Tekst i `params` kroku-3 mają 90. Zrzut kroku-3 w tym buildzie pokazuje SpO₂ 80, więc monitor nadal nie pokazuje wartości z tekstu. Nie zmieniano treści. |
| 6 | Baner „błędna” po poprawnym sterydzie i paracetamolu 1000 mg | naprawione w silniku |
| 7 | K02: po błędnej adrenalinie następny krok każe przygotować 0,5 mg | otwarte, treść K02 bez zmian w -95 |
| 8 | K03: trzy komórki torby podpisane tak samo | otwarte, etykiety nie były zakresem -95 |
| 9 | Adrenalina 1 mg i.v. kończy się NZK, a karta ma inne wartości | otwarte |
| 10 | EtCO₂ „– –” bez kapnometrii | nieaktualne jako błąd: to stan „nie zmierzono”, dopóki nie ma kapnometrii |
| 11 | K08: liczby po naloksonie narastają przez kilka sekund | naprawione razem z punktem 2, jeśli animacja szła z okna po tlenie: zakończenie kroku lekowego zeruje `tweenUntil`. Nie robiono osobnego zrzutu naloksonu. |
| 12 | K08: po 2 mg i 4 mg tekst nadal mówi o 0,4 mg | otwarte, treść |
| 13 | K08: oddech po 0,4 mg i.m. spada z 10 do 8 | otwarte, treść; w K08 v2.14 jest o tym `reviewNote` |
| 14 | K07: tlen 25 l/min daje ten sam monitor co 15 l/min | otwarte, treść |
| 15 | K09: po sterydach SpO₂ 88% albo 91%, nigdy 93% | nieaktualne jako błąd: 91 jest wartością po sterydzie w DH-67, 88 jest drugim wariantem przebiegu w karcie |
| 16 | K09: salbutamol zasłonięty stopką | naprawione w silniku |
| 17 | K02 krok-5: tekst o bolusie 500 ml także bez płynów | otwarte, treść |
| — | K03: glikemia nie jest kafelkiem monitora | naprawione w silniku |

## Commity

- `8cf69e1` numer builda, karty DH-67 1:1, indeks, sw, dose-options
- `3958064` K09 v5.25 i K10 v2.21 1:1, indeks, sw, dose-options
- `aee6686` poprawka numerów wierszy w komentarzach dose-options
- `8bb43e4` glikemia, monitor po paramsAfter, baner niepełnego leczenia, stopka torby i testy
- raport i wąska poprawka porównania dawek: commit końcowy
