/* Service worker ZRM Trener — precache z wersjonowaniem.
 * CACHE_VERSION podbija tools/bump-version.sh przy każdym wdrożeniu.
 * Nowy SW instaluje się w tle i CZEKA; aplikacja sama decyduje, kiedy go włączyć
 * (nigdy w trakcie scenariusza ani quizu) — wiadomość SKIP_WAITING. */
const CACHE_VERSION = "zrm-trener-0.8.5-101";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/themes.css",
  "./css/styles.css",
  "./css/wenfloniusz.css",
  "./js/wenfloniusz.js",
  "./maskotka/wenfloniusz-powitanie-avatar-v1.webp",
  "./maskotka/wenfloniusz-powitanie-karta-v1.webp",
  "./maskotka/wenfloniusz-wskazowka-avatar-v1.webp",
  "./maskotka/wenfloniusz-wskazowka-karta-v1.webp",
  "./maskotka/wenfloniusz-sukces-avatar-v1.webp",
  "./maskotka/wenfloniusz-sukces-karta-v1.webp",
  "./maskotka/wenfloniusz-uwaga-avatar-v1.webp",
  "./maskotka/wenfloniusz-uwaga-karta-v1.webp",
  "./maskotka/wenfloniusz-blad-krytyczny-avatar-v1.webp",
  "./maskotka/wenfloniusz-blad-krytyczny-karta-v1.webp",
  "./js/app.js",
  "./js/core.js",
  "./js/ui.js",
  "./js/config.js",
  "./js/legal.js",
  "./js/humor.js",
  "./js/logo.js",
  "./js/theme.js",
  "./js/theme-swatches.js",
  "./js/storage.js",
  "./js/engine.js",
  "./js/critical-outcomes.js",
  "./js/scoring.js",
  "./js/drug-debrief.js",
  "./js/sources.js",
  "./js/backend.js",
  "./js/screens/onboarding.js",
  "./js/screens/tabs.js",
  "./js/lesson-illustrations.js",
  "./js/screens/wiedza.js",
  "./js/screens/scenario.js",
  "./js/screens/steps.js",
  "./js/shuffle.js",
  "./js/quiz-config.js",
  "./js/quiz-selection.js",
  "./config/nauka-wykluczenia-daily-v1.json",
  "./js/screens/monitor.js",
  "./js/backlayers.js",
  "./js/screens/ampularium.js",
  "./js/audio.js",
  "./js/interactive.js",
  "./js/dose-options.js",
  "./js/anatomy.js",
  "./js/osluchiwanie-4-pola.js",
  "./js/screens/anatomy-svg.js",
  "./js/screens/review.js",
  "./js/screens/daily-quiz.js",
  "./js/screens/reminders.js",
  "./js/screens/prasowka.js",
  "./js/screens/account.js",
  "./js/screens/install.js",
  "./js/screens/admin.js",
  "./fonts/AtkinsonHyperlegibleNext-wght.ttf",
  "./fonts/Inter-fallback.ttf",
  "./licencje/AtkinsonHyperlegibleNext-OFL-1.1.txt",
  "./licencje/Inter-OFL-1.1.txt",
  "./scenarios/index.json",
  "./scenarios/01-nzk-vf.json",
  "./scenarios/01-nzk-vf-v2.0.json",
  "./scenarios/01-nzk-vf-v2.3.json",
  "./scenarios/01-nzk-vf-v2.4.json",
  "./scenarios/01-nzk-vf-v2.5.json",
  "./scenarios/01-nzk-vf-v2.6.json",
  "./scenarios/01-nzk-vf-v2.7.json",
  "./scenarios/01-nzk-vf-v2.8.json",
  "./scenarios/01-nzk-vf-v2.9.json",
  "./scenarios/01-nzk-vf-v2.10.json",
  "./scenarios/01-nzk-vf-v2.11.json",
  "./scenarios/01-nzk-vf-v2.12.json",
  "./scenarios/02-anafilaksja.json",
  "./scenarios/02-anafilaksja-v2.0.json",
  "./scenarios/02-anafilaksja-v2.3.json",
  "./scenarios/02-anafilaksja-v2.4.json",
  "./scenarios/02-anafilaksja-v2.5.json",
  "./scenarios/02-anafilaksja-v2.6.json",
  "./scenarios/02-anafilaksja-v2.7.json",
  "./scenarios/02-anafilaksja-v2.8.json",
  "./scenarios/02-anafilaksja-v2.9.json",
  "./scenarios/02-anafilaksja-v2.10.json",
  "./scenarios/02-anafilaksja-v2.11.json",
  "./scenarios/02-anafilaksja-v2.12.json",
  "./scenarios/02-anafilaksja-v2.13.json",
  "./scenarios/03-hipoglikemia.json",
  "./scenarios/03-hipoglikemia-v2.0.json",
  "./scenarios/03-hipoglikemia-v2.3.json",
  "./scenarios/03-hipoglikemia-v2.4.json",
  "./scenarios/03-hipoglikemia-v2.5.json",
  "./scenarios/03-hipoglikemia-v2.6.json",
  "./scenarios/03-hipoglikemia-v2.7.json",
  "./scenarios/03-hipoglikemia-v2.8.json",
  "./scenarios/03-hipoglikemia-v2.9.json",
  "./scenarios/03-hipoglikemia-v2.10.json",
  "./scenarios/03-hipoglikemia-v2.11.json",
  "./scenarios/03-hipoglikemia-v2.12.json",
  "./scenarios/04-stemi-dolny.json",
  "./scenarios/04-stemi-dolny-v2.0.json",
  "./scenarios/04-stemi-dolny-v2.3.json",
  "./scenarios/04-stemi-dolny-v2.4.json",
  "./scenarios/04-stemi-dolny-v2.5.json",
  "./scenarios/04-stemi-dolny-v2.6.json",
  "./scenarios/04-stemi-dolny-v2.7.json",
  "./scenarios/04-stemi-dolny-v2.8.json",
  "./scenarios/04-stemi-dolny-v2.9.json",
  "./scenarios/04-stemi-dolny-v2.10.json",
  "./scenarios/04-stemi-dolny-v2.11.json",
  "./scenarios/04-stemi-dolny-v2.12.json",
  "./scenarios/05-stan-padaczkowy.json",
  "./scenarios/06-pediatria-nzk-vf.json",
  "./scenarios/07-wstrzas-krwotoczny.json",
  "./scenarios/08-przedawkowanie-opioidow.json",
  "./scenarios/05-stan-padaczkowy-v2.0.json",
  "./scenarios/05-stan-padaczkowy-v2.3.json",
  "./scenarios/05-stan-padaczkowy-v2.4.json",
  "./scenarios/05-stan-padaczkowy-v2.5.json",
  "./scenarios/05-stan-padaczkowy-v2.6.json",
  "./scenarios/05-stan-padaczkowy-v2.7.json",
  "./scenarios/05-stan-padaczkowy-v2.8.json",
  "./scenarios/05-stan-padaczkowy-v2.9.json",
  "./scenarios/05-stan-padaczkowy-v2.10.json",
  "./scenarios/05-stan-padaczkowy-v2.11.json",
  "./scenarios/05-stan-padaczkowy-v2.12.json",
  "./scenarios/05-stan-padaczkowy-v2.13.json",
  "./scenarios/06-pediatria-nzk-vf-v2.0.json",
  "./scenarios/06-pediatria-nzk-vf-v2.3.json",
  "./scenarios/06-pediatria-nzk-vf-v2.4.json",
  "./scenarios/06-pediatria-nzk-vf-v2.5.json",
  "./scenarios/06-pediatria-nzk-vf-v2.6.json",
  "./scenarios/06-pediatria-nzk-vf-v2.7.json",
  "./scenarios/06-pediatria-nzk-vf-v2.8.json",
  "./scenarios/06-pediatria-nzk-vf-v2.9.json",
  "./scenarios/06-pediatria-nzk-vf-v2.10.json",
  "./scenarios/06-pediatria-nzk-vf-v2.11.json",
  "./scenarios/06-pediatria-nzk-vf-v2.12.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.0.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.3.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.4.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.5.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.6.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.7.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.8.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.9.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.10.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.11.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.12.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.13.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.0.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.3.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.4.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.5.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.6.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.7.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.8.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.9.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.10.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.11.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.12.json",
  // karta 09 (wersja testowa z banerem recenzji): karta, rysunki ampularium/tlenu, klatka v4 — offline
  "./scenarios/09-zaostrzenie-pochp-v5.8.json",
  "./scenarios/09-zaostrzenie-pochp-v5.11.json",
  "./scenarios/09-zaostrzenie-pochp-v5.12.json",
  "./scenarios/09-zaostrzenie-pochp-v5.13.json",
  "./scenarios/09-zaostrzenie-pochp-v5.14.json",
  "./scenarios/09-zaostrzenie-pochp-v5.15.json",
  "./scenarios/09-zaostrzenie-pochp-v5.16.json",
  "./scenarios/09-zaostrzenie-pochp-v5.17.json",
  "./scenarios/09-zaostrzenie-pochp-v5.18.json",
  "./scenarios/09-zaostrzenie-pochp-v5.19.json",
  "./scenarios/09-zaostrzenie-pochp-v5.20.json",
  "./scenarios/09-zaostrzenie-pochp-v5.21.json",
  "./scenarios/09-zaostrzenie-pochp-v5.22.json",
  "./scenarios/10-kolka-nerkowa.json",
  "./scenarios/10-kolka-nerkowa-v2.6.json",
  "./scenarios/10-kolka-nerkowa-v2.7.json",
  "./scenarios/10-kolka-nerkowa-v2.8.json",
  "./scenarios/10-kolka-nerkowa-v2.9.json",
  "./scenarios/10-kolka-nerkowa-v2.10.json",
  "./scenarios/10-kolka-nerkowa-v2.11.json",
  "./scenarios/10-kolka-nerkowa-v2.12.json",
  "./scenarios/10-kolka-nerkowa-v2.13.json",
  "./scenarios/10-kolka-nerkowa-v2.14.json",
  "./scenarios/10-kolka-nerkowa-v2.15.json",
  "./scenarios/10-kolka-nerkowa-v2.16.json",
  "./scenarios/10-kolka-nerkowa-v2.17.json",
  "./scenarios/10-kolka-nerkowa-v2.18.json",
  "./scenarios/11-pacjent-psychiatryczny-przymus-v1.0.json",
  "./scenarios/11-pacjent-psychiatryczny-przymus-v1.3.json",
  "./scenarios/11-pacjent-psychiatryczny-przymus-v1.4.json",
  "./scenarios/11-pacjent-psychiatryczny-przymus-v1.5.json",
  "./scenarios/11-pacjent-psychiatryczny-przymus-v1.6.json",
  "./scenarios/11-pacjent-psychiatryczny-przymus-v1.7.json",
  "./scenarios/11-pacjent-psychiatryczny-przymus-v1.8.json",
  "./scenarios/11-pacjent-psychiatryczny-przymus-v1.9.json",
  "./scenarios/11-pacjent-psychiatryczny-przymus-v1.10.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.0.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.3.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.4.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.5.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.6.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.7.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.8.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.9.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.10.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.11.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.13.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.14.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.15.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.16.json",
  "./scenarios/grafika/ampularium/manifest.json",
  "./scenarios/grafika/ampularium/ampularium-substancje-v4.json",
  "./scenarios/grafika/ampularium/ampularium-styl-v3.css",
  "./scenarios/grafika/ampularium/ampularium-ampulka-v3.svg",
  "./scenarios/grafika/ampularium/ampularium-ampulka-10ml-v3.svg",
  "./scenarios/grafika/ampularium/ampularium-fiolka-v3.svg",
  "./scenarios/grafika/ampularium/ampularium-ampulkostrzykawka-v3.svg",
  "./scenarios/grafika/ampularium/ampularium-tabletki-v3.svg",
  "./scenarios/grafika/ampularium/ampularium-neutralny-v3.svg",
  "./scenarios/grafika/tlen/manifest.json",
  "./scenarios/grafika/tlen/butla-reduktor-v3.svg",
  "./scenarios/grafika/tlen/sposob-kaniule-v3.svg",
  "./scenarios/grafika/tlen/sposob-maska-rezerwuar-v4.svg",
  "./scenarios/grafika/tlen/sposob-nebulizator-v4.svg",
  "./scenarios/audio/szmer-pecherzykowy-sciszony.m4a", // ściszony szmer, treść do weryfikacji (KAUH, CC BY 4.0)
  "./scenarios/audio/swisty-wydechowe.m4a", // etap 2: dźwięk osłuchowy (KAUH, CC BY 4.0), 28 punktów swisty-wydechowe
  "./scenarios/grafika/klatka-przod-v6b.svg", // przód v6b (zaakceptowany 13.12), tył v4 poniżej
  "./scenarios/grafika/klatka-tyl-v4.svg", // awaryjny tył (?dev=09&rysunek=tylv4)
  "./scenarios/grafika/klatka-tyl-v6c.svg",
  "./scenarios/grafika/brzuch-przod-v3.svg",
  "./scenarios/grafika/brzuch-tyl-v3.svg",
  "./scenarios/als-makieta-01.json", // ukryta: karta wiarygodności linkowana z Wiedzy (makieta)
  "./scenarios/01-nzk-vf-v2.13.json",
  "./scenarios/02-anafilaksja-v2.14.json",
  "./scenarios/03-hipoglikemia-v2.13.json",
  "./scenarios/04-stemi-dolny-v2.13.json",
  "./scenarios/05-stan-padaczkowy-v2.14.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.14.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.13.json",
  "./scenarios/09-zaostrzenie-pochp-v5.23.json",
  "./scenarios/10-kolka-nerkowa-v2.19.json",
  "./scenarios/03-hipoglikemia-v2.14.json",
  "./scenarios/05-stan-padaczkowy-v2.15.json",
  "./scenarios/07-wstrzas-krwotoczny-v2.15.json",
  "./scenarios/08-przedawkowanie-opioidow-v2.14.json",
  "./scenarios/09-zaostrzenie-pochp-v5.24.json",
  "./scenarios/10-kolka-nerkowa-v2.20.json",
  "./scenarios/09-zaostrzenie-pochp-v5.25.json",
  "./scenarios/10-kolka-nerkowa-v2.21.json",
  "./scenarios/11-pacjent-psychiatryczny-przymus-v1.11.json",
  "./scenarios/12-triage-zdarzenie-masowe-v1.17.json",
  "./content/quiz.json",
  "./content/quiz-przypomnienia.json",
  "./content/prasowka.json",
  "./content/nauka.json",
  "./content/nauka-urazy-v8.json",
  "./css/osluchiwanie.css",
  "./css/algorytmy.css",
  "./js/screens/algorytmy.js",
  "./js/screens/algorytmy-svg.js",
  "./content/algorytmy-wiedza-v2.json",
  "./content/algorytmy-wiedza-v3.json",
  "./js/screens/osluchiwanie.js",
  "./content/osluchiwanie/nauka-osluchiwanie-v1.json",
  "./content/osluchiwanie/rejestr-audio-licencje-v1.json",
  "./content/osluchiwanie/klatka-skora-przod-v1.png",
  "./content/osluchiwanie/klatka-skora-tyl-v1.png",
  "./content/osluchiwanie/audio/pluca-mieszane-trzeszczenia-swisty-01.m4a",
  "./content/osluchiwanie/audio/pluca-norma-01.m4a",
  "./content/osluchiwanie/audio/pluca-norma-02.m4a",
  "./content/osluchiwanie/audio/pluca-oskrzelowy-01.m4a",
  "./content/osluchiwanie/audio/pluca-swisty-wdechowo-wydechowe-01.m4a",
  "./content/osluchiwanie/audio/pluca-swisty-wydechowe-01.m4a",
  "./content/osluchiwanie/audio/pluca-swisty-wydechowe-02.m4a",
  "./content/osluchiwanie/audio/pluca-trzeszczenia-niewydolnosc-01.m4a",
  "./content/osluchiwanie/audio/pluca-trzeszczenia-zapalenie-01.m4a",
  "./content/osluchiwanie/audio/serce-norma-01.m4a",
  "./content/wiedza.json",
  "./content/leki-wiedza.json",
  "./content/leki-wiedza-v4.2.json",
  "./css/objawy.css",
  "./js/screens/objawy.js",
  "./js/screens/jednostki.js",
  "./js/screens/badania.js",
  "./content/objawy-wiedza-v1.2.json",
  "./content/badania-wiedza-v1.json",
  "./content/badania-wiedza-v1.1.json",
  "./js/screens/wiedza-ekg.js",
  "./js/ekg-strips.js",
  "./js/ekg-motion.js",
  "./css/wiedza-ekg.css",
  "./content/ekg-wiedza-v1.json",
  "./content/ekg-wiedza-v1.1.json",
  "./content/ekg-zaburzenia-przewodzenia-v1.json",
  "./js/ekg-przewodzenie.js",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-dwuwiazkowy-rbbb-lafb-ciemny-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-dwuwiazkowy-rbbb-lafb-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-dwuwiazkowy-rbbb-lpfb-ciemny-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-dwuwiazkowy-rbbb-lpfb-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-ivcd-ciemny-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-ivcd-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-lafb-ciemny-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-lafb-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-lbbb-ciemny-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-lbbb-powiekszenie-ciemny-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-lbbb-powiekszenie-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-lbbb-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-lpfb-ciemny-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-lpfb-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-rbbb-ciemny-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-rbbb-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-wpw-ciemny-v1.1.svg",
  "./assets/ekg-przewodzenie/ekg-przewodzenie-wpw-v1.1.svg",
  "./content/jednostki-i-stezenia-v1.json",
  "./content/jednostki-i-stezenia-v1.1.json",
  "./content/objawy/objawy-svg-etap1-manifest-v1.json",
  "./content/objawy/objaw-babinskiego-v1.svg",
  "./content/objawy/objaw-blumberga-v1.svg",
  "./content/objawy/objaw-brudzinskiego-karkowy-v1.svg",
  "./content/objawy/objaw-chelmonskiego-v1.svg",
  "./content/objawy/objaw-chvostka-v1.svg",
  "./content/objawy/objaw-goldflama-v1.svg",
  "./content/objawy/objaw-jaworskiego-v1.svg",
  "./content/objawy/objaw-kerniga-v1.svg",
  "./content/objawy/objaw-laseguea-v1.svg",
  "./content/objawy/objaw-murphyego-v1.svg",
  "./content/objawy/objaw-nawrot-kapilarny-crt-v1.svg",
  "./content/objawy/objaw-rovsinga-v1.svg",
  "./content/objawy/objaw-sztywnosc-karku-v1.svg",
  "./content/objawy/objaw-trousseau-v1.svg",
  "./content/objawy/triada-becka-v1.svg",
  "./content/objawy/triada-charcota-v1.svg",
  "./content/objawy/triada-cushinga-v1.svg",
  "./content/objawy/triada-smierci-v1.svg",
  "./content/objawy/triada-virchowa-v1.svg",
  "./favicon.ico",
  "./icons/favicon.svg",
  "./icons/favicon-16.png",
  "./icons/favicon-32.png",
  "./icons/favicon-48.png",
  "./icons/apple-touch-icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-192.png",
  "./icons/icon-maskable-512.png",
  "./icons/monochrome-512.png",
  "./icons/logo-poziome-jasny-v13.svg",
  "./icons/logo-poziome-ciemny-v13.svg",
  "./ilustracje/regula-dziewiatek-jasny-v1.1.svg",
  "./ilustracje/regula-dziewiatek-ciemny-v1.1.svg",
  "./ilustracje/schemat-badania-urazowego-jasny-v1.1.svg",
  "./ilustracje/schemat-badania-urazowego-ciemny-v1.1.svg",
  "./ilustracje/schemat-ecls-hipotermia-jasny-v1.1.svg",
  "./ilustracje/schemat-ecls-hipotermia-ciemny-v1.1.svg",
  "./content/schemat-badania-urazowego-v1.1.json",
  "./js/lesson-diagrams.js",
];

const APP_RELEASE = CACHE_VERSION.replace("zrm-trener-", "");
const SCOPE = new URL("./", self.location.href);
const PRECACHE = new Set(ASSETS.map((u) => new URL(u, SCOPE).pathname));

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    try {
      await cache.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" })));
      // Wdróż tylko komplet: ten sam build HTML, konfiguracji i kart wskazanych przez indeks.
      const text = async (u) => {
        const r = await cache.match(new URL(u, SCOPE).href);
        if (!r) throw new Error("Brak pliku w precache: " + u);
        return r.text();
      };
      const [html, config, indexText] = await Promise.all([
        text("./index.html"), text("./js/config.js"), text("./scenarios/index.json"),
      ]);
      const version = config.match(/export const APP_VERSION = "([^"]+)"/)?.[1];
      const build = config.match(/export const APP_BUILD = "([^"]+)"/)?.[1];
      const urls = [...html.matchAll(/(?:href|src)="\.\/(?:js|css)\/[^"]*"/g)].map((m) => m[0]);
      const mapped = [...html.matchAll(/"\.\/js\/[^"]+\.js\?v=([^"]+)"/g)].map((m) => m[1]);
      if (version + "-" + build !== APP_RELEASE || !mapped.length || mapped.some((v) => v !== APP_RELEASE) ||
          urls.some((u) => !u.endsWith('?v=' + APP_RELEASE + '"'))) {
        throw new Error("Niespójna wersja plików aplikacji: " + APP_RELEASE);
      }
      const naukaFile = config.match(/export const NAUKA_FILE = "([^"]+)"/)?.[1];
      if (naukaFile && (!PRECACHE.has(new URL(naukaFile, SCOPE).pathname) || !(await cache.match(new URL(naukaFile, SCOPE).href)))) {
        throw new Error("Brak aktualnego pliku Nauki w precache: " + naukaFile);
      }
      const index = JSON.parse(indexText);
      if (!Number.isInteger(index.minEngineBuild) || Number(build) < index.minEngineBuild) {
        throw new Error("Indeks kart wymaga innej wersji silnika.");
      }
      for (const m of index.scenarios) {
        if (m.withheld) continue;
        const u = new URL("./scenarios/" + m.file, SCOPE);
        if (!PRECACHE.has(u.pathname) || !(await cache.match(u.href))) throw new Error("Brak karty w precache: " + m.file);
      }
    } catch (e) {
      await caches.delete(CACHE_VERSION);
      throw e;
    }
  })());
  // brak skipWaiting(): czekamy na zgodę aplikacji
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  // strona pyta, czyja wersja ją obsługuje (samonaprawa po wyścigu aktualizacji, zwłaszcza na iOS/WebKit)
  if (event.data?.type === "GET_VERSION") event.ports?.[0]?.postMessage({ version: CACHE_VERSION });
});

/** Odpowiedź wyłącznie z cache TEJ wersji (nigdy z cache starszej, jeśli jeszcze nie została skasowana). */
async function fromOwnCache(request, options) {
  const cache = await caches.open(CACHE_VERSION);
  return noStale(await cache.match(request, options));
}

/**
 * Odpowiedź z cache dostaje „Cache-Control: no-cache”. Bez tego WebKit (iPhone) trzyma moduły JS w pamięci
 * (nagłówek z serwera: max-age=600) i po przeładowaniu strony podaje je z pominięciem workera — czyli
 * starą wersję, choć nowa jest już w cache. Z „no-cache” każde ładowanie pyta workera.
 */
function noStale(res) {
  if (!res || res.type === "opaque" || res.status !== 200) return res;
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", "no-cache");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("zrm-trener") && k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function updatePage() {
  const html = '<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Zaktualizuj aplikację — ZRM Trener</title><style>body{font-family:system-ui,sans-serif;margin:0;padding:48px 24px;background:#fff;color:#1b1b1f;line-height:1.5}main{max-width:480px;margin:auto}a{display:inline-block;background:#1d4ed8;color:#fff;padding:12px 20px;border-radius:24px;text-decoration:none}@media(prefers-color-scheme:dark){body{background:#121316;color:#eee}}</style></head><body><main data-screen="aktualizacja"><h1 data-testid="update-required">Zaktualizuj aplikację</h1><p>Ta karta wymaga zgodnej wersji aplikacji.</p><a data-testid="update-open" href="./?r=UPDATE_TIME#/start">Zaktualizuj aplikację</a></main></body></html>';
  return new Response(html.replace("UPDATE_TIME", String(Date.now())), {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

const redirecting = new Set();
function requireUpdate(event) {
  const id = event.clientId;
  if (id && !redirecting.has(id)) {
    redirecting.add(id);
    const job = (async () => {
      try {
        const client = await self.clients.get(id);
        if (client && client.type === "window") {
          const target = new URL("./", SCOPE);
          target.searchParams.set("aktualizuj", "1");
          // Zachowaj językowe ustawienie recenzji podczas przejścia do ekranu aktualizacji.
          const old = new URL(client.url);
          const review = old.searchParams.get("recenzja");
          if (review === "1" || review === "0") target.searchParams.set("recenzja", review);
          await client.navigate(target.href);
        }
      } catch (e) {
        console.warn("SW: nie udało się otworzyć ekranu aktualizacji", e);
      } finally {
        redirecting.delete(id);
      }
    })();
    event.waitUntil(job);
  }
  return new Response("Zaktualizuj aplikację", { status: 409, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // np. Supabase — zawsze sieć
  if (req.mode === "navigate") {
    if (url.searchParams.get("aktualizuj") === "1") {
      event.respondWith(updatePage());
      return;
    }
    event.respondWith(fromOwnCache("./index.html").then((c) => c || updatePage()));
    return;
  }

  const relative = url.pathname.startsWith(SCOPE.pathname) ? url.pathname.slice(SCOPE.pathname.length) : "";
  const isCardData = relative === "scenarios/index.json" || /^scenarios\/[^/]+\.json$/.test(relative);
  const requested = url.searchParams.get("v");
  // Stare silniki pobierają indeks i karty bez ?v=. Nie dostają nowych kart.
  if ((isCardData && requested !== APP_RELEASE) || (requested !== null && requested !== APP_RELEASE && PRECACHE.has(url.pathname))) {
    event.respondWith(Promise.resolve(requireUpdate(event)));
    return;
  }

  event.respondWith(
    fromOwnCache(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      // Brak pliku z kompletu nie może zostać uzupełniony plikiem z innego wdrożenia.
      if (PRECACHE.has(url.pathname) || isCardData) return requireUpdate(event);
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
