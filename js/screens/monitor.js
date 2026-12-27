/**
 * Monitor wirtualny (karta 09+): zwarty pasek przyklejony u góry + pełny monitor z krzywymi po dotknięciu.
 * Wzór: projekt/06-monitor-parametrow/monitor-zwarty-v1.png (+ monitor-parametrow-spec-v1.md).
 *  - pasek 2 rzędów: HR, SpO₂, EtCO₂ / RR, ciśnienie; trend = strzałka + „było N” (nie samym kolorem);
 *  - „SYMULACJA – wartości fikcyjne” zawsze widoczne; pod paskiem krótka informacja (Prawnik), pełna klauzula pod rozwiniętym monitorem;
 *  - dotknięcie paska otwiera pełny monitor (role=dialog), „Zwiń do paska” zamyka; Esc zamyka, fokus wraca na pasek.
 * Wartości pochodzą wyłącznie z karty (paramSchema + stan silnika). Krzywe są schematyczne, dekoracyjne (aria-hidden).
 */
import { h } from "../ui.js";
import { T } from "../legal.js";
import { openLayer, closeLayer } from "../backlayers.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}, parent = null) => { const e = document.createElementNS(SVG_NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); parent?.append(e); return e; };

/** Kolejność i wygląd pól: id parametru karty → rola na monitorze. Gdy karta nie ma danego id, pole jest pomijane. */
const ROLES = [
  { id: "tetno", short: "HR", unit: "/min", aid: "tętno", acc: "ecg", speech: "Tętno", speechUnit: "na minutę", curve: "ecg", row: 1 },
  { id: "spo2", short: "SpO₂", unit: "%", aid: "sat.", acc: "spo2", speech: "Saturacja SpO₂", speechUnit: "procent", curve: "pleth", row: 1 },
  { id: "etco2", short: "EtCO₂", unit: "mmHg", aid: "", acc: "co2", speech: "EtCO₂", speechUnit: "milimetrów słupa rtęci", curve: "capno", row: 1 },
  { id: "oddech", short: "RR", unit: "/min", aid: "", acc: "co2", speech: "Częstość oddechów", speechUnit: "na minutę", row: 2 },
  { id: "rr", short: "NIBP", unit: "mmHg", aid: "", acc: "nibp", speech: "Ciśnienie tętnicze", speechUnit: "milimetrów słupa rtęci", bp: true, row: 2 },
];

/* ---------- krzywe schematyczne (generowane, bez śladu żadnego urządzenia) ---------- */
const g = (x, mu, sg, a) => a * Math.exp(-(((x - mu) / sg) ** 2) / 2);
const FN = {
  ecg: (p) => g(p, 0.16, 0.025, 0.12) + g(p, 0.285, 0.008, -0.12) + g(p, 0.31, 0.011, 1.0) + g(p, 0.335, 0.01, -0.22) + g(p, 0.56, 0.05, 0.26),
  pleth: (p) => g(p, 0.2, 0.09, 1.0) + g(p, 0.5, 0.1, 0.34),
  capno: (p) => (p < 0.12 ? 0 : p < 0.2 ? (p - 0.12) / 0.08 : p < 0.7 ? 1 + (0.08 * (p - 0.2)) / 0.5 : p < 0.76 ? 1.04 * (1 - (p - 0.7) / 0.06) : 0),
};
const range = (fn) => { let mn = Infinity, mx = -Infinity; for (let i = 0; i <= 200; i++) { const v = fn(i / 200); mn = Math.min(mn, v); mx = Math.max(mx, v); } return [mn, mx]; };
const PPS = 50; // dp/s — własny wybór, nie prędkość sprzętowa
const GAP = 10; // „łuk kasujący” przy kursorze
const reduceMotion = () => document.documentElement.dataset.motion === "reduce" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function curveStrip({ kind, w, hgt, label, right, top = 16 }) {
  const [mn, mx] = range(FN[kind]);
  const pad = 3, sc = (hgt - top - pad) / (mx - mn);
  const svg = svgEl("svg", { width: String(w), height: String(hgt), viewBox: `0 0 ${w} ${hgt}`, preserveAspectRatio: "none", class: "mon-wave", "aria-hidden": "true", focusable: "false" });
  const path = svgEl("path", { class: "mon-wave-line", fill: "none", "stroke-width": "2", "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
  const lab = h("span", { class: "mon-strip-l" }, label);
  const rt = h("span", { class: "mon-strip-r" }, right || "");
  const el = h("div", { class: "mon-strip", "data-curve": kind, style: { height: `${hgt}px` } }, lab, rt, svg);
  const state = { bpm: 0, on: false, wave: "auto" };
  const y = (v) => (hgt - pad - (v - mn) * sc).toFixed(1);
  function draw(tSec) {
    if (kind === "ecg" && state.on && state.wave === "vf" && !(state.bpm > 0)) { drawVf(tSec); return; }
    if (!state.on || !(state.bpm > 0)) { path.setAttribute("d", `M0 ${y(0)} H${w}`); path.setAttribute("stroke-dasharray", "2 5"); if (kind === "ecg") el.dataset.ecgWave = "flat"; return; }
    if (kind === "ecg") el.dataset.ecgWave = "sinus";
    path.removeAttribute("stroke-dasharray");
    const period = (60 / state.bpm) * PPS;
    const still = reduceMotion();
    const cur = still ? w + 1 : (tSec * PPS) % w;
    let d = ""; let pen = false;
    for (let x = 0; x <= w; x += 2) {
      const behind = (((cur - x) % w) + w) % w; // dp od kursora wstecz
      if (!still && behind < GAP && x >= cur) { pen = false; continue; }
      const ph = still ? ((x % period) / period) : ((((tSec - behind / PPS) * PPS) % period + period) % period) / period;
      d += `${pen ? "L" : "M"}${x} ${y(FN[kind](ph))} `; pen = true;
    }
    path.setAttribute("d", d);
  }
  /** Chaotyczna fala VF (tylko krzywa EKG, tylko gdy HR nie jest dodatnie). Skala pionowa: ±1 ≈ od góry do dołu paska. */
  function drawVf(tSec) {
    path.removeAttribute("stroke-dasharray");
    el.dataset.ecgWave = "vf";
    const mid = top + (hgt - pad - top) / 2, amp = (hgt - pad - top) / 2 - 0.5;
    const still = reduceMotion();
    const cur = still ? w + 1 : (tSec * PPS) % w;
    let d = ""; let pen = false;
    for (let x = 0; x <= w; x += 1.5) {
      const behind = (((cur - x) % w) + w) % w;
      if (!still && behind < GAP && x >= cur) { pen = false; continue; }
      const t = still ? x / PPS : tSec - behind / PPS;
      d += `${pen ? "L" : "M"}${x.toFixed(1)} ${(mid - vfSample(t) * amp).toFixed(1)} `; pen = true;
    }
    path.setAttribute("d", d);
  }
  return { el, lab, rt, draw, set: (bpm, on, wave = "auto") => { state.bpm = Number(bpm); state.on = on; state.wave = wave; } };
}

/* ---------- rytm na pasku EKG przy braku tętna (HR 0 / „—”) ----------
 * Dotąd przy HR = 0 pasek EKG rysował płaską przerywaną linię — także w krokach, w których karta opisuje migotanie komór (VF),
 * np. Karta 01 v2.0, kroki 2–6. Karty nie mają osobnego pola z rytmem, więc rodzaj zapisu ustalamy z opisu kroku w karcie
 * (description + situation; nigdy nie pokazujemy tego jako etykiety):
 *  - chaotyczny / falisty / migotanie komór / VF → surowa, chaotyczna fala VF (bez nazwy rytmu na ekranie),
 *  - płaska linia / brak aktywności elektrycznej / asystolia → płaska linia,
 *  - zorganizowany zapis, zespoły QRS, PEA → dotychczasowa płaska linia,
 *  - krok bez opisu zapisu (np. farmakoterapia w trakcie RKO) → zapis z poprzedniego kroku tego podejścia.
 * Opcjonalne pole karty ecgRhythm / rhythm / ecg.rhythm („vf” albo „asystole”…) ma pierwszeństwo przed opisem.
 * Przy HR > 0 krzywa bez zmian (rytm zatokowy). */
const VF_RE = /chaotyczn|falist|migotani\w* komór|\bVF\b|\bpVT\b/i;
const FLAT_RE = /płask\w* lini|linia płaska|brak\w* (?:jakiejkolwiek )?aktywności elektrycznej|asystoli/i;
const ORGANIZED_RE = /zorganizowan|zespoł\w* QRS|zespoły QRS|\bPEA\b|aktywność elektryczna bez tętna|szeroki\w*[,\s]+(?:zniekształcon\w*[,\s]+)?zespoł|zespoły w wolnym rytmie/i;
const NOT_CONNECTED_RE = /nie jest (?:jeszcze )?podłączon|nie został (?:jeszcze )?podłączon|w trakcie przełączania|nie podłączono/i;
function explicitRhythm(node) {
  const raw = node?.ecgRhythm ?? node?.rhythm ?? node?.ecg?.rhythm ?? node?.ekg?.rhythm ?? node?.monitorRhythm;
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  if (/^(vf|vf\/pvt|pvt|migotanie komór|migotanie komor|ventricular fibrillation)$/.test(v)) return "vf";
  if (v) return "flat";
  return null;
}
/** Opis zapisu w kroku: "vf" | "flat" | null (krok nic nie mówi o zapisie). */
export function rhythmCueOf(node) {
  if (!node) return null;
  const ex = explicitRhythm(node);
  if (ex) return ex;
  const text = [node.description, node.situation].filter((t) => typeof t === "string").join(" ");
  if (!text) return null;
  if (FLAT_RE.test(text)) return "flat";
  if (NOT_CONNECTED_RE.test(text) && !VF_RE.test(text)) return "flat";
  if (ORGANIZED_RE.test(text) && !/bez (?:jakichkolwiek )?(?:wyodrębnionych |rozpoznawalnych )?zespołów QRS/i.test(text)) return "flat";
  if (VF_RE.test(text)) return "vf";
  return null;
}
const hrNumber = (v) => { const m = String(v ?? "").replace(",", ".").match(/-?\d+(?:\.\d+)?/); return m ? Number(m[0]) : NaN; };
/**
 * Rodzaj krzywej EKG dla bieżącego kroku: "sinus" (HR > 0), "vf" (chaotyczna fala) albo "flat" (płaska linia).
 * @param {object} sc scenariusz  @param {object} snap snapshot silnika (node, history, params)
 * @param {object} tracker tracker monitora (pamięta zapis między krokami)
 */
export function ecgWaveFor(sc, snap, tracker = {}) {
  const tp = snap?.params?.tetno;
  const measured = tp && tp.measured !== false;
  const hr = measured ? hrNumber(tp.value) : NaN;
  if (hr > 0) { tracker.ecgLast = "sinus"; tracker.ecgNode = snap?.nodeId; return "sinus"; }
  if (!measured) return "flat";
  const nodes = sc?.nodes || {};
  // historia podejścia od najnowszego kroku + bieżący krok: pierwszy krok, który opisuje zapis, decyduje
  const chain = [snap?.nodeId, ...[...(snap?.history || [])].reverse().map((hstep) => hstep?.nodeId)].filter(Boolean);
  let wave = null;
  for (const id of chain) {
    const cue = rhythmCueOf(nodes[id] || (id === snap?.nodeId ? snap?.node : null));
    if (cue) { wave = cue; break; }
  }
  if (!wave && tracker.ecgLast && tracker.ecgLast !== "sinus") wave = tracker.ecgLast;
  wave = wave || "flat";
  tracker.ecgLast = wave; tracker.ecgNode = snap?.nodeId;
  return wave;
}
/** Surowa fala VF: suma niewspółmiernych składowych + wolna modulacja amplitudy → nieregularne oscylacje o zmiennej amplitudzie i częstotliwości. */
export function vfSample(t) {
  const env = 0.62 + 0.26 * Math.sin(2 * Math.PI * 0.37 * t + 0.4) + 0.12 * Math.sin(2 * Math.PI * 0.91 * t + 2.1);
  const v = 0.55 * Math.sin(2 * Math.PI * 4.3 * t + 0.3) + 0.30 * Math.sin(2 * Math.PI * 6.7 * t + 1.7) + 0.18 * Math.sin(2 * Math.PI * 2.9 * t + 2.6) + 0.10 * Math.sin(2 * Math.PI * 9.1 * t + 0.9);
  return Math.max(-1, Math.min(1, env * v * 1.25));
}

/* ---------- ślad czasu i poprzednich wartości (między krokami) ---------- */
/** Tracker żyje przez całe podejście (tworzony w ekranie scenariusza): „było N” i „pomiar m:ss temu” przetrwają zmianę kroku. */
export function createMonitorTracker() {
  const t = { activeMs: 0, last: null, p: {}, started: false, expanded: false, tw: null, tweenUntil: 0, view: null };
  t.tick = (snap) => { const now = performance.now(); if (t.last != null && !snap?.paused) t.activeMs += Math.min(3000, now - t.last); t.last = now; };
  return t;
}

const num = (v) => { const m = String(v ?? "").replace(",", ".").match(/-?\d+(?:\.\d+)?/); return m ? Number(m[0]) : NaN; };
const bpParts = (v) => { const m = String(v ?? "").match(/(\d+)\s*\/\s*(\d+)/); return m ? { sys: Number(m[1]), dia: Number(m[2]) } : null; };
/** Średnie ciśnienie tętnicze liczone z wartości karty: (skurczowe + 2 × rozkurczowe) / 3 — tylko wyświetlane, nie wpływa na ocenę. */
const mapOf = (v) => { const b = bpParts(v); return b ? Math.round((b.sys + 2 * b.dia) / 3) : null; };
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

const ARROW = { up: "M12 19V6M6.5 11.5 12 6l5.5 5.5", down: "M12 5v13M6.5 12.5 12 18l5.5-5.5" };
const arrowSvg = (dir) => { const s = svgEl("svg", { viewBox: "0 0 24 24", width: "12", height: "12", "aria-hidden": "true", focusable: "false", class: "mon-arrow" }); svgEl("path", { d: ARROW[dir], fill: "none", stroke: "currentColor", "stroke-width": "3", "stroke-linecap": "round", "stroke-linejoin": "round" }, s); return s; };

/**
 * @returns {{ el: HTMLElement, refresh(params, snap): void, destroy(): void }}
 */
export function monitorView(sc, tracker = createMonitorTracker()) {
  const schemaIds = new Set(sc.paramSchema.map((p) => p.id));
  const roles = ROLES.filter((r) => schemaIds.has(r.id));
  // parametr spoza znanych ról (inna karta) — zwykłe pole w drugim rzędzie
  for (const p of sc.paramSchema) if (!ROLES.some((r) => r.id === p.id)) roles.push({ id: p.id, short: p.id === "temp" ? "Temp." : p.label.replace(/\s*\(.*\)/, ""), unit: p.unit || "", aid: "", acc: "co2", speech: p.label, speechUnit: p.unit || "", row: 2, extra: true });

  const mk = () => ({ cells: new Map() });
  const bar = mk(), full = mk();
  const live = h("div", { class: "sr-only", role: "status", "aria-live": "polite", "data-testid": "monitor-live" });
  const summary = h("span", { class: "sr-only", id: "mon-summary" });
  const now = () => performance.now();
  const pulseMs = () => (reduceMotion() ? 3000 : 1600); // impuls zmiany ~1,6 s (spec. Projektanta); przy ograniczonym ruchu statycznie 3 s
  const arrow18 = (dir) => { const s = svgEl("svg", { viewBox: "0 0 24 24", width: "18", height: "18", "aria-hidden": "true", focusable: "false", class: "mon-arrow" }); svgEl("path", { d: ARROW[dir], fill: "none", stroke: "currentColor", "stroke-width": "3", "stroke-linecap": "round", "stroke-linejoin": "round" }, s); return s; };
  const chev = (up) => { const s = svgEl("svg", { viewBox: "0 0 24 24", width: "22", height: "22", "aria-hidden": "true", focusable: "false" }); svgEl("path", { d: up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6", fill: "none", stroke: "currentColor", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, s); return s; };

  /** Komórka: etykieta + wartość z trendem + miejsce na strzałkę impulsu zmiany. variant: "bar" (zwinięty) albo "full" (rozwinięty). */
  function makeCell(role, variant, store) {
    const v = h("span", { class: "mon-v" });
    const mapEl = h("span", { class: "mon-map" });
    const tr = h("span", { class: "mon-tr" });
    const ago = h("span", { class: "mon-ago" });
    const stale = h("span", { class: "mon-stale" });
    const imp = h("span", { class: "mon-imp", "aria-hidden": "true" });
    const label = h("span", { class: "mon-l" }, h("b", {}, role.short), " ", h("span", { class: "mon-u" }, [role.unit].filter(Boolean).join(" ")));
    const top = h("div", { class: "mon-top" }, label, role.bp ? ago : stale);
    const valRow = h("div", { class: "mon-val" }, v, mapEl, tr);
    const cell = h("div", { class: "mon-cell mon-c-" + variant + (role.bp ? " mon-bp" : "") + (role.extra ? " mon-extra" : ""), "data-acc": role.acc, "data-testid": variant === "bar" ? "mon-" + role.id : "monfull-" + role.id, "data-measured": "0" }, top, valRow, imp);
    store.cells.set(role.id, { role, cell, v, mapEl, tr, ago, stale, imp });
    return cell;
  }

  /* --- pasek zwinięty (~154 dp): etykieta, HR · SpO₂ · EtCO₂, RR · NIBP, cienki pasek EKG II, uchwyt --- */
  const barEcg = curveStrip({ kind: "ecg", w: 340, hgt: 22, label: "EKG II", top: 2 });
  barEcg.el.classList.add("mon-barecg");
  const rows = [roles.filter((r) => r.row === 1), roles.filter((r) => r.row === 2)];
  const grid = h("div", { class: "mon-grid" }, rows.flat().map((r) => makeCell(r, "bar", bar)));
  const expandBtn = h("button", { class: "mon-bar", type: "button", "aria-expanded": "false", "aria-controls": "mon-dialog", "aria-describedby": "mon-summary", "data-testid": "monitor-open",
    "aria-label": "Monitor parametrów, symulacja, wartości fikcyjne. Dotknij, aby rozwinąć pełny monitor.", onclick: () => { if (!justDragged) open(true); } },
    h("span", { class: "mon-head" }, h("span", { class: "mon-sim" }, T.MON_SIM), h("span", { class: "mon-more" }, "Pełny monitor", chev(false))),
    grid, barEcg.el, h("span", { class: "mon-grip", "aria-hidden": "true" }));
  const info = h("p", { class: "mon-info", "data-testid": "monitor-info" }, T.MON_SHORT);
  const el = h("div", { class: "ix-sticky", "data-testid": "monitor-sticky" }, expandBtn, info, live, summary);

  /* przeciągnięcie: w dół > 48 dp rozwija, w górę zwija (alternatywa dla przeciągania: dotknięcie i przycisk „Zwiń monitor”) */
  let dragFrom = null, justDragged = false;
  function attachDrag(node, dir) {
    node.addEventListener("pointerdown", (e) => {
      dragFrom = e.clientY;
      const end = (ev) => {
        document.removeEventListener("pointerup", end); document.removeEventListener("pointercancel", end);
        if (dragFrom == null) return;
        const dy = ev.type === "pointerup" ? ev.clientY - dragFrom : 0; dragFrom = null;
        if (dir > 0 ? dy > 48 : dy < -48) { justDragged = true; setTimeout(() => { justDragged = false; }, 400); if (dir > 0) open(true); else closeDlg(); }
      };
      document.addEventListener("pointerup", end); document.addEventListener("pointercancel", end);
    });
  }
  attachDrag(expandBtn, 1);

  /* --- pasek rozwinięty (~48% ekranu), w układzie strony, bez przyciemnienia --- */
  let dlg = null, opener = null;
  const strips = {};
  function open(user) {
    if (dlg) return;
    opener = document.activeElement;
    full.cells.clear();
    const R = (id) => roles.find((r) => r.id === id);
    const cellFor = (id) => (R(id) ? makeCell(R(id), "full", full) : null);
    const winH = window.innerHeight || 800;
    const k = Math.max(0.72, Math.min(1, (winH * 0.48 - 56) / 294));
    const hh = (n, min) => Math.max(min, Math.round(n * k));
    const hEcg = hh(70, 52), hPl = hh(70, 52), hCa = hh(68, 56);
    const mkStrip = (kind, hgt, label) => { const s = curveStrip({ kind, w: 240, hgt, label, top: 16 }); strips[kind] = s; return s; };
    const sEcg = mkStrip("ecg", hEcg, "EKG · odprowadzenie II"), sPl = mkStrip("pleth", hPl, "Pletyzmografia (SpO₂)"), sCa = mkStrip("capno", hCa, "Kapnografia");
    const row = (cls, hgt, ...kids) => h("div", { class: "mon-frow " + cls, style: { height: hgt + "px" } }, ...kids);
    const body = h("div", { class: "mon-fullbody" },
      row("", hEcg, sEcg.el, cellFor("tetno")),
      row("", hPl, sPl.el, cellFor("spo2")),
      row("mon-frow-3", hCa, sCa.el, h("div", { class: "mon-pair" }, cellFor("etco2"), cellFor("oddech"))),
      cellFor("rr"));
    const closeBtn = h("button", { class: "mon-close", type: "button", "data-testid": "monitor-close", onclick: () => closeDlg() }, chev(true), "Zwiń monitor");
    const handle = h("div", { class: "mon-handlerow" }, h("span", { class: "mon-grip", "aria-hidden": "true" }), closeBtn);
    attachDrag(handle, -1);
    dlg = h("section", { class: "mon-full", id: "mon-dialog", role: "region", "aria-label": "Monitor parametrów, rozwinięty, symulacja, wartości fikcyjne", "data-testid": "monitor-full" },
      h("div", { class: "mon-device" }, h("div", { class: "mon-head" }, h("span", { class: "mon-sim" }, T.MON_SIM), h("span", { class: "mon-more" }, chev(true))), body, handle),
      h("p", { class: "mon-clause", "data-testid": "monitor-clause" }, T.MON_CLAUSE));
    el.insertBefore(dlg, expandBtn);
    expandBtn.hidden = true; info.hidden = true;
    expandBtn.setAttribute("aria-expanded", "true");
    dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); closeDlg(); } });
    tracker.expanded = true;
    openLayer("monitor", () => closeDlg(), () => Boolean(dlg && dlg.isConnected));
    document.dispatchEvent(new CustomEvent("zrm:monitor-state", { detail: { expanded: true } }));
    if (user) closeBtn.focus();
    paint(lastParams);
    frame();
  }
  function closeDlg(silent) {
    if (!dlg) return;
    dlg.remove(); dlg = null;
    for (const k of Object.keys(strips)) delete strips[k];
    full.cells.clear();
    expandBtn.hidden = false; info.hidden = false;
    expandBtn.setAttribute("aria-expanded", "false");
    tracker.expanded = false;
    closeLayer("monitor");
    document.dispatchEvent(new CustomEvent("zrm:monitor-state", { detail: { expanded: false } }));
    if (!silent) (opener && document.contains(opener) && opener !== document.body ? opener : expandBtn).focus?.();
  }
  const onReq = (e) => { if (e.detail?.expanded === false) closeDlg(); };
  document.addEventListener("zrm:monitor-request", onReq);

  /* --- pętla animacji krzywych (zawsze dla paska EKG II; w rozwiniętym także trzy krzywe) --- */
  let raf = 0, alive = true;
  const t0 = now();
  function frame() {
    if (!alive) return;
    cancelAnimationFrame(raf);
    const s = (now() - t0) / 1000;
    barEcg.draw(s);
    for (const k of Object.keys(strips)) strips[k].draw(s);
    raf = reduceMotion() ? 0 : requestAnimationFrame(frame);
  }

  /* --- impuls zmiany: ramka + poświata + strzałka ↑/↓ przez ~1,6 s (kolor nie jest jedynym nośnikiem) --- */
  const clearTimers = new Map();
  function clearPulse(id) {
    clearTimers.delete(id);
    for (const store of [bar, full]) { const c = store.cells.get(id); if (c) { c.cell.removeAttribute("data-changed"); c.imp.replaceChildren(); } }
  }
  function schedClear(id, ms) { clearTimeout(clearTimers.get(id)); clearTimers.set(id, setTimeout(() => clearPulse(id), ms + 20)); }

  /* --- wypełnianie wartości --- */
  let lastParams = {};
  function trendText(variant, x, tr) {
    const word = x.trend === "up" ? "wzrost" : "spadek";
    const hasPrev = tr?.prev != null && tr.prev !== x.value;
    if (variant === "full") return word + (hasPrev ? " · było " + tr.prev : "");
    return hasPrev ? "było " + tr.prev : word;
  }
  function fillCell(c, x, tr) {
    const variant = c.cell.classList.contains("mon-c-full") ? "full" : "bar";
    const measured = x.measured !== false;
    const stale = measured && Boolean(x.stale);
    c.cell.dataset.measured = measured ? "1" : "0";
    c.cell.dataset.stale = stale ? "1" : "0";
    if (!measured) { c.v.textContent = "– –"; c.mapEl.textContent = ""; c.tr.replaceChildren(); c.stale.textContent = ""; c.ago.textContent = ""; c.cell.removeAttribute("data-trend"); c.cell.removeAttribute("data-changed"); c.imp.replaceChildren(); return; }
    c.v.textContent = c.role.bp ? String(x.value).replace(/\s+/g, "") : x.value;
    const mp = c.role.bp ? mapOf(x.value) : null;
    c.mapEl.textContent = mp != null ? " (" + mp + ")" : "";
    c.stale.textContent = stale ? "poprz. pomiar" : "";
    if (c.role.bp) c.ago.textContent = tr?.measuredAt != null ? "pomiar " + mmss(tracker.activeMs - tr.measuredAt) + " temu" : "";
    const showTrend = !stale && x.trend && x.trend !== "none";
    c.cell.dataset.trend = showTrend ? x.trend : "";
    c.tr.replaceChildren();
    if (showTrend) c.tr.append(arrowSvg(x.trend), h("span", {}, trendText(variant, x, tr)));
    const flash = Boolean(tr && tr.flashUntil > now());
    if (flash) { c.cell.dataset.changed = "1"; if (showTrend) c.imp.replaceChildren(); else c.imp.replaceChildren(arrow18(tr.dir || "up")); } // jedna strzałka: gdy jest strzałka trendu, strzałka impulsu się nie pokazuje
    else { c.cell.removeAttribute("data-changed"); c.imp.replaceChildren(); }
  }
  /** Wartości wyświetlane: w trakcie stopniowej zmiany SpO₂ (1 pkt co ~0,7 s) pokazujemy wartość pośrednią i bez strzałki trendu. */
  function effective(params) {
    const tw = tracker.tw;
    if (!tw) return params;
    const out = Object.assign({}, params), t = now() - tw.t0;
    for (const id of Object.keys(tw.items)) if (out[id] && out[id].measured !== false) out[id] = Object.assign({}, out[id], { value: itemValue(tw.items[id], t, tw.D), trend: "none" });
    return out;
  }
  function paint(params) {
    const eff = effective(params);
    for (const store of [bar, full]) {
      for (const [id, c] of store.cells) {
        const tr = tracker.p[id];
        fillCell(c, eff[id] || { value: "—", trend: "none", measured: false }, tr);
        { const it = tracker.tw?.items[id]; c.cell.dataset.tween = it ? "1" : "0"; if (it) c.cell.dataset.final = String(it.raw); else c.cell.removeAttribute("data-final"); }
        if (tr && tr.flashUntil > now() && !clearTimers.has(id)) schedClear(id, tr.flashUntil - now());
      }
    }
    const val = (id) => (eff[id] && eff[id].measured !== false ? num(eff[id].value) : NaN);
    const meas = (id) => eff[id] && eff[id].measured !== false;
    const wave = tracker.ecgWave || "auto";
    barEcg.set(val("tetno"), meas("tetno"), wave);
    if (strips.ecg) { strips.ecg.set(val("tetno"), meas("tetno"), wave); strips.ecg.lab.textContent = meas("tetno") ? "EKG · odprowadzenie II" : "EKG · odprowadzenie II · brak sygnału"; }
    if (strips.pleth) { strips.pleth.set(val("tetno"), meas("spo2")); strips.pleth.lab.textContent = meas("spo2") ? "Pletyzmografia (SpO₂)" : "Pletyzmografia (SpO₂) · brak sygnału"; }
    if (strips.capno) { strips.capno.set(val("oddech"), meas("etco2")); strips.capno.lab.textContent = meas("etco2") ? "Kapnografia" : "Kapnografia · brak sygnału"; }
    if (reduceMotion()) frame();
  }
  function say(t) { live.textContent = t; }
  function writeSummary() {
    const eff = effective(lastParams);
    summary.textContent = roles.map((r) => { const x = eff[r.id]; if (!x || x.measured === false) return r.speech + ": brak pomiaru"; const t = tracker.p[r.id]; return r.speech + " " + x.value + " " + r.speechUnit + (x.stale ? ", poprzedni pomiar" : x.trend === "up" ? ", wzrost" : x.trend === "down" ? ", spadek" : "") + (!x.stale && x.trend !== "none" && t?.prev != null && t.prev !== x.value ? ", było " + t.prev : ""); }).join(". ");
  }

  /* --- stopniowe dochodzenie WSZYSTKICH zmienionych parametrów po „Podaj tlen” (Projektant 14.12): łącznie 5–10 s, krok proporcjonalny do różnicy, NIBP skacze co 3 s --- */
  const ease = (x) => 1 - (1 - x) * (1 - x);
  const fmtLike = (target, v) => { const s = String(target); const m = s.match(/[.,](\d+)/); const out = v.toFixed(m ? m[1].length : 0); return s.indexOf(",") >= 0 ? out.replace(".", ",") : out; };
  function itemValue(it, t, D) {
    if (t >= D) return it.raw;
    if (it.bp) {
      const steps = Math.max(1, Math.ceil(D / 3000)), f = Math.min(steps, Math.floor(t / 3000)) / steps;
      return Math.round(it.from.sys + (it.to.sys - it.from.sys) * f) + "/" + Math.round(it.from.dia + (it.to.dia - it.from.dia) * f);
    }
    return fmtLike(it.raw, it.from + (it.to - it.from) * ease(t / D));
  }
  function stopTween() { if (tracker.tw) { clearInterval(tracker.tw.iv); tracker.tw = null; } }
  function startTween(items) {
    tracker.tweenUntil = 0;
    const diffs = Object.values(items).map((it) => (it.bp ? Math.abs(it.to.sys - it.from.sys) : Math.abs(it.to - it.from)));
    const D = Math.min(10000, Math.max(5000, Math.round(Math.max(...diffs) * 700)));
    const tw = { items, D, t0: now(), iv: 0, last: "" };
    tw.iv = setInterval(() => {
      const t = now() - tw.t0, done = t >= D;
      const sig = Object.keys(items).map((k) => itemValue(items[k], t, D)).join("|");
      if (done) { clearInterval(tw.iv); tracker.tw = null; }
      if (done || sig !== tw.last) { tw.last = sig; tracker.view?.repaint(); }
      if (done) tracker.view?.say(items.spo2 ? "Saturacja stabilizuje się, " + items.spo2.raw + " procent" : "Parametry stabilizują się.");
    }, 100);
    tracker.tw = tw;
  }
  /** Zmienione parametry liczbowe (poprzednio wyświetlana → nowa wartość z karty); „big” = któraś zmiana ≥ 2. */
  function collectChanges(params) {
    const items = {}; let big = false;
    for (const r of roles) {
      const x = params[r.id], tr = tracker.p[r.id];
      if (!x || x.measured === false || x.stale || !tr || !tr.measured || tr.stale || tr.value == null || tr.value === x.value) continue;
      if (r.bp) { const a = bpParts(tr.value), b = bpParts(x.value); if (!a || !b) continue; items[r.id] = { bp: true, from: a, to: b, raw: x.value }; if (Math.abs(a.sys - b.sys) >= 2) big = true; }
      else { const a = num(tr.value), b = num(x.value); if (!Number.isFinite(a) || !Number.isFinite(b)) continue; items[r.id] = { from: a, to: b, raw: x.value }; if (Math.abs(a - b) >= 2) big = true; }
    }
    return big ? items : null;
  }

  function refresh(params, snap = null) {
    tracker.tick(snap);
    if (snap?.nodeId) tracker.ecgWave = ecgWaveFor(sc, { ...snap, params: snap.params || params }, tracker);
    if (tracker.tw) { for (const id of Object.keys(tracker.tw.items)) { const x = params[id]; if (!x || x.value !== tracker.tw.items[id].raw) { stopTween(); break; } } }
    else if (tracker.tweenUntil > tracker.activeMs) { const items = collectChanges(params); if (items) startTween(items); }
    const said = [];
    for (const r of roles) {
      const x = params[r.id] || { value: "—", trend: "none", measured: false };
      const measured = x.measured !== false;
      const tr = (tracker.p[r.id] ||= { value: null, measured: false, stale: false, prev: null, measuredAt: null, flashUntil: 0, dir: "up" });
      if (measured) {
        const changed = tr.value != null && tr.value !== x.value;
        const fresh = !x.stale && (!tr.measured || tr.stale);
        if (changed) tr.prev = tr.value;
        if (fresh) tr.measuredAt = tracker.activeMs;
        if (!x.stale && (changed || fresh) && tracker.started) {
          let dir = x.trend === "down" ? "down" : "up";
          if (changed) { const a = r.bp ? bpParts(tr.value)?.sys : num(tr.value), b = r.bp ? bpParts(x.value)?.sys : num(x.value); if (Number.isFinite(a) && Number.isFinite(b) && a !== b) dir = b > a ? "up" : "down"; }
          tr.dir = dir;
          tr.flashUntil = now() + pulseMs();
          schedClear(r.id, pulseMs());
          if (!(tracker.tw && tracker.tw.items[r.id])) said.push(r.speech + " " + x.value + " " + r.speechUnit + (x.trend === "up" ? ", wzrost" : x.trend === "down" ? ", spadek" : ""));
        }
        tr.value = x.value;
      }
      tr.measured = measured; tr.stale = Boolean(x.stale);
    }
    lastParams = params;
    paint(params);
    writeSummary();
    if (said.length) live.textContent = "Zmierzono. " + said.join(". ") + ".";
    tracker.started = true;
  }
  const repaint = () => { paint(lastParams); writeSummary(); };

  /* --- krótka informacja: pierwszy tekst, a gdy się nie mieści w jednej linii — zapasowy (uzgodniony z Prawnikiem) --- */
  function fitInfo() { info.textContent = T.MON_SHORT; }

  /* --- wysokość przyklejonego monitora: padding przy fokusie (WCAG 2.4.11) i cień po przewinięciu --- */
  const root = document.documentElement;
  const onScroll = () => { el.dataset.scrolled = window.scrollY > 4 ? "1" : "0"; };
  window.addEventListener("scroll", onScroll, { passive: true });
  let ro = null;
  const measure = () => {
    const tb = document.querySelector(".timerbar");
    const total = (tb?.offsetHeight || 0) + el.offsetHeight + 14;
    root.style.setProperty("--sticky-total", total + "px");
    fitInfo();
  };
  if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(measure); ro.observe(el); }
  requestAnimationFrame(() => { measure(); onScroll(); });
  const onRs = () => fitInfo();
  window.addEventListener("resize", onRs);

  function destroy() {
    alive = false;
    cancelAnimationFrame(raf);
    for (const t of clearTimers.values()) clearTimeout(t);
    clearTimers.clear();
    if (dlg) { dlg.remove(); dlg = null; }
    document.removeEventListener("zrm:monitor-request", onReq);
    if (tracker.view === api) tracker.view = null;
    ro?.disconnect();
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onRs);
  }
  const api = { el, refresh, destroy, open, close: closeDlg, repaint, say };
  tracker.view = api;
  frame();
  if (tracker.expanded) open(false); // stan (zwinięty/rozwinięty) pamiętany na czas scenariusza; start zawsze zwinięty
  return api;
}
