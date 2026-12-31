# Raport z builda testowego ZRM Trener `0.8.5-93`

- **Data:** 31.12.2026 (Europe/Warsaw, CET)
- **Gałąź:** `feature/build-testowy-93` (wycięta z `feature/build-testowy-92`, `b5970c1`)
- **Worktree:** `/workspace/zrm-trener/pwa-build-testowy-93`
- **Status wdrożenia:** wypchnięte na `origin/feature/build-testowy-93`, nie scalone do `main`, nie wgrane na live.

---

## 1. Weryfikacja MD5 i kopiowanie 1:1 (24/24 zgodne)

Wszystkie 12 plików JSON (do `scenarios/`) i 12 odpowiadających im plików MD (do `/workspace/zrm-trener/testy/build-testowy-93/karty-md/`) przeszły kontrolę MD5 (24/24 zgodne) i zostały skopiowane 1:1 bez jakichkolwiek modyfikacji.

| Karta | Wersja | Plik JSON | MD5 JSON | MD5 MD | Status |
|---|---|---|---|---|---|
| K01 | v2.12 | `01-nzk-vf-v2.12.json` | `a707e0af1d4c4a3eb269bd22350f5c06` | `72a7e118649fbd629f817671ed520cf2` | OK (1:1) |
| K02 | v2.13 | `02-anafilaksja-v2.13.json` | `a56fdc4b8cfb2ebfcac358a20342ff58` | `204720b85d75196bee2b6fd4927de887` | OK (1:1) |
| K03 | v2.12 | `03-hipoglikemia-v2.12.json` | `467f090ff963f3086c09a95b7fd926b2` | `6faf260244c9c071ca842672fca84100`* | OK (1:1) |
| K04 | v2.12 | `04-stemi-dolny-v2.12.json` | `800971d44ba542ad9efc039308bf6a11` | `8331a7baee2f20b7f924c30c76a1183c`* | OK (1:1) |
| K05 | v2.13 | `05-stan-padaczkowy-v2.13.json` | `7fa1367ee179951d46ad94e04fe1d2f5` | `a15ff894fb301fddeffc0588cc0efe46` | OK (1:1) |
| K06 | v2.12 | `06-pediatria-nzk-vf-v2.12.json` | `7ce8b3eef3df8b238695169598d6daa5` | `e6296a44e86ddd3e922455c3548e3951` | OK (1:1) |
| K07 | v2.13 | `07-wstrzas-krwotoczny-v2.13.json` | `e9b6efef3445f6c259e52a7abfd4a36c` | `a316117ee17af6a07d2228a78bb05ab4` | OK (1:1) |
| K08 | v2.12 | `08-przedawkowanie-opioidow-v2.12.json` | `9cd16095eaed9c0ca85d5f58b93ac0a6` | `eada3b26e0e0ee67dc1bbec43d489ce5` | OK (1:1) |
| K09 | v5.22 | `09-zaostrzenie-pochp-v5.22.json` | `07cf81b3ce91da9cc1c2d6e3a30a2700` | `b215f17745c72145f8d0ddf0a9e2cad4` | OK (1:1) |
| K10 | v2.18 | `10-kolka-nerkowa-v2.18.json` | `620777d4a082dafb817e8ef62ab413a3` | `3e66f170084e13ecdabf07bd567a549e` | OK (1:1) |
| K11 | v1.10 | `11-pacjent-psychiatryczny-przymus-v1.10.json` | `a736628640d916c9febdd481855532c9` | `a09328ac3de91a157f968bd152e87565` | OK (1:1) |
| K12 | v1.16 | `12-triage-zdarzenie-masowe-v1.16.json` | `61bcd8787081673bb6cdecd798b87d1e` | `3b57fb2860f88c3a3415355aa9e6a695` | OK (1:1) |

*(Pełny zapis weryfikacji MD5 znajduje się w `/workspace/zrm-trener/testy/build-testowy-93/md5-93.json` oraz `tools/md5-0.8.5-93.json`.)*

Zaktualizowano: `scenarios/index.json` (`file` oraz `minEngineBuild: 93`), `sw.js` (precache), `tools/md5-0.8.5-93.json` oraz `js/dose-options.js` (w tym K09 `pochp-01|krok-3|przeciwzapalne`: `lp-06` → `option: "b1"`, źródło `09-zaostrzenie-pochp-v5.22.md:8` oraz `:1575`).

---

## 2. Zmiany strukturalne K01–K12 i grafy (`tools/test-zmiany-93.mjs`)

Wynik `tools/test-zmiany-93.mjs`: **38 PASS, 1 FAIL** (jedyny FAIL to błąd schematu karty K07 v2.13 w `krok-1`).

| Karta | Zmiana strukturalna | Status | Uwagi |
|---|---|---|---|
| **K01** | Nowy węzeł końcowy `koniec-nzk`; `ekg12` wymagane w `krok-1`; opcjonalne `a-temp-rosc` i `a-zrenice-rosc` | **Potwierdzona** | `nzk-2` prowadzi do `koniec-nzk`; grupa `ekg12.required: true`; `a-temp-rosc`/`a-zrenice-rosc` opcjonalne. |
| **K02** | Adrenalina 0,5 mg do m. naramiennego (`lp-14/d5`): błąd niekrytyczny + `criticalOutcome: continue`; `w-posilek` i `w-wiek` opcjonalne | **Potwierdzona (z uwagą do 3a)** | W JSON jest zgodnie z opisem House'a. **Uwaga:** w połączeniu z zasadą 3(a), ponieważ grupa `pierwszy-rzut` ma `missingCritical: true`, wybór `d5` nie pokrywa grupy i generuje krytyczny błąd `Brak leku z grupy: Pierwszy rzut`. Do decyzji House'a. |
| **K03** | Grupa `weglowodany` ma `required: true` | **Potwierdzona** | Zweryfikowane w `krok-5`. |
| **K04** | `krok-8b` w wariancie B (`krok-7s.nextByVariant.B`); furosemid = błąd krytyczny; `tyl-01-l` i `tyl-01-p` opcjonalne | **Potwierdzona** | `tyl-01-l`/`tyl-01-p` są opcjonalne w kontrolnym osłuchiwaniu `krok-7s` (w początkowym `krok-1b` pozostają wymagane). |
| **K05** | `w-lek-ratunkowy` (`krok-w`) i `h-lek-przed-zrm` (`krok-9`) wymagane; `krok-3b.params` | **Potwierdzona (drobna uwaga)** | Oba elementy mają `required: true` i `krok-3b.params` istnieje. Drobiazg dla House'a: `krok-w.requiredItemIds` nie zawiera jeszcze `"w-lek-ratunkowy"`. |
| **K06** | W `lp-metoprolol` opcje `d2` i `d3` mają `critical: true` | **Potwierdzona** | Zweryfikowane w `krok-6`. |
| **K07** | `a-neuro` i `a-uraz` wymagane w `krok-1`; `krok-7.selection.maxItems: 1` egzekwowane w UI; `lp-26` krytyczne ze `stageDelta: -2`; `krok-c2.params`; `lp-30.paramsAfter` | **PROBLEM W KARCIE (K07 krok-1)** | Wszystkie pola w JSON istnieją i `maxItems: 1` działa w silniku oraz UI (blokuje pozostałe ampułki i pokazuje `Wybrane: 1 / 1`). **KRYTYCZNY BŁĄD KARTY:** `a-neuro` (`group: "neurologia"`) i `a-uraz` (`group: "badanie-urazowe"`) w `krok-1` odwołują się do grup, których brak w `krok-1.groups`. `validateScenario` odrzuca całą kartę K07 (`ScenarioError`), więc K07 nie otwiera się w aplikacji. |
| **K08** | Glikemia `missingCritical: false` w `krok-1`; `paramsAfter` w `krok-3/3v` opcja `a`; rezerwuar: 1–7 niekrytyczny, 9–15 poprawny; wartość `8` | **Potwierdzona** | Przedziały 1–7 (błąd niekrytyczny) i 9–15 (poprawny) działają. **Wartość 8:** nie ma jej na dyskretnej skali pokrętła (`flowValues`: `[0,1,2,3,4,5,6,7,9,12,15,25]`), więc uczeń nie może jej ustawić, `engine.setFlow(8)` rzuca błąd „Przepływ 8 nie jest dostępny na pokrętle.”; w `flowBands` między `[1,7]` a `[9,15]` jest luka. |
| **K09** | AVPU (`przytomnosc`) wymagane w `krok-1`; `doseStep` w `lp-06`; `z-ryzyko` wymagane w `krok-z` | **Potwierdzona** | `lp-06` ma pełny `doseStep` (`b1` poprawna, `b2`/`b3` błąd niekrytyczny), `doseStepPending: false`. Uwaga dla House'a: `reviewNote` nadal zawiera nieaktualny wpis `lp-06 (bez podkroku dawki)`. |
| **K10** | Oddech i przytomność wymagane w `krok-2r`; `nextByVariant.A` → `krok-2m` | **Potwierdzona** | Zweryfikowane. |
| **K11** | `params` i `paramsAfter` w `krok-3-poz`, `krok-3-lek` i `krok-4` (`avpu.trend: down`) | **Potwierdzona (uwaga)** | Wszystkie 3 węzły mają `params` i `paramsAfter`; `avpu.trend: "down"` jest obecne w `krok-3-poz` i `krok-3-lek` (w `krok-4` `avpu` ma wartość `A`, `trend: "none"`). |
| **K12** | Usunięto `criticalOutcome: nzk` z `krok-t01` i `krok-2 b`; AVPU wymagane w `krok-1`; `sampleReportNote` niewidoczne dla ucznia | **Potwierdzona** | `sampleReportNote` obecne w JSON, nie jest renderowane nigdzie w UI. |
| **Grafy (K01–K12)** | Osiągalność węzłów, brak martwych odwołań `next`/`nextByVariant`, ścieżka do węzła końcowego | **Potwierdzona (12/12)** | Wszystkie 12 kart i wszystkie warianty przeszły weryfikację grafu bez błędów. |

---

## 3. Klasyfikacja wszystkich unikalnych etykiet przez `sev()`

Test zebrał **10 unikalnych wartości** z pól `grade`, `missingGrade`, `errorSeverity` i `severity` ze wszystkich 12 kart — wszystkie są klasyfikowane poprawnie:

| Etykieta w kartach | Wystąpień | Wynik `sev()` |
|---|---:|---|
| `"poprawna"` | 329 | `"poprawna"` |
| `"błąd krytyczny"` | 307 | `"krytyczny"` |
| `"krytyczny"` | 38 | `"krytyczny"` |
| `"błąd niekrytyczny"` | 1301 | `"niekrytyczny"` |
| `"niekrytyczny"` | 171 | `"niekrytyczny"` |
| `"bez oceny"` | 1 | `"bez oceny"` |
| `"poprawna dawka w innym wskazaniu; lek niewskazany w tym scenariuszu"` | 89 | `"poprawna"` |
| `"poprawna dawka w innym wskazaniu — lek przeciwwskazany lub niewskazany u tego pacjenta"` | 12 | `"poprawna"` |
| `"najsurowszy brak w kroku"` *(opisowe pole `scoring.severity`)* | 14 | `null` |
| `"najsurowszy brak w tym kroku"` *(opisowe pole `scoring.severity`)* | 12 | `null` |

---

## 4. Zmiany w silniku `evalDrugs` (pkt 3a i 3b) oraz wpływ na punktację

Wdrożono w `js/interactive.js`:
- **(3a) Punkt za wymaganą grupę leków tylko przy poprawnej dawce i drodze podania** (`drugCoversGroup` z użyciem `doseOptions` i pól karty).
  - **Karty, w których zmienia to wynik dotychczasowych ścieżek z błędną dawką/drogą:** 11 z 12 kart (wszystkie z `drugSelection`: **K01, K02, K03, K04, K05, K06, K07, K08, K09, K10, K12**; K11 nie ma `drugSelection`).
  - **Szczególny skutek w grupach z `missingCritical: true`** (K02 `krok-3` `pierwszy-rzut`, K02 `krok-5` `adrenalina-2`, K03 `krok-3`/`3v`/`5v`, K04 `krok-5` `przeciwplytkowy`, K05 `krok-3`/`3v`/`5v`, K07 `krok-3` `txa`): błędna dawka nawet oceniona jako niekrytyczna (np. K02 `lp-14/d5`, adrenalina do m. naramiennego) nie pokrywa już grupy, przez co `groupErrors` dodaje krytyczny błąd `Brak leku z grupy`. Widać to również w teście porównawczym `k02-nebulizacja` (4 FAIL porównujące z silnikiem -82) oraz `porownanie-dawki`.
- **(3b) Drugi lek z tej samej grupy (gdy grupa już jest pokryta) = błąd niekrytyczny (`kind: "duplicateGroup"`), bez blokowania w UI.**
  - Wyjaśnienie w omówieniu pobierane **wyłącznie** z dosłownych zdań karty (`duplicateGroupExplanation`):
    - **K12 `krok-3`** (`plynoterapia`, `analgezja`): `"Wybierz jeden płyn i jeden opioid."` (z `node.description`).
    - **K09 `krok-3`** (`przeciwzapalne`): `"W praktyce wystarczy jeden glikokortykosteroid."` (z `doseStep.explanation`).
  - W pozostałych węzłach z wieloma poprawnymi lekami w grupie brak takiego tekstu w karcie — silnik zwraca `explanation: ""`, więc omówienie pokazuje samą etykietę `Błąd niekrytyczny: <nazwa leku>` bez wymyślonego opisu (lista braków poniżej dla House'a).

---

## 5. Wyniki pełnej regresji (117 zadań)

- **Łącznie:** **41 185 PASS, 777 FAIL** (75/117 zadań 100% PASS, 42 zadania z FAIL).
- **Ważne:** po dostosowaniu oczekiwań testów pod build 93 (numer wersji, usunięcie `nzk` z K12 `krok-t01`, syntetyczny inspektor ampularium z `enforceOnScreen: false`) **0 błędów JS/konsoli/sieci** w działających kartach.
- **Rozbicie 42 zadań z FAIL:**
  - **31 zadań** padło **wyłącznie przez błąd schematu karty K07 v2.13** (`krok-1`: brak grup `neurologia` i `badanie-urazowe` w `groups`): `krit-*-03/07/10` (12), `osl-scenariusze-*-3` (4), `osl-etykiety-*` (4), `drabina-dalej`, `osl-e2e-leki-wewnetrzne`, `disclaimer`, `blokada-dawki`, `leki-rozwazane`, `formuly-85`, `symbole-91`, `przekazanie-91`, `puste-zrodla-88`, `zmiany-93`, `wielokrotny-87`, `zrodla-87`.
  - **4 zadania** wykryły pozostałe błędy treści kart dla House'a: `slowa-ucznia` (wyciek słowa „recenzenta” w K02 i K05), `wyjasnienia-86` (zdublowane/niepoprawne formuły w `source` w K04, K08, K12 + błąd K07), `karta-wiarygodnosci` (nieaktualne `cardVersion` w 8 kartach), `lista-lekow` (nieaktualne `reviewNote` i rozbieżności mapowania po v5.22/3a).
  - **5 zadań** dotyczy celowych zmian treści/punktacji w buildzie 93 (testy porównawcze z poprzednim buildem): `ampularium-zgodnosc` (6 FAIL w K02 `krok-3` po dodaniu `doseStep`), `ampularium-93` (3 FAIL w K02 `krok-3` — usunięte `lp-01`/`lp-30` i nowy `doseStep` w `lp-17`), `k02-nebulizacja` (4 FAIL vs silnik -82 przez 3a), `porownanie-dawki` (zmiana punktacji 3a + błąd K07), `osl-k02-k09` (6 FAIL w K09 full — nowe wymagane AVPU w `krok-1` i `z-ryzyko` w `krok-z`).
  - **1 zadanie** infrastrukturalne: `sw-mieszanie` (5 FAIL — ścieżki starych buildów `-72/-80/-81 → -84`).

---

## 6. Lista dla Doktora House'a (błędy treści kart i braki tekstów)

1. **[KRYTYCZNY BLOKER] K07 `07-wstrzas-krwotoczny-v2.13.json`, `krok-1`:** akcje `a-neuro` (`group: "neurologia"`) i `a-uraz` (`group: "badanie-urazowe"`) są oznaczone jako `required: true`, ale **grup `"neurologia"` i `"badanie-urazowe"` brakuje w tablicy `krok-1.groups`**. Walidator schematu (`validateScenario`) odrzuca całą kartę — K07 nie uruchamia się w PWA i blokuje 31 testów regresji.
2. **[PRZECIEK STRICT] Słowo wewnętrzne `"recenzenta"` w tekstach widocznych dla ucznia:**
   - **K02 `krok-5`** (`items[1].doseStep.options[0].explanation`): `„...decyzja recenzenta OP-22 wg RCUK 2021...”`
   - **K05 `krok-3`** (omówienie dawki): `„...przyjęto 5–10 mg i.v. powoli (decyzja recenzenta).”`
3. **[FORMUŁY ŹRÓDEŁ] `wyjasnienia-86` — zdublowana/nieprawidłowa formuła na końcu pola `source`:**
   - **K04** (8 pozycji, m.in. `krok-5/lp-32/d1..d4`: podwójna formuła ESC/ERC na końcu `source`),
   - **K08** (2 pozycje),
   - **K12** (38 pozycji).
4. **[METADANE] Nieaktualne pole `cardVersion` względem `version` / nazwy pliku w 8 kartach:**
   - K01 (`2.12` vs `2.11`), K02 (`2.13.0` vs `v2.12`), K03 (`2.12.0` vs `v2.11`), K04 (`2.12.0` vs `v2.11`), K09 (`0.5.22` vs `v5.21`), K10 (`0.2.18` vs `v2.17`), K11 (`1.10.0` vs `v1.9`), K12 (`1.16.0` vs `1.15`).
5. **[INTERAKCJA K02 `d5` × 3(a)]:** W K02 `krok-3` opcja `lp-14/d5` (adrenalina 0,5 mg do m. naramiennego) ma `grade: "błąd niekrytyczny"` i `criticalOutcome: "continue"`, ale grupa `pierwszy-rzut` ma `missingCritical: true`. Przy regule 3(a) (punkt za grupę wymaga poprawnej dawki/drogi) wybór `d5` powoduje brak pokrycia grupy i wywołuje **błąd krytyczny** `Brak leku z grupy: Pierwszy rzut`. Do ustalenia, czy `pierwszy-rzut` powinien zostać krytyczny przy błędnej drodze, czy d5 ma nadal kończyć się błędem niekrytycznym.
6. **[BRAK TEKSTÓW DLA 3(b) — drugi lek z tej samej grupy]** (silnik wyświetla samą etykietę oceny bez opisu, dopóki karta nie dostarczy tekstu):
   - **K02 `krok-5`** (`plynoterapia`: `lp-36`, `lp-43`),
   - **K04 `krok-7`** (`plynoterapia`: `lp-36`, `lp-43`; `analgezja`: `lp-34`, `lp-15`),
   - **K05 `krok-3v`** (`benzo-alt`: `lp-33v`, `lp-33n`) oraz **`krok-5v`** (`benzo-2`: `lp-33v2`, `lp-33n2`),
   - **K07 `krok-5`** (`krystaloid`: `lp-36`, `lp-43`, `lp-40`),
   - **K08 `krok-5v` i `krok-5bv`** (`antidotum-alt`: `lp-35v`, `lp-35n`).
7. **[DROBNE NIESPÓJNOŚCI]:**
   - **K05 `krok-w`:** `w-lek-ratunkowy` ma `required: true`, ale nie jest dopisane do tablicy `krok-w.requiredItemIds`.
   - **K09 `reviewNote`:** nadal zawiera przestarzały wpis `lp-06 (bez podkroku dawki)`, mimo dodania `doseStep` w v5.22.
   - **K08 `krok-7` (`rezerwuar`):** luka między przedziałami `[1, 7]` a `[9, 15]` dla wartości `8` (obecnie niegroźna, bo `8` nie występuje w `flowRange.values`, ale warto mieć to na uwadze).

---

## 7. Zrzuty ekranu (360 px, jasny motyw)

Wszystkie 3 zrzuty zapisane w `/workspace/zrm-trener/screenshots-pwa/build-testowy-93/` (niczego nie nadpisano):
1. `/workspace/zrm-trener/screenshots-pwa/build-testowy-93/k07-krok7-maxitems1-360-light.png` — K07 `krok-7` z `maxItems: 1` (wybrany Fentanyl, licznik `Wybrane: 1 / 1`, pozostałe ampułki wyszarzone/zablokowane; zrzut wykonany z obejściem błędu `krok-1.groups` wyłącznie w pamięci Playwright).
2. `/workspace/zrm-trener/screenshots-pwa/build-testowy-93/k12-omowienie-drugi-lek-360-light.png` — K12 `krok-3` omówienie z drugim płynem z grupy `plynoterapia` (`Błąd niekrytyczny: Płyn fizjologiczny wieloelektrolitowy izotoniczny... — Wybierz jeden płyn i jeden opioid.`).
3. `/workspace/zrm-trener/screenshots-pwa/build-testowy-93/k01-koniec-nzk-360-light.png` — K01 ekran końcowy `koniec-nzk` (`Niezaliczony`, baner NZK z drabiny pogorszenia).
