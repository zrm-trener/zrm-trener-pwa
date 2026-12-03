# ZRM Trener — szkielet PWA

Prototyp przeglądarkowy (Faza 0): trening decyzji dla ratowników medycznych. Czysty HTML/CSS/JS, bez kroku budowania. Ścieżki względne — gotowe pod GitHub Pages.

**Materiał edukacyjny, nie jest wyrobem medycznym.**

## Uruchomienie lokalne

Z katalogu `pwa`:

```bash
python3 -m http.server 8080
```

Otwórz `http://127.0.0.1:8080/`. Service worker i tryb offline wymagają serwera HTTP (nie `file://`).

## Zawartość

- `js/engine.js` — silnik regułowy (deterministyczny graf stanów).
- `scenarios/SCHEMA.md` — schemat JSON dla autorów treści (Doktor House).
- `scenarios/atrapa.json` — scenariusz testowy **bez treści medycznych**.
- Wyniki zapisywane wyłącznie w `localStorage` (bez kont, bez wysyłania).

## Ikony i czcionka

Ikony PNG wygenerowano prostą grafiką (timer, bez symboliki medycznej). Inter (SIL OFL 1.1) jest w pakiecie, w podzbiorze Latin + Latin Extended-A; licencja: `licencje/Inter-OFL-1.1.txt`. Aplikacja nie ładuje fontów z Google.

Po zmianie zasobów statycznych podnieś `CACHE_VERSION` w `sw.js`.

## Testy szkieletu

Zrzuty i przejście ścieżek (w tym timeout i błąd krytyczny) uruchamia skrypt poza tym folderem, żeby nie pomylić ich z aplikacją do deployu:

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory /workspace/zrm-trener/pwa
# w drugim terminalu:
node /workspace/zrm-trener/testy/run-pwa-shots.mjs
```

Zrzuty: `/workspace/zrm-trener/screenshots-pwa/`.
