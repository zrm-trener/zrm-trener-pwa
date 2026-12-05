/* Service worker ZRM Trener — precache z wersjonowaniem.
 * CACHE_VERSION podbija tools/bump-version.sh przy każdym wdrożeniu.
 * Nowy SW instaluje się w tle i CZEKA; aplikacja sama decyduje, kiedy go włączyć
 * (nigdy w trakcie scenariusza ani quizu) — wiadomość SKIP_WAITING. */
const CACHE_VERSION = "zrm-trener-0.4.0-16";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/themes.css",
  "./css/styles.css",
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
  "./js/backend.js",
  "./js/screens/onboarding.js",
  "./js/screens/tabs.js",
  "./js/screens/scenario.js",
  "./js/screens/review.js",
  "./js/screens/account.js",
  "./js/screens/install.js",
  "./js/screens/admin.js",
  "./fonts/AtkinsonHyperlegibleNext-wght.ttf",
  "./fonts/Inter-fallback.ttf",
  "./licencje/AtkinsonHyperlegibleNext-OFL-1.1.txt",
  "./licencje/Inter-OFL-1.1.txt",
  "./scenarios/index.json",
  "./scenarios/als-makieta-01.json",
  "./scenarios/als-makieta-02.json",
  "./scenarios/bls-makieta-01.json",
  "./scenarios/bls-makieta-02.json",
  "./scenarios/urazy-makieta-01.json",
  "./scenarios/atrapa.json",
  "./content/quiz.json",
  "./content/nauka.json",
  "./content/wiedza.json",
  "./icons/adaptive-background-432.png",
  "./icons/adaptive-background-432.svg",
  "./icons/adaptive-foreground-432.png",
  "./icons/adaptive-foreground-432.svg",
  "./icons/adaptive-monochrome-432.png",
  "./icons/adaptive-monochrome-432.svg",
  "./icons/icon-512.svg",
  "./icons/play-512.png",
  "./icons/play-512.svg",
  "./icons/favicon.svg",
  "./icons/favicon-32.png",
  "./icons/favicon-16.png",
  "./icons/apple-touch-icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-192.png",
  "./icons/icon-maskable-512.png",
  "./icons/monochrome-512.png",
  "./icons/apple-splash-1170x2532.png",
  "./icons/apple-splash-1179x2556.png",
  "./icons/apple-splash-1290x2796.png",
  "./icons/apple-splash-750x1334.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" })))));
  // brak skipWaiting(): czekamy na zgodę aplikacji
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("zrm-trener") && k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // np. Supabase — zawsze sieć
  if (req.mode === "navigate") {
    event.respondWith(caches.match("./index.html").then((c) => c || fetch(req)).catch(() => caches.match("./index.html")));
    return;
  }
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
      }
      return res;
    }))
  );
});
