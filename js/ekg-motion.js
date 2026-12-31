/**
 * EKG statyczne i ruchome — Wiedza → szczegóły zapisu EKG (specyfikacja Projektanta v1.1).
 * Tryb Ruchomy = wymazywanie (sweep) z kursorem na nieruchomej siatce, 25 mm/s względem siatki.
 * Krzywe pochodzą z js/ekg-strips.js (EKG_MOTION) — te same funkcje czasu co pasek statyczny.
 * Materiał edukacyjny, nie wyrób medyczny.
 */
import { h, icon } from "./ui.js";
import { ekgStrip, fitLabels, EKG_MOTION, ekgCanMove } from "./ekg-strips.js";

const NS = "http://www.w3.org/2000/svg";
const U = 4; // jednostki SVG na 1 mm
const W = 400; // 100 mm
const SPEED = 25 * U; // 25 mm/s
const GAP = 2.5 * U; // przerwa kasująca 2,5 mm
const T0 = 4.0; // start z wypełnionym paskiem (4,0 s sygnału)
const SPAN = W / SPEED; // 4,0 s
const MODE_KEY = "zrm-ekg-tryb";
const CHECK = '<svg class="chk" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z" fill="currentColor"/></svg>';

const el = (tag, attrs = {}, parent = null) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, String(v));
  if (parent) parent.append(e);
  return e;
};
const r1 = (v) => Math.round(v * 10) / 10;

/* ---------- stan jednej wizyty w module (sessionStorage; poza modułem kasowany) ---------- */
let mem = null; // { mode, paused, tAnim, history: [{from,id,offset}], geom: {mainH, baseY} | null, shownId, pendingId }
function fresh() {
  return { mode: "static", paused: false, tAnim: T0, history: [], geom: null, shownId: null, pendingId: null };
}
function loadState() {
  if (mem) return mem;
  // Nowe wejście do modułu (także po przeładowaniu) zawsze zaczyna od trybu Statyczny.
  mem = fresh();
  return mem;
}
function saveMode() {
  try { sessionStorage.setItem(MODE_KEY, mem.mode); } catch {}
}
/** Wyjście z modułu Wiedza → EKG: następne wejście zaczyna od trybu Statyczny. */
export function ekgMotionLeaveModule() {
  mem = null;
  try { sessionStorage.removeItem(MODE_KEY); } catch {}
}
// Wyjście z modułu Wiedza → EKG (także z listy) kończy wizytę: wybór trybu wraca do Statyczny.
window.addEventListener("hashchange", () => { if (!inModule()) ekgMotionLeaveModule(); });
const inModule = () => /^#\/wiedza\/ekg(\/|$|\?)/.test(location.hash);

const sysRM = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false, addEventListener() {} };
const reduced = () => document.documentElement.dataset.motion === "reduce" || !!sysRM.matches;

let uid = 0;

/**
 * Buduje blok: przełącznik + pauza + pasek (statyczny albo ruchomy) dla karty.
 * Zwraca { controls, figure, cleanup } albo null, gdy karta nie ma paska rytmu (STEMI 12-odprowadzeniowe).
 */
export function mountEkgMotion(card, staticFig) {
  if (!ekgCanMove(card.id) || !staticFig) return null;
  const st = loadState();
  const spec = EKG_MOTION[card.id];
  const svgStatic = staticFig.querySelector("svg");
  const cap = staticFig.querySelector("figcaption");
  const capStatic = cap ? cap.textContent : "";

  /* --- zmiana rytmu w obrębie wizyty --- */
  const prevId = st.shownId;
  const rhythmChanged = st.geom && prevId && prevId !== card.id && ekgCanMove(prevId);
  if (st.mode === "moving" && rhythmChanged) {
    if (st.paused) st.pendingId = card.id; // nowy rytm zacznie się po „Wznów”
    else pushSegment(card.id);
  } else if (!st.geom || prevId !== card.id) {
    if (!rhythmChanged) resetRun();
  }
  if (!(st.mode === "moving" && st.paused && st.pendingId)) st.shownId = card.id;
  else st.shownId = card.id; // nagłówek i ramki pokazują nowy wybór; zapis ruszy po wznowieniu
  if (!st.history.length) resetRun();

  function resetRun() {
    st.tAnim = T0;
    st.history = [{ from: -Infinity, id: card.id, offset: 0 }];
    st.geom = null;
    st.pendingId = null;
    st.paused = false;
  }
  function pushSegment(id) {
    const now = st.tAnim;
    if (st.history.length > 1 && st.history[st.history.length - 1].from === now) st.history.pop();
    st.history.push({ from: now, id, offset: now - T0 });
    st.pendingId = null;
  }

  /* --- przełącznik --- */
  const bStatic = h("button", { type: "button", role: "radio", "data-mode": "static", "data-testid": "ekg-tryb-statyczny", html: CHECK + "Statyczny" });
  const bMoving = h("button", { type: "button", role: "radio", "data-mode": "moving", "data-testid": "ekg-tryb-ruchomy", html: CHECK + "Ruchomy" });
  const seg = h("div", { class: "seg ekg-mode-seg", role: "radiogroup", "aria-label": "Sposób wyświetlania zapisu EKG", "data-testid": "ekg-tryb" }, bStatic, bMoving);
  const pauseTxt = h("span", {}, "Pauza");
  const pauseIco = h("span", { class: "ekg-pause-ico", "aria-hidden": "true" });
  const pauseBtn = h("button", { type: "button", class: "ekg-pause", "data-testid": "ekg-pauza", hidden: true }, pauseIco, pauseTxt);
  const controls = h("div", { class: "ekg-controls", "data-testid": "ekg-sterowanie" }, seg, pauseBtn);
  const rmNote = h("p", { class: "ekg-rm-note", "data-testid": "ekg-rm-note", hidden: true }, "Animacja jest wyłączona, bo w systemie włączono ograniczenie ruchu. Zapis pozostaje statyczny.");
  const live = h("p", { class: "sr-only ekg-live", "aria-live": "polite", "data-testid": "ekg-live" });

  /* --- pasek ruchomy --- */
  const mon = el("svg", { class: "ekg-svg mon-svg", role: "img", focusable: "false", preserveAspectRatio: "xMidYMid meet", "data-testid": "ekg-ruchomy" });
  const movingHolder = h("div", { class: "ekg-moving", "data-testid": "ekg-moving-holder", hidden: true }, mon);
  const insetHolder = h("div", { class: "ekg-insets", "data-testid": "ekg-ramki" });
  movingHolder.append(insetHolder);
  if (cap) staticFig.insertBefore(movingHolder, cap); else staticFig.append(movingHolder);
  let monRefs = null;
  let insetFor = null;

  const effective = () => (st.mode === "moving" && !reduced() && ekgCanMove(card.id) ? "moving" : "static");

  function buildMonitor() {
    if (!st.geom) st.geom = { mainH: spec.mainH, baseY: spec.baseY };
    const H = st.geom.mainH * U;
    const id = "ekgm-" + card.id.replace(/[^\w-]/g, "") + "-" + (++uid);
    mon.setAttribute("viewBox", "0 0 " + W + " " + r1(H));
    mon.replaceChildren();
    const defs = el("defs", {}, mon);
    const p1 = el("pattern", { id: id + "-s", width: U, height: U, patternUnits: "userSpaceOnUse" }, defs);
    el("path", { d: "M " + U + " 0 L 0 0 0 " + U, class: "ekg-grid-1", fill: "none" }, p1);
    const p5 = el("pattern", { id: id + "-b", width: 5 * U, height: 5 * U, patternUnits: "userSpaceOnUse" }, defs);
    el("rect", { width: 5 * U, height: 5 * U, fill: "url(#" + id + "-s)" }, p5);
    el("path", { d: "M " + 5 * U + " 0 L 0 0 0 " + 5 * U, class: "ekg-grid-5", fill: "none" }, p5);
    el("clipPath", { id: id + "-c" }, defs).append(el("rect", { x: 0, y: 0, width: W, height: r1(H) }));
    el("rect", { x: 0, y: 0, width: W, height: r1(H), class: "ekg-paper" }, mon);
    el("rect", { x: 0, y: 0, width: W, height: r1(H), fill: "url(#" + id + "-b)" }, mon);
    const tl = el("text", { x: 8, y: 18, class: "ekg-lead", "text-anchor": "start" }, mon);
    tl.textContent = "EKG · odprowadzenie II";
    const tn = el("text", { x: W - 8, y: 18, class: "ekg-calib-note", "text-anchor": "end" }, mon);
    tn.textContent = "25 mm/s · 10 mm/mV";
    const grp = el("g", { "clip-path": "url(#" + id + "-c)" }, mon);
    const path = el("path", { class: "mon-trace" }, grp);
    const cur = el("circle", { class: "mon-cursor", r: 4.6 }, mon);
    const state = el("text", { x: W - 8, y: r1(H - 8), class: "mon-state", "text-anchor": "end" }, mon);
    monRefs = { path, cur, state, baseY: st.geom.baseY * U };
  }

  const fnCache = new Map();
  function fnOf(id) {
    if (!fnCache.has(id)) fnCache.set(id, (EKG_MOTION[id] || spec).fn());
    return fnCache.get(id);
  }
  function signalAt(t) {
    let segm = st.history[0];
    for (let i = 1; i < st.history.length; i++) {
      if (t >= st.history[i].from) segm = st.history[i]; else break;
    }
    return { seg: segm, value: fnOf(segm.id)(t - segm.offset) };
  }

  function drawSweep(T) {
    if (!monRefs) return;
    const { path, cur, baseY } = monRefs;
    const curX = ((T * SPEED) % W + W) % W;
    const step = 0.8;
    while (st.history.length > 1 && st.history[1].from <= T - SPAN) st.history.shift();
    let d = "", pen = false, prevSeg = null;
    for (let x = 0; x <= W + 0.01; x += step) {
      const ahead = x - curX;
      const inGap = ahead >= 0 ? ahead < GAP : (W - curX + x) < GAP && curX + GAP > W;
      if (inGap) { pen = false; continue; }
      const age = ahead >= 0 ? SPAN - ahead / SPEED : -ahead / SPEED;
      const t = T - age;
      const smp = signalAt(t);
      if (smp.seg !== prevSeg) pen = false; // granica rytmów bez sztucznej kreski
      const y = baseY - smp.value * 10 * U;
      d += (pen ? "L" : "M") + r1(x) + " " + r1(y);
      pen = true;
      prevSeg = smp.seg;
    }
    path.setAttribute("d", d);
    cur.setAttribute("cx", r1(curX));
    cur.setAttribute("cy", r1(baseY - signalAt(T).value * 10 * U));
    const txt = st.paused ? "wstrzymano" : "";
    if (monRefs.state.textContent !== txt) monRefs.state.textContent = txt;
    cur.style.opacity = st.paused ? "0.55" : "1";
  }

  /** Ramki porównawcze: kopia statycznego SVG karty przycięta do obszaru ramek (statyczne, z własnymi etykietami). */
  function renderInsets() {
    if (insetFor === card.id) return;
    insetFor = card.id;
    insetHolder.replaceChildren();
    if (!spec.inset) return;
    const svg = ekgStrip(card);
    svg.removeAttribute("width");
    const vb = svg.getAttribute("viewBox").split(" ").map(Number);
    if (spec.inset === "above") {
      const bottom = spec.mainTop * U;
      for (const ch of [...svg.children]) {
        if (ch.localName === "defs" || ch.localName === "title") continue;
        const y = ch.getAttribute("y");
        if (ch.classList.contains("ekg-paper") || (ch.localName === "rect" && y === "0" && ch.getAttribute("width") === "400")) continue;
        // zostają tylko elementy ramki nad paskiem napadu
        const yy = y != null ? Number(y) : null;
        if (yy != null && yy >= bottom) ch.remove();
      }
      // łuki, linie i podpisy napadu bez atrybutu y — usuwamy wszystko narysowane poniżej granicy
      svg.setAttribute("viewBox", "0 0 400 " + bottom);
      svg.classList.add("ekg-inset-above");
      svg.setAttribute("data-clip-bottom", String(bottom));
    } else {
      let inInsets = false;
      let top = null;
      for (const ch of [...svg.children]) {
        if (ch.localName === "defs" || ch.localName === "title") continue;
        if (ch.classList.contains("ekg-inset") && !inInsets) { inInsets = true; top = Number(ch.getAttribute("y")); }
        const bg = ch.classList.contains("ekg-paper") || (ch.localName === "rect" && ch.getAttribute("y") === "0" && ch.getAttribute("width") === "400" && ch.hasAttribute("fill"));
        if (!inInsets && !bg) ch.remove();
      }
      if (top == null) return;
      const t0 = top - 0.5 * U;
      svg.setAttribute("viewBox", "0 " + t0 + " 400 " + (vb[3] - t0));
    }
    svg.classList.add("inset-svg");
    svg.setAttribute("data-testid", "ekg-ramki-svg");
    const titles = [...svg.querySelectorAll(".ekg-inset-title, .ekg-lead")].map((t) => t.textContent);
    svg.setAttribute("aria-label", "Statyczne ramki porównawcze: " + titles.join(", "));
    svg.removeAttribute("data-strip");
    insetHolder.append(svg);
    const clipBottom = svg.getAttribute("data-clip-bottom");
    if (clipBottom != null) {
      // Ramka TdP leży nad paskiem napadu: usuwamy z kopii wszystko, co leży poniżej jej dolnej krawędzi.
      const limit = Number(clipBottom);
      for (const ch of [...svg.children]) {
        if (ch.localName === "defs" || ch.localName === "title") continue;
        if (ch.classList.contains("ekg-paper") || (ch.localName === "rect" && ch.getAttribute("y") === "0")) continue;
        let bb = null;
        try { bb = ch.getBBox(); } catch {}
        if (bb && bb.y >= limit - 1) ch.remove();
      }
      svg.removeAttribute("data-clip-bottom");
    }
    requestAnimationFrame(() => { if (svg.isConnected) fitLabels(svg); });
  }

  /* --- pętla animacji --- */
  let raf = 0, last = null, onScreen = true, disposed = false;
  function frame(now) {
    raf = 0;
    if (disposed || effective() !== "moving") return;
    if (last != null && !st.paused) st.tAnim += Math.min(0.1, (now - last) / 1000);
    last = now;
    drawSweep(st.tAnim);
    if (!st.paused && onScreen && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function startLoop() { last = null; if (!raf && !disposed) raf = requestAnimationFrame(frame); }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  const loopRunning = () => raf !== 0;

  function render() {
    const eff = effective();
    const rm = reduced();
    bStatic.setAttribute("aria-checked", String(eff === "static"));
    bStatic.tabIndex = eff === "static" ? 0 : -1;
    bMoving.setAttribute("aria-checked", String(eff === "moving"));
    bMoving.tabIndex = eff === "moving" ? 0 : -1;
    bMoving.setAttribute("aria-disabled", String(rm));
    rmNote.hidden = !rm;
    pauseBtn.hidden = eff !== "moving";
    pauseBtn.setAttribute("aria-label", st.paused ? "Wznów animację zapisu EKG" : "Wstrzymaj animację zapisu EKG");
    pauseTxt.textContent = st.paused ? "Wznów" : "Pauza";
    pauseIco.replaceChildren(icon(st.paused ? "play" : "pause"));
    pauseBtn.dataset.paused = String(st.paused);
    if (eff === "static") {
      stopLoop();
      monRefs = null;
      movingHolder.hidden = true;
      svgStatic.removeAttribute("hidden");
      svgStatic.removeAttribute("aria-hidden");
      if (!svgStatic.hasAttribute("aria-label")) svgStatic.setAttribute("aria-label", "Zapis EKG: " + card.name.toLowerCase() + ", widok statyczny");
      if (cap) cap.textContent = capStatic;
      staticFig.dataset.tryb = "statyczny";
    } else {
      svgStatic.setAttribute("hidden", "");
      movingHolder.hidden = false;
      if (!monRefs) buildMonitor();
      renderInsets();
      const state = st.paused ? "animacja wstrzymana" : "animacja";
      mon.setAttribute("aria-label", "Zapis EKG: " + card.name.toLowerCase() + ", " + state);
      if (cap) cap.textContent = capStatic + (spec.inset ? " · ramki porównawcze poniżej są statyczne" : "");
      drawSweep(st.tAnim);
      staticFig.dataset.tryb = st.paused ? "ruchomy-wstrzymany" : "ruchomy";
      if (st.paused) stopLoop(); else startLoop();
    }
  }

  function choose(next) {
    if (next === "moving" && reduced()) return;
    if (next === st.mode) return;
    st.mode = next;
    saveMode();
    if (next === "moving") { st.paused = false; st.tAnim = T0; st.history = [{ from: -Infinity, id: card.id, offset: 0 }]; st.geom = null; st.pendingId = null; }
    else { st.geom = null; st.history = []; st.pendingId = null; st.paused = false; }
    render();
    live.textContent = next === "moving" ? "Zapis ruchomy" : "Zapis statyczny";
  }
  seg.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) choose(b.dataset.mode); });
  seg.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    const next = effective() === "static" ? "moving" : "static";
    if (next === "moving" && reduced()) return;
    choose(next);
    (next === "moving" ? bMoving : bStatic).focus();
  });
  pauseBtn.addEventListener("click", () => {
    st.paused = !st.paused;
    if (!st.paused && st.pendingId) { pushSegment(st.pendingId); }
    render();
    live.textContent = st.paused ? "Animacja wstrzymana" : "Animacja wznowiona";
  });
  const onVis = () => { if (document.hidden) stopLoop(); else if (effective() === "moving" && !st.paused) startLoop(); };
  document.addEventListener("visibilitychange", onVis);
  const io = typeof IntersectionObserver === "function" ? new IntersectionObserver((es) => {
    onScreen = es[0].isIntersecting;
    if (!onScreen) stopLoop(); else if (effective() === "moving" && !st.paused && !document.hidden) startLoop();
  }) : null;
  io?.observe(staticFig);
  const onRM = () => render();
  sysRM.addEventListener?.("change", onRM);
  const mo = new MutationObserver(() => render());
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });

  function cleanup() {
    if (disposed) return;
    disposed = true;
    stopLoop();
    io?.disconnect();
    mo.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    sysRM.removeEventListener?.("change", onRM);
    if (!inModule()) ekgMotionLeaveModule();
  }

  render();
  // kontrola w testach: czy pętla animacji działa
  controls._loopRunning = loopRunning;
  return { controls, notes: [rmNote, live], cleanup, loopRunning };
}

/** Nagłówek karty: pełny tytuł (do 2 wierszy), chip działu pod tytułem. */
export function arrangeEkgHeader(screen) {
  const bar = screen.querySelector(".topbar");
  const h1 = bar?.querySelector("h1");
  const badge = bar?.querySelector(".obj-cat-badge");
  if (!bar || !h1 || !badge) return;
  const group = h("div", { class: "ekg-title-group" });
  h1.replaceWith(group);
  group.append(h1, badge);
  screen.classList.add("ekg-header-v11");
}

