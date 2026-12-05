/**
 * JEDNO miejsce konfiguracji ZRM Trener.
 * Nazwa, wersja, backend i placeholdery prawne .
 * W repo NIE MA sekretów: anon key Supabase jest z natury publiczny,
 * klucz service_role nigdy nie trafia do klienta.
 */
export const APP_NAME = "ZRM Trener";
export const APP_NAME_TM = "ZRM Trener™";
export const APP_SLOGAN = "Trening decyzji w karetce";

// Podbijane przez tools/bump-version.sh razem z CACHE_VERSION w sw.js.
export const APP_VERSION = "0.4.1";
export const APP_BUILD = "17";

export const CONTENT_UPDATED = "2026-12-05";
export const CONTENT_LABEL = "makieta, niezatwierdzona klinicznie";

/**
 * Backend:
 *  - "local"    — brak serwera. Zgłoszenia i liczniki w kolejce na urządzeniu,
 *                 panel admina pokazuje dane DEMO.
 *  - "supabase" — projekt Supabase we Frankfurcie (eu-central-1).
 * PRZEŁĄCZNIK: "supabase" = prawdziwy backend (schema.sql wgrany 2026-12-05); "local" = demo bez sieci.
 */
export const BACKEND_MODE = "supabase"; // "local" | "supabase"

/** Adres powrotu z listu odzyskiwania hasła (query, nie hash — żeby nie kolidował z routerem). */
export const ADMIN_RECOVERY_REDIRECT = "https://zrm-trener.github.io/zrm-trener-pwa/?admin-recovery=1";

export const BACKEND = {
  supabaseUrl: "https://migbjjhhqwbkpqtlepre.supabase.co",
  // Publiczny anon key (z natury jawny; chroni go RLS). NIGDY nie wpisuj tu service_role.
  supabaseAnonKey:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1pZ2JqamhocXdia3BxdGxlcHJlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0ODIwODYsImV4cCI6MjExMjA1ODA4Nn0.6j2J53pApZIw-N2QK6p6ARcukX-LkPgwTMVCzIeAlTs",
};

/**
 * Panel admina w trybie "local" (tylko dane demo + kolejka tego urządzenia).
 * Hasło nie jest w repo — tu jest wyłącznie jego skrót SHA-256.
 * W trybie "supabase" logowanie idzie przez Supabase Auth (e-mail + hasło).
 */
export const ADMIN_LOCAL_PASSWORD_SHA256 = "9a1f7a9d2e6536bfa8748a8efcd4d3ef4a738d1ea036a8bf1a0396d987033a84";

/** Widoczne placeholdery prawne — jedno miejsce. */
export const LEGAL_PLACEHOLDERS = {
  email: "[e-mail]",
  admin: "[dane administratora]",
  usuwanieDanychUrl: "[URL]",
  sprzedawca: "[firma, adres, NIP]",
};

/** Wersje tekstów zgód — zapisywane lokalnie razem z datą zgody. */
export const CONSENT_TEXT_VERSION = "2026-12-05-v1";

export const FREE_SCENARIOS = 4;
export const PRICE_PLACEHOLDER = "XX,XX zł";
