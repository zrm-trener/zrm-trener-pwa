/** Scenariusz: briefing → decyzje z timerem → pauza / koniec czasu → omówienie → karta wiarygodności. */
import { h, icon, catChip, openModal, snackbar, fmtSec, download } from "../ui.js";
import { subScreen, go, runtime, loadScenario, mockFooter, openFeedback, soundSourceSheet, nDecyzji, vibrationSupported, scenarioLocked, contentLabel, isDevScenario, devInfo, reviewModeOn } from "../core.js";
import { isPlayable, isExtended, hasHiddenMonitor } from "../interactive.js";
import { isLungAuscultation, lungDisplayText } from "../osluchiwanie-4-pola.js";
import { countDecisionSteps } from "../scoring.js";
import { renderStep, interactiveDebrief, studentText, splitQuestion, situationAndQuestion } from "./steps.js";
import { hintToggle, previousStepBanner, wenflReaction, wenflAvatar } from "../wenfloniusz.js";
import { displayOrder } from "../shuffle.js";
import { monitorView, createMonitorTracker } from "./monitor.js";
/** Rola gracza z karty; placeholder w nawiasie kwadratowym („[… DO UZUPEŁNIENIA …]”) nie jest pokazywany uczniowi. */
const roleOk = (sc) => typeof sc.playerRole === "string" && sc.playerRole.trim() !== "" && !sc.playerRole.trim().startsWith("[");
import { loadGrafika } from "./ampularium.js";
import { loadDesigner, setChestKey, selectDrawing } from "./anatomy-svg.js";
import { verdict, ruleText } from "../scoring.js";
import { stepDebrief } from "../drug-debrief.js";
import { dedupeExplanation, dedupeSourceList, sourceInfo, withDot, createSourceDeduplicator, normalizeReviewers, credibilityText, credibilityList } from "../sources.js";
import { dispatchOf, createEngine } from "../engine.js";
import { getState, updateState, saveResult, resultFromSnapshot, saveSession, loadSession, clearSession, loadResults, addReview, markActiveToday, todayKey } from "../storage.js";
import { T } from "../legal.js";
import { APP_NAME, CONTENT_LABEL, APP_VERSION, PASS_RULE, DEV_BANNER } from "../config.js";

const PHASE_LABEL = { spokojnie: "Spokojnie", uwaga: "Uwaga", krytycznie: "Krytycznie" };
const PHASE_ICON = { spokojnie: "clock", uwaga: "warn", krytycznie: "octagon" };

const newRunId = () => (crypto.randomUUID ? crypto.randomUUID() : `run-${Date.now()}-${Math.random().toString(36).slice(2)}`);
const noLimit = () => reviewModeOn() ? "bez limitu czasu (limit ustali recenzent)" : "bez limitu czasu";
/** Nazwa kroku dla ucznia: z „Krok 3a · Ponowna ocena…” zostaje „Ponowna ocena…” (numery i wariant to oznaczenia karty). */
const stepName = (node) => (node?.stepTitle || "").replace(/^Krok\s+\w+(?:\s*\([^)]*\))?\s*·\s*/i, "").trim() || "Krok";
/**
 * Techniczne id kroków (krok-3r, krok-3s, krok-z, nzk-1, ana-2…) nie trafiają do UI. Teksty z karty (uwagi recenzji, punkty otwarte), które się na nie powołują,
 * pokazują zamiast id tytuł kroku w cudzysłowie. Mapa jest ustawiana przy wejściu na ekran scenariusza (briefing, gra, omówienie, karta wiarygodności).
 */
let ID_NAMES = { re: null, map: new Map() };
function setIdNames(sc) {
  const map = new Map();
  for (const [id, n] of Object.entries(sc?.nodes || {})) if (/^[a-z]+-[0-9a-z]+$/i.test(id)) map.set(id.toLowerCase(), stepName(n) === "Krok" ? "krok scenariusza" : `„${stepName(n)}”`);
  const ids = [...map.keys()].sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  ID_NAMES = { re: ids.length ? new RegExp(`(?<![\\w-])(?:${ids.join("|")})(?![\\w-])`, "gi") : null, map };
}
const stepNameOf = stepName;
export const deId = (t) => (typeof t === "string" && ID_NAMES.re ? t.replace(ID_NAMES.re, (m) => ID_NAMES.map.get(m.toLowerCase()) ?? m) : t);
const decisionNodes = (sc) => Object.values(sc.nodes).filter((n) => isPlayable(n) && n.branch !== "nzk");

/** Baner trybu deweloperskiego (karta robocza spoza index.json). */
export function devBanner(sc, snap = null) {
  if (!sc || !isDevScenario(sc.id)) return null;
  const d = devInfo();
  return h("div", { class: "crit-box dev-banner", role: "note", "data-testid": "dev-banner" },
    h("b", {}, DEV_BANNER), h("p", { class: "xs" }, `${d.label} · wariant przebiegu ${snap?.variant ? `${snap.variant} (${snap.variantMode === "forced" ? "wymuszony w adresie" : "wylosowany na starcie"})` : d.variant ? `${d.variant} (wymuszony w adresie)` : "losowany na starcie"}${d.proposalLimits ? " · limity czasu = propozycje karty (tylko próba)" : ""}${d.drawing === "własny" ? " · rysunek klatki: zapasowy (własny)" : ""}`));
}

/** Opis limitów w briefingu. Tryb dzienny to jedna decyzja (pierwszy krok), nie cały scenariusz. */
export function limitText(sc, daily = false) {
  const first = sc.nodes[sc.startNodeId];
  if (daily) return `1 decyzja · ${first.timeLimitSec != null ? `limit ${first.timeLimitSec} s` : noLimit()}`;
  const nodes = decisionNodes(sc);
  const lim = nodes.map((n) => n.timeLimitSec).filter((x) => x != null);
  const unl = nodes.length - lim.length;
  let t = isExtended(sc) ? `${nDecyzji(countDecisionSteps(sc))} (najdłuższa ścieżka)` : nDecyzji(nodes.length);
  if (lim.length) { const a = Math.min(...lim), b = Math.max(...lim); t += ` · limit ${a === b ? a : `${a}–${b}`} s na krok`; }
  if (unl) t += ` · ${unl === nodes.length ? "wszystkie kroki" : `${unl} z ${nodes.length} kroków`} ${noLimit()}`;
  return t;
}

/**
 * Czy tekst banera zaczyna się już od statusu recenzji (np. „Treść do weryfikacji · …”), niezależnie od wielkości liter
 * i od kropki / dwukropka / myślnika po statusie. Wtedy statusu nie doklejamy drugi raz.
 */
export function bannerRepeatsStatus(status, banner) {
  const norm = (t) => String(t || "").replace(/\s+/g, " ").trim().toLocaleLowerCase("pl");
  const st = norm(status).replace(/[\s.:;,·—–-]+$/u, "");
  const bn = norm(banner);
  if (!st || !bn.startsWith(st)) return false;
  const rest = bn.slice(st.length);
  return rest === "" || /^[\s.:;,·—–-]/u.test(rest);
}
/** Części banera: [status do pogrubienia albo null, tekst banera]. Baner jest zawsze widoczny — usuwamy tylko powtórzony prefiks. */
export function reviewBannerParts(sc) {
  const body = sc?.banner || "Treść w trakcie recenzji medycznej";
  const status = sc?.reviewStatus || "";
  return [status && !bannerRepeatsStatus(status, body) ? status : null, body];
}
/** Status powtórzony przez baner „Treść do weryfikacji” pokazujemy na ekranie tylko w banerze. */
function duplicateReviewStatus(sc, value) {
  if (!sc || typeof sc.disclaimer !== "string" || !sc.disclaimer.trim().toLocaleLowerCase("pl").startsWith("treść do weryfikacji.")) return false;
  const clean = (t) => String(t || "").replace(/[.\s]+$/u, "").trim().toLocaleLowerCase("pl");
  if (clean(value) !== "treść do weryfikacji") return false;
  const [status, body] = reviewBannerParts(sc);
  return clean(status || "") === clean(value) || bannerRepeatsStatus(value, body);
}
/** Baner „treść w recenzji” — na briefingu, w omówieniu i na karcie wiarygodności (tekst z pliku scenariusza). */
export function reviewBanner(sc) {
  if (!sc || (sc.status !== "testowy" && !sc.reviewStatus)) return null;
  const [status, body] = reviewBannerParts(sc);
  return h("div", { class: "warn-box", role: "note", "data-testid": "review-banner" }, icon("warn"),
    h("span", {}, status ? h("b", {}, `${status}. `) : null, body));
}
/** Tekst banera do eksportu omówienia (ta sama deduplikacja co na ekranie). */
export function reviewBannerLine(sc) {
  if (!sc?.banner) return null;
  const [status, body] = reviewBannerParts(sc);
  return status ? `${status}. ${body}` : body;
}

/** Karta uproszczona (np. 07): widoczny znacznik i notka z pliku scenariusza — na briefingu, w omówieniu i na karcie wiarygodności. */
export function simplifiedBlock(sc) {
  if (!sc?.simplified) return null;
  return h("div", { class: "info-box", role: "note", "data-testid": "simplified" }, icon("info"),
    h("span", {}, h("b", {}, "Wersja uproszczona. "), sc.simplifiedNote || "Scenariusz uproszczony."));
}
/**
 * Z debrief.source wycinamy wyłącznie:
 *  — stary wariant kończący się na „nie wymóg ERC.”,
 *  — dokładny dopisek z config (PASS_RULE.note), żeby oficjalne zdanie pokazało się raz, przy werdykcie.
 * Szerokiego wycinania „Próg dydaktyczny…” nie stosujemy.
 */
const stripPassSentence = (s) => {
  let t = String(s || "").replace(/\s*Próg dydaktyczny,\s*nie wymóg ERC\.\s*$/, "").trim();
  const note = PASS_RULE.note || "";
  if (note && t.endsWith(note)) t = t.slice(0, -note.length).trim();
  return t;
};

/** Znaczniki recenzji (proposal, openPoints) — tryb testowy. */
function markChips(x) {
  const out = [];
  if (!reviewModeOn()) return out; // poza trybem recenzenta (?recenzja=1) chipy recenzji nie trafiają do DOM
  if (x?.proposal) out.push(h("span", { class: "rv rv-prop", "data-mark": "proposal" }, "PROPOZYCJA"));
  for (const op of x?.openPoints || []) out.push(h("span", { class: "rv", "data-mark": "open" }, deId(op)));
  return out;
}
const ORIGIN = { card: "uzasadnienie z karty", derived: "uzasadnienie wyprowadzone z faktów karty — do potwierdzenia", missing: "brak uzasadnienia w karcie" };
const TREND = { up: "↑", down: "↓" };

/* ---------------- 11 briefing ---------------- */
export async function briefingScreen(id, query) {
  const sc = await loadScenario(id);
  setIdNames(sc);
  runtime.currentScenarioId = sc.id;
  if (await scenarioLocked(sc.id)) return go("#/zakup"); // blokada wg index.json (free / testAccess), nie wg pola free w karcie
  // Od otwarcia briefingu do debriefu: nowy SW nie przejmuje aplikacji (jak na ekranie decyzji).
  runtime.inSession = true;
  const first = sc.nodes[sc.startNodeId];
  const src = sourceInfo(sc);
  const hidden = hasHiddenMonitor(sc); // monitor pusty na starcie: parametry dopiero po pomiarze
  const params = sc.paramSchema.map((p) => h("div", { class: "row", style: { justifyContent: "space-between", padding: "6px 0", borderTop: "1px solid var(--outline-variant)" } }, h("span", { class: "small" }, p.label), h("b", { class: "small" }, hidden ? "nie zmierzono" : `${first.params?.[p.id]?.value ?? "—"}${p.unit && first.params?.[p.id]?.value !== "—" ? ` ${p.unit}` : ""}`)));
  const daily = query.get("dzienna") === "1";
  const session = loadSession();
  const hasSession = session && session.scenarioId === sc.id;
  const el = subScreen("briefing", "", [
    h("div", { class: "row" }, catChip(sc.category), sc.simplified ? h("span", { class: "chip", style: { cursor: "default" }, "data-testid": "chip-simplified" }, "wersja uproszczona") : null, roleOk(sc) ? h("span", { class: "chip", style: { cursor: "default" }, "data-testid": "chip-role" }, `Rola: ${sc.playerRole}`) : null),
    devBanner(sc),
    h("h1", { class: "h1" }, sc.title),
    roleOk(sc) ? h("p", { class: "small", "data-testid": "brief-role" }, h("b", {}, "Twoja rola: "), sc.playerRole, sc.team ? ` · ${sc.team}` : "", "") : null,
    h("p", { class: "small muted", "data-testid": "brief-limits" }, `${sc.level} · ok. ${sc.estimatedMinutes} min · ${limitText(sc, daily)}${daily ? " · tryb: jedna decyzja dziennie" : ""}`),
    reviewBanner(sc) || (sc.status === "testowy" ? h("div", { class: "warn-box" }, icon("warn"), h("span", {}, sc.banner || "Scenariusz-makieta")) : null),
    simplifiedBlock(sc),
    reviewNotes(sc),
    h("section", { class: "card" },
      h("p", { class: "overline", "data-testid": "dispatch-title" }, dispatchOf(sc).title),
      h("p", { style: { fontStyle: "italic", margin: "6px 0 10px" }, "data-testid": "dispatch-text" }, dispatchOf(sc).text),
      params),
    h("div", { class: "row small" }, h("span", { style: { color: "var(--spokojnie-main)" } }, icon("clock")), h("span", {}, h("b", {}, "Zegar ruszy po dotknięciu Start. "), "Limit liczy tylko czas decyzji, nie czytanie.")),
    h("p", { class: "small muted", "data-testid": "t9" }, T.T9),
    mockFooter("", sc),
    h("div", { class: "actionbar" },
      hasSession ? h("button", { class: "btn btn-tonal btn-block", onclick: () => go(`#/gra/${sc.id}?wznow=1`), "data-testid": "resume-brief" }, "Wznów przerwany scenariusz") : null,
      h("button", { class: "btn btn-filled btn-big btn-block", "data-testid": "start", onclick: () => {
        clearSession();
        runtime.play = null;
        go(`#/gra/${sc.id}${daily ? "?dzienna=1" : ""}`);
      } }, icon("play"), "Start"),
      h("p", { class: "xs muted", style: { textAlign: "center" }, "data-testid": "t17" }, `${dedupeBriefingSources(src, sc)}`)),
  ], { backTo: "#/testy", closeIcon: true, actions: [h("button", { class: "icon-btn", "aria-label": "ⓘ Źródło dźwięku", onclick: soundSourceSheet }, icon("volume"))] });
  // hash jest już nowy, gdy router woła _onLeave: przy Starcie (#/gra/...) zostawiamy inSession
  el._onLeave = () => { if (!/^#\/gra\//.test(location.hash)) runtime.inSession = false; };
  return el;
}

/* ---------------- 12–14 decyzja ---------------- */
/** Tryb dev ?rysunek=projektant: szkic rysunku klatki od Projektanta (v4) zamiast własnego; strefy czytane z pliku SVG. */
const GRAFIKA_NODES = new Set(["oxygenTherapy", "drugSelection", "auscultation"]);
const usesGrafika = (sc) => Object.values(sc?.nodes || {}).some((n) => GRAFIKA_NODES.has(n?.type));
async function ensureDrawing(sc) {
  // domyślny rysunek klatki: przód v6b + tył v6c od Projektanta (?dev=09&rysunek=tylv4 → awaryjny tył v4) (strefy z plików SVG); tylko ?dev=09&rysunek=wlasny wraca do rysunku zapasowego własnego
  const base = new URL("./scenarios/grafika/", document.baseURI).href;
  const own = devInfo()?.drawing === "własny";
  setChestKey(devInfo()?.drawing === "tylv4" ? "chestV4" : "chest");
  const nodes = Object.values(sc?.nodes || {});
  if (sc && !own && nodes.some((n) => n?.type === "auscultation" && n.subtype !== "palpation")) await loadDesigner(base, devInfo()?.drawing === "tylv4" ? "chestV4" : "chest").catch(() => false);
  // karta 10: badanie brzucha (palpation) — rysunek brzucha v3 (zawsze z pliku; rysunku zapasowego brzucha nie ma)
  if (sc && nodes.some((n) => n?.type === "auscultation" && n.subtype === "palpation")) await loadDesigner(base, "abdomen").catch(() => false);
  selectDrawing(own ? "brak" : devInfo()?.drawing === "tylv4" ? "chestV4" : "chest");
  // rysunki ampularium i sposobów podania tlenu (pliki w scenarios/grafika); bez nich kroki mają prostą listę zapasową
  // karta 09 działa też bez ?dev=09: rysunki wczytujemy dla każdego scenariusza z krokami tlenu, leków albo osłuchiwania
  if (sc && usesGrafika(sc)) await loadGrafika(new URL("./scenarios/grafika/", document.baseURI).href).catch(() => false);
}
export async function playScreen(id, query) {
  const sc = await loadScenario(id);
  setIdNames(sc);
  await ensureDrawing(sc);
  runtime.currentScenarioId = sc.id;
  if (await scenarioLocked(sc.id)) { runtime.inSession = false; go("#/zakup"); return null; } // B10: płatne także z bezpośredniego adresu
  const daily = query.get("dzienna") === "1";
  let engine;
  let restoredTimeout = null; // B5: ekran „Czas na decyzję minął” przeżywa odświeżenie
  let restoredCritical = null; // ekran wyjaśnienia błędu krytycznego przeżywa odświeżenie
  if (runtime.play && runtime.play.scenario.id === sc.id && !runtime.play.finished) {
    engine = runtime.play.engine;
  } else {
    const saved = loadSession(); // Start z briefingu czyści sesję; inaczej (wznów, przeładowanie) wznawiamy
    if (saved && saved.scenarioId === sc.id) {
      engine = createEngine(sc, { restore: saved.engine });
      restoredTimeout = saved.pendingTimeout || null;
      restoredCritical = saved.pendingCritical || null;
      runtime.play = { engine, scenario: sc, daily: saved.daily, runId: saved.runId || newRunId() };
    } else {
      engine = createEngine(sc, { variant: isDevScenario(sc.id) ? devInfo().variant || undefined : undefined }); // bez wymuszenia: courseVariants.assignmentMode (karta 09: losowanie raz na start)
      engine.start();
      runtime.play = { engine, scenario: sc, daily, runId: newRunId() };
    }
  }
  const play = runtime.play;
  runtime.inSession = true;
  const settings = getState().settings;

  const stateIcon = h("span", { "aria-hidden": "true" });
  const stateLabel = h("b", {});
  const stepLabel = h("small", {});
  const clock = h("span", { class: "clock", role: "timer", "aria-live": "off", "data-testid": "clock" });
  const srLive = h("span", { class: "sr-only", "aria-live": "assertive" });
  const progI = h("i", {});
  const canVibrate = vibrationSupported(); // B13: iOS/Safari nie ma navigator.vibrate
  const vibrNote = h("span", { class: "xs", "data-testid": "vibr-note", style: { display: "none", padding: "0 0 2px" } }, "wibracja");
  const pauseBtn = h("button", { class: "icon-btn", "aria-label": "Pauza", "data-testid": "pause", onclick: () => openPause() }, icon("pause"));
  const timerbar = h("div", { class: "timerbar", "data-phase": "spokojnie" },
    h("div", { class: "trow" }, h("div", { class: "state" }, stateIcon, h("div", { style: { minWidth: 0 } }, stateLabel, stepLabel)), clock, pauseBtn),
    vibrNote,
    h("div", { class: "prog" }, progI), srLive);
  const body = h("main", { class: "play-body", id: "main", tabindex: "-1" });
  const root = h("div", { class: "play", "data-screen": "decyzja" }, timerbar, body,
    h("p", { class: "play-foot" }, "Nazwy międzynarodowe · dawki po recenzji · ", h("b", {}, contentLabel(sc))));

  // wysokość paska czasu — przyklejony monitor (.ix-sticky) siedzi tuż pod nim
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => root.style.setProperty("--timerbar-h", `${timerbar.offsetHeight}px`)).observe(timerbar);
  let renderedNode = null;
  let lastPhase = null;
  let vibrated = null;
  let lastHistLen = engine.getSnapshot().history.length;
  let overlayOpen = false;
  let timer = null;
  let lastSaved = 0;
  const EXT = isExtended(sc);
  let stepView = null; // widok kroku interaktywnego { el, refresh }
  let monView = null; // monitor z ukrytymi parametrami (format rozszerzony)
  const monTracker = createMonitorTracker(); // „było N” i „pomiar m:ss temu” przeżywają zmianę kroku

  let pendingTimeout = null;
  let pendingCritical = null;
  function persist() {
    saveSession({ scenarioId: sc.id, daily: play.daily, runId: play.runId, engine: engine.serialize(), pendingTimeout, pendingCritical });
  }

  function revealStepBanner() {
    if (!body.querySelector(".wenfl--step-banner")) return;
    window.scrollTo(0, 0);
  }

  function renderBody(snap) {
    const node = snap.node;
    renderedNode = snap.nodeId;
    stepView = null;
    monView?.destroy?.();
    monView = null;
    if (EXT) return renderExtended(snap);
    const primary = sc.paramSchema.filter((p) => p.primary).slice(0, 3);
    const shown = primary.length ? primary : sc.paramSchema.slice(0, 3);
    const mp = (p) => {
      const v = snap.params[p.id] || { value: "—" };
      return h("div", { class: "mp" }, h("div", { class: "ml" }, p.label.replace(/\s*\(.*\)/, "")), h("div", { class: "mv" }, v.value), h("div", { class: "mu" }, p.unit || (p.label.match(/\((.*)\)/)?.[1] ?? "")),
        v.trend !== "none" ? h("div", { class: "trend" }, v.trend === "up" ? "↑ wzrost" : "↓ spadek") : null, v.example ? h("div", { class: "mu" }, "przykład") : null);
    };
    const opts = displayOrder(node.options, node).map((o, i) => { // kolejność odpowiedzi: losowa przy każdym wyświetleniu; litera A–D to tylko pozycja na ekranie, ocena idzie po o.id
      const marks = markChips(o); // tryb testowy: PROPOZYCJA i otwarte punkty; uwagi i ocena dopiero w omówieniu
      return h("button", { class: "opt", "data-testid": `opt-${o.id}`, onclick: (e) => choose(o.id, e.currentTarget) },
        h("span", { class: "key", "aria-hidden": "true" }, "ABCD"[i]),
        h("span", { class: "opt-main" }, h("span", {}, o.label), marks.length ? h("span", { class: "rvrow", "data-testid": `opt-marks-${o.id}` }, marks) : null));
    });
    const nodeMarks = markChips(node);
    body.replaceChildren(
      h("div", { class: "role-row" }, catChip(sc.category), h("span", { class: "grow" }, roleOk(sc) ? sc.playerRole[0].toUpperCase() + sc.playerRole.slice(1) : ""),
        h("button", { class: "icon-btn", "aria-label": "Telefon do lekarza (SBAR)", onclick: sbarSheet, "data-testid": "sbar" }, icon("phone")),
        h("button", { class: "icon-btn", "aria-label": "ⓘ Źródło dźwięku", onclick: soundSourceSheet }, icon("volume"))),
      h("section", { class: "monitor", "aria-label": "Monitor" },
        h("div", { class: "mgrid" }, shown.map(mp)),
        h("div", { class: "all" }, h("button", { onclick: () => allParams(snap), "data-testid": "all-params" }, `Wszystkie parametry (${sc.paramSchema.length}) ▾`))),
      previousStepBanner(snap),
      h("p", { class: "question", id: "q" }, node.description),
      hintToggle(splitQuestion(node.description).hint || "Podpowiedź: przeczytaj uważnie pytanie i sprawdź parametry na monitorze."),
      snap.unlimited ? h("p", { class: "small no-limit-note", "data-testid": "no-limit-note" }, icon("clock"), `Krok ${noLimit()}.`) : null,
      nodeMarks.length ? h("div", { class: "rvrow", "data-testid": "node-marks" }, nodeMarks) : null,
      h("div", { class: "options", role: "group", "aria-labelledby": "q" }, opts));
    revealStepBanner();
  }

  /** Format rozszerzony (karta 09+): monitor z ukrytymi parametrami, kroki interaktywne, ścieżka ALS. */
  function renderExtended(snap) {
    const node = snap.node;
    monView = monitorView(sc, monTracker);
    monView.refresh(snap.params, snap);
    const nzk = node.branch === "nzk" || node.branch === "als" || node.alsPart === true;
    // Widok ucznia: bez roli/kategorii, numeru kroku w treści i notatek roboczych (nazwa kroku jest w nagłówku); baner dev zostaje.
    const head = [
      devBanner(sc, snap),
      monView.el,
      previousStepBanner(snap),
      nzk ? h("div", { class: "crit-box wenfl-note", role: "alert", "data-testid": "nzk-banner" }, wenflAvatar("uwaga", 52), h("div", { class: "wenfl-note__text" }, h("b", {}, "Nagłe zatrzymanie krążenia — ścieżka ALS."), h("p", { class: "xs" }, "Po NZK scenariusz jest niezaliczony; kroki ALS są oceniane i wliczane do wyniku."))) : null,
    ];
    if (node.type === "decision") {
      const opts = displayOrder(node.options, node).map((o, i) => h("button", { class: "opt", "data-testid": `opt-${o.id}`, onclick: (e) => choose(o.id, e.currentTarget) },
        h("span", { class: "key", "aria-hidden": "true" }, "ABCD"[i]), h("span", { class: "opt-main" }, h("span", {}, o.label))));
      const { sit: dsit, q: dqq, hint: dhint } = situationAndQuestion(node);
      const dq = { q: dqq, hint: dhint };
      body.replaceChildren(...head.filter(Boolean),
        dsit ? h("p", { class: "small ix-situation" }, dsit) : null,
        h("p", { class: "question", id: "q", tabindex: "-1" }, dq.q),
        dq.hint ? h("p", { class: "xs muted" }, dq.hint) : null,
        hintToggle(dq.hint || "Podpowiedź: przeczytaj uważnie pytanie i sprawdź parametry na monitorze."),
        h("div", { class: "options", role: "group", "aria-labelledby": "q" }, opts));
      body.classList.add("ix-body");
      revealStepBanner();
      return;
    }
    stepView = renderStep(node, snap, {
      act: (fn) => { const s = engine.getSnapshot(); if (s.phase !== "decision" || s.paused) return; fn(engine); persist(); const s2 = engine.getSnapshot(); if (s2.nodeId !== renderedNode || s2.finished) return update(); stepView?.refresh(s2); monView?.refresh(s2.params, s2); },
      finish: () => { const s = engine.getSnapshot(); if (s.phase !== "decision" || s.paused) return false; if (s.node?.type === "oxygenTherapy") monTracker.tweenUntil = monTracker.activeMs + 45000; if (s.node?.type === "drugSelection") monTracker.tweenUntil = 0; engine.finishStep(); lastHistLen = engine.getSnapshot().history.length; persist(); afterStep(); return true; },
    }, sc);
    placeStatusText(snap, stepView.el);
    body.replaceChildren(...head.filter(Boolean), stepView.el);
    body.classList.add("ix-body");
    revealStepBanner();
  }

  /** statusText zapisu poprzedniego kroku (np. komunikat kombinacji leków, paramsAfterCombos[].message): istniejący dymek stanu pacjenta (.patient-bubble, role=status, aria-live=polite)
   *  w treści kolejnego kroku, zaraz pod tekstem sytuacji, NAD pytaniem (kolejność: sytuacja → dymek pacjentki → pytanie → podpowiedzi → lista pomiarów) — nie pod monitorem, nie w banerze,
   *  nie przy stopce. Gdy krok nie ma osobnego tekstu sytuacji, dymek stoi przed pytaniem. Tekst z karty bez zmian; znika po zamknięciu tego kroku. */
  function placeStatusText(snap, stepEl) {
    const last = snap.history?.[snap.history.length - 1];
    const text = typeof last?.statusText === "string" ? last.statusText.trim() : "";
    if (!text) return;
    const live = h("div", { class: "patient-bubble step-status", role: "status", "aria-live": "polite", "data-testid": "step-status-text" });
    const sit = stepEl.querySelector(".ix-situation"), q = stepEl.querySelector("#q");
    if (sit) sit.after(live); else if (q) q.before(live); else stepEl.prepend(live);
    setTimeout(() => { live.textContent = text; }, 60); // tekst po wstawieniu kontenera do DOM — czytnik ekranu zgłasza zmianę regionu aria-live
  }

  function allParams(snap) {
    const m = openModal(h("div", { class: "stack" },
      h("h2", { class: "h2" }, "Wszystkie parametry"),
      h("dl", { style: { background: "var(--mon-surface)", color: "var(--mon-on-surface)", borderRadius: "16px", padding: "8px 14px" } },
        sc.paramSchema.map((p) => h("div", { class: "row", style: { justifyContent: "space-between", minHeight: "40px", borderBottom: "1px solid var(--mon-divider)" } }, h("dt", { style: { color: "var(--mon-label)" } }, p.label), h("dd", { style: { margin: 0, fontWeight: 800 } }, snap.params[p.id]?.measured === false ? "nie zmierzono" : `${snap.params[p.id]?.value ?? "—"} ${snap.params[p.id]?.value !== "—" ? p.unit : ""}${snap.params[p.id]?.stale ? " (poprzedni pomiar)" : ""}`)))),
      h("p", { class: "xs muted" }, sc.reviewStatus ? "Zegar biegnie dalej (o ile krok ma limit). Wartości z karty; po kroku 1 brak nowych wartości w karcie (OP-8)." : "Zegar biegnie dalej. Wartości: makieta."),
      h("button", { class: "btn btn-filled btn-block", onclick: () => m.close() }, "Wróć do decyzji")), { sheet: true, label: "Wszystkie parametry" });
  }

  function sbarSheet() {
    const row = (l, t) => h("div", { class: "row", style: { minHeight: "56px", borderTop: "1px solid var(--outline-variant)" } }, h("span", { class: "key", style: { width: "32px", height: "32px", borderRadius: "8px", display: "grid", placeItems: "center", background: "var(--hero)", color: "var(--on-hero)", fontWeight: 800 } }, l), h("div", { class: "grow" }, h("p", { class: "xs muted" }, t), h("b", { class: "small" }, "[treść po recenzji]")));
    const m = openModal(h("div", { class: "stack" },
      h("div", { class: "row" }, icon("phone"), h("div", {}, h("h2", { class: "h2" }, "Telefon do lekarza"), h("p", { class: "xs muted" }, "konsultacja w symulacji · schemat SBAR"))),
      row("S", "Sytuacja"), row("B", "Tło"), row("A", "Ocena"), row("R", "Prośba"),
      h("p", { class: "xs muted row" }, icon("lock"), "Leki wymagające konsultacji jako odwołania do Lp. z wykazu (Dz.U. 2025 poz. 576) — po recenzji. Zegar biegnie."),
      h("button", { class: "btn btn-filled btn-block", onclick: () => { m.close(); snackbar("Konsultacja w symulacji zgłoszona (makieta)."); } }, "Zgłoś konsultację")), { sheet: true, label: "Telefon do lekarza" });
  }

  function choose(optId, btn) {
    const snap = engine.getSnapshot();
    if (snap.phase !== "decision" || snap.paused) return;
    body.querySelectorAll(".opt").forEach((b) => (b.disabled = true));
    btn.classList.add("picked");
    btn.setAttribute("aria-pressed", "true");
    engine.choose(optId); // decyzja zapisana natychmiast (czas liczony do tapnięcia)
    lastHistLen = engine.getSnapshot().history.length;
    persist();
    if (engine.getSnapshot().criticalEnded) return afterStep(); // natychmiastowy koniec bez opóźnienia
    setTimeout(() => afterStep(), getState().settings.reduceMotion ? 0 : 260);
  }

  function afterStep() {
    const snap = engine.getSnapshot();
    if (snap.criticalEnded && snap.finished) return showCriticalEnd(snap.history[snap.history.length - 1]);
    if (play.daily && snap.history.length >= 1 && !snap.finished) engine.abort();
    const s2 = engine.getSnapshot();
    if (s2.finished) return finish(s2);
    renderBody(s2);
    body.classList.remove("enter-fwd");
    void body.offsetWidth;
    body.classList.add("enter-fwd");
    body.querySelector(".question")?.focus?.();
  }

  function finish(snap) {
    if (play.finished) return; // idempotentne: finish() bywa wołane z kliknięcia opcji i z pętli timera
    play.finished = true;
    stop();
    const result = resultFromSnapshot(snap, play.runId);
    if (play.daily) {
      result.daily = true;
      result.aborted = false;
      result.totalSteps = snap.history.length; // tryb dzienny: jedna decyzja, liczy się tylko ona
    }
    const dev = isDevScenario(sc.id); // karta robocza: bez zapisu w Postępach, powtórkach i dziennym liczniku
    if (!dev) saveResult(result);
    clearSession();
    runtime.play = null;
    runtime.inSession = false;
    // błędne kroki wracają w powtórkach
    if (!dev) snap.history.filter((s) => !s.correct).forEach((s, i) => addReview({
      id: `sc-${sc.id}-${s.nodeId}`, kind: "scenariusz", category: sc.category,
      title: `${sc.title} · ${stepName(sc.nodes[s.nodeId]) === "Krok" ? `krok ${snap.history.indexOf(s) + 1}` : stepName(sc.nodes[s.nodeId])}`, // nazwa kroku albo jego numer w przebiegu, nigdy techniczne id
      question: s.nodeDescription,
      answer: correctOptionLabel(sc, s.nodeId),
      source: s.source, reason: "Błąd w scenariuszu",
    }));
    if (!dev) updateState((st) => { st.dailyDone[todayKey()] = (st.dailyDone[todayKey()] || 0) + snap.history.length; });
    markActiveToday();
    runtime.lastResult = result;
    // B1 (test iOS 16.12): wpis #/gra/... zastępujemy omówieniem — Wstecz z omówienia nie otwiera od nowa ukończonego scenariusza
    go(`#/omowienie/${result.id}`, { replace: location.hash.startsWith("#/gra/") });
  }

  /**
   * Ekran po błędzie krytycznym, który kończy scenariusz (wersja mieszana, Paweł 29.12.2026):
   * wyjaśnienie i źródło wyłącznie z pól JSON tej opcji/kroku, poza Wenfloniusza blad-krytyczny, wynik „Nie zaliczono”.
   * Przycisk prowadzi do omówienia.
   */
  function showCriticalEnd(step) {
    if (!step) return finish(engine.getSnapshot());
    if (play.finished || root.querySelector("[data-screen=blad-krytyczny]")) return;
    document.querySelectorAll(".scrim").forEach((x) => x.remove());
    overlayOpen = true;
    pendingCritical = step;
    persist();
    const snapNow = engine.getSnapshot();
    const idx = snapNow.history.indexOf(step) >= 0 ? snapNow.history.indexOf(step) : snapNow.history.length - 1;
    const expl = (step.criticalExplain || []).filter((t) => typeof t === "string" && t.trim());
    const srcs = (step.criticalSources || []).filter((t) => typeof t === "string" && t.trim());
    const chosen = step.timedOut ? "Brak decyzji (upłynął limit czasu)" : step.optionLabel;
    const ov = h("div", { class: "screen critical-end", "data-screen": "blad-krytyczny", style: { position: "fixed", inset: 0, zIndex: 30, background: "var(--surface)", overflow: "auto" }, role: "alertdialog", "aria-labelledby": "ce-title" },
      h("div", { class: "state-hero", style: { flex: 1 } },
        reviewBanner(sc),
        h("span", { class: "state-icon", style: { color: "var(--krytycznie-main)", "--ico-on": "var(--krytycznie-on)" } }, icon("octagon", "ico big")),
        h("h1", { class: "h1", id: "ce-title", tabindex: "-1", "data-testid": "critical-end-title" }, "Nie zaliczono"),
        h("p", { class: "small", "data-testid": "critical-end-step" }, `Krok ${idx + 1} · błąd krytyczny. Scenariusz został zakończony.`),
        wenflReaction("blad-krytyczny", [
          h("b", { class: "wenfl__title" }, "Błąd krytyczny"),
          chosen ? h("p", { class: "small", "data-testid": "critical-end-choice" }, chosen) : null,
        ], { variant: "card", role: "alert", testid: "wenfl-critical-end", className: "wenfl--critical-end" }),
        expl.length ? h("div", { class: "crit-box", "data-testid": "critical-end-explain" }, expl.map((t) => h("p", { class: "small" }, t))) : null,
        srcs.length ? h("div", { class: "row", style: { flexWrap: "wrap", gap: "6px" }, "data-testid": "critical-end-source" }, sourceChips(srcs)) : null,
        h("p", { class: "xs", "data-testid": "critical-end-note" }, PASS_RULE.note),
        h("div", { class: "spacer" }),
        h("button", { class: "btn btn-filled btn-big btn-block", "data-testid": "critical-end-debrief", onclick: () => { ov.remove(); overlayOpen = false; pendingCritical = null; finish(engine.getSnapshot()); } }, "Zobacz omówienie"),
        h("p", { class: "mock-label" }, T.NOT_FOR_PATIENT),
        mockFooter()));
    root.append(ov);
    ov.querySelector("#ce-title").focus();
  }

  function showTimeout(step) {
    document.querySelectorAll(".scrim").forEach((x) => x.remove()); // B4: arkusze (parametry, SBAR) nie zasłaniają ekranu końca czasu
    overlayOpen = true;
    pendingTimeout = step;
    engine.pause("timeout-screen");
    persist();
    const node = sc.nodes[step.nodeId];
    const crit = step.critical;
    const snapNow = engine.getSnapshot();
    const nextIsEnd = snapNow.finished || (play.daily);
    const stepNo = engine.getSnapshot().history.length;
    const ov = h("div", { class: "screen", "data-screen": "koniec-czasu", style: { position: "fixed", inset: 0, zIndex: 30, background: "var(--surface)", overflow: "auto" }, role: "alertdialog", "aria-labelledby": "to-title" },
      h("div", { class: "state-hero", style: { flex: 1 } },
        h("span", { class: "state-icon", style: { color: "var(--krytycznie-main)", "--ico-on": "var(--krytycznie-on)" } }, icon("octagon", "ico big")),
        h("h1", { class: "h1", id: "to-title", tabindex: "-1" }, "Czas na decyzję minął"),
        h("p", {}, `Krok ${stepNo} · limit ${node.timeLimitSec} s. Brak decyzji też jest decyzją: stan pacjenta zmienił się zgodnie z przebiegiem scenariusza.`),
        h("div", { class: "monitor", style: { padding: "12px 14px" } }, h("p", { class: "ml" }, "Zmiana parametrów"), h("p", { style: { fontWeight: 800, color: String(node.timeout?.consequence || "[").startsWith("[") ? "inherit" : "var(--mon-alarm)" } }, node.timeout?.consequence || "[zmiana stanu — po recenzji klinicznej]")),
        !crit ? h("p", { class: "small", "data-testid": "timeout-rule" }, "Koniec czasu w kroku oznacza wynik „Niezaliczony”.") : null,
        crit ? wenflReaction("blad-krytyczny", [
          h("b", { class: "wenfl__title" }, "Błąd krytyczny"),
          h("p", { class: "small" }, `${node.timeout?.criticalLabel || "[nazwa błędu]"}. Błąd krytyczny wyklucza zaliczenie scenariusza; możesz go dokończyć, by przećwiczyć dalsze kroki.`),
        ], { variant: "avatar", avatarSize: 72, role: "alert", testid: "wenfl-critical-timeout" }) : null,
        h("div", { class: "spacer" }),
        !nextIsEnd ? h("button", { class: "btn btn-filled btn-big btn-block", "data-testid": "timeout-next", onclick: () => { ov.remove(); overlayOpen = false; pendingTimeout = null; engine.resume(); persist(); renderBody(engine.getSnapshot()); } }, `Dalej: krok ${stepNo + 1}`) : null,
        h("button", { class: `btn ${nextIsEnd ? "btn-filled btn-big" : "btn-outline"} btn-block`, "data-testid": "timeout-debrief", onclick: () => { ov.remove(); overlayOpen = false; pendingTimeout = null; if (!engine.getSnapshot().finished) engine.abort(); finish(engine.getSnapshot()); } }, nextIsEnd ? "Zobacz omówienie" : "Zakończ i zobacz omówienie"),
        mockFooter()));
    root.append(ov);
    ov.querySelector("#to-title").focus();
  }

  function openPause() {
    if (overlayOpen) return;
    engine.pause("user");
    persist();
    overlayOpen = true;
    const snap = engine.getSnapshot();
    const m = openModal(h("div", { class: "stack", "data-screen-overlay": "pauza" },
      h("span", { style: { color: "var(--secondary)" } }, icon("pause")),
      h("h2", { class: "h2" }, "Scenariusz wstrzymany"),
      h("p", { class: "small muted" }, `${snap.unlimited ? "Ten krok nie ma limitu czasu." : `Zegar stoi na ${fmtSec(snap.remainingMs)}.`} Pauza zostanie odnotowana w omówieniu. Możesz wrócić później: Testy › Wznów.`),
      h("div", { class: "actions" },
        h("button", { class: "btn btn-filled btn-block", "data-testid": "resume-play", "data-autofocus": true, onclick: () => m.close() }, "Wznów"),
        h("button", { class: "btn btn-outline btn-block", "data-testid": "save-exit", onclick: () => { persist(); stop(); runtime.inSession = false; runtime.play = null; m.close(true); go("#/testy"); } }, "Zakończ i zapisz postęp"),
        h("button", { class: "btn btn-text btn-block", "data-testid": "exit-nosave", onclick: () => { stop(); clearSession(); runtime.inSession = false; runtime.play = null; m.close(true); go("#/testy"); } }, "Zakończ bez zapisu"))),
      { label: "Pauza", dismissible: true, onClose: () => { overlayOpen = false; if (runtime.play) { engine.resume(); persist(); } } });
    const origClose = m.close;
    m.close = (leaving) => { if (leaving) runtime.play = null; origClose(); };
  }

  function update() {
    if (!document.contains(root)) return stop();
    const snap = engine.tick();
    if (snap.history.length > lastHistLen) {
      const step = snap.history[snap.history.length - 1];
      lastHistLen = snap.history.length;
      if (snap.criticalEnded && snap.finished) {
        showCriticalEnd(step);
        return;
      }
      if (step.timedOut) {
        if (play.daily && !snap.finished) engine.abort();
        showTimeout(step);
        if (!engine.getSnapshot().finished) renderBody(engine.getSnapshot());
        return;
      }
    }
    if (snap.finished) {
      if (overlayOpen) return null;
      // choose() aktualizuje lastHistLen od razu i odracza afterStep(); pętla timera nie może pominąć ekranu końca
      if (snap.criticalEnded) return showCriticalEnd(snap.history[snap.history.length - 1]);
      return finish(snap);
    }
    if (snap.nodeId !== renderedNode) renderBody(snap);
    else if (EXT) { stepView?.refresh(snap); monView?.refresh(snap.params, snap); }
    const ph = snap.timerPhase;
    const unl = snap.unlimited; // krok bez licznika: nie ma limitu, więc nie ma też końca czasu
    clock.textContent = unl ? "∞" : fmtSec(snap.remainingMs);
    clock.setAttribute("aria-label", unl ? "bez limitu czasu" : "");
    timerbar.dataset.unlimited = unl ? "1" : "0";
    const stepNo = snap.history.length + 1;
    // format rozszerzony: sama nazwa kroku (bez numeru „Krok N z M” i oznaczeń z karty); karty 01–08 bez zmian
    const lead = EXT ? stepName(snap.node) : `Krok ${stepNo} z ${play.daily ? 1 : snap.totalSteps}`;
    stepLabel.textContent = `${lead} · ${unl ? "bez limitu czasu" : `limit ${snap.timeLimitSec} s`}${snap.paused ? " · pauza" : ""}`;
    progI.style.transform = `scaleX(${!unl && snap.timeLimitSec ? Math.max(0, Math.min(1, snap.remainingMs / (snap.timeLimitSec * 1000))) : 0})`;
    if (ph !== lastPhase) {
      lastPhase = ph;
      timerbar.dataset.phase = ph;
      stateLabel.textContent = PHASE_LABEL[ph];
      stateIcon.replaceChildren(icon(PHASE_ICON[ph]));
      stateIcon.style.setProperty("--ico-on", ph === "uwaga" ? "var(--uwaga-container)" : "var(--krytycznie-main)");
      if (ph !== "spokojnie") srLive.textContent = `${PHASE_LABEL[ph]}: ${Math.ceil(snap.remainingMs / 1000)} sekund`;
    }
    if (ph === "krytycznie" && canVibrate && settings.vibration && vibrated !== snap.nodeId && !snap.paused) {
      vibrated = snap.nodeId;
      vibrNote.style.display = "block";
      try { navigator.vibrate?.([200, 100, 200]); } catch { /* brak API */ }
    } else if (ph !== "krytycznie") vibrNote.style.display = "none";
    if (Date.now() - lastSaved > 1000) {
      lastSaved = Date.now();
      persist();
    }
  }
  function stop() {
    monView?.destroy?.();
    clearInterval(timer);
    timer = null;
    document.removeEventListener("visibilitychange", onVis);
  }
  function onVis() {
    if (document.visibilityState === "hidden" && runtime.play && !overlayOpen) {
      engine.pause("interrupted");
      persist();
    } else if (document.visibilityState === "visible" && runtime.play && !overlayOpen && engine.getSnapshot().paused) {
      openPauseResumeOnly();
    }
  }
  function openPauseResumeOnly() {
    // po powrocie do aplikacji zegar stoi, użytkownik sam wznawia
    engine.resume();
    openPause();
  }

  // hak testowy (Playwright): natychmiastowy koniec czasu bieżącego kroku
  window.__zrmExpire = () => { engine.expireTimer(); update(); };

  const snap0 = engine.getSnapshot();
  if (snap0.finished && !restoredTimeout && !restoredCritical) {
    finish(snap0);
    return h("div", { "data-screen": "decyzja" });
  }
  if (restoredTimeout || restoredCritical) overlayOpen = true; // zanim ruszy update(): inaczej zakończyłby scenariusz
  if (!snap0.finished) renderBody(snap0);
  update();
  timer = setInterval(update, 200);
  document.addEventListener("visibilitychange", onVis);
  root._onLeave = () => {
    // wyjście z ekranu (np. przycisk Wstecz przeglądarki): pauza i zapis — sesję można wznowić
    if (runtime.play && !engine.getSnapshot().finished) {
      engine.pause("interrupted");
      persist();
      runtime.play = null;
    }
    stop();
    runtime.inSession = false;
  };
  if (restoredCritical) setTimeout(() => showCriticalEnd(restoredCritical), 0);
  else if (restoredTimeout) setTimeout(() => showTimeout(restoredTimeout), 0);
  else if (snap0.paused) setTimeout(() => { engine.resume(); openPause(); }, 50);
  return root;
}

/** Lista źródeł: unikalne cytowania, a pełne formuły raz na końcu. */
function sourceChips(values, testid = null) {
  const list = (values || []).filter((v) => typeof v === "string" && v.trim());
  if (!list.length) return [];
  const d = dedupeSourceList(list);
  const attrs = () => ({ class: "src-chip", ...(testid ? { "data-testid": testid } : {}) });
  return [
    ...d.sources.map((s) => h("span", attrs(), icon("doc"), s)),
    ...d.formulas.map((f) => h("span", { class: "src-chip src-formula-chip", "data-testid": "source-formula-end" }, icon("doc"), withDot(f))),
  ];
}

/** Briefing: formuły źródeł trafiają na koniec informacji o źródłach. */
function dedupeBriefingSources(src, sc) {
  return dedupeSourceList([withDot(src.short || T.ERC_LABEL), src.t17(sc.contentUpdated, sc.version)]).text;
}

/** Formuła źródeł scenariusza (pole sourceFormula): krótka, pełna i aktywne linki, jeśli licencja ich wymaga. DOI zostaje tekstem. */
export function sourceBlock(sc, { full = true } = {}) {
  const src = sourceInfo(sc);
  return h("div", { class: "src-formula", "data-testid": "src-formula" },
    h("p", { class: "small", "data-testid": "src-short" }, withDot(src.short)),
    full ? (src.full ? h("p", { class: "small", "data-testid": "src-full" }, src.full)
      : h("p", { class: "xs muted", "data-testid": "src-missing" }, "Pełna formuła źródeł: brak w pliku scenariusza (pole sourceFormula.full) — do uzupełnienia.")) : null,
    full && src.doi && !String(src.full || "").includes(src.doi) ? h("p", { class: "xs muted", "data-testid": "src-doi" }, `DOI: ${src.doi}`) : null,
    full && src.links.length ? h("p", { class: "small", "data-testid": "src-links" }, src.links.map((l, i) => [i ? " · " : "", h("a", { href: l.url, target: "_blank", rel: "noopener noreferrer" }, l.label || l.url)])) : null);
}
function sourceSection(sc) {
  const block = sourceBlock(sc);
  // Karta wiarygodności dla ucznia: usuń wyłącznie techniczne odwołanie do wewnętrznego pola chplVersions.
  // Treść źródłowa w JSON i pozostałe ekrany pozostają bez zmian.
  for (const el of block.querySelectorAll('[data-testid="src-short"], [data-testid="src-full"]')) {
    el.textContent = el.textContent.replace(/\s*\([^()]*\bsourceFormula\.chplVersions\b[^()]*\)/g, "");
  }
  const missing = block.querySelector('[data-testid="src-missing"]');
  if (missing) missing.textContent = "Pełna formuła źródeł nie jest dostępna dla tego scenariusza.";
  const doi = block.querySelector('[data-testid="src-doi"]');
  const ids = sourceInfo(sc).doi;
  if (doi && Array.isArray(ids)) doi.textContent = "DOI: " + ids.join(", ");
  // Krótka i pełna formuła stanowią jedną listę: unikalne zdania, pełne formuły na końcu.
  const els = [...block.querySelectorAll('[data-testid="src-short"], [data-testid="src-full"]')];
  const values = els.map((el) => el.textContent);
  const result = dedupeSourceList(values).text;
  els.forEach((el, i) => {
    if (i === 0) el.textContent = result;
    else el.remove();
  });
  // DOI i odnośniki są częścią listy źródeł; formuły pozostają na samym końcu.
  if (els.length && dedupeSourceList(values).formulas.length) {
    for (const extra of block.querySelectorAll('[data-testid="src-doi"], [data-testid="src-links"]')) {
      block.insertBefore(extra, els[0]);
    }
  }
  return h("section", { class: "card", "data-testid": "cred-sources" }, h("b", {}, "Źródła tego scenariusza"), block);
}

/** Uwagi recenzji na poziomie scenariusza (otwarte punkty, propozycje) — rozwijane. */
function reviewNotes(sc) {
  if (!reviewModeOn()) return null; // sekcja „Uwagi recenzji: N otwartych punktów” (briefing, karta wiarygodności) tylko w trybie recenzenta
  const ops = sc.openPoints || [], props = sc.proposalItems || [];
  if (!ops.length && !props.length && !sc.estimatedMinutesNote && !sc.categoryNote) return null;
  return h("details", { class: "rv-details", "data-testid": "review-notes" },
    h("summary", {}, `Uwagi recenzji: ${ops.length} otwartych punktów${props.length ? `, ${props.length} propozycji` : ""}`),
    ops.length ? h("div", { class: "rvrow" }, ops.map((o) => h("span", { class: "rv", "data-mark": "open" }, deId(o)))) : null,
    props.length ? h("ul", { class: "small" }, props.map((x) => h("li", {}, h("b", {}, "PROPOZYCJA: "), deId(x)))) : null,
    sc.estimatedMinutesNote ? h("p", { class: "small" }, deId(sc.estimatedMinutesNote)) : null,
    sc.categoryNote ? h("p", { class: "small" }, deId(sc.categoryNote)) : null);
}

function correctOptionLabel(sc, nodeId) {
  const n = sc.nodes[nodeId];
  return (n?.options || []).filter((o) => o.correct).map((o) => o.label).join(" / ") || "—";
}
function correctOption(sc, nodeId) {
  return (sc.nodes[nodeId]?.options || []).find((o) => o.correct);
}

/* ---------------- 18–19 omówienie ---------------- */
export function resultSummary(r) {
  const v = verdict(r);
  const parts = [v.passed ? "Zaliczony" : "Niezaliczony", `${v.correct} z ${v.total} decyzji trafnych`];
  if (v.critIdx >= 0) parts.push(`błąd krytyczny w kroku ${v.critIdx + 1}`);
  else if (r.aborted && !r.daily) parts.push("przerwany");
  return { passed: v.passed, critIdx: v.critIdx, verdict: v, text: parts.join(" / ") };
}

/** Czerwony komunikat o błędzie krytycznym w omówieniu (tylko dla kroków oznaczonych critical). */
function critMessage(r, sc, idx) {
  const st = r.steps[idx];
  const co = sc ? correctOption(sc, st.nodeId) : null;
  const critErrs = (st.errors || []).filter((e) => e.severity === "krytyczny");
  const what = st.timedOut && !critErrs.length ? (sc?.nodes[st.nodeId]?.timeout?.criticalLabel || "brak decyzji w limicie czasu") : critErrs.length ? critErrs.map((e) => e.label).join("; ") : st.optionLabel;
  return h("div", { class: "crit-box", role: "alert", "data-testid": "crit-msg" },
    h("div", { class: "row" }, h("span", { style: { color: "var(--krytycznie-main)", "--ico-on": "var(--krytycznie-on)" } }, icon("octagon")), h("b", {}, `Błąd krytyczny w kroku ${idx + 1}`)),
    h("p", { class: "small" }, `${what}. `, h("b", {}, "Dlaczego: "), dedupeExplanation((st.criticalExplain || []).find((t) => typeof t === "string" && t.trim()) || critErrs.find((e) => e.explanation)?.explanation || co?.explanation || st.explanation || "[wyjaśnienie — po recenzji klinicznej]")),
    (() => { const srcs = [...new Set([...(st.criticalSources || []), st.source, ...critErrs.map((e) => e.source)].filter((t) => typeof t === "string" && t.trim()))]; return srcs.length ? h("div", { class: "row", style: { flexWrap: "wrap", gap: "6px" } }, sourceChips(srcs, "crit-source")) : null; })());
}

function drugWhyContent(d) {
  const multi = d.groups.length > 1 || Boolean(d.multi);
  return [
    ...d.groups.map((g, j) => h("span", { class: "drug-why", "data-testid": "drug-why-" + g.id, style: { display: multi || d.step ? "block" : "inline" } },
      multi ? h("b", {}, g.label + ": ") : null,
      g.dose ? h("span", { class: "dose-why", "data-testid": "dose-why-" + g.id }, endWhy(g.dose)) : null,
      g.dose && g.general ? " " : null,
      g.general ? h("span", { class: "general-why", "data-testid": "general-why-" + g.id }, endWhy(g.general)) : null,
      !multi && j === 0 ? " " : null)),
    d.step ? h("span", { class: "step-why" }, d.step) : null,
  ];
}
const endWhy = (s) => /[.!?…][”"»’)]*$/u.test(s) ? s : s + ".";

/* Wzorcowe przekazanie: wyłącznie jawnie dozwolone pola treści dla ucznia. */
const own = (o, k) => o !== null && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k);
const HANDOVER_PARTS = {
  A: "A", T: "T", M: "M", I: "I", S: "S", T1: "T", T2: "T", B: "B", R: "R",
  age: "A", time: "T", mechanism: "M", injuries: "I", issues: "I", signs: "S", treatment: "T",
  situation: "S", background: "B", assessment: "A", recommendation: "R",
};
function handoverLines(value) {
  const clean = (v) => typeof v === "string" ? v.split(/\r?\n/).map((line) => studentText(line)).filter(Boolean) : [];
  if (typeof value === "string") return clean(value).map((text) => ({ label: "", text }));
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      if (typeof item === "string") return clean(item).map((text) => ({ label: "", text }));
      if (!item || typeof item !== "object" || Array.isArray(item)) return [];
      const text = own(item, "text") ? item.text : own(item, "value") ? item.value : null;
      const raw = own(item, "key") ? item.key : own(item, "label") ? item.label : "";
      const label = typeof raw === "string" && own(HANDOVER_PARTS, raw) ? HANDOVER_PARTS[raw] : "";
      return clean(text).map((line, j) => ({ label: j === 0 ? label : "", text: line }));
    });
  }
  if (!value || typeof value !== "object") return [];
  if (own(value, "text") || own(value, "lines")) {
    const out = [];
    if (typeof value.text === "string") out.push(...clean(value.text).map((text) => ({ label: "", text })));
    if (Array.isArray(value.lines)) out.push(...handoverLines(value.lines));
    return out;
  }
  // Zachowaj kolejność zapisaną w karcie.
  return Object.keys(value).flatMap((key) => {
    if (!own(HANDOVER_PARTS, key)) return [];
    return clean(value[key]).map((text, j) => ({ label: j === 0 ? HANDOVER_PARTS[key] : "", text }));
  });
}
function sampleHandover(s, node, r) {
  if (!node || node.type !== "handover") return [];
  const variant = s.variant ?? r.variant ?? "A";
  if (own(node, "sampleReportByVariant") && own(node.sampleReportByVariant, variant)) {
    const lines = handoverLines(node.sampleReportByVariant[variant]);
    if (lines.length) return lines;
  }
  return own(node, "sampleReport") ? handoverLines(node.sampleReport) : [];
}

export async function debriefScreen(resultId) {
  const r = loadResults().find((x) => x.id === resultId) || runtime.lastResult;
  if (!r) return go("#/postepy");
  const sc = await loadScenario(r.scenarioId).catch(() => null);
  setIdNames(sc);
  await ensureDrawing(sc);
  runtime.currentScenarioId = r.scenarioId;
  const sum = resultSummary(r);
  const avg = r.stepCount ? Math.round(r.avgDecisionMs / 1000) : 0;
  const cls = sum.passed ? "pass" : "fail"; // B1: kolor, kształt i słowo mówią to samo; „Zaliczony” nigdy przy zbyt małej liczbie trafnych
  const userPauses = (r.pauses || []).filter((p) => p.reason !== "timeout-screen");
  const stepCards = (r.steps || []).map((s, i) => {
    const node = sc?.nodes[s.nodeId];
    const co = sc ? correctOption(sc, s.nodeId) : null;
    const chosen = node?.options?.find((o) => o.id === s.optionId) || null;
    const title = node?.stepTitle ? stepName(node) : "";
    const wrong = !s.correct;
    const drugWhy = stepDebrief(s, node);
    const srcs = [...new Set([...(drugWhy && (drugWhy.text || drugWhy.sources.length) ? drugWhy.sources : [s.source]), wrong ? co?.source : null].filter((v) => typeof v === "string" && v.trim()))];
    // tryb testowy: znaczniki recenzji przy kroku i przy opcjach
    const optNote = (o, who) => o ? h("div", { class: "rv-opt", "data-testid": `rv-opt-${o.id}` },
      h("p", { class: "xs" }, h("b", {}, `${who} (opcja ${o.id.toUpperCase()}): `), [o.grade, ORIGIN[o.explanationOrigin]].filter(Boolean).join(" · ")),
      markChips(o).length ? h("div", { class: "rvrow" }, markChips(o)) : null,
      o.reviewNote ? h("p", { class: "xs" }, deId(o.reviewNote)) : null,
      o.effect ? h("p", { class: "xs" }, `Skutek tej decyzji (kierunek, informacyjnie): ${Object.entries(o.effect).filter(([k]) => k !== "valuesMissing").map(([k, v]) => `${sc.paramSchema.find((p) => p.id === k)?.label.replace(/\s*\(.*\)/, "") || k} ${TREND[v.trend] || ""}`).join(", ")}${o.effect.valuesMissing ? " — wartości liczbowe do uzupełnienia" : ""}.`) : null) : null;
    const nodeHas = node && (node.proposal || node.openPoints?.length || node.reviewNote || node.timeLimitMissing || node.missingOptions?.length);
    // uwagi recenzji do kroku tylko w trybie recenzenta (?recenzja=1); poza nim sekcja w ogóle nie trafia do DOM
    const notes = reviewModeOn() && sc && (nodeHas || chosen || co) ? h("details", { class: "rv-details", "data-testid": `rv-notes-${i + 1}` },
      h("summary", {}, "Uwagi recenzji do tego kroku"),
      nodeHas ? h("div", { class: "rv-opt" },
        markChips(node).length ? h("div", { class: "rvrow" }, markChips(node)) : null,
        node.timeLimitMissing ? h("p", { class: "xs" }, `Limit czasu tego kroku: brak w karcie${node.timeLimitProposalSec ? ` (propozycja karty ${node.timeLimitProposalSec} s — nie stosowana)` : ""}.`) : null,
        node.missingOptions?.length ? h("p", { class: "xs" }, `Brak w karcie opcji: ${node.missingOptions.map((x) => x.toUpperCase()).join(", ")}.`) : null,
        node.reviewNote ? h("p", { class: "xs" }, deId(node.reviewNote)) : null) : null,
      optNote(chosen, "Twój wybór"), wrong && co && co !== chosen ? optNote(co, "Poprawna") : null) : null;
    return h("article", { class: "step-card", "data-testid": `step-${i + 1}` },
      h("div", { class: "row" }, h("span", { style: { color: s.correct ? "var(--poprawna-main)" : "var(--krytycznie-main)" } }, icon(s.critical ? "octagon" : s.correct ? "checkCircle" : "xSquare")), h("b", {}, title ? `Krok ${i + 1} · ${title}` : `Krok ${i + 1}`)),
      h("div", { class: s.correct ? "ok-box" : "bad-box" }, h("p", { class: "small box-title" }, icon(s.correct ? "checkCircle" : s.critical ? "octagon" : "xSquare"), h("span", {}, s.correct ? "Twoja decyzja: poprawna" : s.timedOut ? "Twoja decyzja: brak w limicie czasu" : "Twoja decyzja (błędna)")), h("p", { class: "small" }, s.optionLabel), h("p", { class: "xs" }, `Czas: ${(s.decisionMs / 1000).toFixed(1).replace(".", ",")} s${s.critical ? " · błąd krytyczny" : ""}`)),
      wrong && co ? h("div", { class: "ok-box" }, h("p", { class: "small box-title" }, icon("checkCircle"), h("span", {}, "Poprawne postępowanie")), h("p", { class: "small" }, co.label)) : null,
      s.nodeType ? interactiveDebrief(s, node, sc) : null,
      s.stageAfter > (s.stageBefore ?? 0) ? h("p", { class: "info-box small", "data-testid": `stage-change-${i + 1}` }, icon("warn"), h("span", {}, `Stan pacjentki pogorszył się: z etapu ${s.stageBefore} na ${s.stageAfter} drabiny pogorszenia${s.driftTicks ? ` (w tym zwłoka w kroku: ${s.driftTicks}× okres pogorszenia)` : ""}.`)) : null,
      s.als ? h("p", { class: "xs muted" }, "Krok ścieżki ALS (po NZK).") : null,
      s.arrestMidStep ? h("p", { class: "info-box small", "data-testid": `arrest-midstep-${i + 1}` }, icon("warn"), h("span", {}, "Nagłe zatrzymanie krążenia nastąpiło w trakcie tego kroku — po błędzie krytycznym krok został przerwany.")) : null,
      // uzasadnienia dosłownie z pliku (także „[BRAK UZASADNIENIA W KARCIE…]” i „[Wyprowadzone…]”)
      s.correct ? h("p", { class: "small", "data-testid": `why-${i + 1}` }, h("b", {}, "Dlaczego: "), drugWhy ? drugWhyContent(drugWhy) : dedupeExplanation(isLungAuscultation(node) ? lungDisplayText(s.explanation) : s.explanation))
        : [h("p", { class: "small", "data-testid": `why-${i + 1}` }, h("b", {}, s.timedOut ? "Brak decyzji: " : "Dlaczego Twoja decyzja jest błędna: "), drugWhy ? drugWhyContent(drugWhy) : dedupeExplanation(isLungAuscultation(node) ? lungDisplayText(s.explanation) : s.explanation)),
          co ? h("p", { class: "small", "data-testid": `why-ok-${i + 1}` }, h("b", {}, "Dlaczego poprawne: "), dedupeExplanation(co.explanation)) : null],
      (() => {
        const lines = sampleHandover(s, node, r);
        return lines.length ? h("section", { class: "info-box small", "data-testid": "sample-handover-" + (i + 1), style: { display: "block", overflowWrap: "anywhere" } },
          h("h3", { class: "small box-title", style: { margin: "0 0 8px" } }, "Wzorcowe przekazanie"),
          lines.map((line) => h("p", { class: "small", "data-testid": "sample-handover-line", style: { margin: "0 0 4px" } },
            line.label ? h("b", {}, line.label + ": ") : null, deId(line.text)))) : null;
      })(),
      // karta 04: wybór dydaktyczny scenariusza; karta 05: pochodzenie dawki (pola didacticChoice / doseOrigin z eksportu)
      [chosen, wrong && co !== chosen ? co : null].filter(Boolean).flatMap((o) => [
        o.didacticChoice ? h("p", { class: "info-box small", "data-testid": `didactic-${i + 1}-${o.id}` }, icon("info"), h("span", {}, h("b", {}, `Wybór dydaktyczny scenariusza (opcja ${o.id.toUpperCase()}): `), "ocena tej opcji jest założeniem scenariusza, a nie zapisem wytycznych.")) : null,
        o.doseOrigin ? h("p", { class: "info-box small", "data-testid": `dose-${i + 1}-${o.id}` }, icon("info"), h("span", {}, h("b", {}, `Pochodzenie dawki (opcja ${o.id.toUpperCase()}): `), o.doseOrigin)) : null]),
      sourceChips(srcs),
      notes);
  });
  const exportText = () => debriefText(r, sc, sum);
  const rest = stepCards.slice(1);
  const restWrap = h("div", { class: "stack", id: "rest-steps", hidden: true }, rest);
  const restLabel = rest.length ? `Kroki 2–${stepCards.length}` : "";
  const restHasErr = (r.steps || []).slice(1).some((x) => !x.correct);
  const toggleBtn = rest.length ? h("button", { class: "btn btn-tonal", "aria-expanded": "false", "aria-controls": "rest-steps", "aria-label": `${restLabel}${restHasErr ? " (są błędy)" : ""}`, "data-testid": "toggle-steps", onclick: (e) => {
    const open = restWrap.hidden;
    restWrap.hidden = !open;
    e.currentTarget.setAttribute("aria-expanded", String(open));
    e.currentTarget.firstChild.textContent = `${restLabel} ${open ? "⌃" : "⌄"}`;
    if (open) restWrap.scrollIntoView({ block: "start", behavior: "smooth" });
  } }, h("span", {}, `${restLabel} ⌄`)) : null;
  return subScreen("omowienie", "Omówienie", [
    h("section", { class: `result-card ${cls}`, "data-testid": "result" },
      sum.passed ? wenflReaction("sukces", [h("b", { class: "wenfl__title" }, "Dobra robota, scenariusz zaliczony!")], { variant: "card", testid: "wenfl-success", className: "wenfl--debrief" })
        : sum.critIdx >= 0 ? wenflReaction("blad-krytyczny", [h("b", { class: "wenfl__title" }, "Nie zaliczono — błąd krytyczny"), h("p", { class: "small" }, "Zobacz, w którym kroku.")], { variant: "card", testid: "wenfl-critical-debrief", className: "wenfl--debrief" }) : null,
      h("div", { class: "row" }, icon(sum.passed ? "checkCircle" : sum.critIdx >= 0 ? "octagon" : "xSquare"), h("div", {}, h("b", { class: "h2", style: { display: "block" }, "data-testid": "verdict" }, sum.passed ? "Zaliczony" : sum.critIdx >= 0 ? "Nie zaliczono" : "Niezaliczony"), h("span", { class: "small", "data-testid": "verdict-sub" }, sum.text.split(" / ").slice(1).join(" / ")))),
      h("div", { class: "nums" }, h("div", {}, h("b", {}, `${sum.verdict.correct} z ${sum.verdict.total}`), h("span", { class: "xs" }, "decyzji trafnych")), h("div", {}, h("b", {}, `${avg} s`), h("span", { class: "xs" }, "śr. czas decyzji"))),
      h("p", { class: "xs", "data-testid": "verdict-rule" },
        `${ruleText()}${sum.verdict.noDecision ? ` Brak decyzji (${sum.verdict.noDecision}) liczy się jak krok błędny i daje Niezaliczony.` : ""}`,
        sourceInfo(sc).passNote ? ` ${sourceInfo(sc).passNote}` : "")),
    reviewBanner(sc),
    simplifiedBlock(sc),
    devBanner(sc, r),
    sum.verdict.arrested ? h("div", { class: "crit-box", role: "note", "data-testid": "verdict-arrest" }, h("b", {}, "Doszło do nagłego zatrzymania krążenia (drabina pogorszenia)."), h("p", { class: "small" }, "Po NZK scenariusz jest niezaliczony. Kroki ALS są ocenione i wliczone do wyniku.")) : null,
    sum.critIdx >= 0 ? critMessage(r, sc, sum.critIdx) : null,
    sum.verdict.unreached ? h("p", { class: "info-box", "data-testid": "verdict-unreached" }, icon("info"), h("span", {}, `Pozostałe kroki (${sum.verdict.unreached}): nieosiągnięte (scenariusz zakończony błędem krytycznym). To nie jest brak decyzji ani koniec czasu.`)) : null,
    h("p", { class: "small muted", "data-testid": "t10" }, T.T10),
    userPauses.length ? h("p", { class: "info-box" }, icon("pause"), h("span", {}, `Pauza: ${userPauses.length}× (zegar zatrzymany, bez dodatkowego czasu).`)) : null,
    r.daily ? h("p", { class: "info-box" }, icon("timer"), "Tryb: jedna decyzja dziennie.") : null,
    stepCards[0],
    restWrap,
    cardDebrief(sc),
    h("a", { class: "list-item card", href: `#/karta/${r.scenarioId}`, "data-testid": "to-card" }, h("span", { class: "lead" }, icon("doc")), h("span", { class: "grow" }, h("b", { style: { display: "block" } }, "Karta wiarygodności"), h("span", { class: "s" }, sc ? (() => { const cv = sc.credibility?.cardVersion || sc.cardVersion || sc.version; const cs = sc.credibility?.cardStatus || sc.credibility?.status || sc.reviewStatus || "w recenzji"; const statusPart = duplicateReviewStatus(sc, cs) ? "" : " · " + cs; return `${cv ? (String(cv).startsWith("v") ? cv : `v${cv}`) : "—"}${statusPart}${reviewModeOn() ? ` · ${sc.credibility?.reviewers?.length || 0} recenzentów` : ""}`; })() : "")), icon("chev")),
    h("div", { class: "grid2 no-print" },
      h("button", { class: "btn btn-tonal", onclick: () => window.print(), "data-testid": "print" }, icon("print"), "Karta do druku"),
      h("button", { class: "btn btn-outline", "data-testid": "export", onclick: async () => {
        const text = exportText();
        if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
          try { await navigator.share({ title: `Omówienie — ${r.scenarioTitle}`, text }); return; } catch { /* anulowano */ }
        }
        download(`omowienie-${r.scenarioId}-${r.finishedAt?.slice(0, 10) || "wynik"}.txt`, text);
        snackbar("Zapisano omówienie jako plik tekstowy.");
      } }, icon("share"), "Eksportuj")),
    h("a", { class: "btn btn-filled btn-big btn-block no-print", href: `#/scenariusz/${r.scenarioId}`, "data-testid": "again" }, sum.critIdx >= 0 ? "Spróbuj ponownie" : "Powtórz scenariusz"),
    h("button", { class: "btn btn-text no-print", onclick: () => openFeedback({ type: "blad-tresc", screen: "omowienie", scenarioId: r.scenarioId }), "data-testid": "idea" }, icon("flag"), "Zgłoś pomysł lub błąd"),
    h("p", { class: "mock-label" }, `${T.T9short} · `, h("b", {}, contentLabel(sc))),
    h("div", { class: "actionbar no-print" }, toggleBtn,
      h("button", { class: "btn btn-outline", onclick: () => openFeedback({ type: "watpliwosc", screen: "omowienie", scenarioId: r.scenarioId }), "data-testid": "doubt" }, icon("flag"), "Zgłoś wątpliwość")),
  ], { backTo: "#/testy" });
}

/** Podsumowanie scenariusza z karty (summary albo points, źródło, błędy krytyczne) — dosłownie z pliku. */
function cardDebrief(sc) {
  const d = sc?.debrief;
  if (!d) return null;
  const stepName = (id) => { const n = sc.nodes?.[id]; return n?.stepTitle ? stepNameOf(n) : "krok scenariusza"; }; // nigdy surowe id kroku
  const src = stripPassSentence(d.source);
  return h("section", { class: "card", "data-testid": "card-debrief" },
    h("p", { class: "overline" }, "Podsumowanie scenariusza (wg karty)"),
    d.summary ? h("p", { class: "small" }, d.summary) : null,
    (d.points?.length || d.keyPoints?.length) ? h("ul", { class: "small", style: { margin: "6px 0", paddingLeft: "20px" } }, (d.points?.length ? d.points : d.keyPoints).map((x) => h("li", {}, x))) : null,
    d.criticalErrors ? h("p", { class: "small" }, h("b", {}, "Błędy krytyczne: "), d.criticalErrors) : null,
    d.didacticChoices?.length ? h("div", { class: "info-box", "data-testid": "didactic-choices" }, icon("info"), h("div", {}, h("b", { class: "small" }, "Wybory dydaktyczne scenariusza"),
      h("ul", { class: "small", style: { margin: "4px 0 0", paddingLeft: "18px" } }, d.didacticChoices.map((c) => h("li", {}, h("b", {}, `${stepName(c.step)}, opcja ${String(c.option).toUpperCase()}: `), c.text))))) : null,
    d.doseNote ? h("p", { class: "info-box small", "data-testid": "dose-note" }, icon("info"), h("span", {}, h("b", {}, "Dawki: "), d.doseNote)) : null,
    d.simplified ? h("p", { class: "small", "data-testid": "debrief-simplified" }, h("b", {}, "Uproszczenie: "), d.simplified) : null,
    d.legalDisclaimer ? h("p", { class: "xs muted", "data-testid": "debrief-legal" }, d.legalDisclaimer) : null,
    src ? sourceChips([src]) : null);
}

function debriefText(r, sc, sum) {
  const lines = [
    `${APP_NAME} — omówienie scenariusza`,
    `${r.scenarioTitle} (wersja ${r.scenarioVersion})`,
    `Data: ${new Date(r.finishedAt).toLocaleString("pl-PL")}`,
    `Wynik: ${sum.text}`,
    sum.verdict.provisional ? sum.verdict.note : null,
    T.T10,
    "",
    ...(r.steps || []).flatMap((s, i) => {
      const co = sc ? correctOption(sc, s.nodeId) : null;
      const lung = isLungAuscultation(sc?.nodes[s.nodeId]);
      const shown = (v) => lung ? lungDisplayText(v) : v;
      const drugWhy = stepDebrief(s, sc?.nodes[s.nodeId]);
      return [
        `Krok ${i + 1}: ${shown(s.nodeDescription)}`,
        `  Twoja decyzja: ${s.optionLabel}${s.correct ? " (poprawna)" : s.critical ? " (błąd krytyczny)" : " (błędna)"} · ${(s.decisionMs / 1000).toFixed(1)} s`,
        !s.correct && co ? `  Poprawne postępowanie: ${co.label}` : null,
        s.correct ? `  Dlaczego: ${shown(drugWhy ? drugWhy.text : dedupeExplanation(s.explanation))}` : `  Dlaczego Twoja decyzja jest błędna: ${shown(drugWhy ? drugWhy.text : dedupeExplanation(s.explanation))}`,
        !s.correct && co ? `  Dlaczego poprawne: ${dedupeExplanation(co.explanation)}` : null,
        String(dedupeExplanation(drugWhy?.sources.length ? drugWhy.sources.join(" · ") : s.source) ?? "").trim() ? `  Źródło: ${dedupeExplanation(drugWhy?.sources.length ? drugWhy.sources.join(" · ") : s.source)}` : null,
        "",
      ].filter(Boolean);
    }),
    dedupeExplanation(withDot(sourceInfo(sc).short || T.ERC_LABEL)),
    reviewBannerLine(sc),
    `Treść: ${contentLabel(sc)}. ${T.T9short}`,
    T.T15,
    `Aplikacja ${APP_VERSION}`,
  ];
  return lines.filter((l) => l !== null).join("\n");
}

/* ---------------- 20 karta wiarygodności ---------------- */
export async function credibilityScreen(id) {
  const sc = await loadScenario(id);
  setIdNames(sc);
  runtime.currentScenarioId = sc.id;
  const c = sc.credibility && typeof sc.credibility === "object" && !Array.isArray(sc.credibility) ? sc.credibility : {};
  const txt = credibilityText;
  const reviewers = normalizeReviewers(c.reviewers);
  const drugListLp = credibilityList(c.drugListLp);
  const unverified = credibilityList(c.unverified);
  const divergences = credibilityList(c.sourceDivergences);
  const guidelineChapter = txt(c.guidelineChapter);
  const guidelinesNote = txt(c.guidelinesNote);
  const guidelinesFormulaNote = txt(c.guidelinesFormulaNote);
  const kv = (k, v, testid) => h("div", { class: "kv", "data-testid": testid }, h("dt", {}, k), h("dd", {}, v));
  const STATUSES = ["szkic", "w recenzji", "zweryfikowany", "opublikowany", "do aktualizacji", "wycofany"];
  return subScreen("karta-wiarygodnosci", "Karta wiarygodności", [
    reviewBanner(sc),
    simplifiedBlock(sc),
    h("div", { class: "row" }, catChip(sc.category), h("b", { class: "grow" }, sc.title)),
    h("dl", { class: "card" },
      duplicateReviewStatus(sc, txt(c.cardStatus, c.status, sc.reviewStatus)) ? kv("Wersja karty", txt(c.cardVersion, sc.cardVersion) || "—", "cred-status") : kv("Wersja karty / status", h("span", {}, `${txt(c.cardVersion, sc.cardVersion) || "—"} · `, h("span", { class: "tag", style: { background: "var(--uwaga-container)", color: "var(--uwaga-on-container)" } }, txt(c.cardStatus, c.status, sc.reviewStatus) || "szkic")), "cred-status"),
      kv("Wytyczne", dedupeSourceList([txt(c.guidelines, sc.guidelinesBasis, c.ercFormula, T.ERC_LABEL), guidelineChapter]).text, "cred-guidelines"),
      kv("Wykaz leków", `${txt(c.drugList, c.drugListRef, "Dz.U. 2025 poz. 576")}${drugListLp.length ? ` · ${drugListLp.join(", ")}` : ""}`),
      kv("Zespół", `${txt(c.team, sc.team) || "—"} · rola: ${txt(c.teamRole, sc.playerRole) || "—"}`),
      h("div", { class: "kv" },
        reviewers.length
          ? h("details", { class: "cred-reviewers" },
              h("summary", {}, "Recenzenci (" + reviewers.length + ") — rozwiń"),
              reviewers.map((rv, i) => kv("Recenzent " + (i + 1), h("span", {}, rv.name,
                rv.role ? [h("br"), h("span", { class: "small muted", style: { fontWeight: 400 } }, rv.role)] : null,
                rv.details.map((d) => [h("br"), h("span", { class: "small muted", style: { fontWeight: 400 } }, d)])), "cred-reviewer")))
          : h("div", { class: "cred-reviewers", "data-testid": "cred-reviewers-empty" },
              h("dt", {}, "Recenzenci"),
              h("dd", { class: "small muted" }, "Brak informacji o recenzentach tej karty."))),
      kv("Przegląd: ostatni / następny", `${txt(c.reviewDate, c.legalVerifiedDate) || "—"} / ${txt(c.nextReviewDate) || "—"}`),
      kv("Wersja scenariusza / aktualizacja treści", `${txt(sc.version)} · ${txt(sc.contentUpdated) || "—"}`)),
    h("section", { class: "card", style: { background: "var(--uwaga-container)", color: "var(--uwaga-on-container)" } },
      h("div", { class: "row" }, h("span", { style: { color: "var(--uwaga-main)", "--ico-on": "var(--uwaga-container)" } }, icon("warn")), h("b", {}, `Niezweryfikowane (${unverified.length})`)),
      h("ul", { style: { margin: "8px 0 0", paddingLeft: "20px" } }, unverified.map((u) => h("li", { class: "small" }, u)))),
    divergences.length ? h("section", { class: "card", "data-testid": "cred-divergences" }, h("b", {}, `Rozbieżności źródeł (${divergences.length})`), h("ul", { style: { margin: "8px 0 0", paddingLeft: "20px" } }, divergences.map((u) => h("li", { class: "small" }, u)))) : null,
    sourceSection(sc),
    guidelinesNote || guidelinesFormulaNote ? h("p", { class: "small", "data-testid": "cred-guidelines-note" }, dedupeSourceList([guidelinesNote, guidelinesFormulaNote]).text) : null,
    reviewNotes(sc),
    h("p", { class: "xs muted" }, `Możliwe statusy karty: ${STATUSES.join(" / ")}.`),
    h("div", { class: "row" },
      h("button", { class: "btn btn-text", onclick: () => openFeedback({ type: "watpliwosc", screen: "karta-wiarygodnosci", scenarioId: sc.id }) }, icon("flag"), "Zgłoś wątpliwość"),
      h("button", { class: "btn btn-text", onclick: () => openFeedback({ type: "blad-tresc", screen: "karta-wiarygodnosci", scenarioId: sc.id }) }, "Zgłoś pomysł lub błąd")),
    h("p", { class: "mock-label" }, h("b", {}, T.NOT_FOR_PATIENT)),
  ], { backTo: "#/testy" });
}
