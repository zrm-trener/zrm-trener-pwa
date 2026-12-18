# Architektura nowych modułów ZRM Trener (v1)

**Data:** 2026-12-18 (Europe/Warsaw)  
**Zakres:** 1) Quiz z przypomnieniami, 2) „Ratownicza prasówka”  
**Zasady bazowe:** aplikacja edukacyjna wyłącznie na rynek polski (nie wyrób medyczny), zgodna z ERC 2025 i wykazem leków ratownika medycznego (Dz.U. 2025 poz. 576). Backend docelowy: Supabase w regionie UE (Frankfurt, `eu-central-1`). Treści medyczne pochodzą wyłącznie od Doktora House’a po weryfikacji klinicznej.

---

## 1. Quiz z przypomnieniami

### 1.1. Etap 1 — PWA offline („Szybki quiz dnia”, bez backendu)
Wdrożony na gałęzi `feature/szybki-quiz-dnia` (build testowy `0.8.5-40`):

- **Źródło pytań:** pula budowana w locie z istniejącego `content/nauka.json` bez duplikacji i bez edycji treści medycznych:
  - 5 pytań z `highlight.lessons[*].quiz` (ścieżka ERC 2025),
  - 45 pytań z `paths[id="torba"].lessons[*].quizzes[]` (ścieżka Torba ZRM; jeśli lekcja ma `quizzes[]`, pomija się alias `quiz`, który powtarza `quizzes[0]`).
  - Łącznie **50 unikalnych pytań**.
- **Dobór pytań (`pickDailyQuestions`):**
  1. Priorytetowo dobierane są pytania, których klucz (`lekcja-<pathId>-<lessonId>` lub `lekcja-<pathId>-<lessonId>-p<n>`) znajduje się w kolejce powtórek błędów w `localStorage` (`state.reviews`).
  2. Pozostałe miejsca do wybranej długości sesji (**3 lub 5 pytań**, domyślnie 5, czas ~1–2 min) są dolosowywane bez powtórek algorytmem Fisher–Yates.
- **Tasowanie i ocena:** odpowiedzi każdego pytania są tasowane algorytmem Fisher–Yates (`displayOrder`) przy każdym wyświetleniu; poprawność oceniana jest wyłącznie po stabilnym polu `key` (`A`–`D`), niezależnie od pozycji na ekranie.
- **Informacja zwrotna i powtórki:** po odpowiedzi wyświetlane są poprawność, wyjaśnienie i źródło. Błędna odpowiedź automatycznie trafia do kolejki powtórek (`addReview`).
- **Seria dni i strefa czasowa:** ukończenie sesji zapisuje datę dzienną w `localStorage` (`state.dailyQuiz`) wyłącznie w strefie **`Europe/Warsaw`** (`Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw" })`). Wyliczana jest bieżąca seria dni oraz rekord serii, a także zasilana ogólna aktywność dzienna aplikacji.
- **Etykiety bezpieczeństwa:** komunikaty „Treść do weryfikacji” oraz „Materiał edukacyjny, nie do użytku przy pacjencie” są zawsze widoczne dla ucznia (bez parametru `?recenzja=1`). Pola wewnętrzne (`reviewStatus`, `contentVersion`, `do_recenzji_pawel`) nigdy nie trafiają do UI.
- **Offline:** moduł `js/screens/daily-quiz.js` jest objęty precache w `sw.js`.

### 1.2. Etap 2 — Web Push (Android + iOS 16.4+)

- **Klient PWA i Service Worker (`sw.js`):**
  - Rejestracja przez `PushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` z użyciem wyłącznie publicznego klucza VAPID.
  - Obsługa zdarzeń `push` (wyświetlenie powiadomienia z akcją otwarcia `#/szybki-quiz`) i `notificationclick` (focus istniejącego okna lub `clients.openWindow`).
  - **Android (Chrome/Edge):** działa natywnie w przeglądarce i w zainstalowanej PWA.
  - **iOS 16.4+ / iPadOS:** Web Push działa wyłącznie w trybie `standalone` po dodaniu PWA do ekranu głównego (`matchMedia('(display-mode: standalone)').matches || navigator.standalone`). W zwykłym Safari ekran ustawień wyświetla krótką instrukcję instalacji zamiast nieaktywnego przełącznika.
- **Anonimowa tożsamość (bez konta):**
  - Klient generuje lokalnie losowy UUID v4 `device_token` przechowywany w `localStorage`. Brak rejestracji, e-maila i danych identyfikujących osobę.
- **Schemat bazy Supabase (UE Frankfurt, `eu-central-1`):**
  ```sql
  create table public.push_subscriptions (
    device_token uuid primary key,
    endpoint text not null unique,
    p256dh text not null,
    auth text not null,
    platform text not null check (platform in ('android', 'ios', 'desktop', 'other')),
    frequency_per_day smallint not null default 1 check (frequency_per_day between 1 and 4),
    preferred_hours smallint[] not null default '{18}',
    quiet_start time not null default '22:00',
    quiet_end time not null default '07:00',
    muted_until timestamptz null,
    tz text not null default 'Europe/Warsaw',
    active boolean not null default true,
    last_sent_at timestamptz null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );
  ```
  - **RLS:** włączone; brak publicznego `SELECT` dla roli `anon`. Zapis, zmiana preferencji, „Wycisz po nocnym dyżurze” oraz wypis realizowane przez Edge Function weryfikującą `device_token`.
- **Wysyłka i harmonogram:**
  - **Edge Function `push-dispatch`** wywoływana przez **`pg_cron`** (co 15 min).
  - Klucze **`VAPID_PRIVATE_KEY`**, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` oraz `SUPABASE_SERVICE_ROLE_KEY` przechowywane **wyłącznie w Supabase Secrets** (nigdy w repozytorium ani w kodzie klienta).
  - **Logika okien czasowych (`Europe/Warsaw`):**
    - pomijanie subskrypcji z `active = false` lub `muted_until > now()`,
    - respektowanie cichych godzin (`quiet_start`–`quiet_end`, z obsługą przejścia przez północ),
    - obsługa częstotliwości `1×` lub kilku przypomnień dziennie (`preferred_hours`) z zabezpieczeniem przed duplikacją (`last_sent_at`),
    - szybki przycisk w UI **„Wycisz po nocnym dyżurze”** ustawia `muted_until = now() + interval '12 hours'` (lub 24 h) jednym kliknięciem.
  - Odpowiedzi HTTP `404` / `410` od bramki push automatycznie oznaczają subskrypcję jako `active = false`.

---

## 2. „Ratownicza prasówka”

### 2.1. Etap 1 — Feed w aplikacji (bez danych osobowych, offline)
- **Format danych:** lekki, wersjonowany plik statyczny `content/prasowka.json` (spójny z `content/nauka.json` i `content/leki-wiedza.json`, łatwy do precache w `sw.js`).
- **Proponowany schemat `content/prasowka.json`:**
  ```json
  {
    "schemaVersion": "1.0",
    "updatedAt": "2026-12-20",
    "educationalNote": "Materiał edukacyjny, nie do użytku przy pacjencie.",
    "issues": [
      {
        "id": "2026-w51",
        "issueNumber": 1,
        "publishedAt": "2026-12-20",
        "title": "Prasówka #1 — skrót zmian i komunikatów",
        "lead": "Krótki opis wydania (1–2 zdania).",
        "status": "Treść do weryfikacji",
        "blocks": [
          {
            "id": "b1",
            "type": "news",
            "category": "wytyczne",
            "title": "Tytuł wiadomości",
            "summary": "Zwięzłe streszczenie merytoryczne (Markdown/tekst).",
            "keyTakeaway": "Co to oznacza w praktyce ZRM.",
            "sources": [
              { "label": "Nazwa źródła", "url": "https://...", "date": "2026-12-15" }
            ]
          },
          {
            "id": "p1",
            "type": "partner_promo",
            "disclosureLabel": "Materiał partnerski / Reklama",
            "sponsorName": "Nazwa partnera",
            "title": "Tytuł oferty partnerskiej",
            "body": "Opis promocji lub szkolenia.",
            "ctaLabel": "Sprawdź ofertę",
            "ctaUrl": "https://...",
            "isMedicalDevice": false,
            "medicalDeviceNotice": null
          }
        ]
      }
    ]
  }
  ```
- **Twarde rozdzielenie treści merytorycznych i partnerskich:**
  - Bloki promocyjne mogą mieć wyłącznie `type: "partner_promo"` i są renderowane osobnym komponentem z obowiązkową, zawsze widoczną etykietą **„Materiał partnerski / Reklama”** oraz nazwą sponsora.
  - Flaga `isMedicalDevice: true` wymusza wyświetlenie obowiązkowego komunikatu ustawowego dla reklamy wyrobu medycznego (treść do zatwierdzenia przez Prawnika).
  - Brak zbierania danych osobowych, brak skryptów śledzących i pikseli reklamowych firm trzecich.

### 2.2. Etap 2 — Newsletter przez Resend (po zielonym świetle Prawnika)
- **Formularz w PWA:** pole e-mail + nieoznaczony domyślnie checkbox zgody RODO (z widocznym linkiem do polityki prywatności i zapisem dokładnej wersji klauzuli `consent_version`).
- **Backend (Supabase Frankfurt + Edge Functions + Resend):**
  - Klucz **`RESEND_API_KEY`** wyłącznie w Supabase Secrets.
  - Tabela `public.newsletter_subscribers`: `id uuid`, `email text unique`, `status ('pending' | 'active' | 'unsubscribed')`, `consent_version text`, `consented_at timestamptz`, `confirm_token_hash text`, `confirm_expires_at timestamptz`, `confirmed_at timestamptz`, `unsubscribe_token_hash text`, `unsubscribed_at timestamptz`.
  - **Double opt-in:** Edge Function `newsletter-subscribe` zapisuje wpis jako `pending`, generuje jednorazowy token ważny **24 h** (w bazie tylko skrót SHA-256) i wysyła przez Resend e-mail z linkiem potwierdzającym. Dopiero wywołanie `newsletter-confirm` aktywuje subskrypcję.
  - **Wypis jednym kliknięciem:** każda wysyłka zawiera nagłówki RFC 8058 (`List-Unsubscribe` i `List-Unsubscribe-Post: List-Unsubscribe=One-Click`) oraz bezpośredni link w stopce do Edge Function `newsletter-unsubscribe`, który natychmiast ustawia `status = 'unsubscribed'` bez logowania.

---

## 3. Otwarte punkty do uzgodnienia z zespołem

1. **Projektant:**
   - Akceptacja karty wejściowej „Szybki quiz dnia” na ekranie Start i w zakładce Nauka.
   - Makieta ustawień powiadomień Web Push (częstotliwość, ciche godziny, przycisk „Wycisz po nocnym dyżurze”, instrukcja dla iOS Safari).
   - Miejsce i wygląd sekcji „Prasówka” (np. w zakładce Wiedza lub Start) oraz wizualne odseparowanie bloku `partner_promo`.
2. **Doktor House:**
   - Potwierdzenie schematu `content/prasowka.json` i cyklu wydawniczego (np. co tydzień / co 2 tygodnie).
   - Dalsza rozbudowa puli pytań w `content/nauka.json` (obecnie 50 pytań: 5 ERC 2025 + 45 Torba ZRM).
3. **Prawnik:**
   - Zatwierdzenie treści zgody RODO, polityki prywatności i procesu double opt-in dla newslettera Resend (warunek startu Etapu 2 Prasówki).
   - Weryfikacja obowiązkowych oznaczeń dla `partner_promo` (w tym reklamy wyrobów medycznych i szkoleń).
   - Potwierdzenie kwalifikacji anonimowego `device_token` w Web Push.
4. **Ordynator:**
   - Priorytet kolejnego etapu: Etap 1 „Ratowniczej prasówki” (szybkie wdrożenie offline) vs Etap 2 Web Push (wymaga konfiguracji VAPID i `pg_cron` w Supabase).
   - Decyzja o włączeniu Etapu 1 „Szybkiego quizu dnia” na `main` / live po recenzji testowej gałęzi `feature/szybki-quiz-dnia`.
