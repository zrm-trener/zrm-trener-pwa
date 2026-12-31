# Build testowy 0.8.5-90 — 2026-12-31 14:46 (czas polski, Europe/Warsaw)

Gałąź feature/build-testowy-90, utworzona z feature/build-testowy-89 (d40500e).
Worktree: /workspace/zrm-trener/pwa-build-testowy-90.
Bez scalania do main i bez wgrywania na live.

Commity etapów:
- b534b25 — numer builda i K12 v1.13 skopiowane 1:1.
- 1c02b5f — nazwane wyjątki testu symboli i komunikat drabiny pogorszenia.
- f119e2f — skrypt wykrywania powtórzeń w wyjaśnieniach.
- Osobny kolejny commit zawiera ten raport i obie listy dla House’a.

## Numer builda
APP_BUILD = 90, minEngineBuild = 90, CACHE_VERSION = zrm-trener-0.8.5-90, odnośniki w index.html z ?v=0.8.5-90.

## K12 v1.13
Oba pliki znaleziono lokalnie w /workspace/zrm-trener/tresci-medyczne/karty/. Nie korzystano z Google Drive.
Skopiowano je bez zmian.

| Plik | MD5 | Lokalizacja kopii |
|---|---|---|
| 12-triage-zdarzenie-masowe-v1.13.json | e4871626fe461bb5cbf6d405621a2682 | scenarios/12-triage-zdarzenie-masowe-v1.13.json |
| 12-triage-zdarzenie-masowe-v1.13.md | c3e14c622c2d72e8c20b081ebf33efa3 | /workspace/zrm-trener/testy/build-testowy-90/karty-md/12-triage-zdarzenie-masowe-v1.13.md |

- Manifest testów: tools/md5-0.8.5-90.json, zmieniono tylko K12 względem manifestu -89.
- sw.js nie przechowuje sum MD5. Do jego precache dodano K12 v1.13; starsze wersje pozostały, jak w poprzednich buildach. Test sw-mieszanie porównuje MD5 kart pobranych offline.
- scenarios/index.json, wpis triage-masowe-01: w tytule „KAR/KAM” zmieniono na „KAM/KDR”. **Dodatkowo zmieniono pole file** z 12-triage-zdarzenie-masowe-v1.11.json na 12-triage-zdarzenie-masowe-v1.13.json. Bez tej zmiany aplikacja nadal otwierałaby v1.11. Pozostałe pola wpisu są niezmienione. Numer minEngineBuild podbito poza tym wpisem.
- W js/dose-options.js zaktualizowano trzy komentarze z odnośnikami do MD; wskazane wiersze mają tę samą treść.

## Różnice K12 v1.11 i v1.13
Porównanie JSON: 154 różnice, w tym 151 zmienionych pól, 3 dodane i 0 usuniętych.
Pełna lista: /workspace/zrm-trener/testy/build-testowy-90/diff-k12-90.json.

- **Kryteria Centrum Urazowego:** krok-5 i debrief.keyPoints.6 już nie twierdzą, że Czerwony #1 spełnia kryteria z § 5–6 rozporządzenia MZ (Dz.U. 2010 nr 118 poz. 803). Bezpośredni transport uzasadniono głęboką raną tętniczą uda i wstrząsem krwotocznym wymagającymi pilnego leczenia naczyniowego; punkt kluczowy powołuje art. 45 ustawy o PRM.
- **KAM/KDR:** „KAR/KAM” występowało 8 razy, teraz nie występuje. Tytuł ma „KAM/KDR”, a pozostałe miejsca przeważnie sam „KAM” (np. meldunki KAM ↔ Dyspozytor Medyczny). debrief.keyPoints.1 rozdziela role KDR i KAM i dodaje podstawy prawne.
- **CRT:** kryterium START zmieniono z CRT < 2 s na CRT ≤ 2 s w 9 polach: krok-t02, krok-t11, krok-t13 i krok-t18. Dodano źródło: START, Newport Beach Fire and Marine Dept. i Hoag Hospital; L. Romig, The START and JumpSTART MCI Triage Tools, 2006, slajd „START: Step 4”. Kolory segregacji nie zmieniły się.
- **Inne parametry życiowe:** w krok-3 tętno zmieniono ze 122 na 128, a RR z 84/52 na 82/50; to samo w 6 zestawach paramsAfter (łącznie 14 wartości).
- **ATMIST w wariancie B:** w krok-6 dodano nodes.krok-6.sampleReportByVariant.B. Opisuje pogorszenie po 3000 ml roztworu Ringera: RR 74/46, HR 136, SpO₂ 88%, oddech 30/min, EtCO₂ 26 mmHg, AVPU V. Wcześniej pole miało tylko wariant A, który pozostał bez zmian.
  - **Uwaga:** w katalogu js/ nie ma odwołania do pola sampleReportByVariant, więc według kodu aplikacja nie wyświetla tych wzorcowych przekazań. Dotyczyło to już wariantu A w v1.11.
- **Oceny:** 36 pól grade i 8 pól errorSeverity (krok-3) zmieniono z „niekrytyczny” na „błąd niekrytyczny”. Funkcja sev() w js/interactive.js oba zapisy traktuje tak samo, więc ocena w aplikacji jest taka sama. Poprawność opcji, punkty i skutki krytyczne bez zmian.
- **Punktacja:** brak zmian wartości punktowych. Zmieniono brzmienie dwóch opisów scoring.rule: krok-1 (redakcyjnie) i krok-3r („stabilizację parametrów” na „wyraźną poprawę i odpowiedź na leczenie” przy utrzymującym się ryzyku pogorszenia).
- **Model parametrów:** korzystny zakres ciśnienia skurczowego (paramSchema.3.favorable.toward) zmieniono z 80–95 na 80–90 mmHg. Silnik używa tego zakresu przy łączeniu parametrów po lekach.
- **Struktura:** liczba i identyfikatory kroków, opcji oraz przejścia bez zmian. Dodane pola to sampleReportByVariant.B, changeLog.source i changeLog.history. Niczego nie usunięto.
- **Uwaga dla House’a:** cardFile wskazuje teraz na 12-triage-zdarzenie-masowe-v1.13.json; w v1.11 wskazywał na plik .md. Plik pozostawiono dokładnie taki, jak dostarczono.
- Pozostałe: numery wykazu leków dzListLp dla kwasu traneksamowego 47 na 46a, morfiny 33 na 34 i metoprololu 31 na 32; poprawiona liczba osób w krok-w (22 osoby, z czego 20 wymaga segregacji); doprecyzowanie transportu na materacu próżniowym lub noszach podbierakowych w krok-t18; zmieniony opis wariantu B; doprecyzowanie w krok-3 „Wybierz jeden płyn i jeden opioid”; dodane wyjaśnienia, że skutek NZK ogranicza się do oznaczenia poszkodowanego; zmiany źródeł.

## Symbole: „=” i „→”
Test: tools/test-symbole-90.mjs. Nazwane wyjątki:
- przeliczenie_dawek_i_stężeń — „=”, gdy po obu stronach bezpośrednio stoi liczba z jednostką: 121 wystąpień.
- trend_parametrów — strzałki trendów parametrów: 0 na sprawdzonych ekranach.
- schemat_algorytmu_wiedza — tylko elementy schematów algorytmów na stronach algorytmów w Wiedzy: 0 na sprawdzonych ekranach.
- k12_krok_m3_transport — tylko etykieta kierunków transportu w K12 krok-m3: 5 strzałek.

Komunikat generowany przez aplikację w omówieniu brzmi teraz „Stan pacjentki pogorszył się: z etapu 0 na 1 drabiny pogorszenia.” (js/screens/scenario.js). Innych podobnych komunikatów drabiny nie było.

Lista dla House’a: **55 wystąpień** — K03: 1, Nauka i Wiedza: 39, interfejs: 15.
Plik: /workspace/zrm-trener/testy/build-testowy-90/lista-house-symbole-0.8.5-90.md

| Nr | Karta albo plik | Krok | Pole | Fragment tekstu |
|---:|---|---|---|---|
| 1 | K03 | krok-3b | nodes.krok-3b.options.0.explanation | 200 mg/ml to 0,2 g/ml, więc 16 g to 16 / 0,2 = 80 ml, czyli 8 ampułek po 10 ml (2 g każda). |
| 11 | content/nauka-urazy-v2.json | /lekcja/urazy/l10 | paths.2.lessons.9.sections.1.paragraphs.1 | …ch sprawdź oddech. Jeśli brak oddechu — udrożnij drogi oddechowe. Jeśli nadal nie oddycha → kolor CZARNY (brak oddechu mimo udrożnienia, priorytet IV). Jeśli po udrożnieniu zaczął o… |
| 8 | content/nauka-urazy-v2.json | /lekcja/urazy/l4 | paths.2.lessons.3.sections.1.paragraphs.0 | …owtarzalne badanie w skali Glasgow (GCS — zawsze zapisuj składowe E + V + M, np. E2 V2 M4 = 8, a nie samą sumę!), ocena szerokości, symetrii i reakcji źrenic na światło oraz sprawdz… |
| 9 | content/nauka-urazy-v2.json | /lekcja/urazy/l9 | paths.2.lessons.8.sections.0.paragraphs.0 | …enić — u przytomnego dorosłego najprostsza w ZRM jest 11-punktowa skala numeryczna NRS (0 = brak bólu, 10 = najsilniejszy wyobrażalny ból) lub wizualno-analogowa VAS — i powtórzyć p… |
| 24 | content/jednostki-i-stezenia-v1.1.json | /wiedza/jednostki-i-stezenia | bloki.1.akapity.1 | …. Ponieważ 1 g = 1000 mg, to 1000 mg w 100 ml, czyli 10 mg w 1 ml. Stąd ogólna zasada: X% = X × 10 mg/ml. |

Osobno, poza tą listą, test zapisał 232 strzałki nawigacyjne oraz 16 innych strzałek, w tym 8 pól K12 ze znakiem „↔” (KAM ↔ Dyspozytor Medyczny / DM): /workspace/zrm-trener/testy/build-testowy-90/symbole-90.json.

## Powtórzenia w „Dlaczego”
Skrypt: tools/wykryj-powtorzenia-dlaczego.py. Sprawdza wszystkie 12 aktualnych kart i porównuje wyjaśnienia dawek, pozycji i kroków na podstawie zdań, wspólnych słów oraz n-gramów.
Lista: **55 pozycji**. /workspace/zrm-trener/testy/build-testowy-90/lista-house-powtorzenia-dlaczego-0.8.5-90.md
Do tego zadania nie zmieniano silnika ani kart.

| Nr | Karta | Krok | Opcja | Fragment 1 | Fragment 2 | Podobieństwo |
|---:|---|---|---|---|---|---:|
| 35 | K05 | krok-3v | lp-33v/m1 — Midazolam | Przy braku dostępu dożylnego podczas drgawek podaje się midazolam 10 mg domięśniowo (dorośli i dzieci > 40 kg). (`items.0.doseStep.options.0.explanation`) | Przy braku dostępu dożylnego główną opcją jest midazolam 10 mg domięśniowo. (`items.0.explanation`) | 64% |

### Pozostałe przykłady powtórzeń
| Nr | Karta | Krok | Opcja | Fragment 1 | Fragment 2 | Podobieństwo |
|---:|---|---|---|---|---|---:|
| 1 | K01 | krok-6 | lp-adrenalina — Adrenalina, roztwór do wstrzykiwań 1 mg/ml | Po 3. wyładowaniu w rytmie do defibrylacji należy podać 1 mg adrenaliny dożylnie (lub doszpikowo), a następnie powtarzać co 3–5 minut podczas trwającej RKO. (`items.0.explanation`) | W opornym rytmie do defibrylacji po 3. wyładowaniu należy podać 1 mg adrenaliny i.v./i.o. (`explanation`) | 64% |
| 8 | K01 | krok-6 | lp-asa/d1 — Adrenalina, roztwór 1 mg/ml – 1 mg i.v. co 1–2 min podczas RKO | W zatrzymaniu krążenia u dorosłego podaje się 1 mg adrenaliny i.v./i.o., powtarzane co 3–5 min. (`items.8.doseStep.options.0.explanation`) | Adrenalinę 1 mg i.v. powtarza się co 3–5 min; (`items.8.explanation`) | 80% |
| 9 | K01 | krok-6 | lp-asa/d2 — Adrenalina, roztwór 1 mg/ml – 1 mg i.v. co 1–2 min podczas RKO | Typowy błąd: skracanie odstępów między dawkami. (`items.8.doseStep.options.1.explanation`) | Typowy błąd: skracanie odstępów między dawkami adrenaliny, gdy kolejne wyładowania nie przynoszą efektu. (`items.8.explanation`) | 98% |
| 34 | K05 | krok-3 | lp-12/d1 — Diazepam | Przy dostępie dożylnym u dorosłego w stanie padaczkowym podaje się diazepam 5–10 mg dożylnie powoli, z gotowością do wspomagania oddechu. (`items.0.doseStep.options.0.explanation`) | Przy dostępie dożylnym leczeniem stanu padaczkowego u dorosłego jest diazepam 5–10 mg dożylnie powoli. (`items.0.explanation`) | 72% |

## Testy
Pełna regresja: 115 zestawów.
Wynik końcowy: **69060 PASS, 4 FAIL**.
W pierwszym przebiegu było 69055 PASS i 9 FAIL. Pięć z tych FAIL wynikało z testu sw-mieszanie, który nadal oczekiwał numeru builda 89. Poprawiono oczekiwanie w zewnętrznym teście i powtórzono ten zestaw: 135 PASS, 0 FAIL. Pierwotny log: /workspace/zrm-trener/testy/build-testowy-90/logi/sw-mieszanie-pierwszy-przebieg.log.

| Zestaw | PASS | FAIL |
|---|---:|---:|
| osl-scenariusze-* | 1040 | 0 |
| osl-tapy-360 | 166 | 0 |
| osl-overrides | 195 | 0 |
| osl-nauka-qa2 | 366 | 0 |
| osl-nauka-regresja | 416 | 0 |
| osl-audio | 48 | 0 |
| osl-etykiety-* | 872 | 0 |
| krit-* | 1024 | 0 |
| leki-chipy | 330 | 0 |
| karta-wiarygodnosci | 561 | 1 |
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
| porownanie-dawki | 1494 | 0 |
| leki-rozwazane | 3571 | 0 |
| lista-lekow | 6148 | 0 |
| k02-nebulizacja | 75 | 0 |
| slowa-ucznia | 25 | 0 |
| nowe-tresci | 248 | 0 |
| formuly-85 | 24454 | 0 |
| wyjasnienia-86 | 20805 | 0 |
| wielokrotny-87 | 164 | 0 |
| lek-wycofany-87 | 449 | 0 |
| symbole-90 | 45 | 3 |
| puste-zrodla-88 | 642 | 0 |
| zrodla-87 | 3753 | 0 |

## FAIL wynikające z treści kart
- karta-wiarygodnosci — 1 FAIL: K12 v1.13 ma cardFile = 12-triage-zdarzenie-masowe-v1.13.json, a test oczekuje nazwy pliku 12-triage-zdarzenie-masowe-v1.13.md. Karty nie poprawiano, bo skopiowano ją 1:1.
- symbole-90 — 1 FAIL z karty K03: krok-3b, nodes.krok-3b.options.0.explanation, „16 / 0,2 = 80 ml”.

## Pozostałe FAIL
Osobno, też z testu symboli:
- Nauka i Wiedza — 1 FAIL, 39 wystąpień znaków.
- Interfejs — 1 FAIL, 15 wystąpień strzałek w ilustracjach objawów w Wiedzy.

Pozostałe zestawy nie mają FAIL. Szczegóły: /workspace/zrm-trener/testy/build-testowy-90/wyniki-90.json.

## Zrzuty
360 px, jasny motyw, pełna aplikacja:
- /workspace/zrm-trener/screenshots-pwa/build-testowy-90/K12-nowy-tytul-360-light-0.8.5-90.png — briefing K12 v1.13 z tytułem KAM/KDR.
- /workspace/zrm-trener/screenshots-pwa/build-testowy-90/drabina-pogorszenia-360-light-0.8.5-90.png — K02, krok-2, „Stan pacjentki pogorszył się: z etapu 0 na 2 drabiny pogorszenia.”
Nic nie zostało nadpisane. Raport i zrzuty -89 pozostały nietknięte.
