/**
 * Widoki kroków interaktywnych (karta 09+): assessment, auscultation, oxygenTherapy, drugSelection, checklist, handover.
 * Każdy renderer zwraca { el, refresh(snap) }; stan i ocena są w silniku (js/engine.js, js/interactive.js).
 * Zasady: nie zdradzamy w trakcie gry, co jest wymagane/poprawne; cele dotyku ≥ 48 px; nazwy leków tylko z pola label.
 */
import { h, icon } from "../ui.js";
import { anatomySvg, stethoMark, stethoCursor } from "./anatomy-svg.js";
import { drawingBox, zoneOf } from "../anatomy.js";
import { flowValues, findingOf, needsDose } from "../interactive.js";

const sec = (ms) => Math.max(0, Math.ceil(ms / 1000));
const unitOf = (node) => node.flowSelection?.unit || "l/min";

function finishBtn(label, onclick, testid = "finish-step") {
  return h("button", { class: "btn btn-filled btn-big btn-block", "data-testid": testid, onclick }, label);
}
function questionBlock(node) {
  // W karcie 09 description = sytuacja + pytanie + dopisek. Bez powtórzeń: sytuacja, pytanie, reszta opisu.
  const sit = node.situation || "";
  const q = node.question || node.description || "";
  let rest = node.description && node.question ? node.description : "";
  if (rest && sit && rest.includes(sit)) rest = rest.replace(sit, "");
  if (rest && node.question && rest.includes(node.question)) rest = rest.replace(node.question, "");
  rest = rest.trim();
  return [
    sit && sit !== q ? h("p", { class: "small ix-situation" }, sit) : null,
    h("p", { class: "question", id: "q", tabindex: "-1" }, q),
    rest && rest !== sit ? h("p", { class: "small muted" }, rest) : null,
  ];
}

/* ---------------- monitor z ukrytymi parametrami ---------------- */
/**
 * Zwarty monitor przyklejony u góry ekranu kroku (position: sticky) — nie znika przy przewijaniu.
 * Parametry monitora (`paramSchema`) w siatce 3×2; wyniki oceny spoza monitora (`assessmentSchema`, np. AVPU) osobnym wierszem.
 * Zawiera region aria-live, który ogłasza nowe pomiary.
 */
export function monitorView(sc) {
  const tiles = new Map();
  const live = h("div", { class: "sr-only", "aria-live": "polite", "data-testid": "monitor-live" });
  const grid = h("div", { class: "mgrid mgrid-all" }, sc.paramSchema.map((p) => {
    const v = h("span", { class: "mv" }), u = h("span", { class: "mu" }), tr = h("span", { class: "trend" });
    const tile = h("div", { class: "mp", "data-testid": `mon-${p.id}` }, h("div", { class: "ml" }, p.label.replace(/\s*\(.*\)/, "")), h("div", { class: "mrow" }, v, u, tr));
    tiles.set(p.id, { tile, v, u, tr, p, measured: null, value: null });
    return tile;
  }));
  const assess = new Map();
  const assessRow = (sc.assessmentSchema || []).length
    ? h("div", { class: "ix-assess", "data-testid": "assess-results" }, (sc.assessmentSchema || []).map((a) => {
      const val = h("b", { "data-testid": `assess-${a.id}` });
      assess.set(a.id, { a, val, measured: null, value: null });
      return h("span", { class: "ix-assess-item" }, `${a.label}: `, val);
    }))
    : null;
  const delay = h("p", { class: "ix-delay", "data-testid": "monitor-delay", hidden: true });
  const monitor = h("section", { class: "monitor monitor-compact", "aria-label": "Monitor" }, grid, delay, live);
  const el = h("div", { class: "ix-sticky" }, monitor, assessRow);
  let first = true;
  function refresh(params, snap = null) {
    const said = [];
    for (const [id, t] of tiles) {
      const x = params[id] || { value: "—", trend: "none", measured: true };
      const measured = x.measured !== false;
      if (t.value !== x.value || t.measured !== measured || t.stale !== Boolean(x.stale) || t.trend !== x.trend) {
        t.v.textContent = measured ? x.value : "nie zmierzono";
        t.tile.dataset.measured = measured ? "1" : "0";
        t.tile.dataset.stale = x.stale ? "1" : "0";
        t.u.textContent = measured ? (x.stale ? " (poprz.)" : ` ${t.p.unit || ""}`) : "";
        t.tr.textContent = measured && !x.stale && x.trend !== "none" ? (x.trend === "up" ? "↑ wzrost" : "↓ spadek") : "";
        if (!first && measured && !x.stale && (t.measured === false || t.stale)) said.push(`${t.p.label}: ${x.value}${t.p.unit ? ` ${t.p.unit}` : ""}`);
        t.value = x.value; t.measured = measured; t.stale = Boolean(x.stale); t.trend = x.trend;
      }
    }
    for (const [id, t] of assess) {
      const x = params[id] || { value: "—", measured: false };
      const measured = x.measured !== false;
      if (t.value !== x.value || t.measured !== measured || t.stale !== Boolean(x.stale)) {
        t.val.textContent = measured ? `${x.value}${x.stale ? " (poprzednia ocena)" : ""}` : "nie oceniono";
        if (!first && measured && !x.stale && (t.measured === false || t.stale)) said.push(`${t.a.label}: ${x.value}`);
        t.value = x.value; t.measured = measured; t.stale = Boolean(x.stale);
      }
    }
    const d = snap?.monitorDelay;
    delay.hidden = !d;
    if (d) delay.textContent = `Monitor jeszcze reaguje na zmianę tlenu (ok. ${Math.ceil(d.remainingMs / 1000)} s).`;
    if (said.length) live.textContent = `Zmierzono. ${said.join(", ")}.`;
    first = false;
  }
  return { el, refresh };
}

/* ---------------- assessment ---------------- */
function renderAssessment(node, snap, api) {
  const rows = (node.actions || []).map((a) => {
    const status = h("span", { class: "xs ix-status", "data-testid": `act-status-${a.id}` });
    const fill = h("i", {});
    const bar = h("div", { class: "ix-prog", role: "progressbar", "aria-label": `Postęp: ${a.label}`, "aria-valuemin": "0", "aria-valuemax": "100", hidden: true }, fill);
    const btn = h("button", { class: "ix-btn", "data-testid": `act-${a.id}`, "aria-pressed": "false", onclick: () => api.act((e) => e.startAction(a.id)) },
      h("span", { class: "ix-main" }, h("span", {}, a.label), status), bar);
    return { a, btn, status, bar, fill };
  });
  const warn = h("p", { class: "small warn-inline", "data-testid": "inprogress-warn", hidden: true }, icon("warn"), "Pomiar w toku: zakończenie kroku teraz przerwie go, a jego wynik przepadnie.");
  const el = h("div", { class: "ix", "data-ix": "assessment" },
    questionBlock(node),
    h("p", { class: "xs muted" }, "Pomiary biegną równolegle. Zegar kroku biegnie dalej podczas pomiaru."),
    h("div", { class: "ix-list", role: "group", "aria-labelledby": "q" }, rows.map((r) => r.btn)),
    warn,
    finishBtn(node.finish?.label || "Zakończ badanie", () => api.finish()));
  function refresh(s) {
    const st = new Map((s.interactive?.actions || []).map((x) => [x.id, x]));
    for (const r of rows) {
      const x = st.get(r.a.id) || {};
      r.btn.setAttribute("aria-pressed", x.started ? "true" : "false");
      r.btn.dataset.state = x.done ? "done" : x.started ? "running" : "idle";
      r.bar.hidden = !x.started || x.done;
      const pct = Math.round((x.progress || 0) * 100);
      r.fill.style.transform = `scaleX(${x.progress || 0})`;
      r.bar.setAttribute("aria-valuenow", String(pct));
      r.status.textContent = x.done ? `Zmierzono${r.a.result ? ` · ${r.a.result}` : ""}` : x.started ? `Pomiar… ${sec(x.remainingMs)} s` : "";
    }
    warn.hidden = !(s.interactive?.inProgress > 0);
  }
  refresh(snap);
  return { el, refresh };
}

/* ---------------- auscultation ---------------- */
const VIEW_LABEL = { front: "Przód", back: "Tył" };
const VIEW_ARIA = { front: "z przodu", back: "z tyłu" };
const SVG_NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}, parent = null) => { const e = document.createElementNS(SVG_NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); parent?.append(e); return e; };

/** Dotknięcie → współrzędne rysunku (viewBox VIEW_W×VIEW_H); rysunek skaluje się proporcjonalnie, więc wystarcza proste przeliczenie. */
function toDrawing(svg, clientX, clientY) {
  const r = svg.getBoundingClientRect(); const [bx, by, bw, bh] = drawingBox();
  return { x: bx + ((clientX - r.left) / r.width) * bw, y: by + ((clientY - r.top) / r.height) * bh };
}

/**
 * Osłuchiwanie: sam rysunek anatomii, bez żadnych podpowiedzi. Strefy punktów są niewidoczne i nigdzie nie wymienione.
 * Dotyk (albo Enter, gdy kursor przesuwany strzałkami) stawia znacznik stetoskopu dokładnie w tym miejscu;
 * po trafieniu w strefę pokazujemy opis punktu i oznaczamy go jako osłuchany.
 */
function renderAuscultation(node, snap, api) {
  const views = node.views || ["front", "back"];
  const points = node.points || [];
  const tap = (view, x, y) => api.act((e) => e.tapAt(view, x, y));
  const figs = new Map();
  const log = h("p", { class: "small ix-finding", "aria-live": "polite", "data-testid": "ausk-finding" });
  let current = views[0];
  const tabs = new Map();
  const select = (v) => {
    current = v;
    for (const [id, f] of figs) f.fig.hidden = id !== v;
    for (const [id, b] of tabs) { b.setAttribute("aria-selected", id === v ? "true" : "false"); b.tabIndex = id === v ? 0 : -1; }
  };
  for (const v of views) {
    const svg = anatomySvg(v);
    svg.setAttribute("data-testid", `ausk-svg-${v}`);
    svg.setAttribute("tabindex", "0");
    svg.setAttribute("role", "application");
    svg.setAttribute("aria-label", `Rysunek poglądowy klatki piersiowej, widok ${VIEW_ARIA[v] || v}. Strzałkami przesuwasz stetoskop (Shift: większy krok), Enter przykłada go w tym miejscu.`);
    const marks = svgEl("g", { class: "ausk-marks" }, svg);
    const [bx, by, bw, bh] = drawingBox(); const k = bw / 360; // 1 dp = bw/360 jednostek rysunku (kadr 360 dp szerokości)
    const { g: cursor, inner: cursorInner } = stethoCursor(k);
    svg.append(cursor);
    const pos = { x: bx + bw / 2, y: by + bh / 2 };
    const place = () => cursor.setAttribute("transform", `translate(${pos.x} ${pos.y})`);
    place();
    svg.addEventListener("pointerdown", () => { svg.dataset.pointer = "1"; }); // pierścień fokusu tylko dla klawiatury (kursor), nie wokół całego rysunku po dotyku
    svg.addEventListener("click", (ev) => { const q = toDrawing(svg, ev.clientX, ev.clientY); pos.x = q.x; pos.y = q.y; place(); tap(v, q.x, q.y); });
    svg.addEventListener("keydown", (ev) => {
      delete svg.dataset.pointer;
      const step = (ev.shiftKey ? 30 : 10) * (bw / 400); // krok 10 jednostek viewBox 400 (≈ 9 dp); Shift = potrójny
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key];
      if (d) { ev.preventDefault(); pos.x = Math.min(bx + bw, Math.max(bx, pos.x + d[0])); pos.y = Math.min(by + bh, Math.max(by, pos.y + d[1])); place(); return; }
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); tap(v, pos.x, pos.y); }
    });
    const fig = h("figure", { class: "ausk-fig", "data-view": v, id: `ausk-panel-${v}`, role: "tabpanel", "aria-label": VIEW_LABEL[v] || v }, svg);
    figs.set(v, { fig, svg, marks });
  }
  const tabBar = h("div", { class: "ausk-tabs", role: "tablist", "aria-label": "Widok rysunku" }, views.map((v) => {
    const b = h("button", { class: "ix-seg", role: "tab", "data-testid": `ausk-tab-${v}`, "aria-controls": `ausk-panel-${v}`, "aria-selected": "false", onclick: () => select(v) }, VIEW_LABEL[v] || v);
    tabs.set(v, b);
    return b;
  }));
  tabBar.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = (views.indexOf(current) + (e.key === "ArrowRight" ? 1 : -1) + views.length) % views.length;
    select(views[i]); tabs.get(views[i]).focus();
  });
  const heard = h("div", { class: "ausk-heard", "data-testid": "ausk-heard", hidden: true });
  const el = h("div", { class: "ix", "data-ix": "auscultation" },
    questionBlock(node),
    h("p", { class: "small" }, "Dotknij rysunku w miejscu, w którym przykładasz stetoskop."),
    tabBar,
    h("div", { class: "ausk-figs" }, [...figs.values()].map((f) => f.fig)),
    h("p", { class: "xs muted", "data-testid": "ausk-placeholder" }, "Rysunek poglądowy · wersja robocza"),
    log, heard,
    finishBtn(node.finish?.label || "Zakończ osłuchiwanie", () => api.finish()));
  select(current);
  let lastTaps = -1;
  function refresh(s) {
    const work = s.interactive?.work || {};
    const taps = work.taps || [];
    if (taps.length !== lastTaps) {
      for (const [v, f] of figs) f.marks.replaceChildren(...taps.filter((t) => t.view === v).map((t) => stethoMark(t.x, t.y, Boolean(t.id), drawingBox()[2] / 360, t !== taps[taps.length - 1])));
      const last = taps[taps.length - 1];
      if (last && taps.length > lastTaps && lastTaps >= 0) {
        const p = last.id ? points.find((q) => q.id === last.id) : null;
        log.textContent = p ? `${p.label}: ${findingOf(p, s.variant)}` : (node.ui?.missOutsidePoint || "To nie jest typowe miejsce osłuchiwania płuc.");
      }
      lastTaps = taps.length;
    }
    const ids = work.clicked || [];
    heard.hidden = ids.length === 0;
    heard.replaceChildren(...(ids.length ? [h("p", { class: "overline" }, "Osłuchane:"),
      h("ul", { class: "small ix-heard-list" }, ids.map((id) => points.find((q) => q.id === id)).filter(Boolean).map((p) =>
        h("li", { "data-testid": `heard-${p.id}` }, h("b", {}, `${p.label}: `), findingOf(p, s.variant))))] : []));
  }
  refresh(snap);
  return { el, refresh };
}

/** Znak kategorii mapy: kształt + ikona + kolor (WCAG 1.4.1). Rysowany w dp (r ≈ 12), skalowany do rysunku. */
function mapGlyph(parent, state, x, y, k, withTitle = null) {
  const g = svgEl("g", { class: `ausk-map-pt ${state}`, transform: `translate(${x} ${y}) scale(${k})` }, parent);
  if (withTitle) { const t = svgEl("title", {}, g); t.textContent = withTitle; }
  if (state === "heard") { svgEl("circle", { r: 13 }, g); svgEl("path", { d: "M-6 1 L-2 5.5 L6.5 -5", class: "ic" }, g); }
  else if (state === "missed") { svgEl("rect", { x: -12, y: -12, width: 24, height: 24, rx: 3 }, g); svgEl("path", { d: "M0 -6 V2 M0 6.2 V6.3", class: "ic" }, g); }
  else svgEl("circle", { r: 12 }, g);
  return g;
}
const STATE_TXT = { heard: "osłuchane", missed: "pominięte (wymagane)", optional: "pominięte (nieobowiązkowe)" };
/** Mapa punktów w omówieniu (dopiero po zakończeniu kroku): osłuchane, pominięte wymagane, pominięte nieobowiązkowe, przyłożenia poza strefami. */
function auscultationMap(node, d) {
  const heardIds = new Set(d.heardIds || []);
  const taps = d.taps || [];
  const views = node.views || ["front", "back"];
  const k = drawingBox()[2] / 360;
  const figs = views.map((v) => {
    const svg = anatomySvg(v);
    svg.setAttribute("data-testid", `ausk-map-${v}`);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Mapa punktów osłuchiwania, widok ${VIEW_ARIA[v] || v}`);
    for (const p of (node.points || []).filter((q) => q.view === v)) {
      const z = zoneOf(p);
      if (!z) continue;
      const state = heardIds.has(p.id) ? "heard" : p.required ? "missed" : "optional";
      const g = mapGlyph(svg, state, z.cx, z.cy, k, `${p.label} — ${STATE_TXT[state]}`);
      g.setAttribute("data-testid", `map-${p.id}`); g.setAttribute("data-state", state);
    }
    for (const t of taps.filter((q) => q.view === v && !q.id)) {
      const x = svgEl("g", { class: "ausk-map-extra", "data-testid": "map-extra", transform: `translate(${t.x} ${t.y}) scale(${k})` }, svg);
      svgEl("path", { d: "M-6 -6 L6 6 M6 -6 L-6 6" }, x);
    }
    return h("figure", { class: "ausk-map-fig" }, h("figcaption", { class: "xs" }, VIEW_LABEL[v] || v), svg);
  });
  const extra = taps.filter((t) => !t.id).length;
  const sw = (state) => { const s = svgEl("svg", { viewBox: "-16 -16 32 32", class: "ausk-legend-ic", "aria-hidden": "true", focusable: "false" }); if (state === "extra") svgEl("path", { d: "M-6 -6 L6 6 M6 -6 L-6 6", class: "ausk-map-extra-ic" }, s); else mapGlyph(s, state, 0, 0, 1); return s; };
  const li = (state, txt) => h("li", { "data-legend": state }, sw(state), h("span", {}, txt));
  return h("div", { class: "ausk-map", "data-testid": "ausk-map" },
    h("p", { class: "small" }, h("b", {}, "Mapa punktów osłuchiwania")),
    h("div", { class: "ausk-map-figs" }, figs),
    h("ul", { class: "ausk-legend xs", "data-testid": "ausk-map-legend" },
      li("heard", "osłuchane (✓)"), li("missed", "pominięte wymagane (!)"), li("optional", "pominięte nieobowiązkowe"),
      li("extra", `dodatkowe przyłożenia poza punktami (${extra}) — bez konsekwencji punktowych`)));
}

/* ---------------- oxygenTherapy ---------------- */
function radioGroup({ label, items, testid, onPick, cols = 1 }) {
  const btns = items.map((it, i) => h("button", { class: cols > 1 ? "ix-seg" : "ix-btn", role: "radio", "aria-checked": "false", tabindex: i === 0 ? "0" : "-1", "data-testid": `${testid}-${it.id}`, "data-value": String(it.id), onclick: () => onPick(it.id) }, it.label));
  const g = h("div", { class: cols > 1 ? "ix-segs" : "ix-list", role: "radiogroup", "aria-label": label, style: cols > 1 ? { "--cols": String(cols) } : null }, btns);
  g.addEventListener("keydown", (e) => {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const cur = btns.findIndex((b) => b === document.activeElement);
    const nx = btns[(Math.max(0, cur) + keys[e.key] + btns.length) % btns.length];
    nx.focus(); nx.click();
  });
  const set = (id) => btns.forEach((b, i) => { const on = b.dataset.value === String(id); b.setAttribute("aria-checked", on ? "true" : "false"); b.tabIndex = on || (id == null && i === 0) ? 0 : -1; });
  return { el: g, set };
}
/** Polska odmiana „litr/litry/litrów na minutę” do aria-valuetext pokrętła (bez żadnych pasm ani ocen). */
function litersText(v) {
  const n = Number(v);
  const w = n === 1 ? "litr" : Number.isInteger(n) && n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? "litry" : "litrów";
  return `${String(n).replace(".", ",")} ${w} na minutę`;
}
/**
 * Pokrętło przepływu (spec. Projektanta v2): tarcza o N równych pozycjach (0 u góry, zgodnie z ruchem wskazówek),
 * odstęp co INDEKS (360°/N), nie co wartość; przyciski − (po lewej) i + (po prawej) 48 dp; role="slider" (aria-valuenow = indeks).
 * Wartości wyłącznie z karty. Bez stref kolorystycznych i oznaczeń zakresów. Segment tarczy jest dodatkowym celem dotyku.
 */
function flowDial({ vals, unit, onPick }) {
  const N = vals.length, step = 360 / N;
  const pol = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; };
  const svg = svgEl("svg", { viewBox: "0 0 200 200", class: "ix-dial-svg", focusable: "false", "aria-hidden": "true" });
  svgEl("circle", { cx: 100, cy: 100, r: 96, class: "ix-dial-disc" }, svg);
  const wedges = [];
  vals.forEach((v, i) => {
    const a0 = i * step - step / 2, a1 = i * step + step / 2;
    const [x0, y0] = pol(a0, 96), [x1, y1] = pol(a1, 96), [x2, y2] = pol(a1, 52), [x3, y3] = pol(a0, 52);
    const w = svgEl("path", { d: `M${x0} ${y0} A96 96 0 0 1 ${x1} ${y1} L${x2} ${y2} A52 52 0 0 0 ${x3} ${y3} Z`, class: `ix-dial-seg${i === 0 ? " zero" : ""}`, "data-testid": `flow-${v}`, "data-value": String(v) }, svg);
    w.addEventListener("click", () => onPick(v));
    wedges.push(w);
    const [tx, ty] = pol(i * step, 74);
    const t = svgEl("text", { x: tx, y: ty + 5, "text-anchor": "middle", class: "ix-dial-num" }, svg); t.textContent = String(v);
  });
  for (let i = 0; i < N; i++) { const a = i * step - step / 2; const [x0, y0] = pol(a, 96), [x1, y1] = pol(a, 52); svgEl("path", { d: `M${x0} ${y0} L${x1} ${y1}`, class: "ix-dial-tick" }, svg); }
  const knob = svgEl("g", { class: "ix-dial-knob" }, svg);
  svgEl("circle", { cx: 100, cy: 100, r: 44, class: "ix-dial-knob-body" }, knob);
  svgEl("circle", { cx: 100, cy: 66, r: 5.5, class: "ix-dial-dot" }, knob);
  const u = svgEl("text", { x: 100, y: 105, "text-anchor": "middle", class: "ix-dial-unit", transform: "rotate(0)" }, svg); u.textContent = "O₂";
  const knobBase = { cls: knob };
  const value = h("p", { class: "ix-flow-val", "aria-live": "polite", "data-testid": "flow-value" });
  const bar = (sign, label, testid, dir) => h("button", { class: "ix-dial-btn", type: "button", "aria-label": label, "data-testid": testid, onclick: () => cur != null && vals[cur + dir] != null && onPick(vals[cur + dir]) }, sign);
  let cur = null;
  const minus = bar("−", "Zmniejsz przepływ", "flow-minus", -1), plus = bar("+", "Zwiększ przepływ", "flow-plus", 1);
  const dial = h("div", { class: "ix-dial-wrap", role: "slider", tabindex: "0", "data-testid": "flow-dial", "aria-label": `Przepływ tlenu, ${unit}`, "aria-valuemin": "0", "aria-valuemax": String(N - 1), "aria-valuenow": "0", "aria-valuetext": "nie ustawiono", "aria-disabled": "true" }, svg);
  dial.addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    const jump = e.key === "Home" ? 0 : e.key === "End" ? N - 1 : null;
    if (cur == null || (d == null && jump == null)) return;
    e.preventDefault();
    const nx = jump != null ? jump : cur + d;
    if (vals[nx] != null) onPick(vals[nx]);
  });
  const el = h("div", { class: "ix-dial", "data-testid": "flow-control" }, value, h("div", { class: "ix-dial-row" }, minus, dial, plus));
  function set(flow, enabled) {
    cur = flow == null ? null : vals.indexOf(Number(flow));
    if (cur < 0) cur = null;
    const on = enabled && cur != null;
    dial.setAttribute("aria-disabled", enabled ? "false" : "true");
    dial.tabIndex = enabled ? 0 : -1;
    dial.dataset.disabled = enabled ? "0" : "1";
    knobBase.cls.style.transform = `rotate(${(cur ?? 0) * step}deg)`;
    dial.setAttribute("aria-valuenow", String(cur ?? 0));
    dial.setAttribute("aria-valuetext", cur == null ? "nie ustawiono" : litersText(vals[cur]));
    wedges.forEach((w, i) => w.setAttribute("aria-hidden", "true"));
    minus.disabled = !on || cur <= 0; plus.disabled = !on || cur >= N - 1;
    value.textContent = cur == null ? (enabled ? "—" : "Najpierw wybierz sposób podania") : `${String(vals[cur]).replace(".", ",")} ${unit}`;
    value.dataset.flow = cur == null ? "" : String(vals[cur]);
  }
  return { el, set };
}
function renderOxygen(node, snap, api) {
  const unit = unitOf(node);
  const devList = node.devices.map((d) => ({ id: d.id, label: d.label }));
  const ordered = node.deviceOrder?.mode === "randomPerAttempt" ? seededOrder(devList, `dev:${snap.startedAt ?? ""}`) : devList; // losowana raz na podejście (stała w jego trakcie)
  // Wybór sposobu podania ustawia pokrętło na pozycji startowej (0, a gdyby karta jej nie miała — pierwsza wartość).
  const startOf = (dev) => { const v = flowValues(node, dev); return v.includes(0) ? 0 : v[0]; };
  const devices = radioGroup({ label: "Sposób podania tlenu", testid: "dev", items: ordered, onPick: (id) => api.act((e) => { e.setDevice(id); const w = e.getSnapshot().interactive?.work; if (w?.flow == null) e.setFlow(startOf(node.devices.find((d) => d.id === id))); }) });
  const flowBox = h("div", {});
  const neb = h("p", { class: "xs muted", hidden: true, "data-testid": "neb-note" }, "Lek wybierzesz w kroku 3.");
  const confirm = finishBtn(node.confirm?.label || "Zatwierdź ustawienie", () => api.finish(), "confirm-oxygen");
  let dial = null, flowFor = undefined;
  const el = h("div", { class: "ix", "data-ix": "oxygenTherapy" },
    questionBlock(node),
    h("p", { class: "overline" }, "Sposób podania"), devices.el,
    h("p", { class: "overline", id: "flow-label" }, `Przepływ na reduktorze (${unit})`), flowBox, neb,
    h("p", { class: "xs muted" }, node.confirm?.readjust ? "Ustawienie możesz zmieniać do zatwierdzenia." : ""),
    confirm);
  function refresh(s) {
    const w = s.interactive?.work || {};
    devices.set(w.device);
    const dev = node.devices.find((d) => d.id === w.device) || null;
    if (flowFor !== (dev?.id ?? null) || !dial) {
      flowFor = dev?.id ?? null;
      const vals = flowValues(node, dev); // wartości pokrętła — wyłącznie z pliku scenariusza
      dial = flowDial({ vals, unit, onPick: (v) => api.act((e) => e.setFlow(v)) });
      flowBox.replaceChildren(dial.el);
    }
    dial.set(w.flow, Boolean(w.device));
    neb.hidden = !(dev && /nebuliz/i.test(`${dev.id} ${dev.label}`));
    confirm.disabled = !w.device || w.flow == null;
  }
  refresh(snap);
  return { el, refresh };
}

/* ---------------- drugSelection ---------------- */
/** Stała, powtarzalna „losowa” kolejność opcji dawki (spec. karty: kolejność losowa). */
function seededOrder(list, seed) {
  let x = 0; for (const ch of seed) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return list.map((o, i) => ({ o, k: ((x ^ (i + 1) * 2654435761) >>> 0) % 1000003 })).sort((a, b) => a.k - b.k).map((z) => z.o);
}
function renderDrugs(node, snap, api) {
  const max = node.selection?.enforceOnScreen === false ? null : (node.selection?.maxItems || null);
  const counter = h("p", { class: "small", "data-testid": "drug-counter", "aria-live": "polite" });
  const filter = h("input", { class: "ix-filter", type: "search", placeholder: "Szukaj leku w torbie…", "aria-label": "Szukaj leku w torbie", "data-testid": "drug-filter" });
  // Etykieta = tylko substancja i postać (pole label z JSON). Stężenie pokazujemy WYŁĄCZNIE gdy concentrationConfirmed: true;
  // niepotwierdzone stężenie jest ukryte na liście, a w panelu wybranego leku — neutralne „stężenie do potwierdzenia”.
  const concText = (it) => (it.concentrationConfirmed === true && it.concentration ? `Stężenie: ${it.concentration}` : null);
  const btns = (node.items || []).map((it) => ({ it, b: h("button", { class: "ix-btn", "data-testid": `drug-${it.id}`, "aria-pressed": "false", onclick: () => api.act((e) => e.pickDrug(it.id)) }, h("span", {}, it.label), concText(it) ? h("span", { class: "xs ix-conc", "data-testid": `conc-${it.id}` }, concText(it)) : null) }));
  filter.addEventListener("input", () => { const q = filter.value.trim().toLowerCase(); btns.forEach(({ it, b }) => { b.hidden = q && !it.label.toLowerCase().includes(q); }); });
  const given = h("div", { class: "stack", "data-testid": "drug-given" });
  const finish = finishBtn(node.finish?.label || "Zakończ podawanie leków", () => api.finish());
  const pendingNote = h("p", { class: "xs muted", hidden: true, "data-testid": "dose-pending" }, "Wybierz dawkę dla każdego wybranego leku albo zakończ — lek bez wybranej dawki nie zostanie podany.");
  const el = h("div", { class: "ix", "data-ix": "drugSelection" },
    questionBlock(node),
    h("section", { class: "card ix-given" }, h("p", { class: "overline" }, "Wybrane leki"), counter, given, pendingNote),
    filter,
    h("div", { class: "ix-list", role: "group", "aria-label": "Torba z lekami" }, btns.map((x) => x.b)),
    finish);
  let sig = "";
  function refresh(s) {
    const drugs = s.interactive?.work?.drugs || [];
    const counted = drugs.filter((d) => !node.items.find((i) => i.id === d.itemId)?.neutral).length;
    counter.textContent = max ? `Wybrane ampułki: ${counted} z ${max}` : `Wybrane ampułki: ${counted}`;
    for (const { it, b } of btns) {
      const on = drugs.some((d) => d.itemId === it.id);
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.disabled = on || (!it.neutral && max != null && counted >= max);
    }
    const nsig = JSON.stringify(drugs);
    if (nsig !== sig) {
      sig = nsig;
      given.replaceChildren(...(drugs.length ? drugs.map((d) => {
        const it = node.items.find((i) => i.id === d.itemId);
        const conc = concText(it) || (it.neutral ? null : "Stężenie: do potwierdzenia");
        if (!needsDose(it)) return h("div", { class: "ix-dose", "data-testid": `given-${it.id}` }, h("p", { class: "small" }, icon("check"), ` ${it.label}`), conc ? h("p", { class: "xs muted", "data-testid": `given-conc-${it.id}` }, conc) : null,
          it.doseStepPending ? h("p", { class: "xs muted", "data-testid": `dose-pending-${it.id}` }, "Dawka i schemat tego leku nie są jeszcze ustalone — bez podkroku dawki.") : null);
        const chosen = it.doseStep.options.find((o) => o.id === d.doseId);
        return h("div", { class: "ix-dose", "data-testid": `dose-${it.id}` },
          h("p", { class: "small" }, h("b", {}, it.label)),
          conc ? h("p", { class: "xs muted", "data-testid": `given-conc-${it.id}` }, conc) : null,
          chosen ? h("p", { class: "small" }, icon("check"), ` ${chosen.label}`)
            : [h("p", { class: "small", id: `dq-${it.id}` }, it.doseStep.question || "Dawka i droga podania"),
              h("div", { class: "ix-list", role: "group", "aria-labelledby": `dq-${it.id}` },
                seededOrder(it.doseStep.options, `${it.id}:${s.startedAt ?? ""}`).map((o) => h("button", { class: "ix-btn", "data-testid": `dose-${it.id}-${o.id}`, onclick: () => api.act((e) => e.pickDose(it.id, o.id)) }, o.label)))]);
      }) : [h("p", { class: "xs muted" }, "Nie wybrano jeszcze żadnego leku.")]));
    }
    const pending = drugs.some((d) => needsDose(node.items.find((i) => i.id === d.itemId)) && !d.doseId);
    pendingNote.hidden = !pending;
  }
  refresh(snap);
  return { el, refresh };
}

/* ---------------- checklist ---------------- */
function renderChecklist(node, snap, api) {
  const showAnswers = node.subtype === "history";
  const rows = (node.items || []).map((it) => {
    const ans = h("span", { class: "xs ix-status" });
    const b = h("button", { class: "ix-btn", role: "checkbox", "aria-checked": "false", "data-testid": `item-${it.id}`, onclick: () => api.act((e) => e.toggleItem(it.id)) }, h("span", { class: "ix-main" }, h("span", {}, it.label), ans));
    return { it, b, ans };
  });
  const el = h("div", { class: "ix", "data-ix": "checklist" },
    questionBlock(node),
    h("div", { class: "ix-list", role: "group", "aria-labelledby": "q" }, rows.map((r) => r.b)),
    finishBtn(node.finish?.label || "Zakończ", () => api.finish()));
  function refresh(s) {
    const on = new Set(s.interactive?.work?.checked || []);
    for (const r of rows) {
      r.b.setAttribute("aria-checked", on.has(r.it.id) ? "true" : "false");
      r.ans.textContent = showAnswers && on.has(r.it.id) && r.it.answer ? r.it.answer : "";
    }
  }
  refresh(snap);
  return { el, refresh };
}

/* ---------------- handover ---------------- */
function renderHandover(node, snap, api) {
  const schema = radioGroup({ label: "Schemat raportu", testid: "schema", items: node.schemaOptions.map((s) => ({ id: s.id, label: s.label })), onPick: (id) => api.act((e) => e.setSchema(id)) });
  const rows = (node.elements || []).map((it) => ({ it, b: h("button", { class: "ix-btn", role: "checkbox", "aria-checked": "false", "data-testid": `el-${it.id}`, onclick: () => api.act((e) => e.toggleItem(it.id)) }, it.label) }));
  const el = h("div", { class: "ix", "data-ix": "handover" },
    questionBlock(node),
    h("p", { class: "overline" }, "Schemat"), schema.el,
    h("p", { class: "overline", id: "ho-el" }, "Elementy raportu"),
    h("div", { class: "ix-list", role: "group", "aria-labelledby": "ho-el" }, rows.map((r) => r.b)),
    finishBtn(node.finish?.label || "Przekaż raport", () => api.finish()));
  function refresh(s) {
    const w = s.interactive?.work || {};
    schema.set(w.schema);
    const on = new Set(w.checked || []);
    rows.forEach((r) => r.b.setAttribute("aria-checked", on.has(r.it.id) ? "true" : "false"));
  }
  refresh(snap);
  return { el, refresh };
}

const RENDER = { assessment: renderAssessment, auscultation: renderAuscultation, oxygenTherapy: renderOxygen, drugSelection: renderDrugs, checklist: renderChecklist, handover: renderHandover };
export const renderStep = (node, snap, api) => RENDER[node.type](node, snap, api);

/* ---------------- omówienie kroku interaktywnego ---------------- */
export function interactiveDebrief(s, node, sc) {
  const gr = s.groups || [];
  const errs = s.errors || [];
  const d = s.details || {};
  return [
    gr.length ? h("div", { class: "ix-groups", "data-testid": "groups-report" },
      h("p", { class: "small" }, h("b", {}, node?.type === "checklist" || node?.type === "handover" ? "Pozycje wymagane" : "Grupy czynności")),
      h("ul", { class: "small" }, gr.map((g) => h("li", { "data-done": g.done ? "1" : "0" },
        g.done ? "✓ zrobione: " : g.required ? "✗ pominięte: " : "– nieobowiązkowe, pominięte: ", g.label,
        g.required && !g.done && g.missingCritical ? " (błąd krytyczny)" : "")))) : null,
    errs.length ? h("div", { class: "bad-box", "data-testid": "errors-list" },
      h("p", { class: "small box-title" }, `Błędy w kroku (${errs.length})`),
      h("ul", { class: "small" }, errs.map((e) => h("li", {}, h("b", {}, e.severity === "krytyczny" ? "Błąd krytyczny: " : "Błąd niekrytyczny: "), e.label, e.explanation ? ` — ${e.explanation}` : "")))) : null,
    d.given?.length ? h("p", { class: "small", "data-testid": "given-report" }, h("b", {}, "Podane leki: "), d.given.map((g) => `${g.label}${g.dose ? ` — ${g.dose}` : ""}${g.doseNote ? ` (${g.doseNote})` : ""}`).join("; ")) : null,
    d.lost?.length ? h("p", { class: "small", "data-testid": "lost-measurements" }, h("b", {}, "Pomiary przerwane (bez wyniku): "), d.lost.join("; ")) : null,
    d.results?.length ? h("ul", { class: "small" }, d.results.map((r) => h("li", {}, h("b", {}, `${r.label}: `), r.result))) : null,
    node?.type === "auscultation" ? auscultationMap(node, d) : null,
    d.findings?.length ? h("details", { class: "rv-details" }, h("summary", {}, `Osłuchane miejsca (${d.findings.length})`), h("ul", { class: "small" }, d.findings.map((f) => h("li", {}, h("b", {}, `${f.label}: `), f.finding)))) : null,
    d.answers?.length ? h("details", { class: "rv-details" }, h("summary", {}, `Odpowiedzi (${d.answers.length})`), h("ul", { class: "small" }, d.answers.map((a) => h("li", {}, h("b", {}, `${a.label} `), a.answer)))) : null,
    d.band?.explanation ? h("p", { class: "small" }, h("b", {}, "Przepływ: "), d.band.explanation) : null,
    d.device?.explanation ? h("p", { class: "small" }, h("b", {}, "Sposób podania: "), d.device.explanation) : null,
    d.schema?.explanation ? h("p", { class: "small" }, h("b", {}, "Schemat: "), d.schema.explanation) : null,
  ];
}
