# Format banku pytań — Szybki quiz dnia

Główny plik: `content/quiz-przypomnienia.json`. Dodatkowe banki można wpisać do `additionalBanks` w `js/quiz-config.js` i dodać do precache w `sw.js`. Treści medyczne dostarcza wyłącznie Doktor House.

Przykład techniczny:

```json
{
  "version": "1.2",
  "status": "Treść do weryfikacji",
  "disclaimer": "Materiał edukacyjny, nie do użytku przy pacjencie",
  "ercFormula": "Oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału.",
  "areas": [
    { "id": "neurologia", "label": "Neurologia", "count": 1 }
  ],
  "questions": [
    {
      "id": "qp-061",
      "tag": "neurologia",
      "question": "Treść pytania?",
      "options": ["Opcja A", "Opcja B", "Opcja C", "Opcja D"],
      "correctIndex": 0,
      "explanation": "Wyjaśnienie od autora.",
      "source": "Źródło od autora.",
      "difficulty": "podstawowe",
      "commonErrorNote": "Opcjonalna uwaga."
    }
  ]
}
```

| Pole | Wymagane | Znaczenie |
|---|---|---|
| `id` | tak | Stały, unikalny tekst. Nie zmieniać po publikacji, bo identyfikator jest używany w historii i Powtórkach. Nie używać prefiksu `nauka-`, przeznaczonego dla tymczasowego dolosowania z lekcji. |
| `tag` | zalecane | Jeden identyfikator działu, np. `als`, `bls`, `leki`, `kompetencje`, `ekg-stany`, `urazy`, `neurologia`. Alternatywy: `dzial` albo dotychczasowe `area`. W głównym banku priorytet ma `area`, potem `tag`, `dzial`, `tags[0]`, `area`. Brak działu daje `bez-dzialu`. |
| `tagLabel` / `areaLabel` / `dzialLabel` | nie | Widoczna nazwa działu. Można ją też podać w nagłówku `areas[]` lub `dzialy[]`. Nowy dział pojawia się automatycznie w filtrach. |
| `question` | tak | Tekst pytania. |
| `options` | tak | Co najmniej dwie odpowiedzi: teksty albo obiekty `{ "key": "A", "text": "..." }`. |
| `correctIndex` lub `correct` | tak | `correctIndex`: indeks poprawnej odpowiedzi w oryginalnej tablicy, liczony od 0. `correct`: stały `key` obiektu opcji. Oba sposoby oceniania nie zależą od kolejności na ekranie. |
| `explanation` | nie, zalecane | Wyjaśnienie po odpowiedzi. |
| `source` | nie, zalecane | Źródło w postaci tekstu. |
| `commonErrorNote` | nie | Uwaga o częstym błędzie. |
| `difficulty` | nie | Obecnie pole informacyjne; silnik nie filtruje po nim. |

Silnik nie narzuca liczby pytań. Obsługuje dotychczasowe 60, rozszerzenie o qp-061…qp-160 oraz bank 300 i więcej pytań. Niepoprawne wpisy są pomijane. W sesji zostaje pierwszy wpis o danym `id` lub tym samym znormalizowanym tekście.

## Tymczasowe dolosowanie z Nauki

W `js/quiz-config.js`:
- `includeNauka: true` włącza dolosowanie z `content/nauka-urazy-v3.json`; `false` pozostawia wyłącznie osobny bank quizu dnia.
- `naukaExclusionsFile` wskazuje niezmienioną kopię listy Doktora House'a. Klucz wykluczenia: `pathId`, `lessonId`, `quizIndex` od 0.
- excludeNaukaIds to dodatkowa lista identyfikatorów silnika nauka-<pathId>-<lessonId>-<quizIndex od 0>. Zawiera nauka-urazy-l10-2, ponieważ to pytanie sprawdza ten sam fakt co qp-135. Pytanie pozostaje w lekcji Nauki.
- Jeśli pliku wykluczeń brakuje albo jest niepoprawny, Nauka nie jest dołączana.
- Osłuchiwanie nie jest dołączane do quizu dnia.

Pytanie z Nauki używa własnego tagu, potem tagu lekcji, a na końcu działu Nauki. `torba` → `leki`, `pulapki` → `kompetencje`; pozostałe ścieżki zachowują swoje `id`.

## Historia

`localStorage`, klucz `zrm-trener-quiz-history-v1`: jeden aktualizowany wpis na pokazane pytanie. `dailyQuiz.answeredIds` przechowuje pełny zbiór unikalnych identyfikatorów bez dawnego limitu 200. Pierwsze uruchomienie po -96 przenosi dotychczasowe identyfikatory i ostatnią sesję. Usunięcie wszystkich danych aplikacji usuwa oba zapisy.

## Wyłączone pytania i liczniki działów

Pytanie z active: false jest pomijane w losowaniu, w Powtórkach i w liczeniu. Brak pola active lub active: true oznacza pytanie aktywne. W v1.2 wyłączone jest qp-105 (HES, do decyzji Pawła).

areas[].label określa pełną nazwę działu. areas[].count zawiera liczbę aktywnych pytań danego działu w banku. Chip pokazuje tę liczbę powiększoną o pytania tymczasowo dołączone z Nauki. Starsze banki bez count używają liczby obliczonej z dostępnej puli.

Pytania do weryfikacji, w tym pytania z Nauki wyświetlane w quizie dnia, zawsze mają baner „Treść do weryfikacji”, niezależnie od ?recenzja=1.

QUIZ_ENGINE_CONFIG.excludeDailyIds w js/quiz-config.js pozostaje dodatkową, obecnie pustą listą wykluczeń awaryjnych.

## Powtórki

Przy wyświetlaniu fiszki silnik pobiera aktualne pytanie i poprawną odpowiedź po identyfikatorze z bieżącej treści. Zapisana kopia jest używana tylko wtedy, gdy identyfikatora nie ma w aktualnej puli. Nieaktywne pytania pozostają ukryte.
