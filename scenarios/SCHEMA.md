# Schemat JSON scenariusza — ZRM Trener

Ten dokument opisuje format pliku JSON, z którego korzysta silnik regułowy PWA. Scenariusze leżą w tym folderze. Silnik jest **deterministycznym grafem stanów**: każdy węzeł ma opis, parametry i (w węzłach decyzji) maksymalnie cztery opcje z przejściem do kolejnego węzła. Brak decyzji w limicie czasu to też decyzja — następuje przejście do węzła podanego w `timeoutNext` (zwykle pogorszenie).

**Treść medyczna nie należy do tego szkieletu.** Scenariusz-atrapa (`atrapa.json`) nie zawiera leków, dawek, algorytmów ani rytmów klinicznych. Docelowe scenariusze dostarcza recenzent merytoryczny (Doktor House) w tym samym formacie; zanim trafią do aplikacji, przechodzą recenzję zgodnie z briefem („nic nie trafia do aplikacji bez recenzji”).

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

Pole `id` musi zgadzać się z `id` wewnątrz pliku scenariusza. Dozwolone `status`: `testowy` | `roboczy` | `zrecenzowany`. W interfejsie status `testowy` zawsze pokazuje baner ostrzegawczy.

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
| `timeLimitSec` | number | przy `decision` | Limit czasu na decyzję w sekundach (liczba całkowita > 0). |
| `timeoutNext` | string | przy `decision` | Id węzła, do którego przechodzi silnik, gdy czas spadnie do zera. |
| `timeout` | obiekt | zalecane przy `decision` | Metadane „decyzji” timeoutu, używane w debriefie. |
| `options` | tablica | przy `decision` | 1–4 opcje. Silnik odrzuci plik z więcej niż czterema opcjami. |

Węzeł `end` nie ma opcji ani limitu. Zaliczenie **nie** wynika z samego dojścia do węzła końcowego, tylko z przebiegu (patrz punktacja).

### 2.4. Wartość parametru (`params[id]`)

Może być ciągiem (np. `"—"`) albo obiektem:

| Pole | Typ | Opis |
|---|---|---|
| `value` | string lub number | Wartość do wyświetlenia. `"—"` oznacza brak / nie dotyczy. |
| `example` | boolean | `true` = wartość przykładowa (atrapa, test). UI dopisuje oznaczenie „przykład”, nie tylko kolorem. |
| `trend` | string | `up` / `down` / `none`. Zmiana względem poprzedniego kroku; UI pokazuje strzałkę **i** słowo („wzrost” / „spadek”). |

### 2.5. Opcja

| Pole | Typ | Wymagane | Opis |
|---|---|---|---|
| `id` | string | tak | Unikalny w obrębie węzła (zwykle `a`, `b`, `c`, `d`). |
| `label` | string | tak | Tekst na przycisku. **Nie ujawniać** tu, czy opcja jest poprawna albo krytyczna. |
| `next` | string | tak | Id następnego węzła. |
| `correct` | boolean | tak | `true` = decyzja poprawna albo wariant uznany przez recenzenta za akceptowalny. |
| `critical` | boolean | tak | `true` = błąd krytyczny. Scenariusz jest **niezaliczony**, niezależnie od pozostałych punktów. |
| `points` | number | nie | Punkty za poprawność (domyślnie 0). Przyznawane tylko gdy `correct` jest `true`. |
| `timeBonusMax` | number | nie | Maksymalna premia za czas (domyślnie 0). Liczona tylko przy `correct: true`. |
| `explanation` | string | tak | Wyjaśnienie pokazywane w debriefie. |
| `source` | string | tak | Źródło (np. „ERC 2025 / PRC, rozdział …”). W atrapie: jawny placeholder. |

### 2.6. Obiekt `timeout`

| Pole | Typ | Opis |
|---|---|---|
| `critical` | boolean | Czy sam upływ czasu jest błędem krytycznym (domyślnie `false`). |
| `points` | number | Zwykle 0. |
| `explanation` | string | Wyjaśnienie w debriefie. |
| `source` | string | Źródło tego wyjaśnienia. |

---

## 3. Punktacja (obowiązująca w silniku)

Dla każdego kroku (wybór opcji albo timeout):

1. **Poprawna decyzja** (`correct: true`):  
   `punkty = points + round(timeBonusMax * pozostałyCzasMs / (timeLimitSec * 1000))`.  
   Premia jest proporcjonalna do niewykorzystanego limitu: natychmiastowa poprawna decyzja daje pełną premię, decyzja w ostatniej chwili — ok. 0.
2. **Błędna decyzja** (`correct: false`): 0 punktów i **0 premii za czas**, nawet gdy wybór był szybki.
3. **Timeout**: traktowany jak decyzja z `correct: false`; punkty z `timeout.points` (zwykle 0), bez premii.
4. **Błąd krytyczny** (`critical: true` przy opcji albo przy `timeout`): krok daje 0 punktów, a cały scenariusz ma status **niezaliczony**.
5. Wynik scenariusza: `zaliczony` tylko gdy sesja została dokończona (osiągnięto węzeł `end`) **i** nie było błędu krytycznego **i** nie przerwano. Suma punktów jest pokazywana osobno (`zdobyte / maksimum na przebytej ścieżce`). Maksimum kroku to `points + timeBonusMax` najlepszej poprawnej opcji w tym węźle.

---

## 4. Przebieg w aplikacji

1. Użytkownik czyta kartę wezwania i parametry startowe **bez odliczania**.
2. Po „Start” silnik wchodzi w węzeł `startNodeId` i dopiero wtedy zaczyna się limit tego kroku.
3. Timer jest stale widoczny. Progi wizualne (nie wpływają na punktację): „uwaga” przy ≤ 10 s **tylko gdy limit kroku ≥ 20 s**; „krytycznie” przy ≤ 5 s.
4. Wybór opcji albo upływ czasu przenosi do wskazanego węzła. Gdy następny węzeł ma `type: end`, następuje debrief i zapis wyniku w `localStorage` (bez konta, bez wysyłania).

---

## 5. Zasady redakcyjne dla autorów treści

- Maksimum 4 opcje w węźle; teksty opcji możliwie zbliżone długością (długa „poprawna” zdradza odpowiedź).
- Nie umieszczać w etykiecie opcji adnotacji dla recenzenta ani znacznika poprawności.
- Każde wyjaśnienie ma wypełnione pole `source`.
- Wartości parametrów i opisy muszą być spójne z przejściami grafu.
- Scenariusz-atrapa musi pozostać wolny od treści medycznych.

Przykład kompletnego pliku: `atrapa.json`.
