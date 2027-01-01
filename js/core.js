/** Wspólne elementy aplikacji: nawigacja, powłoka ekranu, treści, humor, stan sesji. */
import { h, icon, openModal } from "./ui.js";
import { getState, updateState, visibleReviews, registerQuizContent, registerAdditionalLesson } from "./storage.js";
import { QUIZ_ENGINE_CONFIG } from "./quiz-config.js";
import { ADDITIONAL_LESSONS } from "./nauka-loader.js";
import { HUMOR } from "./humor.js";
import { APP_NAME, APP_VERSION, APP_BUILD, UPDATE_REQUIRED, assertEngineCompatibility, setScenarioRequirement, CONTENT_LABEL, DEV_SCENARIOS, REVIEW_NOTES_DEFAULT, REVIEW_NOTES_KEY } from "./config.js";
import { createLogo } from "./logo.js";
import { T } from "./legal.js";
import { SOUND_SHORT, soundAttribution } from "./audio.js";

export const runtime = {
  inSession: false, // briefing, scenariusz w toku albo quiz — wtedy NIGDY nie przeładowujemy aplikacji
  updateReady: false,
  deferredInstall: null,
  currentScreen: "start",
  currentScenarioId: null,
  play: null, // { engine, scenario }
  lastResult: null,
};

/** Odmiana liczebnika: 1 → one, 2–4 (poza 12–14) → few, reszta → many. */
export function plural(n, one, few, many) {
  const a = Math.abs(n);
  if (a === 1) return one;
  const m10 = a % 10, m100 = a % 100;
  return m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14) ? few : many;
}
export const nDecyzji = (n) => `${n} ${plural(n, "decyzja", "decyzje", "decyzji")}`;
export const nScenariuszy = (n) => `${n} ${plural(n, "scenariusz", "scenariusze", "scenariuszy")}`;

/** Czy to urządzenie ma Vibration API (Safari na iOS go nie ma). */
export function vibrationSupported() {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}
export function isIOS() {
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
export function isAndroid() { return /Android/i.test(navigator.userAgent || ""); }

/** Treści płatne zablokowane także z bezpośredniego adresu (makieta — blokada w routerze/ekranie). */
/* ---------- tryb deweloperski (?dev=09) ---------- */
const ss = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { return null; } return null; };
/** Odczyt ?dev=…&wariant=A|B&limity=propozycja z adresu; zapamiętane w sessionStorage tej karty przeglądarki. */
export function initDevMode(search = location.search) {
  const q = new URLSearchParams(search || "");
  const key = q.get("dev");
  if (key === "0") { ss("zrm-dev", null); ss("zrm-dev-wariant", null); ss("zrm-dev-limity", null); ss("zrm-dev-rysunek", null); return null; }
  if (key && DEV_SCENARIOS[key]) {
    ss("zrm-dev", key);
    ss("zrm-dev-wariant", q.get("wariant") === "B" ? "B" : q.get("wariant") === "A" ? "A" : null); // brak ?wariant= → losowanie jak w grze (assignmentMode)
    ss("zrm-dev-limity", q.get("limity") === "propozycja" ? "propozycja" : null);
    ss("zrm-dev-rysunek", ["wlasny", "tylv4"].includes(q.get("rysunek")) ? q.get("rysunek") : null); // domyślnie rysunek Projektanta (przód v6b, tył v4); ?rysunek=wlasny = rysunek zapasowy
  }
  return devInfo();
}
/* ---------- tryb recenzenta (?recenzja=1 / ?recenzja=0) ---------- */
/** Odczyt ?recenzja=1|0 z adresu; zapamiętane w localStorage (zostaje po zamknięciu przeglądarki, aż do ?recenzja=0). */
export function initReviewMode(search = location.search) {
  const v = new URLSearchParams(search || "").get("recenzja");
  try {
    if (v === "1") localStorage.setItem(REVIEW_NOTES_KEY, "1");
    else if (v === "0") localStorage.removeItem(REVIEW_NOTES_KEY);
  } catch { /* brak localStorage: zostaje wartość domyślna */ }
  return reviewModeOn();
}
/** Czy pokazywać uwagi recenzji (sekcja „Uwagi recenzji do tego kroku” w omówieniu). */
export function reviewModeOn() {
  let saved = null;
  try { saved = localStorage.getItem(REVIEW_NOTES_KEY); } catch { saved = null; }
  if (saved === "1") return true;
  return REVIEW_NOTES_DEFAULT;
}

export function devInfo() {
  const key = ss("zrm-dev");
  if (!key || !DEV_SCENARIOS[key]) return null;
  return { key, ...DEV_SCENARIOS[key], variant: ss("zrm-dev-wariant") === "B" ? "B" : ss("zrm-dev-wariant") === "A" ? "A" : null, proposalLimits: ss("zrm-dev-limity") === "propozycja", drawing: ss("zrm-dev-rysunek") === "wlasny" ? "własny" : ss("zrm-dev-rysunek") === "tylv4" ? "tylv4" : "projektant" };
}
export const isDevScenario = (id) => { const d = devInfo(); return Boolean(d && d.id === id); };

export async function scenarioLocked(id) {
  if (isDevScenario(id)) return false;
  const idx = await loadIndex();
  const m = idx.scenarios.find((s) => s.id === id);
  return Boolean(m) && !m.free && !m.testAccess && !getState().purchased; // testAccess: wersja testowa — otwarta dla testerów mimo free:false w karcie
}

export function go(hash, { replace = false } = {}) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else if (replace) { history.replaceState(history.state, "", location.pathname + location.search + hash); window.dispatchEvent(new HashChangeEvent("hashchange")); }
  else location.hash = hash;
}
/** Wstecz = przejście do ekranu nadrzędnego (przewidywalne, bez zależności od historii). */
export function back(fallback = "#/start") {
  runtime.navDir = "back";
  go(fallback);
}

export function humor(key, vars = {}) {
  const pair = HUMOR[key];
  if (!pair) return "";
  let t = getState().settings.humor ? pair[0] : pair[1];
  for (const [k, v] of Object.entries(vars)) t = t.replaceAll(`{${k}}`, v);
  return t;
}

export function initials() {
  const n = (getState().profile.name || "").trim();
  if (!n) return "G";
  return n.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

export function logo(options) {
  return createLogo(options);
}

/* ---------- treści (JSON, precache w SW) ---------- */
const cache = new Map();
export async function loadJSON(path) {
  if (cache.has(path)) return cache.get(path);
  const url = path + (path.includes("?") ? "&" : "?") + "v=" + encodeURIComponent(APP_VERSION + "-" + APP_BUILD);
  const p = fetch(url, { cache: "no-cache" }).then(async (r) => {
    if (r.status === 409) {
      const error = new Error(UPDATE_REQUIRED);
      error.code = "UPDATE_REQUIRED";
      throw error;
    }
    if (!r.ok) throw new Error(`Nie udało się wczytać ${path}`);
    const data = await r.json();
    const additional = ADDITIONAL_LESSONS.find((e) => e.file === path);
    if (additional) registerAdditionalLesson(additional, data);
    if (path === "./content/quiz-przypomnienia.json" || path === "./content/nauka-urazy-v3.json"
      || path === "./content/quiz.json" || (QUIZ_ENGINE_CONFIG.additionalBanks || []).includes(path)) {
      registerQuizContent(path, data);
    }
    return data;
  });
  cache.set(path, p);
  p.catch(() => cache.delete(path));
  return p;
}
export const loadIndex = async () => {
  const idx = await loadJSON("./scenarios/index.json");
  assertEngineCompatibility(idx?.minEngineBuild);
  return idx;
};
export const loadScenario = async (id) => {
  if (isDevScenario(id)) return loadDevScenario(); // ?dev=09: ta sama karta z index.json, ale z trybem deweloperskim (limity z propozycji)
  const idx = await loadIndex();
  const meta = idx.scenarios.find((s) => s.id === id);
  if (!meta) throw new Error("Nie ma takiego scenariusza.");
  // withheld: scenariusz w repo, ale niewydany w tej wersji (np. czeka na poprawioną kartę) — nie otwiera się nawet z bezpośredniego adresu
  if (meta.withheld) throw new Error("Ten scenariusz nie jest jeszcze dostępny w tej wersji aplikacji.");
  assertEngineCompatibility(meta.minEngineBuild ?? idx.minEngineBuild);
  const sc = await loadJSON(`./scenarios/${meta.file}`);
  return setScenarioRequirement(withIndexId(sc, meta.id, meta.category), Math.max(idx.minEngineBuild, meta.minEngineBuild ?? idx.minEngineBuild));
};
/**
 * Identyfikator scenariusza w aplikacji = id wpisu w scenarios/index.json (adresy #/scenariusz/<id>, #/gra/<id>, zapis sesji i wyników).
 * Gdy plik karty ma inne pole "id" (np. Karta 02 v2.0: "02-anafilaksja" zamiast "anafilaksja-01"), silnik i ekrany dostają kopię
 * z id z indeksu — plik karty na dysku się nie zmienia. Przy zgodnych id zwracany jest ten sam obiekt co dotąd.
 */
const KNOWN_CATEGORIES = new Set(["als", "bls", "urazy", "torba", "pulapki", "psychiatria-prawo", "triage-zdarzenie-masowe"]);
export function withIndexId(sc, indexId, indexCategory = null) {
  if (!sc || typeof sc !== "object") return sc;
  const fixId = Boolean(indexId) && sc.id !== indexId;
  // Karta 01 v2.0 ma category "Kardiologia / ALS" (opis obszaru), a chip kategorii zna tylko klucze aplikacji (als, bls, …).
  // Wtedy bierzemy kategorię z wpisu w index.json, żeby chip wyglądał jak na liście. Plik karty się nie zmienia.
  const fixCat = Boolean(indexCategory) && typeof sc.category === "string" && !KNOWN_CATEGORIES.has(sc.category) && KNOWN_CATEGORIES.has(indexCategory);
  if (!fixId && !fixCat) return sc;
  const out = { ...sc };
  if (fixId) { out.id = indexId; out.cardId = sc.id; }
  if (fixCat) { out.cardCategory = sc.category; out.category = indexCategory; }
  return out;
}

/** Karta robocza z pliku fixture (tylko tryb dev). Opcjonalnie limity czasu = propozycje karty (timeLimitProposalSec) — wyłącznie do prób, plik się nie zmienia. */
async function loadDevScenario() {
  const d = devInfo();
  const sc = await loadJSON(`./scenarios/${d.file}`);
  if (!d.proposalLimits) return sc;
  const c = structuredClone(sc);
  for (const n of Object.values(c.nodes)) if (n.timeLimitSec == null && Number.isFinite(n.timeLimitProposalSec)) { n.timeLimitSec = n.timeLimitProposalSec; n.timeLimitMissing = false; n.devProposalLimit = true; }
  return c;
}

/* ---------- powłoka ---------- */
const TABS = [
  { id: "start", label: "Start", icon: "home", href: "#/start" },
  { id: "nauka", label: "Nauka", icon: "book", href: "#/nauka" },
  { id: "testy", label: "Testy", icon: "timer", href: "#/testy" },
  { id: "wiedza", label: "Wiedza", icon: "library", href: "#/wiedza" },
  { id: "postepy", label: "Postępy", icon: "chart", href: "#/postepy" },
];

export function navbar(active) {
  const reviews = visibleReviews().length;
  return h("nav", { class: "navbar no-print", "aria-label": "Główna nawigacja" },
    h("div", { class: "navbar-inner" },
      TABS.map((t) =>
        h("a", { href: t.href, "aria-current": t.id === active ? "page" : null, "data-tab": t.id },
          h("span", { class: "pill" }, icon(t.icon), t.id === "testy" && reviews ? h("span", { class: "badge", role: "img", "aria-label": `${reviews} powtórek` }, String(reviews)) : null),
          t.label)
      )
    )
  );
}

export function avatarButton() {
  return h("button", { class: "avatar-wrap", "aria-label": "Profil i ustawienia", onclick: () => go("#/profil"), "data-testid": "avatar" },
    h("span", { class: "avatar", "aria-hidden": "true" }, initials()));
}

/**
 * Ekran z zakładką (górny pasek + dolna nawigacja).
 */
export function tabScreen(id, title, children, { brand = false } = {}) {
  return h("div", { class: "screen has-nav", "data-screen": id },
    h("header", { class: "topbar" },
      brand ? h("div", { class: "brand" }, logo({ horizontal: true })) : h("h1", {}, title),
      avatarButton()),
    h("main", { id: "main", class: "content", tabindex: "-1" }, children),
    navbar(id)
  );
}

/** Ekran podrzędny (strzałka wstecz, bez dolnej nawigacji). */
export function subScreen(id, title, children, { backTo = "#/start", actions = [], closeIcon = false, onBack } = {}) {
  return h("div", { class: "screen", "data-screen": id },
    h("header", { class: "topbar back" },
      h("button", { class: "icon-btn", "aria-label": closeIcon ? "Zamknij" : "Wstecz", onclick: onBack || (() => back(backTo)), "data-testid": "back" }, icon(closeIcon ? "close" : "back")),
      h("h1", {}, title),
      actions),
    h("main", { id: "main", class: "content", tabindex: "-1" }, children)
  );
}

/** Etykieta treści: scenariusze od recenzenta nie są makietami, tylko treścią w recenzji (sc.reviewStatus). */
export const contentLabel = (sc) => (sc?.reviewStatus ? "treść w recenzji medycznej, niezatwierdzona" : CONTENT_LABEL);
export function mockFooter(extra = "", sc = null) {
  return h("p", { class: "mock-label" }, extra ? `${extra} · ` : "Treść: ", h("b", {}, contentLabel(sc)));
}
export function t15Footer() {
  return h("p", { class: "footer-note" }, T.T15);
}

export function listItem({ href, onclick, lead, leadClass = "", title, sub, trailing, testid }) {
  const tag = href ? "a" : "button";
  return h(tag, { class: "list-item", href, onclick, "data-testid": testid, type: href ? null : "button" },
    lead ? h("span", { class: `lead ${leadClass}` }, typeof lead === "string" ? icon(lead) : lead) : null,
    h("span", { class: "grow" }, h("span", { class: "t", style: { display: "block" } }, title), sub ? h("span", { class: "s", style: { display: "block" } }, sub) : null),
    trailing === undefined ? h("span", { class: "chev" }, icon("chev")) : trailing);
}

/** Otwiera formularz zgłoszenia z kontekstem. */
export function openFeedback({ type = "pomysl", scenarioId = runtime.currentScenarioId, screen = runtime.currentScreen, lockedTypes } = {}) {
  sessionStorage.setItem("zrm-feedback-ctx", JSON.stringify({ type, scenarioId, screen, lockedTypes }));
  go("#/zglos");
}

/** Arkusz z informacją o źródle dźwięku (T12). */
export function soundSourceSheet() {
  const m = openModal(
    h("div", { class: "stack" },
      h("h2", { class: "h2" }, "ⓘ Źródło dźwięku"),
      h("p", { "data-testid": "sound-short" }, SOUND_SHORT),
      h("p", { class: "small muted" }, "Dźwięk odtwarzamy tylko w karcie 09 (osłuchiwanie), po dotknięciu przycisku. Pozostałe scenariusze nie odtwarzają dźwięków."),
      soundAttribution(),
      h("button", { class: "btn btn-filled btn-block", onclick: () => m.close() }, "Zamknij")),
    { sheet: true, label: "Źródło dźwięku" });
}

export function setConsentFlag(key, val) {
  updateState((s) => {
    s.consents = { ...(s.consents || {}), [key]: val, [`${key}At`]: new Date().toISOString() };
  });
}

/** Wczytuje bieżący stan aktywności pytań przed wyświetleniem liczników i Powtórek. */
export async function ensureQuizActivityLoaded() {
  const reviews = getState().reviews || [];
  if (!reviews.length) return;
  const files = ["./content/quiz-przypomnienia.json", ...(QUIZ_ENGINE_CONFIG.additionalBanks || [])];
  if (reviews.some((r) => r && String(r.id).startsWith("lekcja-"))) files.push("./content/nauka-urazy-v3.json");
  for (const entry of ADDITIONAL_LESSONS) {
    const prefix = "lekcja-" + entry.pathId + "-" + entry.lessonId;
    if (reviews.some((r) => r && (String(r.id) === prefix || String(r.id).startsWith(prefix + "-p")))) files.push(entry.file);
  }
  if (reviews.some((r) => r && String(r.id).startsWith("quiz-"))) files.push("./content/quiz.json");
  const results = await Promise.allSettled(files.map((file) => loadJSON(file)));
  for (const result of results) {
    if (result.status === "rejected" && result.reason?.code === "UPDATE_REQUIRED") throw result.reason;
  }
}
