# Nauka — schemat lekcji z treścią (`content/nauka.json`)

Gałąź `feature/nauka-erc2025`. Treść ERC 2025 pochodzi od Doktora House'a (`nauka-erc2025-v1.json`, kopia 1:1).

## Ścieżka `highlight` (erc2025)
- `id`, `title`, `subtitle`, `free`, `lessons[]` — jak dotąd.
- `status` (string, np. „Treść do weryfikacji”) — baner na lekcji i przy pytaniu.
- `sourcesLabel` (string) — etykieta prawna pod banerem.
- `educationalNote` (string, opcjonalne) — notka pod etykietą prawną.
- `reviewStatus`, `contentVersion` — pola wewnętrzne, **nie są wyświetlane**.

## Lekcja z treścią (gdy ma `summary`, `sections` lub `quiz`)
- `id`, `title`, `minutes`, `state` (`free` | `locked`).
- `status` (opcjonalne; domyślnie `highlight.status`, potem „Treść do weryfikacji”).
- `summary` (string, opcjonalne) — wstęp.
- `sections[]`: `{ heading?, paragraphs?: string[], bullets?: string[] }`. Sekcja „Co się zmieniło” jest wyróżniona jako ramka kluczowej zmiany (chyba że jest pole `keyChange`).
- `keyChange` (opcjonalne): string | string[] | `{ title?, text | paragraphs, bullets? }`.
- `quiz`: `{ question, options: [{ key, text }] (4), correct: key, explanation, source }`.
  - Kolejność opcji losowana Fisher–Yates (`displayOrder` z `js/shuffle.js`) przy każdym wyświetleniu; ocena po `key`. Litery A–D na przyciskach to pozycja na ekranie.
  - Po odpowiedzi: wynik, `explanation`, `source`. Po błędnej: wpis do powtórek (`addReview`, id `lekcja-<ścieżka>-<lekcja>`, pytanie, poprawna odpowiedź, źródło z quizu).
- Obsługiwane aliasy: `question` zamiast `quiz`, `options[].id`, `correctId`/`correctIndex`, opcje jako stringi.
- Ukończenie: `localStorage["zrm-trener-state-v2"].lessons["<ścieżka>/<lekcja>"] = "done"` po odpowiedzi.

## Zgodność wsteczna
Lekcje bez `summary`/`sections`/`quiz` (makiety `paths`) renderują dotychczasowy ekran makiety.
