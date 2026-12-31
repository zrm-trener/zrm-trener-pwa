# Build testowy 0.8.5-87 — stan końcowy, 31.12.2026 (czas polski)

Praca zatrzymana na polecenie po ok. 44 minutach. Raport opisuje stan w chwili zatrzymania.

- Gałąź: feature/build-testowy-87, wycięta z feature/build-testowy-86 (33d35f9).
- Worktree: /workspace/zrm-trener/pwa-build-testowy-87.
- Kod silnika i testów: 11cbf1d046a17032a9c4858585c4f4b17176b0f3. Następny commit dodaje ten raport do docs/raport-0.8.5-87.md.
- Commity:
  - ed8bc0c — numer builda i karty House'a 1:1
  - e4904bf — wyjaśnienia błędnych i pominiętych pozycji w krokach wielokrotnego wyboru
  - 11cbf1d — testy kroków wielokrotnego wyboru, wycofanego leku i skróconych źródeł
- main bez zmian (84878b7, build -72). Nic nie scalono, nic nie wdrożono, ustawień repo i Pages nie zmieniano.

## Numer builda
APP_BUILD = 87, CACHE_VERSION = zrm-trener-0.8.5-87, 81 wystąpień ?v=0.8.5-87, minEngineBuild = 87.

## MD5 kart
Wszystkie 24 pliki źródłowe (12 JSON + 12 MD) zgodne z listą przed kopiowaniem. Skopiowane JSON-y mają te same MD5 co źródła. Żadnego pliku nie pominięto. Pliki MD nie są w repozytorium; w js/dose-options.js zmieniono tylko odwołania do nazw plików i nie zmieniono żadnej opcji dawki.

| Karta | JSON | MD5 JSON | MD | MD5 MD | Wynik |
|---|---|---|---|---|---|
| 01 | 01-nzk-vf-v2.9.json | 9069f118d86e46ad78f8337ff5fe8e24 | 01-nzk-vf-v2.9.md | e148a1519393cb4096bcf07c58231849 | zgodne |
| 02 | 02-anafilaksja-v2.10.json | 4baf17adac3008c49cf850bdfa514fab | 02-anafilaksja-v2.10.md | 59404a5ccef9fcdc850b829ac85b0f2a | zgodne |
| 03 | 03-hipoglikemia-v2.9.json | e706d2817dd348c1be0f619d25d077cb | 03-hipoglikemia-v2.9.md | 170f44e17d907e749860beb92a53997f | zgodne |
| 04 | 04-stemi-dolny-v2.9.json | c1ed88f150dfb94852b1eefd16175856 | 04-stemi-dolny-v2.9.md | 7c3182a56157c713be69dd98534f4a53 | zgodne |
| 05 | 05-stan-padaczkowy-v2.9.json | 21cda6a4f7172880fc3460638d5e3083 | 05-stan-padaczkowy-v2.9.md | 106713fd7db4675fcd2b9eabf51d4fba | zgodne |
| 06 | 06-pediatria-nzk-vf-v2.9.json | 6017153cf863418a3a51444f0159ee3f | 06-pediatria-nzk-vf-v2.9.md | 31d6ce54666b1983e417e0494a6dd4a3 | zgodne |
| 07 | 07-wstrzas-krwotoczny-v2.9.json | ee9f4543bb15966495ce4ff6c5fe25f6 | 07-wstrzas-krwotoczny-v2.9.md | 7f635da54d25890f7eaf677b40849a98 | zgodne |
| 08 | 08-przedawkowanie-opioidow-v2.9.json | f8dc510901f39131c4c07159e1cd6039 | 08-przedawkowanie-opioidow-v2.9.md | 28b43f97c98a87643e039374330addd0 | zgodne |
| 09 | 09-zaostrzenie-pochp-v5.18.json | ef4b63b73d6eea6b593ce21d1141a3a1 | 09-zaostrzenie-pochp-v5.18.md | f93606dc4e767565d9dbbbb4c741a74b | zgodne |
| 10 | 10-kolka-nerkowa-v2.13.json | c7f0f5951c2cded7a490d95eafdd23d9 | 10-kolka-nerkowa-v2.13.md | 2e8aba43e8b02c80128e34a0adb441ff | zgodne |
| 11 | 11-pacjent-psychiatryczny-przymus-v1.7.json | a6a31791582fcc7dcb1933514175c195 | 11-pacjent-psychiatryczny-przymus-v1.7.md | 99e395217a82b3cc9c2633597b9e4fec | zgodne |
| 12 | 12-triage-zdarzenie-masowe-v1.9.json | 43241926e82806ae77114a2b618b1009 | 12-triage-zdarzenie-masowe-v1.9.md | bb53ea22400b5cc57be6971d59e55674 | zgodne |

## Różnice kart względem -86
3650 różnic łącznie:
- 1366 skróconych pól źródeł: 1336 source, 6 deviceSource, 15 wpisów debrief.sources, 5 guidelinesBasis, 4 credibility.guidelines. Wszystkie są krótsze niż w -86. Liczba zgadza się z 1366 podanymi przez House'a.
- 794 wyjaśnienia opcji dawek zmienione tylko w części po „Źródło:” (skrócone źródło).
- 95 dodanych wyjaśnień: 85 wyjaśnień pozycji w krokach wielokrotnego wyboru K11 i K12, 8 wyjaśnień całych kroków (K11 i K12: krok-w, krok-1, krok-3r, krok-6), 2 wyjaśnienia noSelection (K09 krok-3 i K12 krok-3).
- 1359 zmian reviewNote (1146 dodanych, 213 zmienionych), pola wewnętrzne.
- 36 zmian wersji: version, cardFile, cardVersion po 12.
- Dawki, oceny i punktacja: bez zmian.

## Silnik
- Kroki wielokrotnego wyboru (checklist, handover, assessment): silnik zapisuje w historii wybrane pozycje (selectedIds; w assessment tylko pomiary ukończone). Ocena i punktacja bez zmian.
- W „Dlaczego” są wyjaśnienia pozycji wybranych błędnie (dystraktory) i pominiętych pozycji wymaganych, z etykietą pozycji, potem ogólne wyjaśnienie kroku, potem źródła. Teksty już zawarte w wyjaśnieniu kroku są pomijane. Dotyczy tylko kroków, których pozycje mają wyjaśnienia (K11 i K12); pozostałe kroki bez zmian.
- Wycofany błędny lek: bez zmian w kodzie.

## Testy
Odtworzono katalog /workspace/zrm-trener/screenshots-pwa/build-testowy-87/testy-osluchiwanie razem z wcześniejszymi zrzutami. Nowe zrzuty testowe przy kolizji nazw dostały przyrostek -rerun.

Osobne powtórzenie testów etykiet, obejmujących K09 krok-1b:
- 360 px (w tym dark): 218 PASS, 0 FAIL.
- 390 px (w tym light): 218 PASS, 0 FAIL.

Końcowa pełna regresja (110 zestawów):
- Sam pełny przebieg: 63818 PASS, 1 FAIL. Jedyny FAIL dotyczył audio w K09 krok-1b: odtworzono właściwy plik, ale w chwili sprawdzenia nagranie już nie grało. W poprzednich dwóch pełnych przebiegach ten test przeszedł.
- Powtórzenie samego testu audio: 48 PASS, 0 FAIL.
- Wynik łączny po tym powtórzeniu: 63819 PASS, 0 FAIL.
- Test słów STRICT: 25 PASS, 0 FAIL.
- Test „Dlaczego nie jest puste” (test-wyjasnienia-86): 20805 PASS, 0 FAIL.
- Porównanie dawek względem -86: 1495 PASS, 0 FAIL.
- Karta wiarygodności: 540 PASS, 0 FAIL.
- Aktualizacja service workera: 185 PASS, 0 FAIL.
- FAIL wynikające z treści kart w regresji: 0. W logach nie ma FAIL dotyczącego błędów JS.

Nowe testy, uruchomione w tym samym końcowym przebiegu:
- tools/test-wielokrotny-87.mjs: 164 PASS, 0 FAIL.
- tools/test-lek-wycofany-87.mjs: 449 PASS, 0 FAIL, 56 przypadków w K09 krok-3 i K12 krok-3. Główne „Dlaczego” mówi o braku leku, a wyjaśnienie wycofanego leku jest w sekcji „Leki rozważane, niepodane”. Pominięto K09 krok-3 lp-24 (hydroksyzyna): wybór od razu podaje lek i nie da się go wycofać.
- tools/test-zrodla-87.mjs: 3671 PASS, 28 FAIL. Te 28 FAIL to podejrzane miejsca w treści kart, lista dla House'a.

## Podejrzane ucięcia źródeł (nie poprawiane)
- K09 krok-1, nodes.krok-1.source: po skróceniu brak kropki na końcu.
- K09 krok-1b, nodes.krok-1b.source: po skróceniu brak kropki na końcu.
- K10 krok-6, nodes.krok-6.source: po skróceniu brak kropki na końcu.
- K10, debrief.source: po skróceniu brak kropki na końcu.
- K11, guidelinesBasis: po skróceniu brak kropki na końcu.
- Niedomknięty nawias, K10 (23 pola): krok-2 items.13.source, items.38.source, items.38.doseStep.options.0.source, items.39.source, items.44.source, items.47.source; ana-1 options.1, options.2, options.3, timeout; ana-2 options.0, options.1, options.2, options.3, timeout; krok-2r source; krok-5a options.1, options.2, timeout; nzk-3 options.0, options.1, options.3, timeout. W większości po skróceniu zniknął nawias zamykający po „Resuscitation 2025;215:110753”. W items.38 i jego opcji dawki nadmiarowy nawias zamykający był już w -86.
- Niepełnej formuły ERC/PRC ani dwóch wariantów formuły w jednym omówieniu nie znaleziono. Wariant liczony tak jak w teście z -86: od „ERC” do końca zastrzeżenia.
- Szczegóły z tekstem przed i po: /workspace/zrm-trener/testy/build-testowy-87/podejrzane-zrodla-87.json.

## Zrzuty
360 px, jasny motyw:
- /workspace/zrm-trener/screenshots-pwa/build-testowy-87/K12-wielokrotny-wybor-360-light-0.8.5-87.png — krok-w, jedna pozycja wybrana błędnie i jedna pominięta.
- /workspace/zrm-trener/screenshots-pwa/build-testowy-87/K09-salbutamol-360-light-0.8.5-87.png — krok-3, widoczne skrócone źródła.
- /workspace/zrm-trener/screenshots-pwa/build-testowy-87/K12-lek-wycofany-360-light-0.8.5-87.png — krok-3, wycofany ketoprofen.

Na obu zrzutach K12 omówienie kończy się znacznikiem „[źródło]”, ponieważ te kroki w karcie nie mają własnego pola źródła. Niczego w kartach nie zmieniano.
