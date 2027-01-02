import { consideredExplanation } from "../drug-debrief.js";
import { dedupeExplanation } from "../sources.js";
/**
 * Widoki kroków interaktywnych (karta 09+): assessment, auscultation, oxygenTherapy, drugSelection, checklist, handover.
 * Każdy renderer zwraca { el, refresh(snap) }; stan i ocena są w silniku (js/engine.js, js/interactive.js).
 * Zasady: nie zdradzamy w trakcie gry, co jest wymagane/poprawne; cele dotyku ≥ 48 px; nazwy leków tylko z pola label.
 */
import { hintToggle } from "../wenfloniusz.js";
import { h, icon } from "../ui.js";
import { anatomySvg, stethoMark, stethoCursor, selectForNode } from "./anatomy-svg.js";
import { hitPoint } from "../anatomy.js";
import { drawingBox, zoneOf } from "../anatomy.js";
import { FIELDS, FIELD_LABEL, SIDE_LABEL, lungSideLabels, REVIEW_CONFLICT_MARK, isLungAuscultation, pointsOfField, fieldRequired, fieldResult, heardFields, fieldClipLabels, fieldGroupLabel, lungDisplayText, fieldOfPoint } from "../osluchiwanie-4-pola.js";
import { reviewModeOn } from "../core.js";
import { flowValues, findingOf, needsDose, resultOf } from "../interactive.js";
import { renderBag, deviceSvg, butlaSvg, studentDrugText, drugFinishLock, toggleDrugSelection, toggleDoseSelection, preserveDrugView } from "./ampularium.js";
import { openLayer, closeLayer } from "../backlayers.js";
import { audioFileFor, audioPlayer, stopAudio, NO_RECORDING } from "../audio.js";
import { displayOrder, orderMemo } from "../shuffle.js";

const sec = (ms) => Math.max(0, Math.ceil(ms / 1000));
const unitOf = (node) => node.flowSelection?.unit || "l/min";

/* Teksty wewnętrzne karty (znaczniki PROPOZYCJA, numery punktów otwartych) nie trafiają do widoku ucznia. */
const INTERNAL = /\s*\[[^\]]*(?:PROPOZYCJA|propozycja|P09|liczby|wynik:|przejście)[^\]]*\]/g;
export const studentText = (s) => String(s ?? "").replace(INTERNAL, "").replace(/\s{2,}/g, " ").trim();
/** Końcowy nawias w pytaniu (podpowiedź o kolejnym ekranie, „można zaznaczyć wiele”) → tekst pomocniczy pod pytaniem. */
export function splitQuestion(raw) {
  const s = studentText(raw);
  const m = s.match(/^(.*?[.?!])\s*\(([^()]+)\)\s*$/s);
  return m ? { q: m[1].trim(), hint: m[2].trim() } : { q: s, hint: "" };
}
/** Odnośnik do stałej stopki kroku (przycisk główny przyklejony u dołu, w strefie kciuka). */
const root$ = () => document.documentElement;
function stickyFoot(...children) {
  const el = h("div", { class: "ix-foot", "data-testid": "ix-foot" }, children);
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => {
    // Build 95: w torbie sa dwie stopki. Ukryta ma offsetHeight 0 i nie moze wyzerowac --foot-h.
    if (el.hidden || el.offsetHeight === 0) return;
    root$().style.setProperty("--foot-h", `${el.offsetHeight}px`);
  }).observe(el);
  return el;
}
function finishBtn(label, onclick, testid = "finish-step") {
  return h("button", { class: "btn btn-filled btn-big btn-block", "data-testid": testid, onclick }, label);
}
/**
 * Sytuacja i pytanie kroku. Gdy tekst pytania (albo opisu, jeśli karta nie ma pola „question”) zaczyna się od pełnego tekstu „situation”
 * (po przycięciu białych znaków), sytuacja pokazuje się RAZ, a pod nią zostaje tylko reszta tekstu. Gdy tekst = sytuacja, jest pokazany raz.
 */
export function situationAndQuestion(node) {
  let sit = studentText(node?.situation);
  const full = studentText(node?.question || node?.description || "");
  let text = full;
  if (sit && full === sit) sit = "";
  else if (sit && full.startsWith(sit)) text = full.slice(sit.length).replace(/^[\s\-–—:·]+/, "").trim() || full;
  const { q, hint } = splitQuestion(text);
  return { sit, q, hint };
}
/** Sytuacja, pytanie i (opcjonalnie) tekst pomocniczy. Opis węzła („description”) jest notatką dla zespołu i nie jest pokazywany uczniowi (poza zapasem, gdy brak „question”). */
function questionBlock(node) {
  let { sit, q, hint } = situationAndQuestion(node);
  if (isLungAuscultation(node)) {
    sit = lungDisplayText(sit); q = lungDisplayText(q); hint = lungDisplayText(hint);
  }
  return [
    sit ? h("p", { class: "small ix-situation" }, sit) : null,
    h("p", { class: "question", id: "q", tabindex: "-1" }, q),
    hint ? h("p", { class: "xs muted", "data-testid": "q-hint" }, hint) : null,
    hintToggle(hint || "Podpowiedź: przeczytaj uważnie pytanie i sprawdź parametry na monitorze."),
  ];
}

/* ---------------- assessment ---------------- */
/** Skrót z nawiasu etykiety: „Przytomność (AVPU)” → „AVPU”. */
const shortOf = (label) => label.match(/\(([^)]+)\)/)?.[1] || label;
function renderAssessment(node, snap, api, sc) {
  const schema = new Map((sc?.assessmentSchema || []).map((a) => [a.id, a]));
  const rows = displayOrder(node.actions, node).map((a) => { // kolejność pomiarów: losowa przy każdym wyświetleniu kroku (nie zdradza, które są wymagane)
    const status = h("span", { class: "xs ix-status", "data-testid": `act-status-${a.id}` });
    const fill = h("i", {});
    const bar = h("div", { class: "ix-prog", role: "progressbar", "aria-label": `Postęp: ${a.label}`, "aria-valuemin": "0", "aria-valuemax": "100", hidden: true }, fill);
    // Wynik oceny spoza monitora (np. AVPU) pokazujemy jako chip przy samej akcji, nie przy monitorze.
    const pid = a.notMonitorParam ? (a.reveals || []).find((id) => schema.has(id)) : null;
    const chip = pid ? h("span", { class: "ix-chip", "data-testid": `assess-${pid}`, hidden: true }) : null;
    const btn = h("button", { class: "ix-btn", "data-testid": `act-${a.id}`, "aria-pressed": "false", onclick: () => api.act((e) => e.startAction(a.id)) },
      h("span", { class: "ix-main" }, h("span", {}, a.label), status, chip), bar);
    return { a, btn, status, bar, fill, chip, pid };
  });
  const warn = h("p", { class: "small warn-inline", "data-testid": "inprogress-warn", hidden: true }, icon("warn"), "Pomiar w toku: zakończenie kroku teraz przerwie go, a jego wynik przepadnie.");
  const el = h("div", { class: "ix", "data-ix": "assessment" },
    questionBlock(node),
    h("p", { class: "xs muted" }, "Pomiary biegną równolegle, zegar kroku biegnie dalej."),
    h("div", { class: "ix-list", role: "group", "aria-labelledby": "q" }, rows.map((r) => r.btn)),
    warn,
    stickyFoot(finishBtn(node.finish?.label || "Zakończ badanie", () => api.finish())));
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
      const rv = resultOf(r.a, s.variant);
      const res = rv ? studentText(rv) : "";
      r.status.textContent = x.done ? `Zmierzono${res ? ` · ${res}` : ""}` : x.started ? `Pomiar… ${sec(x.remainingMs)} s` : "";
      if (r.chip) {
        const pv = s.params?.[r.pid];
        const show = Boolean(x.done && pv && pv.measured !== false);
        r.chip.hidden = !show;
        // Krótka forma jak w omówieniu (decyzja Pawła, pytanie 5): „NRS: 3/10”, „AVPU: A”. Inne parametry bez zmian.
        const meta = schema.get(r.pid);
        r.chip.textContent = show ? (SHORT_RESULT[r.pid] ? studentText(`${SHORT_RESULT[r.pid]}: ${pv.value}${meta.unit || ""}`) : `${shortOf(meta.label)}: ${pv.value}`) : "";
      }
    }
    warn.hidden = !(s.interactive?.inProgress > 0);
  }
  refresh(snap);
  return { el, refresh };
}


/* ---------------- osłuchiwanie płuc w 4 polach (29.12.2026, decyzja Pawła) ---------------- */
/**
 * Jeden widok klatki (przód) z 4 dużymi, rozłącznymi polami: szczyt prawy/lewy (góra), podstawa prawa/lewa (dół).
 * Prawa strona pacjenta po lewej stronie ekranu. Pola są widoczne jako obszary dotyku, ale nie zdradzają wyniku ani tego, co jest wymagane.
 * Dotknięcie pola osłuchuje wszystkie dotychczasowe punkty tego pola (silnik: tapField), więc ocena grup zostaje bez zmian.
 */
const FIELD_POS = { "szczyt-p": [0, 0], "szczyt-l": [1, 0], "podstawa-p": [0, 1], "podstawa-l": [1, 1] };
function fieldName(f) { return FIELD_LABEL[f]; }
/** Kopia rysunku dla 4 pól: bez podpisów określających widok; plik SVG pozostaje bez zmian. */
function lungSvg() {
  const svg = anatomySvg("front");
  for (const t of svg.querySelectorAll("text")) {
    if (/^(przód|tył|pacha|pachy)$/i.test(t.textContent.trim())) t.remove();
  }
  for (const el of [svg, ...svg.querySelectorAll("[aria-label]")]) {
    if (el.hasAttribute("aria-label")) el.setAttribute("aria-label", lungDisplayText(el.getAttribute("aria-label")).replace(/,?\s*widok z przodu/gi, ""));
  }
  for (const t of svg.querySelectorAll("title, desc")) {
    if (/(przód|przodu|tył|tyłu|pach)/i.test(t.textContent)) t.textContent = t.textContent.replace(", widok z przodu", "");
  }
  return svg;
}

/** Treść wyniku pola dla ucznia: jeden wynik albo (konflikt bez rozstrzygnięcia) wszystkie różne wyniki punktów źródłowych w stałej kolejności. */
function fieldResultNodes(node, field, variant, sc, { withAudio = true } = {}) {
  const r = fieldResult(node, field, variant, sc?.id ?? null);
  const out = [];
  // Zachowaj wszystkie różne wyniki medyczne oczekujące na decyzję; ten sam dźwięk odtwarzaj tylko raz.
  const norm = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
  const entries = [];
  const seenFiles = new Set();
  for (const res of r.shown) {
    const file = audioFileFor({ audio: res.audio });
    if (entries.some((x) => norm(x.res.finding) === norm(res.finding) && x.file === file)) continue;
    const hasAudio = Boolean(file && !seenFiles.has(file));
    if (file) seenFiles.add(file);
    entries.push({ res, file, hasAudio });
  }
  const labels = fieldClipLabels(field, entries);
  entries.forEach(({ res, file, hasAudio }, i) => {
    const label = labels[i];
    out.push(h("div", { class: "f4-result-item", "data-testid": "f4-item-" + field + "-" + i },
      h("p", { class: "xs f4-result-label", "data-testid": "f4-label-" + field + "-" + i }, h("b", {}, label)),
      h("p", { class: "small f4-res", "data-testid": "f4-result-" + field + "-" + i }, lungDisplayText(studentText(res.finding))),
      withAudio && hasAudio ? audioPlayer(file, label) : null,
      withAudio && res.audio && !file ? h("p", { class: "small muted", "data-testid": "audio-missing" }, NO_RECORDING) : null));
  });
  if (r.conflict && !r.resolved && reviewModeOn()) out.push(h("p", { class: "xs f4-conflict", "data-testid": "f4-conflict-" + field }, REVIEW_CONFLICT_MARK));
  return { nodes: out, r };
}

function lungGrid({ interactive, onField = null }) {
  const grid = h("div", { class: "f4-grid", role: interactive ? "group" : null, "aria-label": interactive ? "Pola osłuchiwania klatki piersiowej" : null, "data-testid": "f4-grid" });
  const cells = new Map();
  for (const f of FIELDS) {
    const [cx, cy] = FIELD_POS[f];
    const side = f.endsWith("-p") ? "p" : "l";
    const level = f.startsWith("szczyt") ? "Szczyt" : "Podstawa";
    const attrs = {
      class: `f4-field f4-${level === "Szczyt" ? "top" : "bottom"}`, "data-field": f, "data-testid": `f4-field-${f}`,
      style: { gridColumn: String(cx + 1), gridRow: String(cy + 1) },
    };
    const content = [h("span", { class: "f4-level" }, level), h("span", { class: "f4-side" }, SIDE_LABEL[side]), h("span", { class: "f4-state", "aria-hidden": "true" })];
    const cell = interactive
      ? h("button", { type: "button", ...attrs, "aria-pressed": "false", "aria-label": `${level}, ${side === "p" ? "strona prawa" : "strona lewa"} pacjenta`, onclick: () => onField(f) }, content)
      : h("div", { ...attrs }, content);
    cells.set(f, cell);
    grid.append(cell);
  }
  return { grid, cells };
}

function renderLungFields(node, snap, api, sc) {
  selectForNode(node);
  const svg = lungSvg();
  svg.setAttribute("data-testid", "ausk-svg-front");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.style.pointerEvents = "none";
  const { grid, cells } = lungGrid({ interactive: true, onField: (f) => {
    const ids = pointsOfField(node, f).map((p) => p.id);
    api.act((e) => e.tapField(f, ids));
  } });
  // dotknięcie w przerwie między polami albo w marginesie rysunku = przyłożenie poza polami (bez konsekwencji)
  const stage = h("div", { class: "f4-stage", "data-testid": "f4-stage" }, svg, grid);
  stage.addEventListener("click", (ev) => {
    if (ev.target.closest(".f4-field")) return;
    api.act((e) => e.tapField(null, []));
  });
  const sides = lungSideLabels();
  const log = h("div", { class: "small ix-finding f4-finding", "aria-live": "polite", "data-testid": "ausk-finding" });
  const heard = h("div", { class: "ausk-heard", "data-testid": "ausk-heard", hidden: true });
  const el = h("div", { class: "ix", "data-ix": "auscultation", "data-f4": "1" },
    questionBlock(node),
    h("p", { class: "small" }, "Dotknij pola klatki piersiowej, które osłuchujesz."),
    sides,
    stage,
    h("p", { class: "xs muted", "data-testid": "ausk-placeholder" }, "Rysunek poglądowy"),
    log, heard,
    stickyFoot(finishBtn(node.finish?.label || "Zakończ osłuchiwanie", () => { stopAudio(); api.finish(); })));
  let lastTaps = -1;
  function refresh(s) {
    const work = s.interactive?.work || {};
    const taps = work.taps || [];
    const heardSet = new Set(heardFields(node, work.clicked || []));
    const last = taps[taps.length - 1];
    const active = last && last.field ? last.field : null;
    for (const [f, c] of cells) {
      c.classList.toggle("is-heard", heardSet.has(f));
      c.classList.toggle("is-active", f === active);
      c.setAttribute("aria-pressed", f === active ? "true" : "false");
      c.querySelector(".f4-state").textContent = heardSet.has(f) ? "✓" : "";
    }
    if (taps.length !== lastTaps) {
      if (last && taps.length > lastTaps && lastTaps >= 0) {
        stopAudio();
        log.replaceChildren();
        if (last.field) {
          const { nodes } = fieldResultNodes(node, last.field, s.variant, sc);
          log.append(h("p", { class: "small" }, h("b", {}, fieldName(last.field) + ": ")), ...nodes);
        } else {
          log.append(h("p", { class: "small" }, "Dotknięcie poza polami osłuchiwania."));
        }
      }
      lastTaps = taps.length;
    }
    const hf = FIELDS.filter((f) => heardSet.has(f));
    heard.hidden = hf.length === 0;
    heard.replaceChildren(...(hf.length ? [h("p", { class: "overline" }, "Osłuchane pola:"),
      h("ul", { class: "small ix-heard-list" }, hf.map((f) => {
        const { nodes } = fieldResultNodes(node, f, s.variant, sc, { withAudio: false });
        return h("li", { "data-testid": `heard-${f}` }, h("b", {}, fieldName(f) + ": "), ...nodes);
      }))] : []));
  }
  refresh(snap);
  return { el, refresh };
}

/** Mapa 4 pól w omówieniu: osłuchane, pominięte wymagane (pole wymagane = zawiera wymagany punkt), pominięte nieobowiązkowe. */
function lungFieldsMap(node, d, s, sc) {
  selectForNode(node);
  const svg = lungSvg();
  svg.setAttribute("data-testid", "ausk-map-front");
  svg.setAttribute("aria-hidden", "true");
  svg.style.pointerEvents = "none";
  const { grid, cells } = lungGrid({ interactive: false });
  const heardSet = new Set(heardFields(node, d.heardIds || []));
  const list = [];
  for (const [f, c] of cells) {
    const state = heardSet.has(f) ? "heard" : fieldRequired(node, f) ? "missed" : "optional";
    c.classList.add("f4-map", state);
    c.setAttribute("data-state", state);
    c.querySelector(".f4-state").textContent = state === "heard" ? "✓" : state === "missed" ? "!" : "–";
    const { nodes } = fieldResultNodes(node, f, s?.variant, sc, { withAudio: false });
    list.push(h("li", { "data-testid": `f4-map-${f}`, "data-state": state }, h("b", {}, `${fieldName(f)} — ${STATE_TXT[state]}`), state === "heard" ? nodes : null));
  }
  const extra = (d.taps || []).filter((t) => !t.field).length;
  const li = (state, txt) => h("li", { "data-legend": state }, h("span", { class: `f4-legend-sw ${state}`, "aria-hidden": "true" }, state === "heard" ? "✓" : state === "missed" ? "!" : "–"), h("span", {}, txt));
  return h("div", { class: "ausk-map f4-map-wrap", "data-testid": "ausk-map" },
    h("p", { class: "small" }, h("b", {}, "Mapa pól osłuchiwania")),
    lungSideLabels(),
    h("div", { class: "f4-stage" }, svg, grid),
    h("ul", { class: "ausk-legend xs", "data-testid": "ausk-map-legend" },
      li("heard", "osłuchane (✓)"), li("missed", "pominięte wymagane (!)"), li("optional", "pominięte nieobowiązkowe"),
      h("li", { "data-legend": "extra" }, h("span", {}, `dotknięcia poza polami (${extra}) — bez konsekwencji punktowych`))),
    h("ul", { class: "small f4-map-list", "data-testid": "f4-map-list" }, list));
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
function renderAuscultation(node, snap, api, sc) {
  if (isLungAuscultation(node)) return renderLungFields(node, snap, api, sc);
  selectForNode(node);
  const PALP = node.subtype === "palpation"; // karta 10: badanie brzucha (S1: okolica → menu „Jak badasz?”)
  const views = node.views || ["front", "back"];
  const points = node.points || [];
  const probes = points.filter((p) => p.kind === "maneuver" && !zoneOf(p)); // próby ob-* (bez własnej strefy na rysunku, wariant S1)
  const menu = h("div", { class: "palp-menu", "data-testid": "palp-menu", role: "dialog", "aria-modal": "false", "aria-labelledby": "palp-menu-title", hidden: true });
  function openMenu(view, x, y, region) {
    const opts = [{ id: region.id, label: "Palpacja tej okolicy" }, ...probes.filter((p) => p.view === view).map((p) => ({ id: p.id, label: p.label }))];
    const close = () => { menu.hidden = true; menu.replaceChildren(); figs.get(view)?.svg.focus(); };
    const btns = displayOrder(opts, node).map((o, i) => h("button", { class: "btn btn-tonal palp-opt", "data-testid": "palp-opt-" + o.id, type: "button", onclick: () => { close(); api.act((e) => e.examine(view, x, y, o.id)); } }, o.label));
    menu.replaceChildren(
      h("p", { class: "title-sm", id: "palp-menu-title" }, "Jak badasz?"),
      h("div", { class: "palp-opts", role: "group", "aria-labelledby": "palp-menu-title" }, btns),
      h("button", { class: "btn btn-text", type: "button", "data-testid": "palp-cancel", onclick: close }, "Anuluj"));
    menu.hidden = false;
    menu.onkeydown = (ev) => {
      if (ev.key === "Escape") { ev.preventDefault(); close(); return; }
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); const i = btns.indexOf(document.activeElement); const n = (i + (ev.key === "ArrowDown" ? 1 : -1) + btns.length) % btns.length; btns[n].focus(); }
    };
    menu.scrollIntoView?.({ block: "nearest" });
    (btns.find((b) => b.dataset.testid === "palp-opt-" + region.id) || btns[0]).focus(); // fokus zostaje na domyślnej „Palpacji tej okolicy” (Enter), reszta menu jest losowa
  }
  const tap = (view, x, y) => {
    if (PALP && view === "front") {
      const region = hitPoint(points, view, x, y);
      if (region) { openMenu(view, x, y, region); return; }
    }
    api.act((e) => e.tapAt(view, x, y));
  };
  const figs = new Map();
  const log = h("p", { class: "small ix-finding", "aria-live": "polite", "data-testid": "ausk-finding" });
  const audioSlot = h("div", { class: "ausk-audio", "data-testid": "ausk-audio" }); // odtwarzacz / „Nagranie w przygotowaniu.” dla ostatnio osłuchanego punktu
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
    svg.setAttribute("aria-label", PALP ? "Rysunek poglądowy brzucha, widok " + (VIEW_ARIA[v] || v) + ". Strzałkami przesuwasz dłoń (Shift: większy krok), Enter bada w tym miejscu." : `Rysunek poglądowy klatki piersiowej, widok ${VIEW_ARIA[v] || v}. Strzałkami przesuwasz stetoskop (Shift: większy krok), Enter przykłada go w tym miejscu.`);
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
  // reakcja pacjenta (patientReaction) jako dymek z tekstem, bez głosu (karta 10)
  const reaction = h("div", { class: "patient-bubble", "data-testid": "patient-reaction", role: "status", "aria-live": "polite", hidden: true });
  const el = h("div", { class: "ix", "data-ix": "auscultation" },
    questionBlock(node),
    h("p", { class: "small" }, PALP ? "Dotknij okolicy, którą badasz. Z tyłu: okolice lędźwiowe." : "Dotknij rysunku w miejscu, w którym przykładasz stetoskop."),
    tabBar,
    h("div", { class: "ausk-figs" }, [...figs.values()].map((f) => f.fig)),
    h("p", { class: "xs muted", "data-testid": "ausk-placeholder" }, "Rysunek poglądowy"),
    menu, reaction, log, audioSlot, heard,
    stickyFoot(finishBtn(node.finish?.label || "Zakończ osłuchiwanie", () => { stopAudio(); api.finish(); })));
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
        log.textContent = p ? `${p.label}: ${studentText(findingOf(p, s.variant))}` : (node.ui?.missOutsidePoint || sc?.ui?.missOutsidePoint || (PALP ? "W tym miejscu nie badasz żadnej z okolic brzucha." : "To nie jest typowe miejsce osłuchiwania płuc."));
        const rx = p?.patientReaction ? studentText(p.patientReaction) : "";
        reaction.hidden = !rx;
        reaction.replaceChildren(...(rx ? [h("span", { class: "patient-bubble-who" }, "Pacjent: "), h("span", { "data-testid": "patient-reaction-text" }, rx)] : []));
        // dźwięk: tylko gdy identyfikator punktu jest w mapie plików (nie pole audioStatus); bez autoodtwarzania
        stopAudio();
        const file = audioFileFor(p);
        audioSlot.replaceChildren(...(file ? [audioPlayer(file, p.label)] : p?.audio ? [h("p", { class: "small muted", "data-testid": "audio-missing" }, NO_RECORDING)] : []));
      }
      lastTaps = taps.length;
    }
    const ids = work.clicked || [];
    heard.hidden = ids.length === 0;
    heard.replaceChildren(...(ids.length ? [h("p", { class: "overline" }, PALP ? "Zbadane:" : "Osłuchane:"),
      h("ul", { class: "small ix-heard-list" }, ids.map((id) => points.find((q) => q.id === id)).filter(Boolean).map((p) =>
        h("li", { "data-testid": `heard-${p.id}` }, h("b", {}, `${p.label}: `), studentText(findingOf(p, s.variant)))))] : []));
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
  selectForNode(node);
  const PALP = node.subtype === "palpation";
  const k = drawingBox()[2] / 360;
  const figs = views.map((v) => {
    const svg = anatomySvg(v);
    svg.setAttribute("data-testid", `ausk-map-${v}`);
    // brzuch: wielokąty okolic (#debrief-okolice) tylko jako ukryta warstwa mapy w omówieniu — nie służą do trafień
    if (PALP) svg.style.setProperty("--zk-debrief-display", "inline");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", (PALP ? "Mapa badania brzucha, widok " : "Mapa punktów osłuchiwania, widok ") + (VIEW_ARIA[v] || v));
    for (const p of (node.points || []).filter((q) => q.view === v)) {
      const z = zoneOf(p);
      if (!z) continue;
      const state = heardIds.has(p.id) ? "heard" : p.required ? "missed" : "optional";
      const g = mapGlyph(svg, state, z.cx, z.cy, k, p.label + " — " + (PALP && state === "heard" ? "zbadane" : STATE_TXT[state]));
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
    h("p", { class: "small" }, h("b", {}, PALP ? "Mapa badania brzucha" : "Mapa punktów osłuchiwania")),
    h("div", { class: "ausk-map-figs" }, figs),
    h("ul", { class: "ausk-legend xs", "data-testid": "ausk-map-legend" },
      li("heard", PALP ? "zbadane (✓)" : "osłuchane (✓)"), li("missed", "pominięte wymagane (!)"), li("optional", "pominięte nieobowiązkowe"),
      li("extra", (PALP ? "dodatkowe dotknięcia poza okolicami (" : "dodatkowe przyłożenia poza punktami (") + extra + ") — bez konsekwencji punktowych")));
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
 * Suwak skokowy przepływu (makieta-monitor-tlen v1, p. 5): N równych zatrzasków (N z karty), ta sama skala dla każdego sposobu podania.
 * Tor + kciuk + etykiety pod torem; dotknięcie lub przeciągnięcie przyciąga do najbliższego zatrzasku; role="slider" (aria-valuenow = indeks).
 * Wartości wyłącznie z karty. Bez stref kolorystycznych i oznaczeń zakresów — UI niczego nie ocenia.
 */
/** Haptyka na zatrzaskach suwaka: navigator.vibrate(10), jeśli przeglądarka to obsługuje (bez błędów, gdy nie). */
function buzz() { try { if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(10); } catch (e) { /* brak haptyki */ } }
function flowSlider({ vals, unit, onPick: pickRaw, onClear }) {
  const onPick = (v) => { buzz(); pickRaw(v); };
  const N = vals.length;
  let cur = null, enabled = false, dragging = false, tapSelected = null;
  const pos = (i) => "calc(14px + (100% - 28px) * " + (N > 1 ? i / (N - 1) : 0) + ")";
  const stops = vals.map((v, i) => h("span", { class: "ox-stop", "aria-hidden": "true", "data-testid": "flow-" + v, "data-value": String(v), style: { left: pos(i) } }, h("span", { class: "ox-dot" }), h("span", { class: "ox-lab" }, String(v))));
  const fill = h("span", { class: "ox-fill", "aria-hidden": "true" });
  const thumb = h("span", { class: "ox-thumb", "aria-hidden": "true" });
  const track = h("span", { class: "ox-track", "aria-hidden": "true" });
  const slider = h("div", { class: "ox-slider", role: "slider", tabindex: "0", "data-testid": "flow-dial", "aria-label": "Przepływ tlenu, " + unit, "aria-valuemin": "0", "aria-valuemax": String(N - 1), "aria-valuenow": "0", "aria-valuetext": "nie ustawiono", "aria-disabled": "true" }, track, fill, stops, thumb);
  const idxAt = (clientX) => { const r = slider.getBoundingClientRect(); const x = Math.min(Math.max(clientX - r.left - 14, 0), r.width - 28); return Math.round((x / (r.width - 28)) * (N - 1)); };
  const pick = (e) => {
    const i = idxAt(e.clientX);
    if (i !== cur) { tapSelected = null; onPick(vals[i]); }
  };
  slider.addEventListener("pointerdown", (e) => {
    if (!enabled) return;
    dragging = true;
    slider.setPointerCapture?.(e.pointerId);
    const i = idxAt(e.clientX);
    tapSelected = cur != null && i === cur ? i : null;
    if (tapSelected == null) pick(e);
  });
  slider.addEventListener("pointermove", (e) => { if (dragging) pick(e); });
  slider.addEventListener("pointerup", (e) => {
    if (dragging && tapSelected != null && cur === tapSelected && idxAt(e.clientX) === tapSelected) { buzz(); onClear(); }
    dragging = false; tapSelected = null;
  });
  slider.addEventListener("pointercancel", () => { dragging = false; tapSelected = null; });
  slider.addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    const jump = e.key === "Home" ? 0 : e.key === "End" ? N - 1 : null;
    if (enabled && cur != null && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); onClear(); return; }
    if (!enabled || cur == null || (d == null && jump == null)) return;
    e.preventDefault();
    const nx = jump != null ? jump : cur + d;
    if (vals[nx] != null) onPick(vals[nx]);
  });
  const num = h("span", { class: "ox-num" }), un = h("span", { class: "ox-unit" }, unit);
  const value = h("p", { class: "ix-flow-val ox-readout", "aria-live": "polite", "data-testid": "flow-value" }, num, " ", un);
  const mkBtn = (sign, label, testid, dir) => h("button", { class: "ox-step", type: "button", "aria-label": label, "data-testid": testid, onclick: () => cur != null && vals[cur + dir] != null && onPick(vals[cur + dir]) }, sign);
  const minus = mkBtn("−", "Zmniejsz przepływ", "flow-minus", -1), plus = mkBtn("+", "Zwiększ przepływ", "flow-plus", 1);
  function set(flow, on) {
    enabled = on;
    cur = flow == null ? null : vals.indexOf(Number(flow));
    if (cur < 0) cur = null;
    const i = cur ?? 0, pct = N > 1 ? i / (N - 1) : 0;
    slider.setAttribute("aria-disabled", on ? "false" : "true");
    slider.tabIndex = on ? 0 : -1;
    slider.dataset.disabled = on ? "0" : "1";
    slider.setAttribute("aria-valuenow", String(i));
    slider.setAttribute("aria-valuetext", cur == null ? "nie ustawiono" : litersText(vals[cur]));
    thumb.style.left = pos(i); fill.style.width = "calc((100% - 28px) * " + pct + ")";
    stops.forEach((s, k) => { s.dataset.on = k <= i && cur != null ? "1" : "0"; s.dataset.sel = k === cur ? "1" : "0"; });
    minus.disabled = !on || cur == null || cur <= 0; plus.disabled = !on || cur == null || cur >= N - 1;
    num.textContent = String(vals[i]).replace(".", ",");
    value.dataset.flow = cur == null ? "" : String(vals[cur]);
    value.dataset.disabled = on ? "0" : "1";
  }
  return { slider, value, minus, plus, set };
}
/** Panel tlenu: niemodalny bottom sheet (monitor zostaje widoczny), chipy sposobów podania, butla z reduktorem, suwak skokowy, „Podaj tlen” (56 dp). */
function renderOxygen(node, snap, api) {
  const unit = unitOf(node);
  const devList = node.devices.map((d) => ({ id: d.id, label: d.label.replace(/\s*\([^)]*\)\s*$/, "") }));
  const ordered = node.deviceOrder?.mode === "randomPerAttempt" ? seededOrder(devList, "dev:" + (snap.startedAt ?? "")) : devList; // losowana raz na podejście (stała w jego trakcie)
  // Wybór sposobu podania ustawia suwak na pozycji startowej (0, a gdyby karta jej nie miała — pierwsza wartość).
  const startOf = (dev) => { const v = flowValues(node, dev); return v.includes(0) ? 0 : v[0]; };
  const onDev = (id) => api.act((e) => {
    if (e.getSnapshot().interactive?.work?.device === id) { e.setDevice(null); return; }
    e.setDevice(id);
    const w = e.getSnapshot().interactive?.work;
    if (w?.flow == null) e.setFlow(startOf(node.devices.find((d) => d.id === id)));
  });
  const chips = ordered.map((it, i) => h("button", { class: "ox-chip", type: "button", role: "radio", "aria-checked": "false", tabindex: i === 0 ? "0" : "-1", "data-testid": "dev-" + it.id, "data-value": it.id, onclick: () => onDev(it.id) },
    h("span", { class: "ox-chip-t" }, it.label), h("span", { class: "ox-chip-ok", "aria-hidden": "true" }, icon("check"))));
  const chipGroup = h("div", { class: "ox-chips dv-cards", role: "radiogroup", "aria-label": "Sposób podania tlenu" }, chips);
  chipGroup.addEventListener("keydown", (e) => {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const c = chips.findIndex((b) => b === document.activeElement);
    const nx = chips[(Math.max(0, c) + keys[e.key] + chips.length) % chips.length];
    nx.focus(); nx.click();
  });
  const hint = h("p", { class: "ox-hint", "data-testid": "ox-hint" }, "Najpierw wybierz sposób podania");
  const neb = h("p", { class: "xs muted", hidden: true, "data-testid": "neb-note" }, "Lek wybierzesz w kroku 3.");
  const flowBox = h("div", { class: "ox-flowbox" });
  const sliderBox = h("div", { class: "ox-sliderbox" });
  const butla = butlaSvg();
  const butlaBox = butla ? h("figure", { class: "ix-butla ox-butla", "data-testid": "butla" }, h("p", { class: "sr-only", id: "butla-h" }, "Butla z reduktorem"), h("p", { class: "sr-only", "data-testid": "butla-sub" }), h("div", { class: "ix-butla-art", "aria-hidden": "true" }, butla.svg)) : null;
  const butlaSub = butlaBox?.querySelector("[data-testid=butla-sub]");
  const confirm = h("button", { class: "btn btn-filled ox-confirm", type: "button", "data-testid": "confirm-oxygen", onclick: () => {
    const lab = devList.find((d) => d.id === lastDev)?.label || "", fl = lastFlow;
    closeLayer("oxygen");
    if (api.finish() !== false) dispensedToast(lab, fl, unit);
  } }, node.confirm?.label || "Podaj tlen");
  const mini = h("button", { class: "ox-mini", type: "button", "data-testid": "ox-mini", "aria-label": "Tlenoterapia, rozwiń panel", onclick: () => { if (monOpen) document.dispatchEvent(new CustomEvent("zrm:monitor-request", { detail: { expanded: false } })); else { userRow = false; render(); } } }, "Tlenoterapia");
  const title = h("h2", { class: "ox-title", id: "ox-title" }, "Tlenoterapia");
  const full = h("div", { class: "ox-full" },
    h("p", { class: "ox-sub" }, "Wybierz sposób podania i ustaw przepływ."),
    chipGroup, hint,
    h("div", { role: "group", "aria-label": "Przepływ na reduktorze (" + unit + ")", "data-testid": "flow-control" }, h("div", { class: "ox-row" }, butlaBox, flowBox), sliderBox), neb);
  const panel = h("section", { class: "ox-sheet", "aria-labelledby": "ox-title", "data-testid": "oxygen-panel", "data-state": "idle" }, h("span", { class: "ox-grab", "aria-hidden": "true" }), mini, title, full, confirm);
  const spacer = h("div", { class: "ox-spacer", "aria-hidden": "true" });
  const el = h("div", { class: "ix", "data-ix": "oxygenTherapy" }, questionBlock(node), node.confirm?.readjust ? h("p", { class: "xs muted" }, "Ustawienie możesz zmieniać do zatwierdzenia.") : null, spacer, panel);
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { spacer.style.height = panel.offsetHeight + 12 + "px"; }).observe(panel);
  let slider = null, flowFor, lastDev = null, lastFlow = null;
  // monitor rozwinięty → panel zwija się do jednego wiersza („Tlenoterapia · X l/min” + „Podaj tlen”)
  // panel nigdy nie wchodzi na monitor z klauzulą (QA pkt 2): wysokość maksymalna = od dołu ekranu do dolnej krawędzi monitora
  const fit = () => {
    if (!el.isConnected) return;
    const m = document.querySelector("[data-testid=monitor-sticky]"); if (!m) return;
    const bottom = m.getBoundingClientRect().bottom;
    panel.style.maxHeight = Math.max(200, Math.floor(window.innerHeight - bottom - 6)) + "px";
  };
  const onWin = () => { if (!el.isConnected) { window.removeEventListener("scroll", onWin); window.removeEventListener("resize", onWin); return; } fit(); };
  window.addEventListener("scroll", onWin, { passive: true }); window.addEventListener("resize", onWin);
  const fitTimer = setInterval(() => { if (!el.isConnected) { clearInterval(fitTimer); return; } fit(); }, 250);
  let monOpen = false, userRow = false, shown = null;
  const render = () => {
    const on = monOpen || userRow;
    panel.dataset.collapsed = on ? "1" : "0"; mini.hidden = !on; full.hidden = on;
    requestAnimationFrame(fit);
    if (shown === on) return;
    shown = on;
    if (!on) openLayer("oxygen", () => { userRow = true; render(); }, () => el.isConnected && panel.dataset.collapsed !== "1"); // Wstecz zamyka panel do jednego wiersza
    else closeLayer("oxygen");
  };
  const onState = (e) => { if (!el.isConnected) { document.removeEventListener("zrm:monitor-state", onState); return; } monOpen = Boolean(e.detail?.expanded); render(); };
  document.addEventListener("zrm:monitor-state", onState);
  requestAnimationFrame(() => { monOpen = Boolean(document.querySelector("[data-testid=monitor-full]")); shown = null; render(); });
  render();
  function refresh(s) {
    const w = s.interactive?.work || {};
    chips.forEach((b, i) => { const on = b.dataset.value === String(w.device); b.setAttribute("aria-checked", on ? "true" : "false"); b.tabIndex = on || (w.device == null && i === 0) ? 0 : -1; });
    const dev = node.devices.find((d) => d.id === w.device) || null;
    lastDev = dev?.id ?? null; lastFlow = w.flow;
    if (flowFor !== (dev?.id ?? null) || !slider) {
      flowFor = dev?.id ?? null;
      const vals = flowValues(node, dev); // wartości suwaka — wyłącznie z pliku scenariusza
      slider = flowSlider({ vals, unit, onPick: (v) => api.act((e) => e.setFlow(v)), onClear: () => api.act((e) => e.setFlow(null)) });
      flowBox.replaceChildren(slider.value, h("div", { class: "ox-stepbtns" }, slider.minus, slider.plus));
      sliderBox.replaceChildren(slider.slider);
    }
    slider.set(w.flow, Boolean(w.device));
    if (butla) {
      const vals = flowValues(node, dev);
      butlaSub.textContent = dev ? dev.label + ". Pokrętło ma " + vals.length + " pozycji." : "";
      const ix = w.flow == null ? 0 : Math.max(0, vals.indexOf(Number(w.flow)));
      butla.set(ix, w.flow == null ? 0 : w.flow, vals.length);
      butlaBox.style.setProperty("--to-przeplyw-index", String(ix));
    }
    hint.hidden = Boolean(dev);
    panel.dataset.state = dev ? "ready" : "idle";
    mini.textContent = "Tlenoterapia" + (dev && w.flow != null ? " · " + String(w.flow).replace(".", ",") + " " + unit : "");
    neb.hidden = !(dev && /nebuliz/i.test(dev.id + " " + dev.label));
    confirm.disabled = !w.device || w.flow == null;
  }
  refresh(snap);
  return { el, refresh };
}
/** „Podano tlen”: krótki komunikat po zatwierdzeniu (panel zamyka się od razu, krok przechodzi dalej zgodnie z kartą). */
function dispensedToast(label, flow, unit) {
  const t = h("div", { class: "ox-toast", role: "status", "data-testid": "oxygen-given" }, h("span", { class: "ox-toast-ic", "aria-hidden": "true" }, icon("check")), h("div", {}, h("b", {}, "Podano tlen"), h("p", { class: "xs" }, [label, flow != null ? String(flow).replace(".", ",") + " " + unit : ""].filter(Boolean).join(" · "))));
  document.body.append(t);
  setTimeout(() => t.remove(), 1600);
}

/* ---------------- drugSelection ---------------- */
/** Stała, powtarzalna „losowa” kolejność opcji dawki (spec. karty: kolejność losowa). */
function seededOrder(list, seed) {
  let x = 0; for (const ch of seed) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
  return list.map((o, i) => ({ o, k: ((x ^ (i + 1) * 2654435761) >>> 0) % 1000003 })).sort((a, b) => a.k - b.k).map((z) => z.o);
}
function renderDrugs(node, snap, api, sc) {
  const memo = orderMemo(); // kolejność opcji dawki: losowana przy każdym wyświetleniu kroku, stała do jego zamknięcia (odświeżenie nie tasuje przycisków)
  const bag = renderBag(node, snap, api, { questionBlock, stickyFoot, finishBtn, seeded: seededOrder, order: memo, studentText, scenarioId: sc?.id ?? null });
  if (bag) return bag;
  const drugLabel = (v) => reviewModeOn() ? v : (studentDrugText(v) || "");
  // Zapas, gdy plików rysunków nie ma (np. brak sieci przy pierwszym uruchomieniu): zwykła lista, bez wyszukiwarki i bez licznika limitu.
  const btns = (node.items || []).filter((it) => !it.neutral).map((it) => ({ it, b: h("button", { class: "ix-btn", "data-testid": `drug-${it.id}`, "aria-pressed": "false", onclick: () => api.act((e) => toggleDrugSelection(e, it.id)) }, h("span", {}, drugLabel(it.label))) }));
  const given = h("div", { class: "stack", "data-testid": "drug-given" });
  const finish = finishBtn(node.finish?.label || "Zakończ podawanie leków", () => api.finish());
  const lock = drugFinishLock(node, finish, api, "dose-lock-note");
  const el = h("div", { class: "ix", "data-ix": "drugSelection" },
    questionBlock(node),
    h("section", { class: "card ix-given" }, h("p", { class: "overline" }, "Wybrane"), given),
    h("div", { class: "ix-list", role: "group", "aria-label": "Torba z lekami" }, btns.map((x) => x.b)),
    stickyFoot(lock.box, finish));
  let sig = "", restorePending = null;
  function refresh(s) {
    const drugs = s.interactive?.work?.drugs || [];
    const max = node.selection?.enforceOnScreen === false ? null : node.selection?.maxItems;
    const counted = drugs.filter((d) => !(node.items.find((x) => x.id === d.itemId)?.neutral)).length;
    const limitReached = Boolean(max && counted >= max);
    for (const { it, b } of btns) { const on = drugs.some((d) => d.itemId === it.id); b.setAttribute("aria-pressed", on ? "true" : "false"); b.disabled = s.phase != null ? s.phase !== "decision" : false; }
    const nsig = JSON.stringify(drugs);
    if (nsig !== sig) {
      sig = nsig;
      restorePending = preserveDrugView(given);
      given.replaceChildren(...(drugs.length ? drugs.map((d) => {
        const it = node.items.find((i) => i.id === d.itemId);
        const reviewNote = reviewModeOn() && typeof it.reviewNote === "string" && it.reviewNote
          ? h("p", { class: "xs", "data-testid": "review-note-" + it.id, style: { overflowWrap: "anywhere", whiteSpace: "pre-wrap" } }, h("b", {}, "Notatka recenzenta: "), it.reviewNote) : null;
        if (!needsDose(it)) return h("div", { class: "ix-dose", "data-testid": `given-${it.id}` }, h("p", { class: "small" }, icon("check"), ` ${drugLabel(it.label)}`), reviewNote);
        
        return h("div", { class: "ix-dose", "data-testid": `dose-${it.id}` }, h("p", { class: "small" }, h("b", {}, drugLabel(it.label))), reviewNote,
          [h("p", { class: "small", id: `dq-${it.id}` }, drugLabel(it.doseStep.question) || "Dawka i droga podania"),
              h("div", { class: "ix-list", role: "group", "aria-labelledby": `dq-${it.id}` },
                memo(`dose:${it.id}`, it.doseStep.options, it.doseStep).map((o) => h("button", { class: "ix-btn", "data-testid": `dose-${it.id}-${o.id}`, "aria-pressed": d.doseId === o.id ? "true" : "false", onclick: () => api.act((e) => toggleDoseSelection(e, it.id, o.id)) }, (d.doseId === o.id ? "✓ " : "") + drugLabel(o.label))))]);
      }) : [h("p", { class: "xs muted" }, "Nie wybrano jeszcze żadnego leku.")]));
    }
    for (const d of drugs) {
      const it = node.items.find((i) => i.id === d.itemId);
      if (!it) continue;
      const box = [...given.children].find((x) => x.dataset.testid === (needsDose(it) ? "dose-" : "given-") + d.itemId);
      if (box && !box.querySelector(".drug-undo")) {
        box.append(lock.undo(it, () => btns.find((x) => x.it.id === d.itemId)?.b.focus()));
      }
    }
    if (restorePending) { restorePending(); restorePending = null; }
    lock.update(drugs);
  }
  refresh(snap);
  return { el, refresh };
}

/* ---------------- checklist ---------------- */
function renderChecklist(node, snap, api) {
  const showAnswers = node.subtype === "history";
  const subBtns = [];
  const rows = displayOrder(node.items, node).map((it) => { // wywiad i zalecenia: losowa kolejność przy każdym wyświetleniu (wymagane nie stoją po kolei)
    const ans = h("span", { class: "xs ix-status" });
    const b = h("button", { class: "ix-btn", role: "checkbox", "aria-checked": "false", "data-testid": `item-${it.id}`, onclick: () => api.act((e) => e.toggleItem(it.id)) }, h("span", { class: "ix-main" }, h("span", {}, it.label), ans));
    const sub = it.choiceStep?.options?.length ? h("div", { class: "ix-dose", "data-testid": `choice-${it.id}`, hidden: true },
      h("p", { class: "small", id: `cq-${it.id}` }, h("b", {}, it.choiceStep.question || it.label)),
      h("div", { class: "ix-list", role: "group", "aria-labelledby": `cq-${it.id}` },
        displayOrder(it.choiceStep.options, it.choiceStep).map((o) => {
          const ob = h("button", { class: "ix-btn", role: "checkbox", "aria-checked": "false", "data-testid": `choice-${it.id}-${o.id}`, onclick: () => api.act((e) => e.toggleChoice(it.id, o.id)) }, o.label);
          subBtns.push({ itemId: it.id, id: o.id, b: ob });
          return ob;
        }))) : null;
    return { it, b, ans, sub };
  });
  const el = h("div", { class: "ix", "data-ix": "checklist" },
    questionBlock(node),
    h("div", { class: "ix-list", role: "group", "aria-labelledby": "q" }, rows.flatMap((r) => (r.sub ? [r.b, r.sub] : [r.b]))),
    stickyFoot(finishBtn(node.finish?.label || "Zakończ", () => api.finish())));
  function refresh(s) {
    const on = new Set(s.interactive?.work?.checked || []);
    for (const r of rows) {
      r.b.setAttribute("aria-checked", on.has(r.it.id) ? "true" : "false");
      r.ans.textContent = showAnswers && on.has(r.it.id) && r.it.answer ? r.it.answer : "";
      if (r.sub) r.sub.hidden = !on.has(r.it.id);
    }
    const ch = s.interactive?.work?.choices || {};
    for (const sb of subBtns) sb.b.setAttribute("aria-checked", (ch[sb.itemId] || []).includes(sb.id) ? "true" : "false");
  }
  refresh(snap);
  return { el, refresh };
}

/* ---------------- handover ---------------- */
function renderHandover(node, snap, api) {
  const schema = radioGroup({ label: "Schemat raportu", testid: "schema", items: displayOrder(node.schemaOptions, node).map((s) => ({ id: s.id, label: s.label })), onPick: (id) => api.act((e) => e.setSchema(e.getSnapshot().interactive?.work?.schema === id ? null : id)) });
  const rows = displayOrder(node.elements, node).map((it) => ({ it, b: h("button", { class: "ix-btn", role: "checkbox", "aria-checked": "false", "data-testid": `el-${it.id}`, onclick: () => api.act((e) => e.toggleItem(it.id)) }, it.label) }));
  const el = h("div", { class: "ix", "data-ix": "handover" },
    questionBlock(node),
    h("p", { class: "overline" }, "Schemat"), schema.el,
    h("p", { class: "overline", id: "ho-el" }, "Elementy raportu"),
    h("div", { class: "ix-list", role: "group", "aria-labelledby": "ho-el" }, rows.map((r) => r.b)),
    stickyFoot(finishBtn(node.finish?.label || "Przekaż raport", () => api.finish())));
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
export const renderStep = (node, snap, api, sc) => RENDER[node.type](node, snap, api, sc);

/* ---------------- omówienie kroku interaktywnego ---------------- */
/**
 * Omówienie kroku assessment: wyniki ocen spoza monitora (assessmentSchema, np. AVPU, NRS) dla wykonanych akcji
 * z `notMonitorParam: true`. Wartość z zapisu kroku (`s.params` = stan na koniec kroku), tylko gdy parametr był odsłonięty.
 * Akcję uznajemy za wykonaną, gdy jej etykieta jest w podsumowaniu kroku („Wykonane: …”), bo zapis nie przechowuje listy id akcji.
 * Bez flagi `notMonitorParam` w karcie funkcja nic nie dopisuje (zachowanie jak dotąd).
 */
const SHORT_RESULT = { bol: "NRS", avpu: "AVPU" }; // krótka nazwa wyniku w omówieniu (decyzja Pawła, pytanie 5)
function assessResults(s, node, sc) {
  if (node?.type !== "assessment" || !s?.params || s.timedOut) return [];
  const schema = new Map((sc?.assessmentSchema || []).map((a) => [a.id, a]));
  const summary = String(s.optionLabel || "");
  const out = [];
  for (const a of node.actions || []) {
    if (!a.notMonitorParam || !summary.includes(a.label)) continue;
    const pid = (a.reveals || []).find((id) => schema.has(id));
    const pv = pid ? s.params[pid] : null;
    if (!pv || pv.measured === false || pv.value == null || pv.value === "—" || pv.value === "nie zmierzono") continue;
    const meta = schema.get(pid);
    out.push({ label: a.label, text: studentText(`${SHORT_RESULT[pid] || shortOf(meta.label)}: ${pv.value}${meta.unit || ""}`) });
  }
  return out;
}

/** Omówienie: osłuchane pola (4 pola) zamiast listy dotychczasowych punktów. */
function lungFindingsDetails(node, d, s, sc) {
  const hf = FIELDS.filter((f) => heardFields(node, d.heardIds || []).includes(f));
  if (!hf.length) return null;
  return h("details", { class: "rv-details", "data-testid": "f4-findings" }, h("summary", {}, `Osłuchane pola (${hf.length})`), h("ul", { class: "small" }, hf.map((f) => {
    const { nodes } = fieldResultNodes(node, f, s?.variant, sc, { withAudio: false });
    return h("li", {}, h("b", {}, FIELD_LABEL[f] + ": "), ...nodes);
  })));
}
/** Debrief 4 pól: stan dawnych grup pokazany dla 4 pól. Ocena pozostaje w silniku. */
function debriefGroups(gr, node, d) {
  if (!isLungAuscultation(node)) return gr;
  const heard = new Set(d.heardIds || []);
  return FIELDS.filter((f) => pointsOfField(node, f).length).map((f) => {
    const pts = pointsOfField(node, f);
    const done = pts.some((p) => heard.has(p.id));
    const requiredGroups = gr.filter((g) => g.required && pts.some((p) => p.group === g.id));
    return {
      id: f, label: FIELD_LABEL[f], done,
      required: fieldRequired(node, f) || requiredGroups.length > 0,
      missingCritical: requiredGroups.some((g) => g.missingCritical),
    };
  });
}
function debriefErrorLabel(e, node) {
  if (!isLungAuscultation(node)) return e.label;
  if (e.kind === "group") return "Nie osłuchano: " + fieldGroupLabel(node, e.id, e.label);
  let label = String(e.label ?? "");
  const pts = [...(node.points || []), ...(node.groups || [])].sort((a, b) => String(b.label || "").length - String(a.label || "").length);
  for (const pt of pts) {
    if (pt.label && label.includes(pt.label)) {
      const f = fieldOfPoint(pt.id);
      const replacement = f ? FIELD_LABEL[f] : fieldGroupLabel(node, pt.id, pt.label);
      label = label.split(pt.label).join(replacement);
    }
  }
  return lungDisplayText(label);
}

export function interactiveDebrief(s, node, sc) {
  const gr = s.groups || [];
  const errs = s.errors || [];
  const d = s.details || {};
  return [
    gr.length ? h("div", { class: "ix-groups", "data-testid": "groups-report" },
      h("p", { class: "small" }, h("b", {}, node?.type === "checklist" || node?.type === "handover" ? "Pozycje wymagane" : "Grupy czynności")),
      h("ul", { class: "small" }, debriefGroups(gr, node, d).map((g) => h("li", { "data-done": g.done ? "1" : "0" },
        g.done ? "✓ zrobione: " : g.wrongDose ? "✗ niewykonane prawidłowo: " : g.required ? "✗ pominięte: " : "– nieobowiązkowe, pominięte: ", g.label,
        !g.done && g.wrongDose ? " (nieprawidłowa dawka lub droga podania)" :
        g.required && !g.done && g.missingCritical ? " (błąd krytyczny)" : "")))) : null,
    errs.length ? h("div", { class: "bad-box", "data-testid": "errors-list" },
      h("p", { class: "small box-title" }, `Błędy w kroku (${errs.length})`),
      h("ul", { class: "small" }, errs.map((e) => h("li", {}, h("b", {}, e.severity === "krytyczny" ? "Błąd krytyczny: " : "Błąd niekrytyczny: "), debriefErrorLabel(e, node), (isLungAuscultation(node) ? lungDisplayText(e.explanation) : e.explanation) ? ` — ${(isLungAuscultation(node) ? lungDisplayText(e.explanation) : e.explanation)}` : "")))) : null,
    s.consideredDrugs?.length ? h("section", { class: "info-box small considered-drugs", "data-testid": "considered-drugs", style: { display: "block", overflowWrap: "anywhere" } },
      h("p", { class: "small box-title", style: { marginTop: "0" } }, h("b", {}, "Leki rozważane, niepodane")),
      h("p", { class: "xs", style: { margin: "0 0 8px" } }, "Informacja bez kary."),
      h("ul", { class: "small", style: { margin: "0", paddingLeft: "20px" } }, s.consideredDrugs.map((g) => {
        const label = typeof g.label === "string" ? g.label : "";
        const explanation = studentText(consideredExplanation(g, node));
        return h("li", { "data-testid": "considered-" + g.kind + "-" + g.id, style: { marginBottom: "8px" } },
          label ? [h("b", {}, label), ": "] : null,
          g.status,
          h("p", { class: "small", style: { margin: "2px 0 0" }, "data-testid": "considered-why-" + g.id }, h("b", {}, "Dlaczego: "), dedupeExplanation(explanation)));
      }))) : null,
    d.given?.length ? h("p", { class: "small", "data-testid": "given-report" }, h("b", {}, "Podane leki: "), d.given.map((g) => `${g.label}${g.dose ? ` — ${g.dose}` : ""}${g.doseNote && g.doseNote !== "dawka do ustalenia — bez podkroku" ? ` (${g.doseNote})` : ""}`).join("; ")) : null,
    d.lost?.length ? h("p", { class: "small", "data-testid": "lost-measurements" }, h("b", {}, "Pomiary przerwane (bez wyniku): "), d.lost.join("; ")) : null,
    d.results?.length ? h("ul", { class: "small" }, d.results.map((r) => h("li", {}, h("b", {}, `${r.label}: `), studentText(r.result)))) : null,
    assessResults(s, node, sc).length ? h("ul", { class: "small", "data-testid": "assess-results" }, assessResults(s, node, sc).map((r) => h("li", {}, h("b", {}, `${r.label}: `), r.text))) : null,
    node?.type === "auscultation" ? (isLungAuscultation(node) ? lungFieldsMap(node, d, s, sc) : auscultationMap(node, d)) : null,
    d.findings?.length ? (isLungAuscultation(node) ? lungFindingsDetails(node, d, s, sc) : h("details", { class: "rv-details" }, h("summary", {}, `Osłuchane miejsca (${d.findings.length})`), h("ul", { class: "small" }, d.findings.map((f) => h("li", {}, h("b", {}, `${f.label}: `), f.finding))))) : null,
    d.answers?.length ? h("details", { class: "rv-details" }, h("summary", {}, `Odpowiedzi (${d.answers.length})`), h("ul", { class: "small" }, d.answers.map((a) => h("li", {}, h("b", {}, `${a.label} `), a.answer)))) : null,
    d.band?.explanation ? h("p", { class: "small" }, h("b", {}, "Przepływ: "), d.band.explanation) : null,
    d.device?.explanation ? h("p", { class: "small" }, h("b", {}, "Sposób podania: "), d.device.explanation) : null,
    d.schema?.explanation ? h("p", { class: "small" }, h("b", {}, "Schemat: "), d.schema.explanation) : null,
  ];
}
