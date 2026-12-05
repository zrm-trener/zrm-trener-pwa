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
