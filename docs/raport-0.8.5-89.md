# Build testowy 0.8.5-89 — 2026-12-31 14:24 (czas polski, Europe/Warsaw)

- Gałąź: feature/build-testowy-89, wycięta z main (28a4356, build -88).
- Worktree: /workspace/zrm-trener/pwa-build-testowy-89.
  - 78368ef Build 0.8.5-89: numer builda i karty House'a 1:1
  - 81b2859 Build 0.8.5-89: aktualizacja testów i kontrola strzałek oraz znaku =
- Gałąź wypchnięta. main bez zmian (28a4356). Nic nie scalono, nic nie wdrożono na live.

## Numer builda
APP_BUILD = 89, CACHE_VERSION = zrm-trener-0.8.5-89, 81 wystąpień ?v=0.8.5-89, minEngineBuild = 89.

## MD5 kart
Wszystkie 22 pliki (11 JSON + 11 MD) zgodne przed kopiowaniem i po nim. Sumy MD pochodzą z najnowszej sekcji „Karty po buildzie 88:” w /workspace/zrm-trener/windows-do-skopiowania.md. Nie pominięto żadnego pliku.
JSON-y skopiowano 1:1 do scenarios/. MD pozostały w /workspace/zrm-trener/tresci-medyczne/karty/; dodatkowe kopie 1:1 są w /workspace/zrm-trener/testy/build-testowy-89/karty-md/, poza repozytorium. W js/dose-options.js zmieniono tylko 34 odwołania do plików .md. K11 pozostała w v1.8. Nie edytowano kart ani treści medycznych.

| Karta | JSON | MD5 JSON | MD | MD5 MD | Wynik |
|---|---|---|---|---|---|
| 01 | 01-nzk-vf-v2.10.json | 44fa6f4d25a0b4c8559f89da543b4279 | 01-nzk-vf-v2.10.md | 033c6eddb94a8ce208b3e2fb4298aa51 | zgodne |
| 02 | 02-anafilaksja-v2.11.json | 8a4330b96b72a7423ab24e99b92774b0 | 02-anafilaksja-v2.11.md | f90e53731deddab56c25d8c62425ee95 | zgodne |
| 03 | 03-hipoglikemia-v2.10.json | 6060bd93e7d39297f6810960eed664cf | 03-hipoglikemia-v2.10.md | cb4e0441dcb55b3ee46d3a7a34ddee82 | zgodne |
| 04 | 04-stemi-dolny-v2.10.json | db81a04a5fd0e5f6483ccb4d282e958f | 04-stemi-dolny-v2.10.md | 10e15484fc3af6bdd846766c42a58beb | zgodne |
| 05 | 05-stan-padaczkowy-v2.11.json | 0557e4c10839f760c194b1275d9fee39 | 05-stan-padaczkowy-v2.11.md | 2e309549d4be0ad1a4eda947452c3889 | zgodne |
| 06 | 06-pediatria-nzk-vf-v2.10.json | 7bebe62ba0c8c40012527cdb1530686c | 06-pediatria-nzk-vf-v2.10.md | 7e8b22a6f890d797f219682478c26cdb | zgodne |
| 07 | 07-wstrzas-krwotoczny-v2.11.json | cc4bf932156d21d2427a395c712c667a | 07-wstrzas-krwotoczny-v2.11.md | 980a551656dc62aafae90a28e15742be | zgodne |
| 08 | 08-przedawkowanie-opioidow-v2.11.json | 953f637fbbda99afc23bfd1efab83af7 | 08-przedawkowanie-opioidow-v2.11.md | b5a56e9f35fb24290eceee8526ef2f3c | zgodne |
| 09 | 09-zaostrzenie-pochp-v5.20.json | 34457f6bab25135624f0b4c02f2b70e4 | 09-zaostrzenie-pochp-v5.20.md | 5e601a0e707e505115f24073a3b993fd | zgodne |
| 10 | 10-kolka-nerkowa-v2.15.json | fd4494738258a6edb91f6800cc46f1bd | 10-kolka-nerkowa-v2.15.md | d678d6eb005ea09468dafdffc666a32d | zgodne |
| 12 | 12-triage-zdarzenie-masowe-v1.11.json | cdc1c74e78dc6fcb400f38a6e0a6080d | 12-triage-zdarzenie-masowe-v1.11.md | 5a948036be8d8abe7596b254cb050cf6 | zgodne |

## Różnice kart względem -88
Łącznie 480 różnic: 401 zmienionych pól tekstowych, 79 dodanych pól tekstowych, 0 usuniętych.
Według kart: K01 — 11, K02 — 5, K03 — 72, K04 — 7, K05 — 35, K06 — 37, K07 — 26, K08 — 106, K09 — 76, K10 — 70, K12 — 35. K11 — 0.

| Pole | Zmienione | Dodane | Razem |
|---|---:|---:|---:|
| source | 174 | 16 | 190 |
| reviewNote | 121 | 63 | 184 |
| explanation | 52 | 0 | 52 |
| version | 11 | 0 | 11 |
| cardFile | 11 | 0 | 11 |
| cardVersion | 11 | 0 | 11 |
| deviceSource | 9 | 0 | 9 |
| situation | 6 | 0 | 6 |
| label | 2 | 0 | 2 |
| keyTakeaways | 1 | 0 | 1 |
| sources | 1 | 0 | 1 |
| unverified | 1 | 0 | 1 |
| keyPoints | 1 | 0 | 1 |

- Dawki i drogi podania w polach danych: 0 zmian. Punktacja: 0 zmian. Pola ocen (grade, correct, errorSeverity i podobne): 0 zmian. Typy istniejących pól, długości list i przejścia między krokami bez zmian.
- Struktura zmieniła się tylko przez dodanie 79 pól tekstowych: 16 nowych source w 16 krokach drugSelection i 63 reviewNote.
- Oceny i część informacji medycznych usunięto z widocznych pól źródeł i zapisano w wewnętrznych reviewNote. Dlatego niektóre liczby i dawki wcześniej widoczne przy źródle nie są już w tym miejscu wyświetlane. Nowe wyjaśnienia częściowo przenoszą te informacje, ale nie wszystkie.
- Przykład: K10 ana-1, druga opcja — ze źródła usunięto opis dawki i ocenę „błąd krytyczny”, a do wyjaśnienia dopisano tę ocenę zdaniami.
- W 43 z 52 zmienionych pól explanation usunięto „=” lub „→”. Do 4 dalszych wyjaśnień dopisano ocenę lub informację (K03 krok-3v, K09 krok-2, K10 krok-1c, K10 krok-3). W 5 wyjaśnieniach K09 krok-3 skrócono dopisane źródło.
- K10 krok-1c: dopisano do wyjaśnienia informację o szybkości wlewu płynu wieloelektrolitowego ok. 3 ml/kg mc./h. Samo pole dawki nie zmieniło się.
- K05 debrief.sources.3: dawny opis dawkowania i drogi podania diazepamu oraz midazolamu zastąpiono źródłami RAMPART i ChPL.
- Poza reviewNote usunięto netto 49 znaków „=” i 56 strzałek „→”, zgodnie z opisem House’a.

Pełna lista: /workspace/zrm-trener/testy/build-testowy-89/diff-89.json.

## Różnice względem wzoru House’a (/workspace/dh58/env/)
Karty JSON są takie same jak we wzorze (11 plików).
- Wersja: wzór pozostał na buildzie 88. U nas podniesiono wszystkie oznaczenia do 89 i zaktualizowano 34 odwołania MD w js/dose-options.js.
- Manifest: House nadpisał tools/md5-0.8.5-88.json. U nas jest nowy tools/md5-0.8.5-89.json, a historyczny manifest -88 pozostał bez zmian.
- sw.js: House dopisał nowe karty w tych samych wierszach co poprzednie. U nas każda karta ma osobny wiersz. W obu wersjach stare karty pozostają w cache.
- Ampularium: w obu wersjach dodano 02-anafilaksja-v2.11.json do istniejącej listy.
- Karta wiarygodności: House czyta zewnętrzny /workspace/dh58/test-approved.json. Nasz test czyta sekcję zatwierdzoną w /workspace/zrm-trener/windows-do-skopiowania.md, zgodnie z dotychczasową budową testu. Liczba zatwierdzonych plików: 116 przed zmianą, 127 po niej.
- Porównanie dawek: House czyta zewnętrzne pliki /workspace/dh58/changes.json, cards.json i original-md5-88.json oraz dopuszcza tekstowe zamiany ze wszystkich tych wpisów. Nasz test wyznacza dozwolone zamiany source i explanation bezpośrednio z kart z manifestu sprawdzonego przez MD5. Porównujemy względem -88. Pole criticalExplain może zmienić się tylko na dokładny tekst wynikający z takiej zatwierdzonej zmiany wyjaśnienia. Dawki, punktacja i pozostałe wyniki nadal są porównywane.
- Dodatkowo dodaliśmy tools/test-symbole-89.mjs, który szuka strzałek i „=” na wyświetlanych ekranach ucznia.
- Nie edytowano /workspace/dh58/.

## Testy
Pełna regresja: 115 zestawów (114 dotychczasowych i nowy test symboli).
Wynik: **69043 PASS, 10 FAIL**.
- 114 dotychczasowych zestawów: 69018 PASS, 0 FAIL.
- Nowy test symboli: 25 PASS, 10 FAIL.
- Błędy JS: 0 niezaliczonych kontroli; wszystkie zestawy kontrolujące błędy JS zakończyły się bez FAIL.
- Test źródeł (nadal względem -86, jak w poprzednim buildzie): 0 podejrzanych ucięć.

- wyjasnienia-86 („Dlaczego” nie jest puste): 20805 PASS, 0 FAIL.
- wielokrotny-87 (wielokrotny wybór): 164 PASS, 0 FAIL.
- lek-wycofany-87 (wycofany lek): 449 PASS, 0 FAIL.
- zrodla-87 (źródła z ucięciami): 3753 PASS, 0 FAIL.
- puste-zrodla-88 (puste „[źródło]”): 642 PASS, 0 FAIL.
- slowa-ucznia (STRICT): 25 PASS, 0 FAIL.
- nowe-tresci (manifest nowych kart): 248 PASS, 0 FAIL.
- karta-wiarygodnosci (karta wiarygodności): 562 PASS, 0 FAIL.
- ampularium-93 (ampularium): 172 PASS, 0 FAIL.
- ampularium-zgodnosc (zgodność ampularium): 318 PASS, 0 FAIL.
- porownanie-dawki (porównanie dawek z -88): 1494 PASS, 0 FAIL.
- sw-update (aktualizacja SW): 185 PASS, 0 FAIL.
- sw-mieszanie (mieszanie SW): 135 PASS, 0 FAIL.
- symbole-89 (strzałki i „=”): 25 PASS, 10 FAIL.

## FAIL wynikające z treści
Wszystkie 10 FAIL pochodzi z nowego testu symboli w treści widocznej dla ucznia:
- K01, K03, K05, K06, K07, K08, K09, K10, K12 — 9 FAIL.
- Nauka i Wiedza — 1 FAIL.
Te treści leżą po stronie House’a; kart nie edytowano. Nauka i Wiedza nie były objęte tą dostawą kart.

## Pozostałe FAIL
Brak.

## Strzałki i znak „=” widoczne dla ucznia
Nie usunięto wszystkich takich znaków. Sprawdzono 2884 wyrenderowanych ekranów: briefingi, kroki, torbę, szczegóły leków, omówienia, karty wiarygodności oraz Naukę i Wiedzę.
- Karty: 85 różnych pól z danym znakiem. 76 pól ma „=”, głównie w stężeniach i przeliczeniach dawek, np. „3 ml = 150 mg”. W K12 jedno pole (krok-m3, etykieta odpowiedzi) ma „→”, a 8 pól ma „↔” (komunikacja KAR/KAM ↔ Dyspozytor Medyczny). Liczby w komunikatach testu zawierają powtórzenia tego samego pola wyświetlonego na różnych ekranach.
- Nauka i Wiedza: 48 pól — 41 z „=” oraz 7 ze strzałkami „→” lub „->”.
- Pozostałe miejsca wyświetlane na ekranach kart, zaklasyfikowane jako interfejs lub niedopasowane do pola: komunikat silnika „Stan pacjentki pogorszył się: etap 0 → 1 drabiny pogorszenia.” (także 0 → 2) oraz „1 ml = 1 mmol” w opisie leku. Te miejsca nie są wliczone do 10 FAIL, ale uczeń je widzi.
- Nauka i Wiedza mają ponadto strzałki nawigacyjne interfejsu, np. „Przejdź do pytań (5) →”.
- W samych kartach pozostały też opisowe strzałki trendów: K04 (RR 84/52 → 88/54 → 100/64) i K12 (NRS 9→3). Nie zostały one przypisane do treści kart przez ten test.
Pełne wyniki: /workspace/zrm-trener/testy/build-testowy-89/symbole-89.json.

## Zrzuty
360 px, jasny motyw, pełna aplikacja:
- /workspace/zrm-trener/screenshots-pwa/build-testowy-89/K02-krok3-ampularium-360-light-0.8.5-89.png — K02 v2.11, krok-3, ampularium.
- /workspace/zrm-trener/screenshots-pwa/build-testowy-89/K05-krok-3v-nowe-zrodlo-360-light-0.8.5-89.png — K05 v2.11, krok-3v, omówienie podania midazolamu z nowym źródłem RAMPART; ERC 2025; ChPL midazolam i diazepam.
Niczego nie nadpisano.
