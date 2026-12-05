# ZRM Trener — prototyp PWA (v0.2)

Klikalny prototyp aplikacji treningowej dla ratowników ZRM, zbudowany według szkicu Projektanta (`szkic-aplikacji-v1`).

**Na żywo:** https://zrm-trener.github.io/zrm-trener-pwa/

> **Materiał edukacyjny, nie wyrób medyczny.** Wszystkie treści kliniczne to **makiety, niezatwierdzone klinicznie**: placeholdery bez dawek, które czekają na recenzję. Nazwa aplikacji jest w jednym miejscu: `js/config.js` → `APP_NAME`.

## Co jest w środku

- **Instalacja.**
  - Android/Chrome: przycisk „Zainstaluj” obsługiwany przez `beforeinstallprompt`.
  - iOS/Safari: arkusz z instrukcją „Udostępnij → Do ekranu początkowego”.
  - Ikony to zestaw Projektanta (`icons/`), wklejony bez zmian.
- **Nawigacja.**
  - Dolny pasek M3 z 5 zakładkami: Start, Nauka, Testy, Wiedza, Postępy.
  - Profil otwiera się z awatara. Stamtąd: Ustawienia, Wygląd (5 motywów × jasny/ciemny), Prywatność, Źródła i licencje, O aplikacji.
- **Scenariusz.**
  - Briefing nie ma zegara. Decyzja ma timer z progami Spokojnie / Uwaga ≤10 s / Krytycznie ≤5 s.
  - Pauza zatrzymuje zegar. Koniec czasu to błąd krytyczny.
  - Omówienie pokazuje kroki, uzasadnienia i źródła. Można je wyeksportować (.txt lub udostępnienie) albo wydrukować.
  - Każdy scenariusz ma kartę wiarygodności.
- **Wznowienie.**
  - Przerwany scenariusz zapisuje się co sekundę.
  - Po powrocie (karta „Przerwany scenariusz” albo przeładowanie strony) wraca na ten sam krok, z zatrzymanym zegarem.
- **Quiz i powtórki.**
  - Błędy trafiają do kolejki powtórek.
  - Pozycja znika po **2 poprawnych odpowiedziach z rzędu**. Każdy błąd zeruje serię.
- **Zakup.** Atrapa „XX,XX zł” z checkboxem T8 i przyciskiem T8a. Żadnych płatności.
- **Bez logowania.** Tryb gościa, wszystkie dane zostają lokalnie (localStorage). W Prywatności można je wyeksportować (JSON) i usunąć.
- **Zgłoś pomysł lub błąd.**
  - Dostępne z profilu, ustawień i treści.
  - Rodzaje: `pomysl`, `sugestia`, `blad-tresc`, `blad-aplikacja`. Rodzaj `watpliwosc` pojawia się tylko po kliknięciu „Zgłoś wątpliwość” przy treści medycznej.
  - Pola: tytuł, opis, opcjonalny kontakt.
  - Automatycznie dołączane: wersja aplikacji, ekran, id scenariusza.
  - Bez połączenia zgłoszenie trafia do kolejki offline.
- **Statystyki (T7).**
  - Wymagają osobnej zgody. Żadne pole nie jest zaznaczone domyślnie, a oba przyciski są równorzędne.
  - Identyfikator instalacji powstaje dopiero po zgodzie.
  - Zgodę można wycofać w Prywatności. Wycofanie kasuje ID lokalnie i zatrzymuje wysyłkę. W trybie `supabase` wywołuje też RPC `delete_my_stats`, które usuwa rekordy tego ID na serwerze.
  - Teksty prawne pochodzą 1:1 z `docs/teksty-prawne-prototyp-v1.md` i `js/legal.js`. Placeholdery `[e-mail]`, `[dane administratora]` i `[link]` są zdefiniowane w jednym miejscu: `js/config.js` → `LEGAL_PLACEHOLDERS`.
- **Panel admina.**
  - Ukryta trasa `#/admin`.
  - Pokazuje uruchomienia (dziś i łącznie), unikalne urządzenia, wykres z 14 dni oraz zgłoszenia ze statusem nowe / w toku / zamknięte.
  - Odzyskiwanie hasła: link „Nie pamiętam hasła” wysyła list z adresem powrotu `?admin-recovery=1` (poza hashem routera). Po otwarciu linku pojawia się ekran „Ustaw nowe hasło”.
- **Celowo pominięte.**
  - „Karta po akcji” ze szkicu: Prawnik (pkt 1.5) zabrania pól karty po akcji.
  - Role instruktora i zespołu oraz rankingi: decyzja Ordynatora.
  - Żadnego kodu ani zasobów SymPRM. Urządzenia mają nazwy generyczne.

## Struktura

```
index.html              powłoka, head-snippet ikon, motyw przed pierwszym malowaniem
manifest.webmanifest    manifest (fragment Projektanta, ścieżki względne)
sw.js                   service worker: precache + wersjonowany CACHE_VERSION
css/themes.css          tokeny 5 motywów (generowane: tools/gen-themes.py)
css/styles.css          komponenty, układ decyzji, druk, ograniczenie ruchu
js/config.js            APP_NAME, wersja, BACKEND_MODE, adres i klucz anon Supabase, placeholdery prawne
js/legal.js             teksty T1–T18, zgoda statystyk, teksty zgłoszeń (od Prawnika)
js/engine.js            deterministyczny silnik grafu stanów scenariusza (pauza, wznowienie)
js/storage.js           stan lokalny, wyniki, sesja, powtórki (reguła 2 poprawnych)
js/backend.js           adapter: "local" (demo) | "supabase" (REST), kolejka offline
js/app.js               router (hash), strażnik onboardingu, logika aktualizacji SW
js/screens/*.js         ekrany: onboarding, zakładki, scenariusz, quiz/powtórki, konto, admin, instalacja
scenarios/*.json        scenariusze 01–08 od recenzenta (status testowy, „DO WERYFIKACJI MEDYCZNEJ”; pliki wyeksportowane bez zmian treści) + SCHEMA.md; makiety (`*-makieta-*`, `atrapa`) zostają w repo poza `index.json` (ukryta `als-makieta-01` obsługuje link z Wiedzy)
content/*.json          quiz, ścieżki nauki, baza wiedzy (makiety)
fonts/, licencje/       Atkinson Hyperlegible Next + podzbiór Inter (OFL)
icons/                  zestaw ikon Projektanta (bez zmian)
supabase/schema.sql     tabele, RLS, GRANT, RPC, widoki agregatów
supabase/functions/notify-feedback/index.ts   powiadomienie e-mail o zgłoszeniu (Deno)
tools/bump-version.sh   podbicie wersji aplikacji i cache SW (wywołuje też tools/stamp-urls.py)
tools/stamp-urls.py     numer builda w adresach modułów i CSS + import map w index.html (aktualizacja na iPhonie)
docs/                   teksty prawne prototypu
```

Nie ma kroku budowania: to czyste moduły ES. Do lokalnego testu wystarczy dowolny serwer statyczny, np. `python3 -m http.server`. Aplikację otwiera się pod ścieżką z prefiksem repo albo w katalogu głównym; wszystkie ścieżki są względne.

## Aktualizacje (service worker)

1. Każde wdrożenie z nową treścią **musi** podbić wersję poleceniem `tools/bump-version.sh 0.2.2`. Skrypt zmienia `APP_VERSION` i `APP_BUILD` w `config.js` oraz `CACHE_VERSION` w `sw.js`, a `tools/stamp-urls.py` dopisuje `?v=<wersja>-<build>` do adresów modułów i CSS w `index.html` i generuje import map (bez tego WebKit na iPhonie po przeładowaniu potrafił pokazać starą wersję z własnej pamięci, choć nowa była w cache).
2. Przeglądarka wykrywa zmieniony `sw.js` i instaluje nową wersję w tle. SW **nie** robi samodzielnie `skipWaiting`.
3. Aplikacja przełącza się na nową wersję:
   - **po cichu**, jeśli nowa wersja jest gotowa w ciągu 4 s od startu albo po powrocie do aplikacji, która była w tle dłużej niż 60 s (czyli praktycznie między sesjami);
   - **przez komunikat „Nowa wersja — odśwież”** (snackbar) w pozostałych przypadkach.
4. **Nigdy w trakcie scenariusza ani quizu.** Gdy `runtime.inSession` ma wartość true, aktualizacja czeka do wyjścia z ekranu.
5. Przeładowanie po aktualizacji to nawigacja pod adresem `?r=…` (nie `location.reload()`), po starcie parametr jest usuwany. Worker odpowiada tylko z cache własnej wersji, oddaje odpowiedzi z `Cache-Control: no-cache` i na komunikat `GET_VERSION` zwraca swój numer. Strona porównuje go z załadowanym kodem i przy niezgodności przeładowuje się raz (poza scenariuszem/quizem); jeśli to nie pomaga, pokazuje „zamknij aplikację całkiem i otwórz ją jeszcze raz”.
6. Nawigacja działa offline: SW zwraca `index.html` z cache. Żądania do innych domen (Supabase) omijają cache.

## Backend: tryb local i Supabase

Jedna flaga w `js/config.js`:

```js
export const BACKEND_MODE = "supabase"; // "local" | "supabase"
```

- **`supabase`** (**obecnie włączony**, od v0.3.0). Wywołania REST bez SDK:
  - zapisy przez PostgREST (`Prefer: return=minimal`);
  - logowanie admina przez Supabase Auth (e-mail + hasło);
  - odczyt przez widoki `admin_stats_daily` i `admin_stats_totals`;
  - wycofanie zgody T7 przez RPC `delete_my_stats`.
- **`local`**. Nic nie wychodzi z urządzenia, a „serwer” jest symulowany w localStorage. Panel admina pokazuje **dane DEMO** (z etykietą) plus zdarzenia z tego urządzenia. Hasło demo jest przechowywane wyłącznie jako skrót SHA-256 (`ADMIN_LOCAL_PASSWORD_SHA256`). Testy E2E (`testy/run-prototyp.mjs`) wymuszają ten tryb przez podmianę `config.js`.

Projekt: `https://migbjjhhqwbkpqtlepre.supabase.co` (Frankfurt, plan Free). W `config.js` są adres projektu i **publiczny klucz anon**. Jest publiczny z natury, a bezpieczeństwo zapewnia RLS. **Klucz service_role i inne sekrety nigdy nie trafiają do repo ani do klienta.**

### Stan wdrożenia (Etap 2, 2026-12-05)

| Element | Stan |
|---|---|
| `supabase/schema.sql` | wgrany; RLS włączony i wymuszony na `admins`, `installs`, `launches`, `feedback`; jawne GRANT |
| Administrator | użytkownik Supabase Auth `zrm.trener@gmail.com` (e-mail potwierdzony), wpis w `public.admins`; hasło poza repo |
| Rejestracja nowych użytkowników | wyłączona (`disable_signup = true`) |
| Edge Function `notify-feedback` | **wdrożona** (`--no-verify-jwt`), uwierzytelnia nagłówek `x-webhook-secret` |
| Webhook INSERT → funkcja | trigger `zrm_notify_feedback` (`supabase/webhook-notify-feedback.sql`, `pg_net`); sekret w Supabase Vault, niedostępny dla `anon` |
| Poczta | Resend, nadawca `onboarding@resend.dev`, odbiorca `zrm.trener@gmail.com` (konto bez własnej domeny; patrz niżej) |
| Retencja 12 miesięcy | **WYŁĄCZONA** do potwierdzenia przez Michała (patrz niżej) |

**Ograniczenie poczty.** Bez zweryfikowanej domeny Resend wysyła tylko na adres właściciela konta (`zrm.trener@gmail.com`). Gdy pojawi się domena: zweryfikuj ją w Resend (SPF/DKIM), zmień sekret `MAIL_FROM` i, jeśli potrzeba, `MAIL_TO`.

**Retencja.** W `schema.sql` jest tylko zakomentowane zadanie `pg_cron`, które czyści kontakt 12 miesięcy po zamknięciu zgłoszenia. Rozszerzenie `pg_cron` nie jest włączone i nic nie jest zaplanowane. Włączenie wymaga zgody Michała: odkomentować `cron.schedule(...)` po `create extension pg_cron`.

### Powtórzenie wdrożenia od zera (np. nowy projekt)

1. SQL Editor (albo Management API `POST /v1/projects/<ref>/database/query`): wykonaj `supabase/schema.sql`, potem `supabase/webhook-notify-feedback.sql`.
2. Authentication → Users → **Add user** (e-mail + silne hasło, „Auto confirm”), potem:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'ADRES@ADMINA' on conflict do nothing;
   ```
   Authentication → Sign In / Providers → wyłącz „Allow new users to sign up”.
3. Sekret webhooka w Vault (wartość wygeneruj losowo; ta sama w sekrecie funkcji):
   ```sql
   select vault.create_secret('<WEBHOOK_SECRET>', 'zrm_webhook_secret');
   ```
4. Sekrety funkcji (tylko w Supabase): `MAIL_PROVIDER=resend`, `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_TO`, `WEBHOOK_SECRET`.
5. Wdrożenie funkcji: `supabase functions deploy notify-feedback --project-ref <ref> --no-verify-jwt`.
6. W `js/config.js` ustaw adres projektu i klucz anon, `BACKEND_MODE = "supabase"`, podbij wersję i wdroż.
7. Sprawdź: uruchomienie z zgodą T7 → wiersze w `launches` i `installs`; zgłoszenie → wiersz w `feedback` i e-mail `[ZRM][TAG] tytuł`; panel `#/admin` → logowanie e-mailem admina; wycofanie zgody → brak wierszy tego ID.

### Powiadomienia e-mail (Edge Function `notify-feedback`)

Kod: `supabase/functions/notify-feedback/index.ts`. Po każdym INSERT do `feedback` wysyła e-mail:
- temat: `[ZRM][POMYSL] <tytuł>` (tagi: POMYSL, SUGESTIA, BLAD-TRESC, BLAD-APLIKACJA, WATPLIWOSC);
- treść: opis, wersja, ekran, id scenariusza, kontakt (jeśli podany) i data.

Wysyłka jest asynchroniczna (`pg_net`): błąd poczty nigdy nie blokuje zapisu zgłoszenia, które i tak jest w panelu admina. Dostawca: `MAIL_PROVIDER=resend` albo `smtp` (`SMTP_USER`, `SMTP_PASS`).

## Wdrożenie (GitHub Pages)

Repo `zrm-trener/zrm-trener-pwa`, gałąź `main`. Pages serwuje ją z katalogu głównego (bez Actions i bez budowania).

```bash
tools/bump-version.sh 0.2.2      # zawsze przy zmianie plików aplikacji
git commit -am "…" && git push origin main
```

Po 1–2 minutach nowa wersja jest na Pages. Zainstalowane aplikacje zaktualizują się zgodnie z opisem w sekcji „Aktualizacje”. Nowy plik w aplikacji trzeba dopisać do listy `ASSETS` w `sw.js`.

## Motywy i dostępność

- 5 motywów (Karetka, Granat, Indygo, Grafit, Morski), każdy w wersji jasnej i ciemnej. Kolory alarmu, timera, odpowiedzi i kategorii są stałe.
- Kontrast AA, wariant wysokiego kontrastu, większy tekst, widoczny fokus, cele dotykowe ≥ 48 px. Animacje respektują `prefers-reduced-motion`, a w Wyglądzie jest przełącznik „ogranicz ruch”.
- Ekran decyzji mieści się bez przewijania na 360×740 (także z „Większym tekstem”).
- **Material You (kolory z tapety): niedostępne w PWA.** Przeglądarka nie udostępnia stronie palety systemu. W Wyglądzie przełącznik jest nieaktywny i opatrzony wyjaśnieniem. Byłby możliwy w aplikacji natywnej (Etap 3).

## Testy

Testy Playwright są poza repo, w katalogu `/workspace/zrm-trener/testy/`:
- `run-v060.mjs`: scenariusze 01–08 od recenzenta (wczytanie, przejście, omówienie, baner, krok bez limitu), silnik (walidacja, krok bez licznika, zgodność `passed` ze `scoring.js` we wszystkich kombinacjach) i drobiazgi (a)–(d). Starsze zestawy (`run-prototyp.mjs`, `run-v050.mjs`) testują makiety: uruchamia się je na kopii z dawnym `scenarios/index.json` (`git show fe1bf18:scenarios/index.json`).
- `run-v050.mjs`: poprawki po teście Pacjenta Zero (werdykt, B1–B13, N1/N3/N10, poprawki Projektanta, aktualizacja SW; ok. 126 sprawdzeń).
- `run-prototyp.mjs`: pełne E2E (ponad 100 sprawdzeń; `REDUCED=1 SHOT_DIR=…` robi zrzuty bez animacji) obejmujące:
  - wszystkie zakładki;
  - scenariusz od briefingu do omówienia, z pauzą i końcem czasu;
  - quiz i powtórki;
  - zgłoszenie online i offline;
  - zgodę T7 na TAK i NIE oraz jej wycofanie;
  - panel admina w trybie local;
  - 360×740 i 390×844, motyw jasny i ciemny oraz wszystkie motywy;
  - brak błędów konsoli.
- `sqltest/test.mjs`: test `schema.sql` w PGlite (RLS, GRANT, RPC, idempotencja).

- `live-e2e-supabase.mjs`: test na żywej stronie i prawdziwym Supabase (zgoda T7, rekordy, zgłoszenie, e-mail, panel admina, wycofanie zgody).

Zrzuty ekranu: `/workspace/zrm-trener/screenshots-pwa/prototyp-v2/`.
