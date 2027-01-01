/** ZRM Trener — start aplikacji, router (hash), aktualizacje SW, stan sieci. */
import { h, icon, snackbar } from "./ui.js";
import { runtime, go, initDevMode, initReviewMode, ensureQuizActivityLoaded } from "./core.js";
import { getState } from "./storage.js";
import { applyTheme } from "./theme.js";
import { initBackend, bindConsent, flush, consumeAuthRedirect, pendingRecovery } from "./backend.js";
import { humor } from "./core.js";
import { APP_NAME, APP_VERSION, APP_BUILD } from "./config.js";
import { initInstall } from "./screens/install.js";
import { splash, onboarding } from "./screens/onboarding.js";
import { startScreen, fitStartScreen, naukaScreen, pathScreen, lessonScreen, testyScreen, scenarioListScreen, examScreen, wiedzaScreen, wiedzaItemScreen, postepyScreen } from "./screens/tabs.js";
import { briefingScreen, playScreen, debriefScreen, credibilityScreen } from "./screens/scenario.js";
import { reviewsScreen, reviewSessionScreen } from "./screens/review.js";
import { dailyQuizScreen } from "./screens/daily-quiz.js";
import { remindersScreen } from "./screens/reminders.js";
import { prasowkaScreen, prasowkaArchiveScreen } from "./screens/prasowka.js";
import { profilScreen, ustawieniaScreen, wygladScreen, prywatnoscScreen, zakupScreen, zrodlaScreen, oAplikacjiScreen, kontaktScreen, offlineScreen, zglosScreen } from "./screens/account.js";
import { adminScreen } from "./screens/admin.js";
import { osluchiwanieHomeScreen, osluchiwanieLessonScreen, osluchiwanieQuizScreen, osluchiwanieLicensesScreen } from "./screens/osluchiwanie.js";
import { algorytmDetailScreen } from "./screens/algorytmy.js";
import { objawDetailScreen } from "./screens/objawy.js";
import { badanieDetailScreen } from "./screens/badania.js";
import { jednostkiScreen } from "./screens/jednostki.js";
import { ekgDetailScreen } from "./screens/wiedza-ekg.js";

const app = document.getElementById("app");
const BOOT_AT = Date.now();

const ROUTES = [
  [/^\/onboarding\/(\d)$/, (m) => onboarding(m[1]), { public: true }],
  [/^\/start$/, startScreen],
  [/^\/nauka$/, naukaScreen],
  [/^\/nauka\/osluchiwanie$/, osluchiwanieHomeScreen],
  [/^\/nauka\/osluchiwanie\/licencje$/, osluchiwanieLicensesScreen],
  [/^\/nauka\/osluchiwanie\/lekcja\/([\w-]+)$/, (m) => osluchiwanieLessonScreen(m[1])],
  [/^\/nauka\/osluchiwanie\/pytania\/([\w-]+)$/, (m) => osluchiwanieQuizScreen(m[1])],
  [/^\/nauka\/([\w-]+)$/, (m) => pathScreen(m[1])],
  [/^\/lekcja\/([\w-]+)\/([\w-]+)$/, (m) => lessonScreen(m[1], m[2])],
  [/^\/testy$/, testyScreen],
  [/^\/scenariusze$/, scenarioListScreen],
  [/^\/egzamin$/, examScreen],
  [/^\/scenariusz\/([\w-]+)$/, (m, q) => briefingScreen(m[1], q)],
  [/^\/gra\/([\w-]+)$/, (m, q) => playScreen(m[1], q)],
  [/^\/omowienie\/([\w-]+)$/, (m) => debriefScreen(m[1])],
  [/^\/karta\/([\w-]+)$/, (m) => credibilityScreen(m[1])],
  [/^\/szybki-quiz$/, dailyQuizScreen],
  [/^\/przypomnienia$/, remindersScreen],
  [/^\/prasowka$/, prasowkaScreen],
  [/^\/prasowka\/archiwum$/, prasowkaArchiveScreen],
  [/^\/prasowka\/(\d+)$/, (m) => prasowkaScreen(m)],
  [/^\/powtorki$/, reviewsScreen],
  [/^\/powtorki\/sesja$/, reviewSessionScreen],
  [/^\/wiedza$/, wiedzaScreen],
  [/^\/wiedza\/algorytmy$/, () => { sessionStorage.setItem("zrm-wiedza-seg", "algorytmy"); return wiedzaScreen(); }],
  [/^\/wiedza\/algorytmy\/([\w-]+)$/, (m) => algorytmDetailScreen(m[1])],
  [/^\/wiedza\/objawy$/, () => { sessionStorage.setItem("zrm-wiedza-seg", "objawy"); return wiedzaScreen(); }],
  [/^\/wiedza\/objawy\/([\w-]+)$/, (m) => objawDetailScreen(m[1])],
  [/^\/wiedza\/badania$/, () => { sessionStorage.setItem("zrm-wiedza-seg", "badania"); return wiedzaScreen(); }],
  [/^\/wiedza\/badania\/([\w-]+)$/, (m) => badanieDetailScreen(m[1])],
  [/^\/wiedza\/jednostki-i-stezenia$/, () => jednostkiScreen()],
  [/^\/wiedza\/ekg$/, () => { sessionStorage.setItem("zrm-wiedza-seg", "ekg"); return wiedzaScreen(); }],
  [/^\/wiedza\/ekg\/([\w-]+)$/, (m) => ekgDetailScreen(m[1])],
  [/^\/wiedza\/([\w-]+)$/, (m) => wiedzaItemScreen(m[1])],
  [/^\/postepy$/, postepyScreen],
  [/^\/profil$/, profilScreen],
  [/^\/ustawienia$/, ustawieniaScreen],
  [/^\/wyglad$/, wygladScreen],
  [/^\/prywatnosc$/, prywatnoscScreen],
  [/^\/zakup$/, zakupScreen],
  [/^\/zrodla$/, zrodlaScreen, { public: true }],
  [/^\/o-aplikacji$/, oAplikacjiScreen, { public: true }],
  [/^\/kontakt$/, kontaktScreen, { public: true }],
  [/^\/offline$/, offlineScreen],
  [/^\/zglos$/, zglosScreen],
  [/^\/admin$/, adminScreen, { public: true }],
];
const TAB_ORDER = ["start", "nauka", "testy", "wiedza", "postepy"];

let current = null;
let renderToken = 0;
let prevTab = null;

// B4 (test iOS 16.12): komunikat błędu po polsku, bez surowego tekstu wyjątku (np. „Load failed”, „Failed to fetch”)
function loadErrorText(e) {
  const m = String(e?.message || e || "");
  if (/nie ma takiego scenariusza/i.test(m)) return m;
  if (!navigator.onLine || /load failed|failed to fetch|networkerror|network error|interne/i.test(m)) return "Nie udało się wczytać treści. Sprawdź połączenie i spróbuj ponownie.";
  return "Nie udało się wczytać treści. Spróbuj ponownie.";
}
let poppedFrom = null; // ekran, z którego przyszło Wstecz/Dalej przeglądarki (popstate)
window.addEventListener("popstate", () => { poppedFrom = runtime.currentScreen === "omowienie" ? "/omowienie/" + (runtime.lastResult?.daily ? "?dzienna=1" : "") : null; });

function updateRequiredScreen() {
  return h("div", { class: "screen", "data-screen": "aktualizacja" },
    h("main", { class: "content", id: "main" },
      h("h1", { class: "h1", style: { marginTop: "48px" }, "data-testid": "update-required" }, "Zaktualizuj aplikację"),
      h("p", {}, "Ta karta wymaga zgodnej wersji aplikacji."),
      h("button", { class: "btn btn-filled", onclick: async () => {
        try {
          const reg = await navigator.serviceWorker?.getRegistration();
          if (reg?.waiting) { reg.waiting.postMessage({ type: "SKIP_WAITING" }); return; }
          await reg?.update();
          if (reg?.waiting) { reg.waiting.postMessage({ type: "SKIP_WAITING" }); return; }
        } catch { /* przeładuj dostępną wersję */ }
        freshReload();
      } }, "Zaktualizuj aplikację")));
}

async function render() {
  const token = ++renderToken;
  let raw = location.hash.replace(/^#/, "") || "/start";
  // B1 (test iOS 16.12): Wstecz przeglądarki z omówienia prowadzi do listy scenariuszy (albo do Testów w trybie dziennym), nigdy do gry ani do briefingu (przekierowanie tylko przy powrocie na #/gra/ lub #/scenariusz/)
  if (poppedFrom && poppedFrom.startsWith("/omowienie/") && (raw.startsWith("/gra/") || raw.startsWith("/scenariusz/"))) {
    const target = poppedFrom.includes("dzienna=1") || runtime.lastResult?.daily ? "#/testy" : "#/scenariusze";
    poppedFrom = null;
    history.replaceState(history.state, "", location.pathname + location.search + target);
    raw = target.slice(1);
  }
  poppedFrom = null;
  const [path, qs] = raw.split("?");
  const query = new URLSearchParams(qs || "");
  // Stare wejście „Szybki quiz” z Testów, Powtórek i zapisanych skrótów PWA otwierało makietę.
  // Wszystkie wejścia kierujemy do quizu z pulą pytań content/quiz-przypomnienia.json.
  if (path === "/quiz") return go("#/szybki-quiz" + (qs ? "?" + qs : ""), { replace: true });
  let route = ROUTES.find(([re]) => re.test(path));
  const s = getState();
  if (!s.onboarded && !(route && route[2]?.public)) {
    if (path !== "/onboarding/1") return go("#/onboarding/1", { replace: true });
  }
  if (!route) return go("#/start", { replace: true });
  if (path !== "/admin") document.title = APP_NAME;
  // B7: kontekst scenariusza nie przecieka do zgłoszeń z Wiedzy, lekcji, quizu itd.
  if (!/^\/(scenariusz|gra|omowienie|karta)\//.test(path)) runtime.currentScenarioId = null;
  // wyjście z poprzedniego ekranu (np. pauza scenariusza)
  if (current && typeof current._onLeave === "function") current._onLeave();
  const [re, fn] = route;
  let el;
  try {
    await ensureQuizActivityLoaded();
    el = await fn(path.match(re), query);
  } catch (e) {
    console.warn(e);
    el = e?.code === "UPDATE_REQUIRED" ? updateRequiredScreen() : h("div", { class: "screen", "data-screen": "blad" }, h("main", { class: "content", id: "main" },
      h("h1", { class: "h1", style: { marginTop: "48px" } }, "Coś poszło nie tak"),
      h("p", { "data-testid": "blad-opis" }, loadErrorText(e)),
      h("button", { class: "btn btn-filled", onclick: () => go("#/start") }, "Wróć na Start")));
  }
  if (token !== renderToken || !el) return; // w międzyczasie nastąpiła inna nawigacja
  const screenId = el.dataset?.screen || path;
  runtime.currentScreen = screenId;
  // przejście M3: zakładki — fade-through, w głąb — shared axis X
  const tabIdx = TAB_ORDER.indexOf(screenId);
  let cls = "enter";
  if (tabIdx < 0) cls = runtime.navDir === "back" ? "enter-back" : "enter-fwd";
  runtime.navDir = null;
  if (current) el.classList.add(cls); // pierwszy ekran bez animacji wejścia (szybszy pierwszy render)
  if (tabIdx >= 0) prevTab = screenId;
  const swap = () => {
    document.querySelectorAll(".scrim").forEach((x) => x.remove()); // okna nie przeżywają nawigacji
    document.querySelectorAll(".snackbar:not([data-update])").forEach((x) => x.remove()); // komunikaty nie przeżywają zmiany ekranu
    app.replaceChildren(el);
    current = el;
    if (screenId === "start") fitStartScreen(el);
    window.scrollTo(0, 0);
    document.documentElement.style.removeProperty("--actionbar-h");
    const content = el.querySelector(".content");
    const bar = el.querySelector(".actionbar");
    if (content && bar) {
      const setH = () => {
        const h = `${Math.ceil(bar.getBoundingClientRect().height)}px`;
        content.style.setProperty("--actionbar-h", h);
        document.documentElement.style.setProperty("--actionbar-h", h);
      };
      setH();
      requestAnimationFrame(setH);
    }
  };
  swap();
  const main = el.querySelector("#main, h1");
  if (main && document.activeElement !== document.body) main.focus({ preventScroll: true });
  maybeApplyUpdate("nav");
}

/* ---------------- sieć ---------------- */
function renderNetPill() {
  document.querySelector(".offline-pill")?.remove();
  document.body.classList.toggle("is-offline", !navigator.onLine);
  if (navigator.onLine) return;
  document.body.prepend(h("a", { class: "offline-pill no-print", href: "#/offline", "data-testid": "offline-pill" }, icon("wifiOff"), "Offline · trening działa"));
}
window.addEventListener("online", () => { renderNetPill(); flush(); });
window.addEventListener("offline", renderNetPill);

/* ---------------- aktualizacje (SW) ---------------- */
let swReg = null;
let reloading = false;
let hiddenAt = 0;

function applyUpdate() {
  const w = swReg?.waiting;
  if (!w) return;
  w.postMessage({ type: "SKIP_WAITING" });
}

/**
 * Nigdy w trakcie scenariusza ani quizu.
 * Na starcie aplikacji (zanim użytkownik coś zrobi) i po powrocie z tła: cichy reload.
 * W pozostałych przypadkach: komunikat „Nowa wersja — odśwież”.
 */
function maybeApplyUpdate(reason) {
  if (!swReg?.waiting || runtime.inSession) return;
  const fresh = Date.now() - BOOT_AT < 4000;
  if (fresh || reason === "resume") return applyUpdate();
  if (document.querySelector(".snackbar[data-update]")) return;
  const sb = snackbar("Nowa wersja — odśwież", { action: "Odśwież", onAction: applyUpdate, duration: 0 });
  sb.dataset.update = "1";
  sb.setAttribute("data-testid", "update-snackbar");
}

/**
 * Samonaprawa: jeśli worker, który nas obsługuje, ma inną wersję niż załadowany kod
 * (stara treść z cache po wyścigu aktualizacji, strona przywrócona z bfcache), przeładuj RAZ.
 * Nigdy w trakcie scenariusza/quizu; znacznik w sessionStorage chroni przed pętlą.
 */
/**
 * Przeładowanie po aktualizacji. WebKit (iPhone) przy zwykłym location.reload() bierze moduły JS z własnej pamięci
 * z pominięciem workera i pokazuje starą wersję. Zwykła nawigacja pod innym adresem (?r=…) pyta workera.
 * Parametr usuwamy zaraz po starcie (patrz cleanReloadParam), hash (ekran) zostaje.
 */
function freshReload() {
  try { location.replace(`${location.pathname}?r=${Date.now()}${location.hash}`); } catch { location.reload(); }
}
function cleanReloadParam() {
  if (/[?&]r=\d+/.test(location.search)) history.replaceState(null, "", location.pathname + location.hash);
}

function verifyServedVersion() {
  const c = navigator.serviceWorker?.controller;
  if (!c || runtime.inSession) return;
  const expected = `zrm-trener-${APP_VERSION}-${APP_BUILD}`;
  const ch = new MessageChannel();
  const timer = setTimeout(() => {}, 0);
  ch.port1.onmessage = (e) => {
    clearTimeout(timer);
    const got = e.data?.version;
    if (!got || got === expected) { try { sessionStorage.removeItem("zrm-sw-heal"); } catch { /* brak */ } return; }
    if (runtime.inSession || reloading) return;
    let healed = null;
    try { healed = sessionStorage.getItem("zrm-sw-heal"); sessionStorage.setItem("zrm-sw-heal", got); } catch { /* brak */ }
    if (healed === got) {
      // Przeładowanie nie pomogło (WebKit trzyma stare moduły w pamięci procesu) — pełny restart aplikacji to naprawia.
      const sb = snackbar("Aktualizacja gotowa — zamknij aplikację całkiem i otwórz ją jeszcze raz.", { duration: 0, action: "OK", onAction: () => {} });
      sb?.setAttribute?.("data-testid", "restart-snackbar");
      return; // bez pętli
    }
    reloading = true;
    freshReload();
  };
  c.postMessage({ type: "GET_VERSION" }, [ch.port2]);
}
window.addEventListener("pageshow", (e) => { if (e.persisted) { swReg?.update().catch(() => {}); verifyServedVersion(); } });

function initSW() {
  if (!("serviceWorker" in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) return; // pierwsza instalacja SW: nie przeładowujemy (to nie jest aktualizacja)
    if (reloading) return;
    if (runtime.inSession) return; // przeładuje się przy następnym starcie
    // WebKit potrafi zgłosić controllerchange, zanim nowy worker skończy aktywację (stare cache jeszcze żyją):
    // przeładowanie wtedy podałoby starą wersję. Czekamy na stan „activated”.
    const c = navigator.serviceWorker.controller;
    const go = () => { if (reloading || runtime.inSession) return; reloading = true; freshReload(); };
    if (c && c.state !== "activated") c.addEventListener("statechange", () => { if (c.state === "activated") go(); });
    else go();
  });
  navigator.serviceWorker.register("./sw.js").then((reg) => {
    swReg = reg;
    verifyServedVersion();
    if (reg.waiting && navigator.serviceWorker.controller) maybeApplyUpdate("boot");
    reg.addEventListener("updatefound", () => {
      const nw = reg.installing;
      nw?.addEventListener("statechange", () => {
        if (nw.state === "installed" && navigator.serviceWorker.controller) maybeApplyUpdate("found");
      });
    });
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
  }).catch((e) => console.warn("SW", e));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hiddenAt = Date.now();
    else {
      swReg?.update().catch(() => {});
      if (hiddenAt && Date.now() - hiddenAt > 60 * 1000) maybeApplyUpdate("resume");
    }
  });
}

/* ---------------- start ---------------- */
cleanReloadParam();
// tryb deweloperski: ?dev=09 otwiera roboczą kartę 09 (tylko gałąź feature/karta-09-silnik)
const DEV = initDevMode();
// tryb recenzenta: ?recenzja=1 pokazuje w omówieniu sekcję „Uwagi recenzji do tego kroku”, ?recenzja=0 ją wyłącza
initReviewMode();
if (DEV && !location.hash) history.replaceState(null, "", `${location.pathname}${location.search}#/scenariusz/${DEV.id}`);
async function boot() {
  await consumeAuthRedirect(); // zanim router zobaczy #access_token=… z listu odzyskiwania
  applyTheme();
  bindConsent(() => Boolean(getState().consents?.stats));
  initBackend();
  initInstall(() => { if (runtime.currentScreen === "start" || runtime.currentScreen === "profil") render(); });
  if (pendingRecovery() && !location.hash.startsWith("#/admin")) history.replaceState(null, "", location.pathname + location.search + "#/admin");
  if (!location.hash && !getState().onboarded) {
    app.replaceChildren(splash());
    await new Promise((r) => setTimeout(r, 900));
  }
  window.addEventListener("hashchange", render);
  await render();
  renderNetPill();
  initSW();
  // hak diagnostyczny dla testów
  window.__zrm = { runtime, applyUpdate, get swReg() { return swReg; } };
}

boot();
