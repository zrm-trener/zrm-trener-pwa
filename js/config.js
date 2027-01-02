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
export const APP_VERSION = "0.8.5";
export const APP_BUILD = "100";
export const UPDATE_REQUIRED = "Zaktualizuj aplikację";
const scenarioRequirements = new WeakMap();

/** Wymagania pochodzą z indeksu; nie dopisujemy ich do danych karty. */
export function setScenarioRequirement(scenario, minimum) {
  if (scenario && typeof scenario === "object") scenarioRequirements.set(scenario, minimum);
  return scenario;
}
export function assertEngineCompatibility(minimum) {
  if (!Number.isInteger(minimum) || minimum < 80 || Number(APP_BUILD) < minimum) {
    const error = new Error(UPDATE_REQUIRED);
    error.code = "UPDATE_REQUIRED";
    throw error;
  }
}
export function assertScenarioCompatibility(scenario) {
  if (scenario && scenarioRequirements.has(scenario)) assertEngineCompatibility(scenarioRequirements.get(scenario));
}

// Jedno miejsce wyboru pliku Nauki. Po zmianie uruchom tools/stamp-urls.py,
// aby zsynchronizować precache w sw.js, i podbij wersję builda.
export const NAUKA_FILE = "./content/nauka-urazy-v8.json";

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
export const CONSENT_TEXT_VERSION = "2026-12-05-v2";

/** „Co nowego” (O aplikacji) — najnowsza wersja na górze. */
export const CHANGELOG = [
  {
    version: "0.8.5",
    items: [
      "Wiedza → Leki: lista leków z wykazu dla ratownika medycznego (Dz.U. 2025 poz. 576) z wyszukiwarką i filtrami oraz karta leku (warunek podania, wskazania, przeciwwskazania, gdzie ćwiczysz). Z dawkowaniem i sposobem podania; treść do weryfikacji.",
    ],
  },
  {
    version: "0.8.4",
    items: [
      "Odpowiedzi do wyboru (decyzje, wywiad, zalecenia, pomiary, przekazanie pacjenta, menu „Jak badasz?”, dawki i quiz) pokazują się w losowej kolejności przy każdym wyświetleniu kroku, więc poprawne nie stoją jedna po drugiej. Ocena nie zależy od miejsca na ekranie.",
      "Karta 09: nowa wersja karty (0.5.2). Silnik rozumie kombinacje leków: salbutamol w nebulizacji podany razem z glikokortykosteroidem (albo z dwoma) daje na monitorze inne wartości niż sam salbutamol, a przy salbutamolu z obydwoma sterydami po kroku leków pojawia się krótki komunikat o stanie pacjentki (wg decyzji recenzenta z 15.12; wartości do weryfikacji); komunikat stoi pod opisem sytuacji, nad pytaniem. Od 0.5.2 saturacja (SpO₂) osiągnięta po salbutamolu z obydwoma sterydami zostaje na monitorze w kolejnych krokach, dopóki nie zmieni jej zdarzenie (pogorszenie po złej decyzji, wzrost etapu pogorszenia, NZK); Saturacja nie zostaje, jeśli przy zakończeniu kroku z lekami stan pacjentki jest już pogorszony (etap pogorszenia co najmniej 1). Sytuacja pacjentki nie powtarza się w pytaniu kroku.",
      "Omówienie i uwagi recenzji pokazują nazwy kroków zamiast technicznych oznaczeń.",
      "Komunikat „Podano tlen” nie ucina się przy dolnej krawędzi ekranu.",
    ],
  },
  {
    version: "0.8.3",
    items: [
      "Panel tlenu: cały panel (tytuł, sposoby podania, butla, suwak ze skalą, „Podaj tlen”) mieści się bez przewijania, a tytuł „Tlenoterapia” jest zawsze widoczny.",
      "Monitor: w karcie z temperaturą etykieta „Temp.” nie nachodzi na wartość; w czasie zmiany wartości widać jedną strzałkę.",
      "Treść kroku ma dolny odstęp, więc nie chowa się pod stopką.",
    ],
  },
  {
    version: "0.8.2",
    items: [
      "Monitor: po podaniu tlenu wszystkie parametry dochodzą do nowych wartości stopniowo (5–10 s), ciśnienie co 3 s.",
      "Przycisk Wstecz najpierw zwija monitor albo panel tlenu, a dopiero potem wraca do poprzedniego ekranu.",
      "Suwak przepływu tlenu delikatnie wibruje na każdej pozycji (gdy telefon to obsługuje).",
      "Karta 09 w wersji 4: bez pomiaru EtCO₂ w odpowiedziach poza NZK; przycisk „Podaj tlen” bierze tekst z karty.",
    ],
  },
  {
    version: "0.8.1",
    items: [
      "Monitor parametrów: zwinięty pasek pod nagłówkiem (z paskiem EKG) i rozwijany monitor z krzywymi; zmiana wartości jest wyraźnie zaznaczona.",
      "Tlenoterapia: nowy panel tlenu z wyborem sposobu podania, butlą z reduktorem i suwakiem przepływu; saturacja zmienia się stopniowo.",
      "Karta 10: zaktualizowana wersja karty.",
    ],
  },
  {
    version: "0.8.0",
    items: [
      "Nowa karta 10 (wersja testowa, do weryfikacji medycznej): kolka nerkowa, z badaniem brzucha na rysunku i reakcjami pacjenta.",
      "Karta 09: nowy rysunek pleców przy osłuchiwaniu.",
      "Źródła i licencje: poprawiony opis zmian w nagraniach.",
    ],
  },
  {
    version: "0.7.2",
    items: [
      "Karta 09: nowy rysunek klatki piersiowej z przodu (anatomiczny, zaakceptowany) przy osłuchiwaniu i w mapie punktów po zakończeniu kroku. Tył bez zmian.",
    ],
  },
  {
    version: "0.7.1",
    items: [
      "Karta 09: dźwięk osłuchowy (świsty wydechowe) po dotknięciu przycisku „Odtwórz dźwięk” przy osłuchanym punkcie; działa offline. Klip jest wersją testową, jeszcze niezatwierdzoną przez recenzenta.",
      "Ekran „Źródła i licencje”: sekcja „Dźwięki osłuchowe” z atrybucją zbioru KAUH (CC BY 4.0).",
    ],
  },
  {
    version: "0.7.0",
    items: [
      "Nowy scenariusz testowy: karta 09 „Zaostrzenie POChP – duszność u starszej pacjentki” (osłuchiwanie bez podpowiedzi, tlenoterapia, torba z ampułkami, zwarty monitor). Treść czeka na recenzję medyczną i jest tak oznaczona.",
      "Karta 09 działa offline po pierwszym otwarciu aplikacji.",
    ],
  },
  {
    version: "0.6.2",
    items: [
      "Karty 01–08: na końcu źródła w omówieniu jest zdanie „Próg dydaktyczny, nie wymóg żadnego towarzystwa naukowego.” (pokazywane raz, przy werdykcie).",
      "Aktualizacja aplikacji nie wchodzi od otwarcia briefingu aż do końca scenariusza.",
    ],
  },
  {
    version: "0.6.1",
    items: [
      "Po błędzie krytycznym scenariusz trwa do ostatniego kroku; kolejne kroki są oceniane normalnie, a wynik pozostaje Niezaliczony.",
      "Etykieta „Brak decyzji” pojawia się tylko przy prawdziwym końcu czasu w kroku.",
    ],
  },
  {
    version: "0.6.0",
    items: [
      "Prawdziwe scenariusze 01–08 od recenzenta zamiast makiet „opcja A/B”. Treść czeka na recenzję medyczną i jest tak oznaczona.",
      "Kroki bez limitu czasu pokazują „bez limitu czasu (limit ustali recenzent)”.",
      "Źródła i formuły pokazywane osobno przy każdym scenariuszu; karta 07 oznaczona jako uproszczona; w omówieniu widać wybory dydaktyczne scenariusza i pochodzenie dawek.",
      "Każdy ukończony scenariusz zapisuje się raz (wcześniej dwa razy); po błędzie krytycznym pozostałe kroki są „nieosiągnięte”, a nie „brak decyzji”.",
      "Tryb „jedna decyzja dziennie” mówi o jednej decyzji, a „Usuń dane” wspomina sklep właściwy dla urządzenia.",
    ],
  },
  {
    version: "0.5.0",
    items: [
      "Wynik scenariusza według reguły dydaktycznej: Zaliczony tylko bez błędu krytycznego, z co najwyżej jednym błędem niekrytycznym i bez braku decyzji.",
      "Poprawione pytanie kontrolne w lekcjach, prawdziwy postęp w Nauce od zera, układ poziomy ekranu decyzji.",
      "Ekran „Czas na decyzję minął” przeżywa odświeżenie strony; arkusze nie zasłaniają go po upływie czasu.",
      "Poprawki zgłoszeń, odmiany liczebników, płatne treści zablokowane także z bezpośredniego adresu, aktualizacja na iPhonie.",
    ],
  },
];

export const FREE_SCENARIOS = 8; // ile scenariuszy z index.json ma free: true (zostawione tak, jak w eksporcie — decyzja Michała)

/**
 * Reguła zaliczenia scenariusza (N8/N9, 2026-12-05).
 * „Zaliczony” tylko gdy JEDNOCZEŚNIE: (1) brak błędu krytycznego, (2) co najwyżej
 * maxNonCriticalErrors błędów niekrytycznych w całym scenariuszu, (3) w żadnym kroku
 * nie ma braku decyzji (timeoutFails: koniec czasu zawsze = Niezaliczony, niezależnie od
 * timeout.critical). timeout.critical decyduje tylko o czerwonym komunikacie w omówieniu.
 * Zmiana reguły = zmiana tu; tekst dopisku też tylko tu.
 */
export const PASS_RULE = {
  noCritical: true,
  maxNonCriticalErrors: 1,
  timeoutFails: true,
  // Decyzja Doktora House (2026-12-05): po błędzie krytycznym scenariusz idzie dalej do końca;
  // kolejne kroki są oceniane normalnie. Wynik: Niezaliczony. „Brak decyzji” tylko przy timeoucie.
  // true = wybór opcji krytycznej kończy scenariusz od razu (zgodnie z `next` opcji, jak w makietach).
  criticalEndsScenario: false,
  // Karta 09 (passRule.afterArrestFails, decyzja Pawła): po NZK z drabiny pogorszenia scenariusz jest niezaliczony.
  afterArrestFails: true,
  note: "Próg dydaktyczny, nie wymóg żadnego towarzystwa naukowego.",
};
export const passRule = PASS_RULE;

/**
 * Scenariusze WYŁĄCZNIE do trybu deweloperskiego (gałąź feature/karta-09-silnik).
 * Nie ma ich w scenarios/index.json ani w precache SW; otwiera je tylko adres z ?dev=<klucz>.
 * Karta 09 jest robocza (przed recenzją ratownika) — nie może trafić na listę scenariuszy.
 */
export const DEV_SCENARIOS = {
  "09": { id: "pochp-01", file: "09-zaostrzenie-pochp-v5.8.json", label: "karta 09 v5.8 — tryb deweloperski nad wersją testową" },
  "10": { id: "kolka-01", file: "10-kolka-nerkowa.json", label: "karta 10 — tryb deweloperski nad wersją testową" },
  "11": { id: "psychiatria-przymus-01", file: "11-pacjent-psychiatryczny-przymus-v1.0.json", label: "karta 11 v1.0 — tryb deweloperski nad wersją testową" },
  "12": { id: "triage-masowe-01", file: "12-triage-zdarzenie-masowe-v1.0.json", label: "karta 12 v1.0 — tryb deweloperski nad wersją testową" },
};
// Tryb recenzenta: rozwijana sekcja „Uwagi recenzji do tego kroku” w omówieniu (chipy P09-xx, reviewNote).
// Domyślnie wyłączona (zwykły użytkownik jej nie widzi). Włącza ją adres ?recenzja=1 (zapamiętany w localStorage), wyłącza ?recenzja=0.
export const REVIEW_NOTES_DEFAULT = false;
export const REVIEW_NOTES_KEY = "zrm-trener-recenzja";
export const DEV_BANNER = "Tryb deweloperski · makieta, niezatwierdzona klinicznie";
export const PRICE_PLACEHOLDER = "XX,XX zł";
