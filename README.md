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
scenarios/*.json        scenariusze-makiety + SCHEMA.md (schemat, metadane wiarygodności)
content/*.json          quiz, ścieżki nauki, baza wiedzy (makiety)
fonts/, licencje/       Atkinson Hyperlegible Next + podzbiór Inter (OFL)
icons/                  zestaw ikon Projektanta (bez zmian)
supabase/schema.sql     tabele, RLS, GRANT, RPC, widoki agregatów
supabase/functions/notify-feedback/index.ts   powiadomienie e-mail o zgłoszeniu (Deno)
tools/bump-version.sh   podbicie wersji aplikacji i cache SW
docs/                   teksty prawne prototypu
```

Nie ma kroku budowania: to czyste moduły ES. Do lokalnego testu wystarczy dowolny serwer statyczny, np. `python3 -m http.server`. Aplikację otwiera się pod ścieżką z prefiksem repo albo w katalogu głównym; wszystkie ścieżki są względne.

## Aktualizacje (service worker)

1. Każde wdrożenie z nową treścią **musi** podbić wersję poleceniem `tools/bump-version.sh 0.2.2`. Skrypt zmienia `APP_VERSION` i `APP_BUILD` w `config.js` oraz `CACHE_VERSION` w `sw.js`.
2. Przeglądarka wykrywa zmieniony `sw.js` i instaluje nową wersję w tle. SW **nie** robi samodzielnie `skipWaiting`.
3. Aplikacja przełącza się na nową wersję:
   - **po cichu**, jeśli nowa wersja jest gotowa w ciągu 4 s od startu albo po powrocie do aplikacji, która była w tle dłużej niż 60 s (czyli praktycznie między sesjami);
   - **przez komunikat „Nowa wersja — odśwież”** (snackbar) w pozostałych przypadkach.
4. **Nigdy w trakcie scenariusza ani quizu.** Gdy `runtime.inSession` ma wartość true, aktualizacja czeka do wyjścia z ekranu.
5. Nawigacja działa offline: SW zwraca `index.html` z cache. Żądania do innych domen (Supabase) omijają cache.

## Backend: tryb local i Supabase

Jedna flaga w `js/config.js`:

```js
export const BACKEND_MODE = "local"; // "local" | "supabase"
```

- **`local`** (domyślny). Nic nie wychodzi z urządzenia, a „serwer” jest symulowany w localStorage. Panel admina pokazuje **dane DEMO** (z wyraźną etykietą) plus prawdziwe zdarzenia z tego urządzenia. Hasło demo jest przechowywane wyłącznie jako skrót SHA-256 (`ADMIN_LOCAL_PASSWORD_SHA256`) i nie ma go w repo.
- **`supabase`**. Wywołania REST bez SDK:
  - zapisy przez PostgREST (`Prefer: return=minimal`);
  - logowanie admina przez Supabase Auth (e-mail + hasło);
  - odczyt przez widoki `admin_stats_daily` i `admin_stats_totals`.

W `config.js` są już adres projektu (`https://migbjjhhqwbkpqtlepre.supabase.co`, Frankfurt) i **publiczny klucz anon**. Jest publiczny z natury, a bezpieczeństwo zapewnia RLS. **Klucz service_role nigdy nie trafia do repo ani do klienta.**

### Podłączenie (Etap 2)

1. Supabase → SQL Editor: wklej i uruchom całe `supabase/schema.sql`. Skrypt jest idempotentny i:
   - tworzy tabele `admins`, `installs`, `launches` i `feedback`;
   - **jawnie włącza (i wymusza) RLS na każdej tabeli**;
   - nadaje jawne `GRANT` dla `anon` i `authenticated`;
   - tworzy RPC `delete_my_stats(p_install_id)` i widoki agregatów (`security_invoker`).
2. Uprawnienia:
   - `anon`: tylko INSERT oraz RPC usuwające wyłącznie rekordy podanego install_id;
   - odczyt i zmiana statusu: tylko zalogowany admin, którego `user_id` jest w `public.admins`.
3. Pierwszy admin:
   - Authentication → Users → **Add user** (e-mail + silne hasło, „Auto confirm user”).
   - Następnie w SQL Editor:
     ```sql
     insert into public.admins (user_id, email)
     select id, email from auth.users where email = 'ADRES@ADMINA' on conflict do nothing;
     ```
   - Authentication → Providers: zostaw tylko Email. Rozważ wyłączenie „Allow new users to sign up”; aplikacja nie potrzebuje rejestracji.
4. W `js/config.js` ustaw `BACKEND_MODE = "supabase"`, podbij wersję i wdroż.
5. Sprawdź: uruchomienie z zgodą T7 → wiersz w `launches`; zgłoszenie → wiersz w `feedback`; panel `#/admin` → logowanie e-mailem admina.
6. Retencja: w `schema.sql` jest gotowe zadanie `pg_cron`, które czyści kontakt 12 miesięcy po zamknięciu zgłoszenia. Wymaga potwierdzenia.

### Powiadomienia e-mail o zgłoszeniach (Edge Function `notify-feedback`)

Kod jest w `supabase/functions/notify-feedback/index.ts`. **Funkcja nie jest wdrożona.**

Po każdym INSERT do `feedback` wysyła e-mail na `zrm.trener@gmail.com`:
- temat: `[ZRM][POMYSL] <tytuł>` (tagi: POMYSL, SUGESTIA, BLAD-TRESC, BLAD-APLIKACJA, WATPLIWOSC);
- treść: opis, wersja, ekran, id scenariusza, kontakt (jeśli podany) i data.

1. Konto **Resend w regionie UE**: zweryfikuj domenę nadawcy (rekordy DNS SPF/DKIM) i wygeneruj klucz API.
2. Sekrety ustawiasz **tylko w Supabase**, nigdy w kodzie:
   ```bash
   supabase secrets set --project-ref migbjjhhqwbkpqtlepre \
     MAIL_PROVIDER=resend RESEND_API_KEY=re_... \
     MAIL_FROM="ZRM Trener <zgloszenia@twoja-domena.pl>" \
     WEBHOOK_SECRET=$(openssl rand -hex 24)
   # opcjonalnie: MAIL_TO=..., RESEND_API_URL=...
   # alternatywa: MAIL_PROVIDER=smtp SMTP_USER=... SMTP_PASS=<hasło aplikacji Gmail>
   ```
3. Wdrożenie (webhook przychodzi bez JWT użytkownika, uwierzytelnia go wspólny sekret):
   ```bash
   supabase functions deploy notify-feedback --project-ref migbjjhhqwbkpqtlepre --no-verify-jwt
   ```
4. Database → Webhooks → **Create**:
   - tabela `public.feedback`, zdarzenie **Insert**;
   - typ: HTTP Request (POST) na `https://migbjjhhqwbkpqtlepre.supabase.co/functions/v1/notify-feedback`;
   - nagłówek `x-webhook-secret: <ta sama wartość co WEBHOOK_SECRET>`.
5. Test: wyślij zgłoszenie z aplikacji (tryb supabase) i sprawdź skrzynkę oraz logi funkcji.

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
- `run-prototyp.mjs`: pełne E2E (84 sprawdzenia) obejmujące:
  - wszystkie zakładki;
  - scenariusz od briefingu do omówienia, z pauzą i końcem czasu;
  - quiz i powtórki;
  - zgłoszenie online i offline;
  - zgodę T7 na TAK i NIE oraz jej wycofanie;
  - panel admina w trybie local;
  - 360×740 i 390×844, motyw jasny i ciemny oraz wszystkie motywy;
  - brak błędów konsoli.
- `sqltest/test.mjs`: test `schema.sql` w PGlite (RLS, GRANT, RPC, idempotencja).

Zrzuty ekranu: `/workspace/zrm-trener/screenshots-pwa/prototyp-v1/`.
