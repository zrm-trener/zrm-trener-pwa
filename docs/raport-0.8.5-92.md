# Build testowy 0.8.5-92 — 2026-12-31 15:45 (czas polski, Europe/Warsaw)

Gałąź feature/build-testowy-92, utworzona z feature/build-testowy-91 (bc7c36b).
Worktree: /workspace/zrm-trener/pwa-build-testowy-92.
Bez scalania do main i bez wgrywania na live.

Commity etapów:
- 189abf9 Build 0.8.5-92: numer builda
- 8be2e9e Build 0.8.5-92: K10 v2.17, K12 v1.15 i Nauka urazy v3 skopiowane 1:1
- 3c5efb4 Build 0.8.5-92: wyjątek dla ścieżek nawigacji w teście strzałek i MD5 Nauki
- 666f0ec Build 0.8.5-92: test przekazania K10 i K12 po błędnej ścieżce
- Osobny kolejny commit zawiera ten raport i listę symboli dla House’a.

APP_BUILD = 92, minEngineBuild = 92, CACHE_VERSION = zrm-trener-0.8.5-92, odnośniki w index.html z ?v=0.8.5-92.

## 1. Pliki i MD5

Skopiowano 5 plików 1:1 z /workspace/zrm-trener/tresci-medyczne/. Wszystkie sumy są zgodne z poleceniem, /workspace/dh62/raport.md i /workspace/dh62/md5-tabela.md. Żadnego pliku nie pominięto. Katalogu /workspace/dh62/ nie zmieniano. Pliku nauka-zmiany-v3.md nie było na liście do skopiowania.

| Plik | MD5 kopii | Wynik | Lokalizacja |
|---|---|---|---|
| 10-kolka-nerkowa-v2.17.json | 0de782b2734163eed92b948a9d73e8d5 | zgodny | scenarios/10-kolka-nerkowa-v2.17.json |
| 10-kolka-nerkowa-v2.17.md | 40f7b67b7d2990a81f5a0b082a2020d2 | zgodny | /workspace/zrm-trener/testy/build-testowy-92/karty-md/10-kolka-nerkowa-v2.17.md |
| 12-triage-zdarzenie-masowe-v1.15.json | 94998cdf8f82ea8f17e1c7219a72de4b | zgodny | scenarios/12-triage-zdarzenie-masowe-v1.15.json |
| 12-triage-zdarzenie-masowe-v1.15.md | 253511435d51fed8a10c56a4b8d3ce8b | zgodny | /workspace/zrm-trener/testy/build-testowy-92/karty-md/12-triage-zdarzenie-masowe-v1.15.md |
| nauka-urazy-v3.json | 757fbaa26474d727edf675f7868b6efc | zgodny | content/nauka-urazy-v3.json |

- scenarios/index.json: K10 przełączono na 10-kolka-nerkowa-v2.17.json, K12 na 12-triage-zdarzenie-masowe-v1.15.json.
- sw.js: nowe K10 i K12 dodano do precache; poprzednie wersje kart pozostały tam jak wcześniej. W precache content/nauka-urazy-v2.json zastąpiono przez content/nauka-urazy-v3.json.
- js/screens/tabs.js: trzy odczyty Nauki przełączono na v3.
- Manifest tools/md5-0.8.5-92.json zawiera nowe K10 i K12 oraz Naukę v3 w sekcji content. Zaktualizowano zewnętrzny test wiarygodności kart: 141 zatwierdzonych kart i osobna kontrola Nauki v3.
- js/dose-options.js: zmieniono tylko 7 odwołań do plików .md (4 dla K10, 3 dla K12). Numery wierszy i ich treść są takie same.
- Wszystkie testy w repozytorium i zewnętrzne testy, które wczytywały Naukę v2, wczytują teraz v3.

**Stary plik Nauki:** content/nauka-urazy-v2.json pozostawiono w repozytorium bez zmian, podobnie jak starsze wersje kart. Aplikacja go nie wczytuje i nie zapisuje w precache. Pozostałe odwołania do v2 są tylko historyczne: archiwalny manifest tools/md5-0.8.5-84.json, pole old w manifeście -92 oraz raporty i listy z poprzednich buildów. Archiwalnego manifestu nie zmieniano, ponieważ zapisuje sumę i nazwę pliku z tamtego builda.

## 2. Wyjątek dla ścieżek nawigacji

Test tools/test-symbole-91.mjs ma nowy nazwany wyjątek **ścieżka_nawigacji_wiedza**. Dotyczy tylko znaku „→” w ścieżce zaczynającej się od „Wiedza”, po którym następuje nazwa działu, np. „Wiedza → Objawy kliniczne”. Obowiązuje wyłącznie w plikach badania-wiedza i ekg-wiedza oraz wyłącznie w polach sources.*.citation, module i schemaNotes.similarSymptoms.
Na ekranach ucznia test dopuścił 2 takie wystąpienia, w bibliografii obu plików. Pola module i schemaNotes.similarSymptoms nie pojawiły się na sprawdzonych ekranach; dodatkowe przykłady w teście sprawdzają, że wyjątek obejmuje także te pola i nie obejmuje innych plików ani pól.
Lista dla House’a: **0 pozycji** (w -91 było 17). /workspace/zrm-trener/testy/build-testowy-92/lista-house-symbole-0.8.5-92.md

## 3. Porównanie zmian względem -91

Pełna lista różnic JSON: /workspace/zrm-trener/testy/build-testowy-92/diff-92.json.

### Nauka urazy v2 → v3

Z poprzedniej listy dla House’a zniknęło wszystkich **15** strzałek. Zmieniono 10 pól tekstowych: 4 pola z tej listy oraz 6 pól quizów, które zawierały dodatkowe 12 strzałek „->”. W całym pliku v2 było 27 strzałek (18 „->” i 9 „→”), w v3 jest 0.
Poza redakcją tych 10 tekstów **nie ma żadnych zmian**: struktura, identyfikatory, kolejność, typy danych, liczby, dawki i poprawne odpowiedzi w quizach są takie same. Zmienione pola:

- paths.0.lessons.7.sections.1.paragraphs.1
- paths.0.lessons.7.quizzes.4.options.0.text
- paths.0.lessons.7.quizzes.4.explanation
- paths.0.lessons.9.sections.3.paragraphs.0
- paths.0.lessons.11.quizzes.0.options.1.text
- paths.0.lessons.11.quizzes.0.explanation
- paths.0.lessons.11.quiz.options.1.text
- paths.0.lessons.11.quiz.explanation
- paths.2.lessons.9.sections.1.paragraphs.1
- paths.3.lessons.1.sections.1.bullets.1

### K10 i K12

**Względem -91 nie zmieniono dawek, punktacji, ocen, kroków ani przejść.** Pozostałe karty są bez zmian.
Liczba różnic: K10 — 12, K12 — 12. W obu kartach zmieniono tylko:
- version, cardVersion i cardFile na nowe wersje; oba cardFile wskazują pliki .md;
- nodes.krok-6.sampleReportByVariant.B;
- historię zmian changeLog.

### Wzorcowe przekazanie wariantu B po błędnej ścieżce

| Karta | Krok | Dopisek o błędzie | Poprawne postępowanie |
|---|---|---|---|
| K10 v2.17 | krok-6 | „Mimo uczulenia na metamizol podano metamizol (błąd krytyczny: lek przeciwwskazany przy nadwrażliwości na metamizol)” | „Prawidłowo: u pacjenta uczulonego na metamizol nie podaje się metamizolu, a ból leczy się lekami z wariantu bez metamizolu.” |
| K12 v1.15 | krok-6 | „(niezgodnie z zasadą hipotensji permisywnej; błąd krytyczny)” | „Prawidłowo: ogrzany roztwór Ringera lub inny zbilansowany krystaloid 250–500 ml i.v. w miareczkowanych bolusach z oceną odpowiedzi i celem SBP ok. 80–90 mmHg (hipotensja permisywna).” |

W K10 usunięto też odesłanie „Jak w wariancie A do momentu leków” i wpisano pełny opis stanu wyjściowego. Warianty A się nie zmieniły.
Omówienie pokazuje oba teksty w całości w sekcji „Wzorcowe przekazanie”. tools/test-przekazanie-91.mjs rozszerzono o sprawdzenie dopisków w K10 i K12: **116 PASS, 0 FAIL**.

Uwagi, bez zmian w dostarczonych plikach:
- K12 nie ma ustawionego losowania wariantów ani przejścia do B po błędzie. Zwykła gra używa wariantu A; przekazanie B pojawia się po wymuszeniu wariantu B (np. w trybie testowym adresem). Było tak również w -91. W K10 błędne podanie metamizolu (krok-2, lp-30) ustawia wariant B.
- W głównej treści 12-triage-zdarzenie-masowe-v1.15.md, wiersz 961, pozostał stary tekst przekazania B. Nowy tekst jest w tym pliku MD tylko w dzienniku zmian. Aplikacja korzysta z JSON, więc pokazuje nowy tekst. W K10 główna treść MD została zaktualizowana.
- House pozostawił Pawłowi do decyzji, czy zdanie „Prawidłowo…” powinno znajdować się w samym tekście ATMIST oraz czy jeden przykład w K12 wystarcza dla różnych błędów.

## 4. Testy

Pełna regresja: 116 zestawów.
Wynik końcowy: **69227 PASS, 0 FAIL**.
W pierwszym przebiegu było 69226 PASS i 1 FAIL. Jedyny błąd wystąpił w osl-audio: test zarejestrował właściwy plik dźwiękowy, ale w chwili sprawdzenia odtwarzanie już nie trwało. Powtórzenie tego zestawu bez zmian dało 48 PASS, 0 FAIL. Log pierwszego przebiegu: /workspace/zrm-trener/testy/build-testowy-92/logi-pierwszy-przebieg/osl-audio.log.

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
| karta-wiarygodnosci | 565 | 0 |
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
| osl-e2e-leki-wewnetrzne | 81 | 0 |
| torba-puste-pola | 108 | 0 |
| timeout-kara | 236 | 0 |
| disclaimer | 70 | 0 |
| blokada-dawki | 285 | 0 |
| porownanie-dawki | 1495 | 0 |
| leki-rozwazane | 3571 | 0 |
| lista-lekow | 6148 | 0 |
| k02-nebulizacja | 75 | 0 |
| slowa-ucznia | 25 | 0 |
| nowe-tresci | 258 | 0 |
| formuly-85 | 24454 | 0 |
| wyjasnienia-86 | 20805 | 0 |
| wielokrotny-87 | 164 | 0 |
| lek-wycofany-87 | 449 | 0 |
| symbole-91 | 79 | 0 |
| przekazanie-91 | 116 | 0 |
| puste-zrodla-88 | 642 | 0 |
| zrodla-87 | 3753 | 0 |

## FAIL wynikające z treści
Brak.

## Pozostałe FAIL
Brak.

## Zrzuty
360 px, jasny motyw, pełna aplikacja:
- /workspace/zrm-trener/screenshots-pwa/build-testowy-92/K12-krok6-wariant-B-wzorcowe-przekazanie-po-bledzie-360-light-0.8.5-92.png
- /workspace/zrm-trener/screenshots-pwa/build-testowy-92/nauka-urazy-v3-lekcja-urazy-l10-360-light-0.8.5-92.png — lekcja urazy/l10; aplikacja pobrała content/nauka-urazy-v3.json.

Niczego nie nadpisano.

