# Schemat JSON scenariusza — ZRM Trener

Ten dokument opisuje format pliku JSON, z którego korzysta silnik regułowy PWA. Scenariusze leżą w tym folderze. Silnik jest **deterministycznym grafem stanów**: każdy węzeł ma opis, parametry i (w węzłach decyzji) maksymalnie cztery opcje z przejściem do kolejnego węzła. Brak decyzji w limicie czasu to też decyzja — następuje przejście do węzła podanego w `timeoutNext` (zwykle pogorszenie).

**Treść medyczna nie należy do tego szkieletu.** Scenariusz-atrapa (`atrapa.json`) nie zawiera leków, dawek, algorytmów ani rytmów klinicznych. Docelowe scenariusze dostarcza recenzent merytoryczny w tym samym formacie; zanim trafią do aplikacji, przechodzą recenzję zgodnie z briefem („nic nie trafia do aplikacji bez recenzji”).

Kodowanie plików: UTF-8. Ścieżki w `index.json` są względne wobec tego folderu.

---

## 1. Katalog scenariuszy (`index.json`)

```json
{
  "scenarios": [
    {
      "id": "atrapa-001",
      "file": "atrapa.json",
      "title": "Scenariusz testowy (atrapa)",
      "status": "testowy",
      "area": "Test silnika",
      "level": "Podstawowy",
      "estimatedMinutes": 2
    }
  ]
}
```

Pole `id` musi zgadzać się z `id` wewnątrz pliku scenariusza. Dozwolone `status`: `testowy` | `roboczy` | `zrecenzowany`. W interfejsie status `testowy` zawsze pokazuje baner ostrzegawczy. Opcjonalne `hidden: true` ukrywa wpis na listach (plik zostaje, karta wiarygodności nadal się otwiera); od v0.6.0 ukryta jest tylko `als-makieta-01` (link z Wiedzy), pozostałe makiety leżą w repo poza indeksem.

---

## 2. Plik scenariusza

### 2.1. Pola główne

| Pole | Typ | Wymagane | Opis |
|---|---|---|---|
| `id` | string | tak | Stabilny identyfikator (np. `nzk-vf-001`). |
| `version` | string | tak | Wersja treści, np. `0.1.0`. Zapisywana przy wyniku. |
| `title` | string | tak | Tytuł na liście i w nagłówku. |
| `status` | string | tak | `testowy` / `roboczy` / `zrecenzowany`. |
| `banner` | string | nie | Tekst banera (dla atrapy obowiązkowy w praktyce). |
| `area` | string | nie | Obszar, np. „Kardiologia / ALS”. Pokazywany **przed** startem, nie w limicie czasu. |
| `level` | string | nie | Poziom, np. „Podstawowy”, „Średni”, „Zaawansowany”. |
| `estimatedMinutes` | number | nie | Szacowany czas całego scenariusza w minutach. |
| `disclaimer` | string | nie | Dodatkowe zastrzeżenie; interfejs i tak zawsze pokazuje zdanie o materiale edukacyjnym. |
| `startNodeId` | string | tak | Identyfikator pierwszego węzła decyzji. |
| `dispatch` | obiekt | tak | Karta wezwania. |
| `dispatch.title` | string | tak | Krótki nagłówek wezwania. |
| `dispatch.text` | string | tak | Treść wezwania. Pokazywana w całości na odprawie (przed startem zegara) i w skrócie podczas decyzji. |
| `paramSchema` | tablica | tak | Lista pól monitora — interfejs jest generyczny, nie zakłada na sztywno zestawu pól. |
| `category` | string | zalecane | `als` / `bls` / `urazy` (kolor, ikona i nazwa kategorii w UI). |
| `playerRole` | string | zalecane | Rola gracza, np. „kierownik zespołu S”. Pokazywana na briefingu i w ekranie decyzji. |
| `team` | string | nie | Zespół: „P (podstawowy)” / „S (specjalistyczny)”. |
| `free` | boolean | nie | `true` = dostępny w wersji darmowej. |
| `contentUpdated` | string | zalecane | Data aktualizacji treści `RRRR-MM-DD` (etykieta T17). |
| `credibility` | obiekt | zalecane | Karta wiarygodności — patrz 2.7. |
| `nodes` | obiekt | tak | Mapa `id węzła → węzeł`. |

### 2.2. `paramSchema`

Każdy element:

| Pole | Typ | Wymagane | Opis |
|---|---|---|---|
| `id` | string | tak | Klucz używany w `params` węzła (np. `rr`, `hr`, `spo2`, `etco2`, `gcs`, `rytm`, `glikemia`). |
| `label` | string | tak | Etykieta na monitorze (może zawierać indeksy dolne, np. `SpO₂`). |
| `unit` | string | nie | Jednostka; w UI łączona z wartością spacją niełamliwą. Pusta, gdy nie dotyczy. |

W MVP typowego scenariusza oczekiwane są pola: RR, HR, SpO₂, EtCO₂, GCS, rytm, glikemia — ale silnik przyjmie dowolny zestaw zdefiniowany w `paramSchema`.

### 2.3. Węzeł (`nodes[id]`)

| Pole | Typ | Wymagane | Opis |
|---|---|---|---|
| `id` | string | tak | Identyczny z kluczem w mapie `nodes`. |
| `type` | string | tak | `decision` albo `end`. |
| `description` | string | tak | W decyzji: pytanie / polecenie. W końcu: tekst zamykający. |
| `params` | obiekt | nie | Aktualne wartości parametrów (patrz niżej). Brak pola = nie zmieniaj ostatnio pokazanych (w węźle `end` można pominąć). |
| `timeLimitSec` | number \| null | przy `decision` | Limit czasu na decyzję w sekundach (> 0). **`null` razem z `timeLimitMissing: true`** = krok bez licznika (limit ustali recenzent): UI pokazuje „bez limitu czasu (limit ustali recenzent)”, timeout nie może wystąpić, premii za czas nie ma. `null` bez `timeLimitMissing: true` jest błędem walidacji. Limitu nigdy nie wpisujemy za recenzenta. |
| `timeoutNext` | string | przy `decision` | Id węzła, do którego przechodzi silnik, gdy czas spadnie do zera. |
| `timeout` | obiekt | zalecane przy `decision` | Metadane „decyzji” timeoutu, używane w debriefie. |
| `options` | tablica | przy `decision` | 1–4 opcje. Silnik odrzuci plik z więcej niż czterema opcjami. |
| `stepTitle` | string | nie | Krótka nazwa kroku do omówienia, np. „Krok 1 · Pierwsza decyzja”. |
| `timeLimitMissing` | boolean | nie | `true` przy `timeLimitSec: null` (patrz wyżej). |

Węzeł `end` nie ma opcji ani limitu. Zaliczenie **nie** wynika z samego dojścia do węzła końcowego, tylko z przebiegu (patrz punktacja).

### 2.4. Wartość parametru (`params[id]`)

Może być ciągiem (np. `"—"`) albo obiektem:

| Pole | Typ | Opis |
|---|---|---|
| `value` | string lub number | Wartość do wyświetlenia. `"—"` oznacza brak / nie dotyczy. |
| `example` | boolean | `true` = wartość przykładowa (atrapa, test). UI dopisuje oznaczenie „przykład”, nie tylko kolorem. |
| `trend` | string | `up` / `down` / `none`. Zmiana względem poprzedniego kroku; UI pokazuje strzałkę **i** słowo („wzrost” / „spadek”). |

W `paramSchema` można oznaczyć do 3 pól `"primary": true` — te są widoczne na monitorze w ekranie decyzji; pozostałe pod przyciskiem „Wszystkie parametry (N)”. Etykiety piszemy pełnymi nazwami z jednostką (np. „Saturacja (SpO₂)”, `unit: "%"`).

### 2.5. Opcja

| Pole | Typ | Wymagane | Opis |
|---|---|---|---|
| `id` | string | tak | Unikalny w obrębie węzła (zwykle `a`, `b`, `c`, `d`). |
| `label` | string | tak | Tekst na przycisku. **Nie ujawniać** tu, czy opcja jest poprawna albo krytyczna. |
| `next` | string | tak | Id następnego węzła. |
| `correct` | boolean | tak | `true` = decyzja poprawna albo wariant uznany przez recenzenta za akceptowalny. |
| `critical` | boolean | tak | `true` = błąd krytyczny. Scenariusz jest **niezaliczony**, a omówienie pokazuje czerwony komunikat krytyczny. |
| `points` | number | nie | Punkty za poprawność (domyślnie 0). Przyznawane tylko gdy `correct` jest `true`. |
| `timeBonusMax` | number | nie | Maksymalna premia za czas (domyślnie 0). Liczona tylko przy `correct: true`. |
| `explanation` | string | tak | Wyjaśnienie pokazywane w debriefie. |
| `source` | string | tak | Źródło (np. „ERC 2025 / PRC, rozdział …”). W atrapie: jawny placeholder. |

### 2.6. Obiekt `timeout`

| Pole | Typ | Opis |
|---|---|---|
| `critical` | boolean | Czy brak decyzji w tym kroku jest błędem **krytycznym** (domyślnie `false`). Decyduje wyłącznie o tym, czy omówienie pokaże czerwony komunikat krytyczny. **Nie wpływa na zaliczenie:** koniec czasu w dowolnym kroku zawsze daje „Niezaliczony” (reguła `PASS_RULE.timeoutFails`). W makietach `true` ma tylko krok 1 (N9). |
| `points` | number | Zwykle 0. |
| `explanation` | string | Wyjaśnienie w debriefie. |
| `source` | string | Źródło tego wyjaśnienia. |
| `criticalLabel` | string | Nazwa błędu krytycznego na ekranie „Czas na decyzję minął” (gdy `critical: true`). |
| `consequence` | string | Opis zmiany stanu/parametrów pokazywany na ekranie końca czasu. |

### 2.7. Karta wiarygodności (`credibility`)

Pokazywana na ekranie „Karta wiarygodności” (z omówienia, z karty leku). Wszystkie pola są tekstami do wyświetlenia.

| Pole | Typ | Opis |
|---|---|---|
| `cardVersion` | string | Wersja karty, np. `0.1`. |
| `cardStatus` | string | `szkic` / `w recenzji` / `zweryfikowany` / `opublikowany` / `do aktualizacji` / `wycofany`. |
| `guidelines` | string | Zawsze „Oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału” (nigdy „zgodne z ERC”). |
| `guidelineChapter` | string | Rozdział wytycznych, np. „rozdz. [x]”. |
| `drugList` | string | „Dz.U. 2025 poz. 576, zał. 1 pkt 31”. |
| `drugListLp` | string[] | Pozycje (Lp.) wykazu leków użyte w scenariuszu. |
| `team` | string | Zespół P/S. |
| `teamRole` | string | Rola w zespole (kierownik / członek). |
| `reviewers` | `{ name, role }[]` | Recenzenci. Do czasu pisemnej zgody `name` = „[imię i nazwisko — po przeglądzie prawnym]”, `role` = „recenzja merytoryczna materiału edukacyjnego (ratownik medyczny / lekarz)”. |
| `reviewDate` | string | Data ostatniego przeglądu (lub „— (przed recenzją)”). |
| `nextReviewDate` | string | Data następnego przeglądu. |
| `unverified` | string[] | Lista pozycji niezweryfikowanych (pokazywana na żółtym tle). |

Przykład: `als-makieta-01.json`.

---

## 3. Punktacja (obowiązująca w silniku)

Dla każdego kroku (wybór opcji albo timeout):

1. **Poprawna decyzja** (`correct: true`):  
   `punkty = points + round(timeBonusMax * pozostałyCzasMs / (timeLimitSec * 1000))`.  
   Premia jest proporcjonalna do niewykorzystanego limitu: natychmiastowa poprawna decyzja daje pełną premię, decyzja w ostatniej chwili — ok. 0.
2. **Błędna decyzja** (`correct: false`): 0 punktów i **0 premii za czas**, nawet gdy wybór był szybki.
3. **Timeout**: traktowany jak decyzja z `correct: false`; punkty z `timeout.points` (zwykle 0), bez premii.
4. **Błąd krytyczny** (`critical: true` przy opcji albo przy `timeout`): krok daje 0 punktów, scenariusz jest **niezaliczony**, a omówienie pokazuje czerwony komunikat z wyjaśnieniem. Błąd niekrytyczny (także brak decyzji z `timeout.critical: false`) pokazuje zwykłe „Dlaczego” ze źródłem.
5. **Zaliczenie** (reguła z recenzji merytorycznej, N8/N9, 2026-12-05; w kodzie `PASS_RULE` w `js/config.js`, liczy `js/scoring.js`). „Zaliczony” tylko gdy **jednocześnie**: (1) nie ma błędu krytycznego, (2) w całym scenariuszu jest najwyżej **jeden** błąd niekrytyczny (`maxNonCriticalErrors: 1`), (3) w żadnym kroku nie ma braku decyzji (`timeoutFails: true`; kroki niewykonane po przerwaniu to też brak decyzji). Wynik pokazywany jako „X z N decyzji trafnych”, z dopiskiem „Próg dydaktyczny, nie wymóg żadnego towarzystwa naukowego.” (tekst w `PASS_RULE.note`). Przykłady dla 3 kroków: 3/3 — zaliczony; 2/3 z jednym błędem niekrytycznym — zaliczony; 2/3 z brakiem decyzji w kroku 3 — niezaliczony (bez czerwonego komunikatu, gdy `timeout.critical: false`); 1/3 i 0/3 — niezaliczony; błąd krytyczny przy 2/3 — niezaliczony. Suma punktów jest pokazywana osobno (`zdobyte / maksimum na przebytej ścieżce`). Maksimum kroku to `points + timeBonusMax` najlepszej poprawnej opcji w tym węźle.

---

## 4. Przebieg w aplikacji

1. Użytkownik czyta kartę wezwania i parametry startowe **bez odliczania**.
2. Po „Start” silnik wchodzi w węzeł `startNodeId` i dopiero wtedy zaczyna się limit tego kroku.
3. Timer jest stale widoczny. Progi wizualne (nie wpływają na punktację): „uwaga” przy ≤ 10 s **tylko gdy limit kroku ≥ 20 s**; „krytycznie” przy ≤ 5 s.
4. Wybór opcji albo upływ czasu przenosi do wskazanego węzła. Gdy następny węzeł ma `type: end`, następuje debrief i zapis wyniku w `localStorage` (bez konta, bez wysyłania).
5. Upływ czasu pokazuje ekran „Czas na decyzję minął” (zegar następnego kroku stoi, dopóki użytkownik nie stuknie „Dalej”).
6. Pauza (`engine.pause()`) zatrzymuje zegar i jest odnotowana w omówieniu; nie daje dodatkowego czasu ani premii. `engine.serialize()` + `createEngine(sc, { restore })` pozwala wznowić przerwaną sesję (wznawia się zatrzymana).

---

## 5. Zasady redakcyjne dla autorów treści

- Maksimum 4 opcje w węźle; teksty opcji możliwie zbliżone długością (długa „poprawna” zdradza odpowiedź).
- Nie umieszczać w etykiecie opcji adnotacji dla recenzenta ani znacznika poprawności.
- Każde wyjaśnienie ma wypełnione pole `source`.
- Wartości parametrów i opisy muszą być spójne z przejściami grafu.
- Scenariusz-atrapa musi pozostać wolny od treści medycznych.

Przykład kompletnego pliku: `atrapa.json`.

---

## 6. Pola recenzji (opcjonalne, od v0.6.0; eksport scenariuszy 01–08 od recenzenta)

Silnik ich nie używa do oceny. Interfejs pokazuje je w trybie testowym (status `testowy`). Wszystkie są opcjonalne, plik bez nich jest poprawny.

**Scenariusz:** `reviewStatus` (np. „DO WERYFIKACJI MEDYCZNEJ” — pokazywany w banerze razem z `banner`), `cardFile`, `cardVersion`, `categoryProposal`/`categoryNote`, `estimatedMinutesNote`, `openPoints[]` (identyfikatory otwartych punktów), `proposalItems[]` (lista PROPOZYCJI redakcyjnych), `guidelinesBasis`, `passRule` (lustro `PASS_RULE`; aplikacja używa własnego z `config.js`), `debrief` `{summary | points[], source, criticalErrors, humor}` (pokazywane w omówieniu dosłownie; `humor` to wskazówka redakcyjna i nie jest wyświetlana).
**Węzeł:** `situation`, `question` (składniki `description`), `timeLimitMissing`, `timeLimitProposalSec` (propozycja karty, **nie stosowana** jako limit), `timeLimitOpenPoints[]`, `openPoints[]`, `proposal` (bool), `reviewNote`, `missingOptions[]` (opcje, których nie podano w karcie).
**Opcja:** `grade` („poprawna” / „błąd niekrytyczny” / „błąd krytyczny”), `explanationOrigin` (`card` / `derived` / `missing`), `explanationMissing`, `openPoints[]`, `proposal` (bool), `reviewNote`, `effect` (kierunek zmiany parametrów, np. `{"rr": {"trend": "down"}, "valuesMissing": true}`; silnik ignoruje, omówienie pokazuje jako informację).
**`timeout`:** `openPoints[]`, `reviewNote`, `criticalValueSource`. **`credibility`:** `sourceDivergences[]`, `guidelinesNote`, `guidelinesFormulaNote` (pokazywane na karcie wiarygodności).

Znaczniki w interfejsie: przy opcjach w trakcie gry tylko „PROPOZYCJA” i identyfikatory otwartych punktów (nie ujawniają oceny); `reviewNote`, `grade` i `explanationOrigin` dopiero w omówieniu, w rozwijanych „Uwagach recenzji”. Teksty uzasadnień, także zaczynające się od „[BRAK UZASADNIENIA W KARCIE…” i „[Wyprowadzone…”, są wyświetlane dosłownie.

**Silnik a wynik:** `snapshot().passed` liczy `scoring.js verdict()` z `PASS_RULE` (jedno źródło prawdy; test zgodności w `testy/run-v060.mjs`).


## Pola eksportu v2 używane przez UI (od v0.6.0)

- `sourceFormula` `{short, full, variant, doi}` (scenariusz): krótka formuła (briefing, karta), pełna (karta wiarygodności, ekran „Źródła”), `variant` (`ERC` | `6.1` | `6.2` | `6.3` | `A` | `B`; steruje etykietą T17), `doi` (tekst albo `null`; **zawsze tylko tekst, bez linku**). Aktywne linki (CC BY) powstają wyłącznie z adresów `https://` w `full`. Brak pola: krótka = `credibility.guidelines`, ekran „Źródła” pokazuje lukę.
- `simplified`, `simplifiedNote` (scenariusz): widoczny znacznik „wersja uproszczona” i notka na briefingu, w omówieniu i na karcie; `debrief.simplified` — zdanie w podsumowaniu.
- `options[].didacticChoice` + `debrief.didacticChoices[]` `{step, option, text}`: w omówieniu informacja „Wybór dydaktyczny scenariusza” przy kroku i lista w podsumowaniu.
- `options[].doseOrigin` + `debrief.doseNote`: w omówieniu „Pochodzenie dawki” przy kroku i notka o dawkach w podsumowaniu.
- `passRule.note` w pliku scenariusza NIE jest wyświetlane; dopisek przy werdykcie to zawsze `PASS_RULE.note` z `js/config.js`. Z `debrief.source` UI wycina końcowe zdanie „Próg dydaktyczny …” (jedno źródło prawdy).
- `index.json`: `withheld: true` (z `hidden: true`) — scenariusz zostaje w repo, ale nie wchodzi na listę i nie otwiera się z bezpośredniego adresu.
- Wynik (`zrm-trener-results-v1`): `runId` — unikalny identyfikator przebiegu; `saveResult` jest idempotentne po `runId`, a odczyt scala dawne duplikaty (scenariusz + start + koniec).
- `config.js` `PASS_RULE.criticalEndsScenario` (domyślnie `true`): czy opcja krytyczna kończy scenariusz zgodnie z `next` opcji (jak w makietach). `false` → po błędzie krytycznym scenariusz idzie do następnego kroku. Pozostałe kroki po zakończeniu na błędzie krytycznym są „nieosiągnięte (scenariusz zakończony błędem krytycznym)” — nie „brak decyzji” i nie timeout (`verdict().unreached`).

## 7. Format rozszerzony — nowe typy kroków (od karty 09, gałąź `feature/karta-09-silnik`)

> **Status:** silnik i UI na gałęzi roboczej. Karta 09 nie jest w `index.json` ani w precache SW — otwiera ją
> wyłącznie tryb deweloperski: `?dev=09` (opcjonalnie `&wariant=B`, `&limity=propozycja`, `?dev=0` wyłącza).
> W tym trybie widać baner „Tryb deweloperski · makieta, niezatwierdzona klinicznie”, a wynik **nie** trafia do
> Postępów, powtórek ani dziennego licznika. Plik: `scenarios/dev/09-zaostrzenie-pochp-v3.json` (kopia 1:1 karty).

Scenariusz jest „rozszerzony”, gdy ma którykolwiek węzeł innego typu niż `decision`/`end` albo `deteriorationLadder`.
Karty 01–08 nadal idą starą ścieżką silnika (bez zmian w zachowaniu i punktacji).

### 7.1. Wspólne pola kroków interaktywnych

`type` ∈ `assessment | auscultation | oxygenTherapy | drugSelection | checklist | handover`. Wymagane: `id`, `type`,
`description` **albo** `question`, `next` (lub `finish.next`), `timeLimitSec` (liczba albo `null` + `timeLimitMissing: true`).
Opcjonalne: `stepTitle`, `situation`, `params` / `paramsByVariant`, `timeout`, `deterioration`, `explanation`, `source`.

`groups: [{ id, label, required, missingCritical }]` (assessment, auscultation, drugSelection):
- każda pominięta **wymagana** grupa = jeden błąd niekrytyczny; `missingCritical: true` → błąd krytyczny;
- grupy niewymagane i dodatkowe kliknięcia nie mają konsekwencji;
- wymagana grupa musi mieć co najmniej jedną akcję/punkt (walidator);
- debrief wypisuje grupy wykonane i pominięte.

Ocena kroku: lista błędów `{severity, label, explanation, stageDelta}`; krok jest poprawny bez błędów,
krytyczny przy ≥1 błędzie krytycznym; `nonCriticalErrors` sumuje się do reguły zaliczenia (`maxNonCriticalErrors`).

### 7.2. `assessment` — pomiary równoległe
- `actions: [{ id, label, group, delaySec, reveals: [paramId], required?, result? }]`.
- Akcje działają równolegle (pasek postępu `role=progressbar`); licznik kroku biegnie dalej.
- Parametr bez pomiaru: „nie zmierzono”. Odsłonięty parametr zostaje widoczny do końca scenariusza (wartość żyje dalej).
- Gdy dwie akcje odsłaniają ten sam klucz, wygrywa ta, która skończy się wcześniej.
- Nowy pomiar ogłaszany przez `aria-live="polite"` („Zmierzono. …”).
- Pomiar w toku w chwili końca kroku (timeout albo „Zakończ badanie”) jest **utracony** i liczy się jako niewykonany.
- `monitorHidden: true` w reocenie: poprzednie wartości jako „poprzedni pomiar”, do ponownego zmierzenia.
- `skipGrade`: gdy nic nie zrobiono, jeden błąd tej wagi zamiast błędów za grupy.
- `backgroundDrift`, `paramsAfterIfMissingRequired`, `deterioration.everySec`: zob. 7.8.

### 7.3. `auscultation` — osłuchiwanie (bez podpowiedzi)
- `points: [{ id, label, view: "front"|"back", group, required, anatomy?, finding | findingByVariant, audio? }]`, `views`, `scoring`.
- **Ratownik nie widzi pól osłuchiwania ani ich nazw przed przyłożeniem.** UI pokazuje samą anatomię (`js/screens/anatomy-svg.js`: przód i tył,
  przełącznik Przód/Tył), bez okręgów, numerów, podświetleń i listy punktów. Strefy trafień (`ausk-<id>`) są **niewidoczne** i leżą w `js/anatomy.js`
  (JSON nie ma współrzędnych): promień 15 j. rysunku 200×200 ≈ 54 px przy 360 px szerokości (≥ 48 px). Punkt ≠ strefa w JSON: id muszą zgadzać się z `points`.
- Dotyk (albo Enter/spacja przy kursorze sterowanym strzałkami: krok 10 j. viewBox 400, Shift = 30) → silnik `tapAt(view, x, y)` stawia
  znacznik stetoskopu **dokładnie w miejscu dotyku** (36 dp; trafienie: pełna tarcza z ✓, poza strefą: kreskowana z ×; starsze przyłożenia mniejsze).
  Trafienie = najbliższy środek w promieniu strefy → punkt osłuchany, na ekranie `finding` (w kroku 3s `findingByVariant`) + lista „Osłuchane:” (tylko osłuchane).
  Poza strefą: znacznik bez opisu medycznego, **zbędne kliknięcie bez konsekwencji** (`extraClicksPenalty: 0`). Tekst chybienia: `node.ui.missOutsidePoint` (karta 09: „To nie jest typowe miejsce osłuchiwania płuc.”). Po trafieniu: nazwa punktu i `finding` / `findingByVariant` (`node.ui.onHit` to wskazówka redakcyjna).
- `clickPoint(id)` zostaje (testy silnika). Wynik kroku: `details.heardIds`, `details.taps[{view,x,y,id|null}]`, `details.extraTaps`.
- Omówienie (dopiero po kroku): **mapa punktów** — osłuchane (koło ✓), pominięte wymagane (kwadrat !), pominięte nieobowiązkowe (koło kreskowane),
  przyłożenia poza strefami (×) + legenda (kształt, ikona i kolor).
- Dostępność: rysunek to jeden obszar `role="application"` z opisem (strzałki + Enter), nazwy dopiero po przyłożeniu w `aria-live`; **pełna dostępność dla czytnika ekranu bez podpowiedzi jest otwarta**.
- Ocena: grupa wykonana, gdy trafiono wszystkie jej wymagane punkty (bez wymaganych: dowolny). Brak jakiegokolwiek trafienia = pominięcie kroku (jeden błąd, `scoring.allMissingCritical` → krytyczny);
  `scoring.missingRequired` — częściowy brak = jeden błąd. `nextByVariant: { A, B }` — rozgałęzienie po wariancie.
- Rysunek: własny (domyślnie) albo szkic Projektanta v4 w trybie dev `&rysunek=projektant` (`scenarios/dev/grafika/klatka-*-v4.svg`; strefy czytane z `circle.zk-hit` grup `ausk-*`,
  `.zk-dot`/`.zk-num` ukryte klasą `zk-tryb-test`). Podmiana na v5 = podmiana plików (te same id i współrzędne).

### 7.4. `oxygenTherapy` — tlen (pokrętło)
- `flowSelection.values` / `devices[].flowRange.values`: dyskretna lista wartości pokrętła (karta 09: 0, 1, 2, 3, 4, 5, 6, 7, 9, 12, 15, 25 l/min). Nigdy nie wpisana w kod.
- UI (spec. Projektanta v2): **tarcza o N pozycjach** (0 u góry, zgodnie z ruchem wskazówek, odstęp co indeks), przyciski − (lewy) i + (prawy) 48 dp,
  `role="slider"` (`aria-valuenow` = indeks, `aria-valuetext` „N litrów na minutę”), klawiatura (strzałki, Home/End), segment tarczy jako dodatkowy cel. Start na 0
  po wyborze sposobu podania, zatwierdzenie przy 0 możliwe. Bez stref koloru, bez oznaczeń zakresów. Przy nebulizacji: „Lek wybierzesz w kroku 3.”
- Nie ma `drivingGas`: parametry z pasma przepływu. `deviceOrder.mode: "randomPerAttempt"` — kolejność trzech sposobów losowana raz na podejście.
- `devices[]: { id, label, deviceGrade, deviceStageDelta, flowBands: [{ min, max, values?, severity, stageDelta, paramsAfter, paramsAfterByVariant?, paramsLater? }] }`;
  każda wartość pokrętła należy do dokładnie jednego pasma (walidator). Ocena = gorsza z `deviceGrade` i pasma.
- `confirm.label`, `confirm.readjust`. Opóźnienie monitora po zmianie tlenu (≈20 s): `engineRules.monitorDelayAfterOxygenSec.value` — nowe wartości widać już w tym samym kroku po upływie czasu; reszta opóźnienia przechodzi do następnego kroku, gdy `spillToNextStepIfClosedEarly` nie jest `false`. Stosowane tylko, gdy pole `value` istnieje. UI nie wyświetla komunikatu o opóźnieniu monitora (uwagi Projektanta v1): uczeń widzi tylko, że wartości na monitorze się zmieniają.
- Butla z reduktorem (`tlen/manifest.json` → `butla`, viewBox 260×440) pojawia się po wyborze sposobu podania; obrót pokrętła i okienko wartości ustawia aplikacja (id z prefiksem). Pokrętło w stopce bez zmian.
- Karty sposobów podania: rysunki z `scenarios/dev/grafika/tlen/manifest.json` (klucz = `devices[].id`; patrz 7.12), `role="radio"`, ≥ 48 dp, bez wybranej karty na starcie. Pokrętło i „Zatwierdź ustawienie” są w stałej stopce u dołu ekranu.

### 7.5. `drugSelection` — leki
- `items: [{ id, label, group?, correct, neutral?, errorSeverity?, stageDelta?, paramsAfter?, doseStep?, doseStepPending?, doseStepMissingReason?, concentration?, concentrationConfirmed? }]`,
  `noSelection: { grade, stageDelta, paramsAfter?, … }` (nic nie podano: jeden błąd + `paramsAfter`). `selection.enforceOnScreen: false` — brak limitu kliknięć na ekranie; `selection.scoringMaxItems` — limit tylko w ocenie (przekroczenie = jeden błąd niekrytyczny `overLimit`; waga otwarta, P09-24). Legacy: `selection.maxItems` blokuje wybór na ekranie, o ile `enforceOnScreen` nie jest `false`.
- Wybór ampułki, potem podkrok dawki/drogi (opcje w kolejności losowej, stałej w obrębie podejścia). Lek bez wybranej dawki nie jest podany. Wybory ostateczne.
- `doseStepPending: true` (+ `doseStepMissingReason`) — lek poprawny bez podkroku dawki (budezonid, P09-10). `doseStep.singleOption` (hydrokortyzon 200 mg) — jedna opcja, nadal wymagana.
- **Parametry po lekach**: silnik czyta `engineRules.paramsAfterMerge` (albo `nodes.krok-3.paramsAfterMerge`). `mode: "closestToFavorable"` (alias `"bestFavorableTrend"`): gdy w `paramSchema` jest `favorable: { toward: [min, max] }` (albo `{ toward: "up"|"down" }` / skrót `"up"`/`"down"`), wygrywa wartość bliższa celowi. `tieBreak: "laterDrug"` — przy remisie późniejszy lek. Dla ciśnienia `favorable.component: "systolic"` / `parse` bierze pierwszą liczbę przed `/`. Bez pola `favorable` zostaje reguła awaryjna: skrajna wartość w kierunku trendu, przy sprzecznych kierunkach — późniejszy. Trend `none` niczego nie nadpisuje. Wartości celu podaje karta, nie kod;
  po błędzie — `paramsAfter` ostatniego błędu. Dawka i krok-3 prowadzą do `krok-3r`.
- **Stężenie**: pole `concentration` to czysty tekst; pokazujemy je tylko przy `concentrationConfirmed: true`, w przeciwnym razie „Stężenie: do potwierdzenia” (panel wybranego leku).
- **UI (ampularium v2, spec. Projektanta):** torba z ampułkami w siatce 3 kolumn (opakowanie: ampułka / ampułka 10 ml / fiolka / ampułkostrzykawka), osobna zakładka „Kieszeń z tabletkami” (`kieszen: "tabletki"` w JSON). Pozycje z `items` bez rysunku w zestawie (`kieszen: "poza_v2"` albo brak w JSON; `neutral: true` jest poza listą) NIE znikają: trafiają do sekcji „Pozostałe pozycje” z neutralnym rysunkiem zastępczym (`manifest.neutralny`) i są oceniane jak każda pozycja karty. Kolejność losowana raz na podejście (ziarno `bag:<startedAt>`), salbutamol (`lp-42n`, `lp-42i`) zawsze sąsiaduje w jednym rzędzie (spec. §5). Na ekranie nie ma limitu, licznika „z N”, wyszukiwarki ani wskazania poprawnej pozycji; półka „Wybrane: N” i żetony (bez ×, bo wybory są ostateczne). Dalej: „Dalej: dawka i droga podania” → podkrok dawki z rozwijanym „Szczegóły” (z `szczegoly` w JSON) i „Wróć do wyboru ampułek”. Etykieta na ampułce = `nazwa` z JSON-a ampularium (postać tylko gdy JSON podaje `rozroznienie_formy`); procent (stężenie w rozumieniu `bagNotes.concentrationRule`) tylko przy `concentrationConfirmed` (kopia ampularium albo pozycja karty) albo przy nazwie standardowej „Sodu chlorek 0,9%”. Warunek z karty (np. „po teletransmisji EKG i konsultacji”) nie jest dopisywany na opakowaniu; debrief pokazuje `items[].label` z karty. Zatwierdzone etykiety z procentem: „Glukoza 20%”, „Glukoza 5%”, „Sodu wodorowęglan 8,4%”, „Magnezu siarczan 20%, 2 g/10 ml”. Gdy manifestu brak: zwykła lista tekstowa (bez wyszukiwarki i licznika).
- **UI (zasada prawnika):** na przyciskach i grafikach tylko nazwy substancji, bez nazw handlowych, logotypów i ®.

- Lista kontrolna w omówieniu (build 84): `groups[].doseOptions: [{ item, option }]` — punkt jest zaliczony tylko wtedy, gdy podana pozycja i wybrana opcja podkroku pasują do jednej z par. `option: null` dotyczy leku bez podkroku dawki. Pole z JSON-a karty ma pierwszeństwo przed tabelą `DOSE_OPTIONS` w `js/dose-options.js`. Bez mapowania zalicza się wyłącznie jedyna poprawna opcja podkroku. Zmienia tylko listę w omówieniu, nie punkty ani `stageDelta`. Pole obsługują także grupy kroku `checklist`, gdzie odnosi się do `choiceStep`.

### 7.6. `checklist` i `handover`
- `checklist`: `items`, `requiredItemIds`, opcjonalny `subtype` (`history`, `homeAdvice`). Brak wymaganej pozycji = błąd
  niekrytyczny; dystraktor z `errorSeverity` i bez `harmful: false` = błąd tej wagi.
- `handover`: `schemaOptions` (np. ATMIST/SBAR/luźny), `elements` (jak `items`). Brak schematu = błąd.
- Oba typy nie przesuwają drabiny pogorszenia.

### 7.7. `paramsAfter`, warianty i `paramsLater`
- `paramsAfter` nakłada się na parametry **następnego** kroku (strzałka i „wzrost/spadek” wg `trend`); zmienia też parametry ukryte.
- **`paramsAfterByVariant: { A, B }`** działa w każdym kroku i opcji (pasmo, dawka, opcja decyzji, węzeł); `afterFor(obiekt, wariant)` wybiera mapę, gdy brak wariantu — `paramsAfter`.
  Walidator (`validateAfterMaps`) sprawdza klucze wariantów i parametry.
- **`assignmentMode: "randomAtStart"`** (`courseVariants`): wariant A/B losowany raz na starcie próby i zapisany w wyniku (`variantMode`); w dev `&wariant=A|B` wymusza.
- `paramsLater`: zmiana opóźniona — przy wejściu w krok po następnym.
- Parametry **oceny** (np. AVPU) są w `assessmentSchema` (osobno od `paramSchema`; nie jest to wartość na monitorze, tylko wynik oceny). W UI wynik AVPU jest żetonem (`assess-avpu`) w przycisku akcji „Ocena przytomności”, a nie wierszem pod monitorem.

### 7.8. Drabina pogorszenia (`deteriorationLadder`) i ścieżka ALS
- `stages: [{ id, label, params, node? }]`; etap z `node` (karta 09: etap 3 → `nzk-1`) = NZK.
- `transitions: { bladKrytyczny, bladNiekrytyczny, timeout, bezczynnoscCoEverySec }` (liczby ≤ 0).
- Na krok przypada jedno przesunięcie: najgorszy `stageDelta` z błędów kroku (`stageDelta` opcji ma pierwszeństwo).
  Pominięcie całego kroku = jeden błąd o wadze najcięższego pominiętego wymagania (`engineRules.stepOmission.oneErrorPerOmittedStep`, P09-3); częściowy brak w krok-1/1b = jeden błąd na brakującą grupę wymaganą. NZK w trakcie kroku po błędzie krytycznym (już popełnionym, nie po pominięciu) w każdym typie kroku, gdy `engineRules.deteriorationLadder.nzkMidStepInEveryStep` nie jest `false` i `nzkMidStepOnlyOnCritical` nie jest `false` (P09-21).
  Niekrytyczne błędy w `krok-4`/`4b` prowadzą do `krok-5`; scenariusz kończy się tylko krytycznym pozostawieniem pacjentki w domu.
  Zwłoka: 3 okresy `everySec` = 1 etap, liczone przy zamknięciu kroku. Etap 1–2 nakłada swoje `params` na węzeł.
- `variantParamsOverStage: ["bol", ...]` (pole kroku, opcjonalne): po nałożeniu `params` etapu drabiny (etap ≥ 1, poza NZK) wymienione parametry wracają do wartości `paramsByVariant[wariant]` tego kroku, jeśli krok ma je dla bieżącego wariantu; pozostałe parametry zostają z etapu. Bez pola zachowanie bez zmian. Walidacja: niepusta lista nazw parametrów i obecne `paramsByVariant`. Przeznaczenie: karta 10, krok-2r, `["bol"]` (decyzja Pawła, pytanie 3). Tymczasowo, dopóki JSON karty 10 nie ma tego pola, silnik stosuje wyjątek dla `kolka-01` / B / `krok-2r` / `bol` (TODO: usunąć po scaleniu JSON).
- Po dojściu do etapu NZK silnik przechodzi do `nzk-1` → `nzk-2` → `nzk-3` (`branch: "nzk"`), które są oceniane jak decyzje.
  Po NZK scenariusz jest **niezaliczony** (`passRule.afterArrestFails`, domyślnie `true`).

### 7.9. Liczba kroków N („Krok X z N”)
_Uwaga UI (uwagi Projektanta v1): w trybie gry numer i N nie są pokazywane — nagłówek ma tylko nazwę kroku z `stepTitle` (bez „Krok N ·” i „(wariant X)”). Silnik nadal je liczy (testy, eksport)._
- Karty 01–08: liczba węzłów `decision` (bez zmian).
- Format rozszerzony: N = kroki już zagrane + najdłuższa ścieżka z bieżącego węzła do `koniec` **bez** węzłów ALS.
  Na starcie karty 09: 11 (transport), na ścieżce domowej 9; po NZK: kroki do NZK + 3. Węzły ALS liczą się tylko po osiągnięciu.
  Wcześniejsze zakończenie (np. `krok-4` c/d → `koniec`) daje mniejsze N.

### 7.10. Walidacja
`validateScenario` przyjmuje nowe typy i odrzuca złe dane czytelnym komunikatem z identyfikatorem węzła, np.
„Węzeł „krok-2”, „nasal”: przepływ 0 należy do kilku pasm flowBands.”, „Węzeł „krok-1”, akcja „a-pulsoksymetr”: parametr „spo3” nie istnieje w paramSchema.”,
„deteriorationLadder: etap 3 wskazuje nieistniejący węzeł „nzk-9”.” Testy: `testy/run-karta09.mjs`.

### 7.11. Tryb dev (`?dev=09`), limity, testy
- `?dev=09` (karta poza `index.json`, baner „makieta, niezatwierdzona klinicznie”), `&wariant=A|B`, `&limity=propozycja` (limity z `timeLimitProposalSec`; bez tej flagi kroki bez licznika), `&rysunek=projektant`, `?dev=0` — reset.
  Wyniki dev nie trafiają do Postępów, recenzji ani licznika dziennego.
- Rola gracza (`playerRole`) na briefingu. Teksty wewnętrzne (`description`, znaczniki `[PROPOZYCJA…]`, `P09-xx`, „limit ustali recenzent”, „wariant A/B”) są ukryte w widoku ucznia (`studentText`); baner dev zostaje. Wynik debriefu jest widokiem testowym i może je pokazywać.
- **Monitor (zwarty, v1):** `js/screens/monitor.js`. Pasek przyklejony pod nagłówkiem węzła (~150 dp z linią informacji): wiersz 1 — HR, SpO₂, EtCO₂; wiersz 2 — RR i ciśnienie („sys/dia (MAP)”, MAP liczone w UI, tylko do wyświetlenia). Role pól wg `id` parametru w `paramSchema` (`tetno`, `spo2`, `etco2`, `oddech`, `rr`). Trend = strzałka + „było N”; nie samym kolorem. Dotknięcie otwiera pełny monitor (`role=dialog`, krzywe schematyczne `aria-hidden`, Esc i „Zwiń do paska”, fokus wraca na pasek). Zawsze widoczne: „SYMULACJA – wartości fikcyjne”; pod paskiem krótka informacja (`T.MON_SHORT`, zapasowa `T.MON_SHORT_ALT` na wąskim ekranie); pod rozwiniętym monitorem i w „Źródła i licencje” pełna klauzula (`T.MON_CLAUSE`).
- Pasek jest `sticky` (statyczny przy wysokości okna < 640 dp lub rozmiarze tekstu ≥ 130%). Wysokość stopki i paska steruje `scroll-padding`.
- `testy/run-v060.mjs` na dowolnym katalogu: `ZRM_REPO=/ścieżka/do/pwa PWA_URL=… node testy/run-v060.mjs`.

### 7.12. Grafiki podmienne (`scenarios/dev/grafika/`)
Rysunki są pobierane w czasie działania (nie są w precache SW) i wymieniane **samymi plikami** — kod nie zmienia się.
- **Aktualny zestaw: realistyczny v3** (ampularium-spec-v3.md). Poprzednie: `ampularium/manifest-v2-plaski.json`, `tlen/manifest-v1-plaski.json` (do podmiany jedną kopią pliku).
- `ampularium/manifest.json`: `style` (wspólny arkusz CSS ładowany raz; gdy `null` — arkusze z plików SVG), `neutralny` (szablon rysunku zastępczego), `substancje` (JSON ze spec. Projektanta), `wysokoscAmpulkiDp`, `opakowania.<klucz>` → `plik` oraz `etykieta` (parametry pola napisu: `dostepne` szerokość w jednostkach rysunku, `smax`/`smaxWiele`/`smin` rozmiary czcionki, `przerwa`). Położenie pola napisu (`cx`, `cy`, pionowo) jest czytane z przykładowego `<text class="op-nazwa">` w każdym szablonie SVG, więc wersja v3 z innym viewBox/geometrią wymaga tylko nowych plików i nowych parametrów w manifeście. Napis jest mierzony i skalowany tak, by się mieścił (bez nazw handlowych, logo i ®).
- `tlen/manifest.json`: `sposoby.<id urządzenia z karty>` → plik SVG (kaniule v3, maska z rezerwuarem v4, nebulizator v4), `butla` → butla z reduktorem v3.
- SVG są wstawiane inline z unikalnym prefiksem id na instancję (test: brak duplikatów id i zerwanych `url(#…)`); motyw ustala przodek `[data-mode]`; `<style>` jest przenoszony raz do `<head>` (tryb ciemny: nadpisania `[data-mode="dark"] svg.op`).

### 7.13. Losowa kolejność odpowiedzi (od 0.8.4)
Kolejność listy do wyboru jest **tylko prezentacją**: mieszana (Fisher–Yates, `js/shuffle.js`) przy każdym wyświetleniu kroku, a ocena idzie zawsze po `id` opcji/pozycji (nigdy po indeksie na ekranie). Litery A–D przy decyzjach to numeracja pozycji na ekranie.
- Mieszane: opcje `decision` (karty 01–10), pozycje `checklist` (wywiad, zalecenia), `handover` (schematy i elementy), akcje `assessment` (pomiary), menu „Jak badasz?”, opcje dawki, układ torby (zasady blokowe z `kolejnosc()` bez zmian), pytania quizu z wyborem.
- Wyjątki (zostają w kolejności z karty): kroki z polem `fixedOrder: true` (albo `optionOrder: "fixed"`, `shuffleOptions: false`); opcje z `pinLast: true` albo etykietą „żadne z powyższych” / „wszystkie powyższe” — mieszane są pozostałe, a te stoją na końcu. Quiz Prawda/Fałsz ma stałą kolejność.
- `deviceOrder.mode = randomPerAttempt` (krok tlenu) zostaje bez zmian: kolejność kart sposobu podania losowana raz na podejście. Pokrętło przepływu to skala liczbowa (kolejność rosnąca).

### 7.14. Reguła `paramsAfterCombos` (od 0.8.4, karta 09 v5)
Pole węzła `drugSelection` (tablica) opisujące **efekt kombinacji leków** na parametry po kroku. Specyfikacja: `eksport-dla-defibrylatora/2026-12-15/spec-regula-paramsAfterCombos.md` (Doktor House; decyzja recenzenta z 2026-12-15, P09-50 wariant B). Silnik: `applyParamsAfterCombos` w `js/interactive.js`, wywoływane w `evalDrugs`.
- Kombinacja: `{ id, allOf: [[id, id…], [id…]], paramsAfterByVariant | paramsAfterVariantB | paramsAfter, message? }`; pola opisowe (`label`, `condition`, `didacticChoice`, `openPoints`…) silnik pomija. **Kolejność w tablicy = priorytet** (v5.1: kombinacja z trzema lekami musi stać przed kombinacjami z dwoma, bo te pasują także przy trzech lekach).
- Działa **po** zwykłym łączeniu parametrów (`paramsAfterMerge`), **tylko** gdy w kroku nie ma błędnej ampułki ani błędnej dawki i podano poprawnie co najmniej jeden lek (to samo `okItems`, co dla `painRule`); `painRule` liczy się dopiero po niej.
- Kombinacja pasuje, gdy z **każdej** listy `allOf` podano poprawnie (ampułka `correct: true` i, jeśli jest podkrok dawki, dawka o ocenie „poprawna”) co najmniej jedną pozycję; kolejność podania nie ma znaczenia; dwa leki z jednej listy liczą się jak jeden (bez kary i bez dodatkowego efektu). Przy kilku pasujących wygrywa pierwsza w tablicy.
- Wartości kombinacji dla bieżącego wariantu (`afterFor`: `paramsAfterByVariant[v]` → `paramsAfterVariantB` → `paramsAfter`) nadpisują wynik pole po polu; pola nieobecne w kombinacji zostają z łączenia. Brak pasującej kombinacji = zachowanie jak dotąd. Silnik bez reguły ignoruje pole.
- Walidacja (`validateInteractive`): tylko w `drugSelection`, jako tablica; kombinacja ma `id` i `allOf` z co najmniej 2 listami; każde id istnieje w `items` i ma `correct: true`; jest `paramsAfter` / `paramsAfterByVariant` / `paramsAfterVariantB`; klucze parametrów istnieją w `paramSchema`/`assessmentSchema`.
- **`message` (opcjonalne, od karty v5.1; spec `spec-regula-paramsAfterCombos-v5.1.md`)**: tekst pasującej kombinacji trafia do zapisu kroku jako `statusText` (`engine.js`, zapis kroku), tylko gdy w kroku nie ma błędnej ampułki ani dawki, bez wpływu na ocenę i niezależnie od wariantu A/B. Tekst z JSON bez zmian. UI (`scenario.js`, `placeStatusText`) pokazuje go w istniejącym dymku stanu pacjenta (`.patient-bubble`, `role="status"`, `aria-live="polite"`) tuż pod pytaniem następnego kroku; znika po zamknięciu tego kroku. Walidacja: `message` musi być niepustym tekstem.
- **`carryForward` (opcjonalne, od karty v5.2; spec `spec-regula-paramsAfterCombos-v5.2.md`)**: niepusta tablica id parametrów z `paramSchema` (bez powtórzeń; pole musi być we WSZYSTKICH mapach `paramsAfter` kombinacji). Wartości tych pól z **końcowego** `paramsAfter` pasującej kombinacji (po sumowaniu i limicie, trend `none`) są utrzymywane w kolejnych węzłach zamiast wracać do wartości węzłów. Silnik (`engine.js`, stan `carry = { stage, values }`, zapisywany w `ext.carry`, w migawce `carryForward`):
  - **powstaje** w kroku, który ma kombinację z `carryForward`, a nie powstaje przy braku decyzji (timeout), błędzie ampułki/dawki (kombinacja nie pasuje), przy NZK w tym kroku ani gdy w chwili rozliczenia tego kroku etap pogorszenia jest ≥ 1 (P09-61: wtedy pacjentka dostaje zwykłe wartości etapu);
  - **wejście w węzeł** (`enterNode` → `applyCarry`): po `paramsAfter` kroku i PRZED `paramsLater`; jeśli `paramsAfter` poprzedniego kroku (faktycznie nałożone na węzeł) zmienia pole względem bazy węzła, z którego wychodzimy (`paramsByVariant[wariant] ?? params`), pole wypada z carry i obowiązuje wartość zdarzenia; gdy nie zostaje żadne pole, carry się kończy;
  - **kasują je**: wzrost etapu drabiny pogorszenia (także przez timeout), NZK, nowe podejście (nowy silnik).
  Karta bez `carryForward` działa jak v5.1.
