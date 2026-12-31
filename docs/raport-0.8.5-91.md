# Build testowy 0.8.5-91 — 2026-12-31 15:20 (czas polski, Europe/Warsaw)

Gałąź feature/build-testowy-91, utworzona z feature/build-testowy-90 (5747a07).
Worktree: /workspace/zrm-trener/pwa-build-testowy-91.
Bez scalania do main i bez wgrywania na live.

Commity etapów:
- fbb2db9 Build 0.8.5-91: numer builda
- 643f1dc Build 0.8.5-91: napisy interfejsu bez strzałek
- 10c670c Build 0.8.5-91: wzorcowe przekazanie w omówieniu
- 26fec37 Build 0.8.5-91: testy wzorcowego przekazania
- 5edd577 Build 0.8.5-91: dopuszczenie działań matematycznych, skal i przeliczeń
- 36f5ac1 Build 0.8.5-91: dodatkowy napis interfejsu bez strzałki
- ae0cab6 Build 0.8.5-91: nowe karty od House’a skopiowane 1:1
- 7018448 Build 0.8.5-91: wyjątek dla ↔ w tytułach kroków i źródłach
- efc78e5 Build 0.8.5-91: poprawki testów i pozostałe napisy interfejsu
- Osobny kolejny commit zawiera ten raport i obie listy dla House’a.

## Numer builda
APP_BUILD = 91, minEngineBuild = 91, CACHE_VERSION = zrm-trener-0.8.5-91, odnośniki w index.html z ?v=0.8.5-91.

## 1. Symbole: „=” i „→”
Test: tools/test-symbole-91.mjs. Bada tekst wyświetlany uczniowi. Każdy znak „=” ocenia osobno, w obrębie jednego fragmentu zdania:
- **działania_matematyczne**: przynajmniej po jednej stronie jest działanie z operatorem (×, ÷, /, +, −), np. „16 / 0,2 = 80 ml”, „X% = X × 10 mg/ml”, albo wzór z nazwami wielkości, np. „Zawartość opakowania = stężenie × objętość opakowania”. Druga strona musi być liczbą, wielkością, zmienną lub kolejnym działaniem. Jeżeli po lewej jest słowne wprowadzenie, test bierze końcową część liczbową.
- **zapis_skal**: składowe GCS, np. „E2 V2 M4 = 8”, albo wartość punktowa, przed którą w promieniu 160 znaków występuje nazwa skali, np. „NRS (0 = brak bólu)”. Rozpoznawane są GCS, NRS, VAS, AVPU, RASS, APGAR, NIHSS i inne skale.
- **przeliczenie_dawek_i_stężeń**: dotychczasowe przeliczenia, w których po obu stronach stoi liczba z jednostką, np. „1 ml = 1 mmol”. Dodano zapisy stężeń i rozcieńczeń, np. „1:1000 = 1 g w 1000 ml” i „2 mg w 48 ml … = 40 mg/l”.
- Pozostałe użycia „=” są błędem, np. „X = błąd krytyczny”, „Brak tętna = błąd krytyczny”, „Pominięcie dawki 1 mg = błąd krytyczny”.

Reguły strzałek → pozostały takie jak w -90.
Nowy wyjątek dla **↔** obejmuje wyłącznie tytuły kroków (nodes.<krok>.stepTitle) oraz nazwy źródeł (source, sources, sourceName, sourceTitle, citation i title/name/label w sources), gdy wyświetlony tekst odpowiada tym polom. W wyjaśnieniach i etykietach opcji ↔ nie jest dozwolone.

| Nazwany wyjątek | Wystąpienia |
|---|---|
| przeliczenie_dawek_i_stężeń | 114 |
| trend_parametrów | 1 |
| schemat_algorytmu_wiedza | 0 |
| k12_krok_m3_transport | 5 |
| działania_matematyczne | 26 |
| zapis_skal | 3 |
| wzajemna_komunikacja_tytuł_kroku | 3 |
| wzajemna_komunikacja_źródło | 3 |

Lista dla House’a: **17 wystąpień** (w -90 było 55). Wszystkie 17 to strzałki w treści Nauki i Wiedzy; nie ma wśród nich żadnego „=”, żadnej karty scenariusza ani napisu interfejsu.
- 15 w content/nauka-urazy-v2.json: lekcje als/l8, als/l10, urazy/l10 i torba/l2.
- 2 w bibliografii wiedzy: content/badania-wiedza-v1.1.json, sources.8.citation oraz content/ekg-wiedza-v1.1.json, sources.6.citation („Wiedza → Objawy kliniczne”).

Plików content/*.json nie zmieniano. Reguły strzałek pozostały bez zmian, więc te wystąpienia nadal są błędami.
Plik: /workspace/zrm-trener/testy/build-testowy-91/lista-house-symbole-0.8.5-91.md

Osobno test zapisał 232 strzałki nawigacyjne oraz 8 innych symboli: strzałki kierunkowe w ilustracjach, dwa symbole ↗ w podsumowaniu algorytmu i jeden napis interfejsu „P ↔ L”. Te symbole nie wchodzą do listy dla House’a, tak jak wcześniej. /workspace/zrm-trener/testy/build-testowy-91/symbole-91.json

### Porównanie z listą House’a
Lista: /workspace/dh61/pozostawione-symbole.md.
- **92 „=” w polach, które House uznał za widoczne dla ucznia:** test znalazł 84 z nich i wszystkie 84 zaliczył do dozwolonych przeliczeń lub działań matematycznych. Pozostałych 8 nie pojawiło się na sprawdzonych ekranach:
  - K01 krok-6, items.9.concentration i items.17.concentration — błędne pozycje;
  - K03 krok-3, items.6.dose — opcja błędna;
  - K06 krok-6, items.7.concentration — opcja błędna;
  - K06 debrief, keyTakeaways.2 — „dla 20 kg = 80 J”;
  - K09 krok-3, items.5.doseStepMissingReason — wewnętrzne uzasadnienie „Uznanie za opcję poprawną = PROPOZYCJA”. House umieścił je na liście pól widocznych, ale kod aplikacji używa tego pola tylko do walidacji. Gdyby ten tekst był wyświetlany, test uznałby go za błąd, ponieważ „=” zastępuje tu słowo;
  - K10 krok-2, items.28.concentration — dwa znaki w opcji błędnej.
- **6 „↔” w K12:** pełna zgodność. Test dopuścił 3 w tytułach kroków i 3 w źródłach.
- **398 „=” w polach wewnętrznych:** test nie znalazł żadnego z tych wystąpień na ekranach ucznia.
- Nie znaleziono w kartach żadnego „=” ani „↔” wyświetlanego uczniowi, którego nie byłoby na liście House’a.
- Lista House’a nie obejmuje strzałek → i ->, więc 17 pozostałych strzałek z Nauki i Wiedzy występuje tylko w wyniku testu.

## 2. Zmiany w interfejsie
js/screens/objawy.js zmienia napisy na ilustracjach objawów podczas ich wyświetlania. Pliki SVG od Projektanta i content/*.json pozostały bez zmian. Znaczniki kroków poszerzono o 30 px, żeby dłuższy napis się mieścił.

| Ilustracja | Było | Jest |
|---|---|---|
| objaw-babinskiego-v1.svg | KROK 1 → 2 · ODRUCH PODESZWOWY | KROK 1, POTEM 2 · ODRUCH PODESZWOWY |
| objaw-blumberga-v1.svg | KROK 1 → 2 · BÓL Z ODBICIA | KROK 1, POTEM 2 · BÓL Z ODBICIA |
| objaw-brudzinskiego-karkowy-v1.svg | KROK 1 → 2 · ODRUCH ZGIĘCIA | KROK 1, POTEM 2 · ODRUCH ZGIĘCIA |
| objaw-chelmonskiego-v1.svg | KROK 1 → 2 · PRAWY ŁUK ŻEBROWY | KROK 1, POTEM 2 · PRAWY ŁUK ŻEBROWY |
| objaw-chvostka-v1.svg | KROK 1 → 2 · NERW TWARZOWY | KROK 1, POTEM 2 · NERW TWARZOWY |
| objaw-goldflama-v1.svg | KROK 1 → 2 · WSTRZĄSANIE | KROK 1, POTEM 2 · WSTRZĄSANIE |
| objaw-jaworskiego-v1.svg | KROK 1 → 2 · UNIESIENIE NOGI | KROK 1, POTEM 2 · UNIESIENIE NOGI |
| objaw-kerniga-v1.svg | KROK 1 → 2 · WYPROST PODUDZIA | KROK 1, POTEM 2 · WYPROST PODUDZIA |
| objaw-laseguea-v1.svg | KROK 1 → 2 · UNOSZENIE 30–60° | KROK 1, POTEM 2 · UNOSZENIE 30–60° |
| objaw-murphyego-v1.svg | KROK 1 → 2 · WDECH + BÓL | KROK 1, POTEM 2 · WDECH + BÓL |
| objaw-murphyego-v1.svg | 2. Głęboki wdech → | 2. Głęboki wdech, potem |
| objaw-nawrot-kapilarny-crt-v1.svg | KROK 1 → 2 · POMIAR CRT ≤ 2 s | KROK 1, POTEM 2 · POMIAR CRT ≤ 2 s |
| objaw-rovsinga-v1.svg | KROK 1 → 2 · BÓL PRZENIESIONY | KROK 1, POTEM 2 · BÓL PRZENIESIONY |
| objaw-sztywnosc-karku-v1.svg | KROK 1 → 2 · OPÓR KARKU | KROK 1, POTEM 2 · OPÓR KARKU |
| objaw-trousseau-v1.svg | KROK 1 → 2 · RĘKA POŁOŻNIKA | KROK 1, POTEM 2 · RĘKA POŁOŻNIKA |

Na ilustracji objawu Murphy’ego kolejny wiersz nadal brzmi „nagłe przerwanie z bólu”.

Dodatkowo poprawiono trzy napisy w js/screens/algorytmy.js, wcześniej przypisane przez test do treści:

| Miejsce | Było | Jest |
|---|---|---|
| js/screens/algorytmy.js, odnośnik | Otwórz Wiedza → Leki › | Otwórz dział Leki w Wiedzy |
| js/screens/algorytmy.js, dwa takie same nagłówki | Powiązane leki (Wiedza → Leki · bez dawek) | Powiązane leki (dział Leki w Wiedzy · bez dawek) |

## 3. Wzorcowe przekazanie
W omówieniu kroku typu handover pojawia się sekcja „Wzorcowe przekazanie” (js/screens/scenario.js). Wariant jest brany z zapisanego kroku, a gdy go tam nie ma — z wyniku. Aplikacja nie pokazuje przekazania innego wariantu. Brak danych ukrywa sekcję.
Wyświetlane są wyłącznie dozwolone teksty: pojedynczy tekst, tablica wierszy albo części ATMIST/SBAR. Tekst podzielony na wiersze zachowuje osobne wiersze. Pola wewnętrzne, takie jak reviewNote i sampleReportNote, nie są wyświetlane.

Przegląd 12 aktualnych kart:

| Karta | Krok | Pole (warianty) | Wyświetlane |
|---|---|---|---|
| K01 | krok-11 | sampleReport (wspólne) | tak |
| K02 | krok-9 | sampleReportByVariant (A, B) | tak |
| K03 | krok-9 | sampleReportByVariant (A, B) | tak |
| K04 | krok-10 | sampleReportByVariant (A, B) | tak |
| K05 | krok-9 | sampleReportByVariant (A, B) | tak |
| K06 | krok-13 | sampleReport (wspólne) | tak |
| K07 | krok-9 | sampleReportByVariant (A, B) | tak |
| K08 | krok-9 | sampleReportByVariant (A, B) | tak |
| K09 | krok-7 | sampleReportByVariant (A, B); sampleReportNote — notatka wewnętrzna, ukryta | tak |
| K10 | krok-6 | sampleReportByVariant (A, B); sampleReportNote — notatka wewnętrzna, ukryta | tak |
| K11 | krok-6 | sampleReportByVariant (A) | tak |
| K12 | krok-6 | sampleReportByVariant (A, B) | tak |

K11 ma tylko wariant A, więc w wariancie B sekcja jest ukryta. Wszystkie dostarczone przekazania są pojedynczymi akapitami; aplikacja nie dzieli ich samodzielnie na ATMIST. Innych ukrytych pól ze wzorcowym przekazaniem lub meldunkiem nie znaleziono.

Test tools/test-przekazanie-91.mjs: **112 PASS, 0 FAIL**. Sprawdza wszystkie karty w wariantach A i B, w tym widoczność i niepustą treść dla K12 krok-6 w obu wariantach, ukrywanie sekcji przy braku danych, osobne wiersze i brak pól wewnętrznych.

## 4. Nowe karty od House’a
Wszystkie 22 pliki pobrano z /workspace/zrm-trener/tresci-medyczne/karty/ i skopiowano 1:1. Wszystkie sumy MD5 są zgodne z sumami z polecenia, /workspace/dh61/md5-tabela.md oraz /workspace/zrm-trener/windows-do-skopiowania.md. Nie pominięto żadnego pliku. K08 pozostała w v2.11, bez zmian.
JSON są w scenarios/, a MD w /workspace/zrm-trener/testy/build-testowy-91/karty-md/, jak w poprzednich buildach.

| Karta | -90 | -91 | MD5 JSON | MD5 MD |
|---|---|---|---|---|
| K01 | 01-nzk-vf-v2.10.json | 01-nzk-vf-v2.11.json | 92f083450989a0ea60f4a9ec7138b8d0 | 53729520b096cf61f232d9485e9fc712 |
| K02 | 02-anafilaksja-v2.11.json | 02-anafilaksja-v2.12.json | 11c86cf966d5fe6185ecca30b770fd91 | 1b1af471834b7af9f3f60e1bf6e77e3f |
| K03 | 03-hipoglikemia-v2.10.json | 03-hipoglikemia-v2.11.json | bdfe3496cf1999b7d908f7205a9f7cde | eca13fd0efc1a0e179b6bca359f56db0 |
| K04 | 04-stemi-dolny-v2.10.json | 04-stemi-dolny-v2.11.json | cda0550fb09ba5428e00519933fd05d3 | 8bfbfd8aaa85226a2bdf336101fbe280 |
| K05 | 05-stan-padaczkowy-v2.11.json | 05-stan-padaczkowy-v2.12.json | 4e931f093d2e4fc9623109388e7ad8e7 | cb05c2ce0536f7cd44e270276ae02f6e |
| K06 | 06-pediatria-nzk-vf-v2.10.json | 06-pediatria-nzk-vf-v2.11.json | 9b6b2c7fc145fbd5d277a5234c37ddbe | 4941556b908c2326c7851e56c955c2c2 |
| K07 | 07-wstrzas-krwotoczny-v2.11.json | 07-wstrzas-krwotoczny-v2.12.json | de69706f3efa236e7e33e69d9cc3e16d | 2099af494b37e17fc335ca68e913325c |
| K08 | 08-przedawkowanie-opioidow-v2.11.json | bez zmian | — | — |
| K09 | 09-zaostrzenie-pochp-v5.20.json | 09-zaostrzenie-pochp-v5.21.json | 6ba8789215fb442af565d9098991c2eb | 145c73b2d9777e2a5f654420a8a1db1a |
| K10 | 10-kolka-nerkowa-v2.15.json | 10-kolka-nerkowa-v2.16.json | ca4e81f1e300e1a75f607b5cfc74a0f3 | b5bf1e4cb8aa7caa57d66020b81f66e8 |
| K11 | 11-pacjent-psychiatryczny-przymus-v1.8.json | 11-pacjent-psychiatryczny-przymus-v1.9.json | 6b87b6aa352648cfae7d814c0bfd8ce2 | a6888f4de5b0bdaadaca4ef8e40d9a85 |
| K12 | 12-triage-zdarzenie-masowe-v1.13.json | 12-triage-zdarzenie-masowe-v1.14.json | 62f96e51bff7c8d06eb74ea93fdb36c2 | 9ab1f554ef228d00c265b740f0c5e992 |

- scenarios/index.json: zmieniono pole file dla 11 kart. Tytuł K12 już wcześniej zawierał „KAM/KDR”: „Zdarzenie masowe – segregacja medyczna (START/JumpSTART), bezpieczeństwo i koordynacja KAM/KDR”.
- Manifest tools/md5-0.8.5-91.json zawiera nowe karty, w tym dodaną K11, której nie było w poprzednim manifeście. Testy korzystają z nowego manifestu. Zewnętrzny test wiarygodności kart zatwierdza teraz 139 plików.
- sw.js: nowe karty dodano do precache; starsze wersje pozostały, jak wcześniej.
- js/dose-options.js: zmieniono tylko 31 odwołań do plików .md. Wskazywane wiersze mają tę samą treść.

### Sprawdzenie informacji od House’a
- **Rozdzielenie 55 par wyjaśnień — potwierdzone.** We wszystkich 55 parach z listy -90 zmieniono tekst: w 54 parach oba pola, w jednej parze jedno pole. tools/wykryj-powtorzenia-dlaczego.py, z tymi samymi progami co w -90, wykazał **0 powtórzeń** (wcześniej 55). Lista: /workspace/zrm-trener/testy/build-testowy-91/lista-house-powtorzenia-dlaczego-0.8.5-91.md.
- **cardFile w K12 — potwierdzone.** Było 12-triage-zdarzenie-masowe-v1.13.json, jest 12-triage-zdarzenie-masowe-v1.14.md, zgodny z dostarczonym plikiem. Test wiarygodności kart: 564 PASS, 0 FAIL.
- **Trzy „↔” w K12 — potwierdzone:**
  - nodes.krok-m2.options.0.explanation: „Wzorcowy meldunek zbiorczy KAM ↔ Dyspozytor Medyczny” — teraz: „Wzorcowy meldunek zbiorczy przekazywany przez KAM do Dyspozytora Medycznego”.
  - nodes.koniec.description: „zwięzła korespondencja radiowa KAM ↔ Dyspozytor Medyczny” — teraz: „zwięzła dwustronna korespondencja radiowa między KAM a Dyspozytorem Medycznym”.
  - debrief.keyPoints.4: „Meldunki KAM ↔ Dyspozytor Medyczny” — teraz: „Meldunki wymieniane między KAM a Dyspozytorem Medycznym”.
  - Pozostałe 6 „↔” jest w tytułach kroków i źródłach.

### Różnice względem -90
**Nie zmieniono dawek, stężeń leków, punktacji, ocen (grade, errorSeverity, correct), skutków decyzji ani kroków i przejść między nimi.** Wyjaśnienia przepisano redakcyjnie; część z nich inaczej rozmieszcza informacje o dawkach w tekście, ale same pola dawek są identyczne.

Pełna lista różnic: /workspace/zrm-trener/testy/build-testowy-91/diff-karty-91.json (246 różnic).
Poza historią zmian zmieniono:
- 95 pól explanation;
- metadane wersji: version, cardVersion i cardFile w 11 kartach;
- statusy recenzji:

| Karta | Pole | Było | Jest |
|---|---|---|---|
| K09 | reviewStatus | DO WERYFIKACJI MEDYCZNEJ | Treść do weryfikacji |
| K10 | reviewStatus | DO WERYFIKACJI MEDYCZNEJ | Treść do weryfikacji |
| K11 | reviewStatus | Treść w trakcie recenzji medycznej | Treść do weryfikacji |
| K09 | credibility.status | brak pola | Treść do weryfikacji |
| K10 | credibility.status | brak pola | Treść do weryfikacji |
| K11 | credibility.status | Treść w trakcie recenzji medycznej | Treść do weryfikacji |

Treści nadal są oznaczone jako oczekujące na weryfikację. Jedyne nowe pola poza historią zmian to credibility.status w K09 i K10. Dwa pozostałe zmienione pola tekstowe to K12 nodes.koniec.description i debrief.keyPoints.4 (wymiana „↔” na słowa). Zaktualizowano też historię zmian changeLog.

## Testy
Pełna regresja po dodaniu nowych kart: 116 zestawów.
Wynik końcowy: **69200 PASS, 1 FAIL**.
W pierwszym przebiegu było 69181 PASS i 9 FAIL. Poprawiono i powtórzono cztery zestawy:
- symbole-91: brakujący przecinek w liście przykładów testu przerwał część samokontroli. Po naprawie działają wszystkie sprawdzenia wyjątków. Usunięto też pozostały napis interfejsu ze strzałką w dwóch miejscach js/screens/algorytmy.js.
- ampularium-93: test nie uwzględniał K02 v2.12 przy sprawdzaniu dawnych pozycji lp-01 i lp-30 połączonych z lp-14. Dodano v2.12; same połączenia pozostały takie same.
- disclaimer: zewnętrzny test oczekiwał w K09 starego napisu „DO WERYFIKACJI MEDYCZNEJ”. Zmieniono oczekiwanie na nowy status „Treść do weryfikacji” wraz z informacją, że treść czeka na recenzję merytoryczną.
- sw-update: przy aktualizacji z -82 pojawiły się 2 FAIL. Powtórzenie bez zmian w tym teście przeszło: 185 PASS, 0 FAIL.

Logi pierwszego przebiegu tych zestawów: /workspace/zrm-trener/testy/build-testowy-91/logi-pierwszy-przebieg/.
Wynik końcowy łączy pełny przebieg z ponowieniem tych czterech zestawów.

| Zestaw | PASS | FAIL |
|---|---|---|
| osl-scenariusze-* | 1040 | 0 |
| osl-tapy-360 | 166 | 0 |
| osl-overrides | 195 | 0 |
| osl-nauka-qa2 | 366 | 0 |
| osl-nauka-regresja | 416 | 0 |
| osl-audio | 48 | 0 |
| osl-etykiety-* | 872 | 0 |
| krit-* | 1024 | 0 |
| leki-chipy | 330 | 0 |
| karta-wiarygodnosci | 564 | 0 |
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
| blokada-dawki | 285 | 0 |
| porownanie-dawki | 1495 | 0 |
| leki-rozwazane | 3571 | 0 |
| lista-lekow | 6148 | 0 |
| k02-nebulizacja | 75 | 0 |
| slowa-ucznia | 25 | 0 |
| nowe-tresci | 255 | 0 |
| formuly-85 | 24454 | 0 |
| wyjasnienia-86 | 20805 | 0 |
| wielokrotny-87 | 164 | 0 |
| lek-wycofany-87 | 449 | 0 |
| symbole-91 | 62 | 1 |
| przekazanie-91 | 112 | 0 |
| puste-zrodla-88 | 642 | 0 |
| zrodla-87 | 3753 | 0 |

## FAIL wynikające z treści kart
- Brak FAIL w kartach scenariuszy.

## Pozostałe FAIL
Osobno, treść Nauki i Wiedzy:
- symbole-91 — **1 FAIL**, 17 strzałek w content/nauka-urazy-v2.json (15), content/badania-wiedza-v1.1.json (1) i content/ekg-wiedza-v1.1.json (1). Te pliki pozostawiono bez zmian; wykaz jest na liście dla House’a.

Interfejs: 0 FAIL. Pozostałe zestawy: 0 FAIL. Szczegóły: /workspace/zrm-trener/testy/build-testowy-91/wyniki-91.json.

## Zrzuty
360 px, jasny motyw, pełna aplikacja:
- /workspace/zrm-trener/screenshots-pwa/build-testowy-91/K12-krok6-wariant-B-wzorcowe-przekazanie-360-light-0.8.5-91.png — K12, krok-6, wariant B, sekcja „Wzorcowe przekazanie”.
- /workspace/zrm-trener/screenshots-pwa/build-testowy-91/wiedza-sym-murphy-poprawione-symbole-360-light-0.8.5-91.png — Wiedza, objaw Murphy’ego, napisy bez strzałek.

Zrzuty wykonano przed dodaniem nowych kart. Treść przekazania K12 i ta ilustracja nie zmieniły się w nowej wersji karty. Nie nadpisywano wcześniejszych zrzutów.
