# Build testowy 0.8.5-88 — 2026-12-31 09:56 (czas polski, Europe/Warsaw)

- Gałąź: feature/build-testowy-88, wycięta z feature/build-testowy-87 (d5d246d).
- Worktree: /workspace/zrm-trener/pwa-build-testowy-88.
- Commity:
  - 7a44d0e — numer builda i karty House'a 1:1
  - 7131110 — ukrycie pustych znaczników i bloków źródeł
  - 8df6bee — test pustych źródeł i aktualne wersje kart w testach
  - następny commit dodaje ten raport do docs/raport-0.8.5-88.md.
- Gałąź wypchnięta. main bez zmian (84878b7, build -72). Nic nie scalono, nic nie wdrożono na live.

## Numer builda
APP_BUILD = 88, CACHE_VERSION = zrm-trener-0.8.5-88, 81 wystąpień ?v=0.8.5-88, minEngineBuild = 88.

## MD5 kart
Wszystkie 14 plików źródłowych (7 JSON + 7 MD) zgodne z listą. JSON-y skopiowano 1:1. Tak jak w poprzednich buildach pliki MD pozostają w /workspace/zrm-trener/tresci-medyczne/karty/; w js/dose-options.js zmieniono tylko 19 odwołań do plików .md. Niczego nie pominięto i nie edytowano treści medycznych.

| Karta | JSON | MD5 JSON | MD | MD5 MD | Wynik |
|---|---|---|---|---|---|
| 05 | 05-stan-padaczkowy-v2.10.json | 53829151b716b505aa9f6fbe92cb31aa | 05-stan-padaczkowy-v2.10.md | 592ca0c846258098f37fd2fdaf377fd5 | zgodne |
| 07 | 07-wstrzas-krwotoczny-v2.10.json | acc0392edbe154faeaefa4e9381b2ef1 | 07-wstrzas-krwotoczny-v2.10.md | 833827384b1b237993c1b34bca77d1ed | zgodne |
| 08 | 08-przedawkowanie-opioidow-v2.10.json | 6425c8ea88346a17b9e2105cdf70457a | 08-przedawkowanie-opioidow-v2.10.md | f7fc63061132350b39811d5236ff21f9 | zgodne |
| 09 | 09-zaostrzenie-pochp-v5.19.json | f31cb58d8c8f926d432c2333d548ecdf | 09-zaostrzenie-pochp-v5.19.md | 4c8d1fd1da3580b582034445fea66311 | zgodne |
| 10 | 10-kolka-nerkowa-v2.14.json | d6559ae8e72f5d6a592ef54d2714d1fd | 10-kolka-nerkowa-v2.14.md | 512eac46920c4daf2583f4ae49346025 | zgodne |
| 11 | 11-pacjent-psychiatryczny-przymus-v1.8.json | 372890afdb8ea156423d928accbb5b4e | 11-pacjent-psychiatryczny-przymus-v1.8.md | 741bbced38c0b2e80d885fb4bf2636f0 | zgodne |
| 12 | 12-triage-zdarzenie-masowe-v1.10.json | 2d55cc795176222f0e8417444e9ab1b3 | 12-triage-zdarzenie-masowe-v1.10.md | 29a57563a6f5785fc5ed0083ee850ee1 | zgodne |

## Różnice kart względem -87
Łącznie 362 różnice: K05 — 122, K07 — 21, K08 — 105, K09 — 19, K10 — 37, K11 — 8, K12 — 50.
- 183 pola source: 145 zmienionych i 38 dodanych (nowe głównie w K12). Wewnętrzne odwołania do numerów kart usunięto lub zastąpiono źródłami; uzupełniono też ucięte źródła.
- 127 wewnętrznych pól reviewNote: 122 zmienione, 5 dodanych.
- 21 pól wersji: version, cardFile, cardVersion — po 7.
- 14 pól explanation: 12 zmian tylko w części „Źródło:” oraz 2 zmiany w K12 krok-w.
- 8 pól dose (K05, K08, K09, K10, K12): wyłącznie usunięcie słów „w karcie 05”. Wartości dawek, drogi podania, oceny i punktacja bez zmian.
- 3 pola guidelinesBasis: K08 — usunięto końcowe „Karta 08”; K11 i K12 — dodano kropkę.
- K12 krok-w, pozycja 15: zmieniony dystraktor (label i answer) — pytanie o polisę OC i winę za wypadek zastąpiono pytaniem „Czy ktoś zawiadomił rodziny poszkodowanych?”.
- K12: 3 tytuły kroków bez dopisków o odtworzeniu z Karty 09.
- K08: 1 wpis debrief.sources zastąpiony odwołaniem do ERC 2025 i ChPL naloksonu.
Karty 01–04 i 06 bez zmian. Pełna lista: /workspace/zrm-trener/testy/build-testowy-88/roznice-szczegolowe-88.json.

## Silnik
Gdy źródło jest puste, omówienie kroku nie pokazuje znacznika „[źródło]” ani jego bloku. Puste bloki ukryto również w eksporcie omówienia, quizie, powtórkach, jednostkach i prasówce. Dotyczy to także starszych powtórek zapisanych ze znacznikiem „[źródło]”. Niepuste źródła nadal są wyświetlane.

## Testy
Pełna regresja: 114 zestawów.
- Pierwszy pełny przebieg: 1 FAIL. Jedyny FAIL był w dodanej przeze mnie kontroli karty wiarygodności: test wymagał prefiksu „v” w cardVersion, a K12 ma prawidłową wartość „1.10”.
- Poprawiłem tę kontrolę i powtórzyłem test karty wiarygodności: 554 PASS, 0 FAIL.
- Po restarcie komputera dwa dzienniki (osl-e2e-leki-wewnetrzne i osl-k02-k09) były niepełne; oba testy powtórzono z wynikiem 0 FAIL.
- Wynik końcowy: 68916 PASS, 0 FAIL.
- FAIL wynikające z treści kart: 0. Pozostałe FAIL: 0.
- STRICT (słowa ucznia): 25 PASS, 0 FAIL.
- Błędy JS: 0 niezaliczonych kontroli. Test wycofanego leku zapisuje tę samą informację o zasobie 404 co w buildzie -87; jego wynik to 0 FAIL.
- Wszystkie 28 wcześniejszych podejrzanych ucięć źródeł zniknęło. Test źródeł nadal porównuje karty z -86, aby zachować te same warunki; nowy wynik: 0 podejrzanych miejsc.

Wyniki po powtórzeniu:
- nowe-tresci: 220 PASS, 0 FAIL.
- porownanie-dawki: 1490 PASS, 0 FAIL.
- karta-wiarygodnosci: 554 PASS, 0 FAIL.
- wyjasnienia-86: 20805 PASS, 0 FAIL.
- wielokrotny-87: 164 PASS, 0 FAIL.
- lek-wycofany-87: 449 PASS, 0 FAIL.
- zrodla-87: 3737 PASS, 0 FAIL.
- puste-zrodla-88: 642 PASS, 0 FAIL.
- slowa-ucznia: 25 PASS, 0 FAIL.
- sw-update: 185 PASS, 0 FAIL.
- sw-mieszanie: 135 PASS, 0 FAIL.

Porównanie dawek wykonano względem -87.

## Zrzuty
360 px, jasny motyw:
- /workspace/zrm-trener/screenshots-pwa/build-testowy-88/K12-wielokrotny-wybor-360-light-0.8.5-88.png — K12 krok-w, wielokrotny wybór. W -87 ten krok kończył się znacznikiem „[źródło]”; w nowej karcie House dopisał źródło „Procedury rozpoznania zdarzenia masowego PRM.” i jest ono widoczne.
- /workspace/zrm-trener/screenshots-pwa/build-testowy-88/K10-ana-1-360-light-0.8.5-88.png — K10 ana-1.
Niczego nie nadpisano.
