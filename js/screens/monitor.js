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

const SVG_NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}, parent = null) => { const e = document.createElementNS(SVG_NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); parent?.append(e); return e; };

/** Kolejność i wygląd pól: id parametru karty → rola na monitorze. Gdy karta nie ma danego id, pole jest pomijane. */
const ROLES = [
  { id: "tetno", short: "HR", unit: "/min", aid: "tętno", acc: "ecg", speech: "Tętno", speechUnit: "na minutę", curve: "ecg", row: 1 },
  { id: "spo2", short: "SpO₂", unit: "%", aid: "sat.", acc: "spo2", speech: "Saturacja SpO₂", speechUnit: "procent", curve: "pleth", row: 1 },
  { id: "etco2", short: "EtCO₂", unit: "mmHg", aid: "", acc: "co2", speech: "EtCO₂", speechUnit: "milimetrów słupa rtęci", curve: "capno", row: 1 },
  { id: "oddech", short: "RR", unit: "/min", aid: "", acc: "co2", speech: "Częstość oddechów", speechUnit: "na minutę", row: 2 },
  { id: "rr", short: "Ciśnienie", unit: "mmHg", aid: "", acc: "nibp", speech: "Ciśnienie tętnicze", speechUnit: "milimetrów słupa rtęci", bp: true, row: 2 },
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

function curveStrip({ kind, w, hgt, label, right }) {
  const [mn, mx] = range(FN[kind]);
  const top = 16, pad = 3, sc = (hgt - top - pad) / (mx - mn);
  const svg = svgEl("svg", { width: String(w), height: String(hgt), viewBox: `0 0 ${w} ${hgt}`, class: "mon-wave", "aria-hidden": "true", focusable: "false" });
  const path = svgEl("path", { class: "mon-wave-line", fill: "none", "stroke-width": "2", "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
  const lab = h("span", { class: "mon-strip-l" }, label);
  const rt = h("span", { class: "mon-strip-r" }, right || "");
  const el = h("div", { class: "mon-strip", "data-curve": kind, style: { height: `${hgt}px` } }, lab, rt, svg);
  const state = { bpm: 0, on: false };
  const y = (v) => (hgt - pad - (v - mn) * sc).toFixed(1);
  function draw(tSec) {
    if (!state.on || !(state.bpm > 0)) { path.setAttribute("d", `M0 ${y(0)} H${w}`); path.setAttribute("stroke-dasharray", "2 5"); return; }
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
  return { el, lab, rt, draw, set: (bpm, on) => { state.bpm = Number(bpm); state.on = on; } };
}

/* ---------- ślad czasu i poprzednich wartości (między krokami) ---------- */
/** Tracker żyje przez całe podejście (tworzony w ekranie scenariusza): „było N” i „pomiar m:ss temu” przetrwają zmianę kroku. */
export function createMonitorTracker() {
  const t = { activeMs: 0, last: null, p: {}, started: false };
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
  for (const p of sc.paramSchema) if (!ROLES.some((r) => r.id === p.id)) roles.push({ id: p.id, short: p.label.replace(/\s*\(.*\)/, ""), unit: p.unit || "", aid: "", acc: "co2", speech: p.label, speechUnit: p.unit || "", row: 2 });

  const mk = () => ({ cells: new Map() });
  const bar = mk(), full = mk();
  const live = h("div", { class: "sr-only", role: "status", "aria-live": "polite", "data-testid": "monitor-live" });
  const summary = h("span", { class: "sr-only", id: "mon-summary" });

  /** Komórka: etykieta + (opcjonalnie) wartość z trendem. variant: "bar" (46 dp) albo "full" (52 dp). */
  function makeCell(role, variant, store) {
    const v = h("span", { class: "mon-v" });
    const mapEl = h("span", { class: "mon-map" });
    const tr = h("span", { class: "mon-tr" });
    const ago = h("span", { class: "mon-ago" });
    const stale = h("span", { class: "mon-stale" });
    const label = h("span", { class: "mon-l" }, h("b", {}, role.short), " ", h("span", { class: "mon-u" }, [variant === "full" ? role.aid : "", role.unit].filter(Boolean).join(" ")));
    const top = h("div", { class: "mon-top" }, label, role.bp ? ago : stale);
    const valRow = h("div", { class: "mon-val" }, v, mapEl, tr);
    const cell = h("div", { class: `mon-cell mon-c-${variant}${role.bp ? " mon-bp" : ""}`, "data-acc": role.acc, "data-testid": variant === "bar" ? `mon-${role.id}` : `monfull-${role.id}`, "data-measured": "0" }, top, valRow);
    store.cells.set(role.id, { role, cell, v, mapEl, tr, ago, stale });
    return cell;
  }

  /* --- pasek zwarty --- */
  const rows = [roles.filter((r) => r.row === 1), roles.filter((r) => r.row === 2)];
  const grid = h("div", { class: "mon-grid" }, rows.flat().map((r) => makeCell(r, "bar", bar)));
  const expandBtn = h("button", { class: "mon-bar", type: "button", "aria-expanded": "false", "aria-controls": "mon-dialog", "aria-describedby": "mon-summary", "data-testid": "monitor-open",
    "aria-label": "Monitor parametrów, symulacja, wartości fikcyjne. Dotknij, aby rozwinąć pełny monitor.", onclick: () => open() },
    h("span", { class: "mon-head" }, h("span", { class: "mon-sim" }, T.MON_SIM), h("span", { class: "mon-more" }, "Pełny monitor", chev())),
    grid);
  function chev() { const s = svgEl("svg", { viewBox: "0 0 24 24", width: "22", height: "22", "aria-hidden": "true", focusable: "false" }); svgEl("path", { d: "M6 9l6 6 6-6", fill: "none", stroke: "currentColor", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, s); return s; }
  const info = h("p", { class: "mon-info", "data-testid": "monitor-info" }, T.MON_SHORT);
  const el = h("div", { class: "ix-sticky", "data-testid": "monitor-sticky" }, expandBtn, info, live, summary);

  /* --- pełny monitor (nakładka) --- */
  let dlg = null, backdrop = null, raf = 0, t0 = 0, opener = null;
  const strips = {};
  function open() {
    if (dlg) return;
    opener = document.activeElement;
    full.cells.clear();
    const R = (id) => roles.find((r) => r.id === id);
    const cellFor = (id) => (R(id) ? makeCell(R(id), "full", full) : null);
    const mkStrip = (kind, hgt, label) => { const s = curveStrip({ kind, w: 162, hgt, label }); strips[kind] = s; return s; };
    const sEcg = mkStrip("ecg", 52, "EKG"), sPl = mkStrip("pleth", 52, "SpO₂"), sCa = mkStrip("capno", 68, "EtCO₂");
    const body = h("div", { class: "mon-fullbody" },
      h("div", { class: "mon-frow" }, sEcg.el, cellFor("tetno")),
      h("div", { class: "mon-frow" }, sPl.el, cellFor("spo2")),
      h("div", { class: "mon-frow mon-frow-3" }, sCa.el, h("div", { class: "mon-pair" }, cellFor("etco2"), cellFor("oddech"))),
      cellFor("rr"));
    const close = h("button", { class: "btn mon-close", type: "button", "data-testid": "monitor-close", onclick: () => closeDlg() }, chev(), "Zwiń do paska");
    dlg = h("div", { class: "mon-dialog", id: "mon-dialog", role: "dialog", "aria-modal": "true", "aria-label": "Pełny monitor, symulacja, wartości fikcyjne", "data-testid": "monitor-full" },
      h("section", { class: "mon-device", role: "group", "aria-label": "Monitor parametrów, symulacja, wartości fikcyjne" }, h("div", { class: "mon-head" }, h("span", { class: "mon-sim" }, T.MON_SIM)), body),
      h("p", { class: "mon-clause", "data-testid": "monitor-clause" }, T.MON_CLAUSE),
      close);
    backdrop = h("div", { class: "mon-backdrop", onclick: () => closeDlg() });
    const host = document.querySelector(".play") || document.body;
    host.append(backdrop, dlg);
    expandBtn.setAttribute("aria-expanded", "true");
    dlg.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); closeDlg(); } if (e.key === "Tab") { e.preventDefault(); close.focus(); } });
    close.focus();
    paint(lastParams, true);
    t0 = performance.now();
    const loop = () => { const s = (performance.now() - t0) / 1000; for (const k of Object.keys(strips)) strips[k].draw(s); raf = reduceMotion() ? 0 : requestAnimationFrame(loop); };
    loop();
  }
  function closeDlg() {
    if (!dlg) return;
    cancelAnimationFrame(raf); raf = 0;
    dlg.remove(); backdrop.remove(); dlg = backdrop = null;
    for (const k of Object.keys(strips)) delete strips[k];
    full.cells.clear();
    expandBtn.setAttribute("aria-expanded", "false");
    (opener && document.contains(opener) ? opener : expandBtn).focus?.();
  }

  /* --- wypełnianie wartości --- */
  let lastParams = {};
  const flashTimers = new Map();
  function fillCell(c, x, tr, flash) {
    const measured = x.measured !== false;
    const stale = measured && Boolean(x.stale);
    c.cell.dataset.measured = measured ? "1" : "0";
    c.cell.dataset.stale = stale ? "1" : "0";
    if (!measured) { c.v.textContent = "– –"; c.mapEl.textContent = ""; c.tr.replaceChildren(); c.stale.textContent = ""; c.ago.textContent = ""; c.cell.removeAttribute("data-trend"); return; }
    c.v.textContent = c.role.bp ? String(x.value).replace(/\s+/g, "") : x.value;
    const mp = c.role.bp ? mapOf(x.value) : null;
    c.mapEl.textContent = mp != null ? ` (${mp})` : "";
    c.stale.textContent = stale ? "poprz. pomiar" : "";
    if (c.role.bp) c.ago.textContent = tr?.measuredAt != null ? `pomiar ${mmss(tracker.activeMs - tr.measuredAt)} temu` : "";
    const showTrend = !stale && x.trend && x.trend !== "none";
    c.cell.dataset.trend = showTrend ? x.trend : "";
    c.tr.replaceChildren();
    if (showTrend) {
      c.tr.append(arrowSvg(x.trend), h("span", {}, tr?.prev != null && tr.prev !== x.value ? `było ${tr.prev}` : x.trend === "up" ? "wzrost" : "spadek"));
    }
    if (flash) c.cell.dataset.changed = "1"; else if (!flash && c.cell.dataset.changed && !flashTimers.has(c.role.id)) c.cell.removeAttribute("data-changed");
  }
  function paint(params, onlyFull = false) {
    for (const store of onlyFull ? [full] : [bar, full]) {
      for (const [id, c] of store.cells) fillCell(c, params[id] || { value: "—", trend: "none", measured: false }, tracker.p[id], Boolean(tracker.p[id]?.flashUntil > tracker.activeMs));
    }
    // krzywe: tylko gdy parametr jest zmierzony (inaczej linia kropkowana i „brak sygnału”)
    const val = (id) => params[id]?.measured !== false && !params[id]?.stale ? num(params[id]?.value) : (params[id]?.measured !== false ? num(params[id]?.value) : NaN);
    const meas = (id) => params[id] && params[id].measured !== false;
    if (strips.ecg) { strips.ecg.set(val("tetno"), meas("tetno")); strips.ecg.lab.textContent = meas("tetno") ? "EKG" : "EKG · brak sygnału"; }
    if (strips.pleth) { strips.pleth.set(val("tetno"), meas("spo2")); strips.pleth.lab.textContent = meas("spo2") ? `SpO₂${meas("tetno") ? ` · tętno ${params.tetno.value}` : ""}` : "SpO₂ · brak sygnału"; }
    if (strips.capno) { strips.capno.set(val("oddech"), meas("etco2")); strips.capno.lab.textContent = meas("etco2") ? "EtCO₂" : "EtCO₂ · brak sygnału"; }
  }

  function refresh(params, snap = null) {
    tracker.tick(snap);
    const said = [];
    for (const r of roles) {
      const x = params[r.id] || { value: "—", trend: "none", measured: false };
      const measured = x.measured !== false;
      const tr = (tracker.p[r.id] ||= { value: null, measured: false, stale: false, prev: null, measuredAt: null, flashUntil: 0 });
      if (measured) {
        const changed = tr.value != null && tr.value !== x.value;
        const fresh = !x.stale && (!tr.measured || tr.stale);
        if (changed) tr.prev = tr.value;
        if (fresh) tr.measuredAt = tracker.activeMs;
        if (!x.stale && (changed || fresh) && tracker.started) {
          tr.flashUntil = tracker.activeMs + (reduceMotion() ? 4000 : 3000);
          said.push(`${r.speech} ${x.value} ${r.speechUnit}${x.trend === "up" ? ", wzrost" : x.trend === "down" ? ", spadek" : ""}`);
        }
        tr.value = x.value;
      }
      tr.measured = measured; tr.stale = Boolean(x.stale);
    }
    lastParams = params;
    paint(params);
    summary.textContent = roles.map((r) => { const x = params[r.id]; if (!x || x.measured === false) return `${r.speech}: brak pomiaru`; const t = tracker.p[r.id]; return `${r.speech} ${x.value} ${r.speechUnit}${x.stale ? ", poprzedni pomiar" : x.trend === "up" ? ", wzrost" : x.trend === "down" ? ", spadek" : ""}${!x.stale && x.trend !== "none" && t?.prev != null && t.prev !== x.value ? `, było ${t.prev}` : ""}`; }).join(". ");
    if (said.length) live.textContent = `Zmierzono. ${said.join(". ")}.`;
    tracker.started = true;
  }

  /* --- krótka informacja: pierwszy tekst, a gdy się nie mieści w jednej linii — zapasowy (uzgodniony z Prawnikiem) --- */
  function fitInfo() {
    info.textContent = T.MON_SHORT;
    if (info.scrollWidth > info.clientWidth + 1) info.textContent = T.MON_SHORT_ALT;
  }

  /* --- wysokość przyklejonego paska: padding przy fokusie (WCAG 2.4.11) i cień po przewinięciu --- */
  const root = document.documentElement;
  const onScroll = () => { el.dataset.scrolled = window.scrollY > 4 ? "1" : "0"; };
  window.addEventListener("scroll", onScroll, { passive: true });
  let ro = null;
  const measure = () => {
    const tb = document.querySelector(".timerbar");
    const total = (tb?.offsetHeight || 0) + el.offsetHeight + 8;
    root.style.setProperty("--sticky-total", `${total}px`);
    fitInfo();
  };
  if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(measure); ro.observe(el); }
  requestAnimationFrame(() => { measure(); onScroll(); });
  const onRs = () => fitInfo();
  window.addEventListener("resize", onRs);

  function destroy() {
    closeDlg();
    ro?.disconnect();
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onRs);
  }
  return { el, refresh, destroy, open, close: closeDlg };
}
