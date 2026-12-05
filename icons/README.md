# Ikony PWA — ZRM Trener

Logo **k1 „Sekunda”** w palecie **Karetka**, bez zmiany kształtu. Wygląd ikony odpowiada sygnetowi ze splasha szkicu w motywie jasnym: żółte pole ambulansu, grafitowy ślad wskazówki, niebieski punkt decyzji (kogut).

Kolory (z `tokens-karetka.json`):

| Rola | Hex | Zastosowanie |
| --- | --- | --- |
| Żółty ambulansu | `#f6e600` | tło ikony (purpose any, maskable, Apple, Play, favicon, warstwa tła adaptive) |
| Grafit | `#3c4855` | pierścień sygnetu na żółtym tle |
| Niebieski koguta | `#005ac1` | punkt decyzji na ikonie (jak na splashu jasnym) |
| Tło ciemne | `#121316` | ekrany startowe iOS, `theme_color` / `background_color` w manifeście |
| Biały | `#FFFFFF` | pierścień na splashu iOS i warstwa monochrome |

Czerwień, krzyż, linia EKG i tarcza nie występują.

## Pliki dla PWA

| Plik | Przeznaczenie |
| --- | --- |
| `icon-192.png`, `icon-512.png` | `purpose: "any"` — ikona w przeglądarce i na liście aplikacji |
| `icon-maskable-192.png`, `icon-maskable-512.png` | `purpose: "maskable"` — pełne tło, sygnet w strefie bezpiecznej 80% (średnica farby 72%) |
| `apple-touch-icon-180.png` | ikona na ekranie początkowym iOS; pełny kwadrat bez przezroczystości (system sam zaokrągla) |
| `favicon.svg`, `favicon-32.png`, `favicon-16.png` | favicon; w 16 px użyta jest wersja uproszczona sygnetu (grubsze linie) |
| `monochrome-512.png` | `purpose: "monochrome"` — jednokolorowy znak na przezroczystym tle (ikony tematyczne) |
| `apple-splash-1179x2556.png` | iPhone 15/16 Pro (393×852 @3x, pion) |
| `apple-splash-1290x2796.png` | iPhone 15/16 Pro Max (430×932 @3x, pion) |
| `apple-splash-1170x2532.png` | iPhone 12/13/14 i 12/13/14 Pro (390×844 @3x, pion) |
| `apple-splash-750x1334.png` | iPhone SE (2. i 3. gen.), 8, 7 (375×667 @2x, pion) |
| `manifest-fragment.json` | pola `name`, `short_name`, `theme_color`, `background_color`, `icons` do wklejenia w manifest |
| `head-snippet.html` | linki Apple, `theme-color` (jasny i ciemny) oraz `apple-mobile-web-app-capable` |

Ekran startowy iOS: tło `#121316`, biały pierścień, żółty punkt decyzji i napis „ZRM Trener” (Atkinson Hyperlegible Next, waga 800) — jak ciemny splash szkicu, bez chrome’u interfejsu.

Ścieżki w manifeście i w `head-snippet.html` są względne do tego folderu. Przy wpinaniu w aplikację dodaj prefiks katalogu (np. `ikony/`).

## Pliki na przyszłą wersję natywną

| Plik | Przeznaczenie |
| --- | --- |
| `play-512.png` (i `play-512.svg`) | ikona sklepu Google Play — pełny kwadrat, bez zaokrągleń i cienia (Play sam maskuje) |
| `adaptive-foreground-432.png` / `.svg` | warstwa pierwsza ikony adaptacyjnej (108 dp @4x), przezroczyste tło, znak w kole Ø 244 px (strefa bezpieczna Ø 264 px / 66 dp) |
| `adaptive-background-432.png` / `.svg` | warstwa tła: pełne pole `#f6e600` |
| `adaptive-monochrome-432.png` / `.svg` | warstwa monochrome (Android 13+), biały znak |

Dodatkowo `icon-512.svg` to wektorowe źródło ikony PWA.

## Wpinanie

1. Skopiuj pliki do katalogu statycznego PWA.
2. Wklej zawartość `manifest-fragment.json` do `manifest.webmanifest` (uzupełnij `src` prefiksem).
3. Wklej tagi z `head-snippet.html` do `<head>`.
4. `short_name` i `name` to „ZRM Trener”. Nazwę trzymaj w jednym miejscu — jest robocza.

## Sprawdzenie masek i czytelności

`podglad-ikon.png` pokazuje ikonę na ekranie głównym Androida i iPhone’a (motyw jasny i ciemny) oraz przy maskach koła, squircle i zaokrąglonego kwadratu, plus rozmiary 48 / 32 / 16 px.

Sygnet jest wyśrodkowany; promień farby to 0,36 boku ikony, więc zostaje zapas do krawędzi strefy maskable (promień 0,40) i do maski koła (promień 0,50). W 48 px pełny sygnet pozostaje czytelny (pierścień, przerwa i punkt decyzji). W 16 px obowiązuje wersja uproszczona.

## Wymogi, których przestrzegano

- Brak czerwieni, krzyża, linii EKG, tarczy i oznakowania karetki/PRM.
- Ikona Apple bez przezroczystości.
- Warstwy maskable z pełnym tłem (bez „listków” po przycięciu).
- Kontrast grafitu na żółtym ok. 7,2:1, niebieskiego punktu na żółtym ok. 5,0:1, bieli i żółtego na `#121316` powyżej 14:1.

Wygenerowano 5 grudnia 2026 (Europe/Dublin) ze źródeł `marka/logo/k1-sekunda` i `projekt/03-szkic-aplikacji/_narzedzia/sygnet_k1.py`.
