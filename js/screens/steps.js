/**
 * Widoki kroków interaktywnych (karta 09+): assessment, auscultation, oxygenTherapy, drugSelection, checklist, handover.
 * Każdy renderer zwraca { el, refresh(snap) }; stan i ocena są w silniku (js/engine.js, js/interactive.js).
 * Zasady: nie zdradzamy w trakcie gry, co jest wymagane/poprawne; cele dotyku ≥ 48 px; nazwy leków tylko z pola label.
 */
import { h, icon } from "../ui.js";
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
export function monitorView(sc, onAllParams) {
  const tiles = new Map();
  const live = h("div", { class: "sr-only", "aria-live": "polite", "data-testid": "monitor-live" });
  const grid = h("div", { class: "mgrid mgrid-all" }, sc.paramSchema.map((p) => {
    const v = h("div", { class: "mv" }), u = h("div", { class: "mu" }), tr = h("div", { class: "trend" });
    const tile = h("div", { class: "mp", "data-testid": `mon-${p.id}` }, h("div", { class: "ml" }, p.label.replace(/\s*\(.*\)/, "")), v, u, tr);
    tiles.set(p.id, { tile, v, u, tr, p, measured: null, value: null });
    return tile;
  }));
  const el = h("section", { class: "monitor", "aria-label": "Monitor" }, grid, live,
    onAllParams ? h("div", { class: "all" }, h("button", { onclick: onAllParams, "data-testid": "all-params" }, `Wszystkie parametry (${sc.paramSchema.length}) ▾`)) : null);
  let first = true;
  function refresh(params) {
    const said = [];
    for (const [id, t] of tiles) {
      const x = params[id] || { value: "—", trend: "none", measured: true };
      const measured = x.measured !== false;
      if (t.value !== x.value || t.measured !== measured || t.stale !== Boolean(x.stale)) {
        t.v.textContent = measured ? x.value : "nie zmierzono";
        t.tile.dataset.measured = measured ? "1" : "0";
        t.tile.dataset.stale = x.stale ? "1" : "0";
        t.u.textContent = measured ? (x.stale ? `${t.p.unit || ""} · poprzedni pomiar`.trim() : t.p.unit || "") : "";
        t.tr.textContent = measured && !x.stale && x.trend !== "none" ? (x.trend === "up" ? "↑ wzrost" : "↓ spadek") : "";
        if (!first && measured && !x.stale && (t.measured === false || t.stale)) said.push(`${t.p.label}: ${x.value}${t.p.unit ? ` ${t.p.unit}` : ""}`);
        t.value = x.value; t.measured = measured; t.stale = Boolean(x.stale);
      }
    }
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
const VIEW_LABEL = { front: "Przód", back: "Tył", side: "Bok" };
/** Zastępczy rysunek klatki piersiowej (do czasu grafiki Projektanta); strefy `ausk-<id>`. Pozycje liczone z id punktów. */
function placeholderSvg(node, view, onClick) {
  const pts = (node.points || []).filter((p) => p.view === view).sort((a, b) => (a.anatomy?.order ?? 0) - (b.anatomy?.order ?? 0));
  const base = (id) => id.replace(/-[lp]$/, "");
  const lateral = (b) => /^pacha/.test(b);
  const rowsB = [...new Set(pts.map((p) => base(p.id)).filter((b) => !lateral(b)))];
  const W = 160, H = 210;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "ausk-svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const mk = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  svg.append(mk("path", { d: "M55 8 Q80 18 105 8 L140 30 Q150 110 138 200 L22 200 Q10 110 20 30 Z", class: "ausk-torso" }));
  if (view === "back") svg.append(mk("path", { d: "M80 14 V198", class: "ausk-line" }));
  else svg.append(mk("path", { d: "M80 22 V120", class: "ausk-line" }));
  const lp = (txt, x) => { const t = mk("text", { x, y: 205, class: "ausk-lr", "text-anchor": "middle" }); t.textContent = txt; return t; };
  // przód: lewa strona pacjenta po prawej stronie rysunku; tył: po lewej
  svg.append(lp(view === "back" ? "L" : "P", 14), lp(view === "back" ? "P" : "L", W - 14));
  const circles = new Map();
  for (const p of pts) {
    const b = base(p.id);
    const isL = /-l$/.test(p.id);
    const toRight = view === "back" ? !isL : isL;
    const y = lateral(b) ? 150 : 34 + rowsB.indexOf(b) * (150 / Math.max(1, rowsB.length));
    const dx = lateral(b) ? 58 : 28;
    const c = mk("circle", { id: `ausk-${p.id}`, cx: 80 + (toRight ? dx : -dx), cy: y, r: 11, class: "ausk-zone" });
    c.addEventListener("click", () => onClick(p.id));
    svg.append(c);
    circles.set(p.id, c);
  }
  return { svg, circles };
}
function renderAuscultation(node, snap, api) {
  const views = node.views || ["front", "back"];
  const allCircles = new Map();
  const click = (id) => api.act((e) => e.clickPoint(id));
  const figs = views.map((v) => {
    const { svg, circles } = placeholderSvg(node, v, click);
    circles.forEach((c, id) => allCircles.set(id, c));
    return h("figure", { class: "ausk-fig", "data-view": v }, h("figcaption", { class: "xs" }, VIEW_LABEL[v] || v), svg);
  });
  const log = h("p", { class: "small ix-finding", "aria-live": "polite", "data-testid": "ausk-finding" });
  const btns = new Map();
  const lists = views.map((v) => h("div", { class: "stack" }, h("p", { class: "overline" }, VIEW_LABEL[v] || v),
    (node.points || []).filter((p) => p.view === v).map((p) => {
      const fnd = h("span", { class: "xs ix-status" });
      const b = h("button", { class: "ix-btn", "data-testid": `pt-${p.id}`, "aria-pressed": "false", onclick: () => click(p.id) }, h("span", { class: "ix-main" }, h("span", {}, p.label), fnd));
      btns.set(p.id, { b, fnd, p });
      return b;
    })));
  const el = h("div", { class: "ix", "data-ix": "auscultation" },
    questionBlock(node),
    h("div", { class: "ausk-figs" }, figs),
    h("p", { class: "xs muted", "data-testid": "ausk-placeholder" }, "Grafika zastępcza — docelowy rysunek przygotuje Projektant. Dotknij miejsca na rysunku albo wybierz je z listy."),
    log,
    h("div", { class: "ix-list", role: "group", "aria-labelledby": "q" }, lists),
    finishBtn(node.finish?.label || "Zakończ osłuchiwanie", () => api.finish()));
  let lastLen = 0;
  function refresh(s) {
    const clicked = s.interactive?.work?.clicked || [];
    for (const [id, x] of btns) {
      const on = clicked.includes(id);
      x.b.setAttribute("aria-pressed", on ? "true" : "false");
      x.fnd.textContent = on ? findingOf(x.p, s.variant) : "";
      allCircles.get(id)?.classList.toggle("on", on);
    }
    if (clicked.length > lastLen) {
      const p = (node.points || []).find((q) => q.id === clicked[clicked.length - 1]);
      if (p) log.textContent = `${p.label}: ${findingOf(p, s.variant)}`; // pole audio: pliki jeszcze nie istnieją — nic nie odtwarzamy
    }
    lastLen = clicked.length;
  }
  refresh(snap);
  return { el, refresh };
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
function renderOxygen(node, snap, api) {
  const unit = unitOf(node);
  const devices = radioGroup({ label: "Sposób podania tlenu", testid: "dev", items: node.devices.map((d) => ({ id: d.id, label: d.label })), onPick: (id) => api.act((e) => e.setDevice(id)) });
  const flowBox = h("div", {});
  const value = h("p", { class: "ix-flow-val", "aria-live": "polite", "data-testid": "flow-value" });
  const gas = h("p", { class: "xs muted", "data-testid": "driving-gas" });
  const confirm = finishBtn(node.confirm?.label || "Zatwierdź ustawienie", () => api.finish(), "confirm-oxygen");
  let flowGroup = null, flowFor = undefined;
  const el = h("div", { class: "ix", "data-ix": "oxygenTherapy" },
    questionBlock(node),
    h("p", { class: "overline" }, "Sposób podania"), devices.el, gas,
    h("p", { class: "overline", id: "flow-label" }, `Przepływ na reduktorze (${unit})`), value, flowBox,
    h("p", { class: "xs muted" }, node.confirm?.readjust ? "Ustawienie możesz zmieniać do zatwierdzenia." : ""),
    confirm);
  function refresh(s) {
    const w = s.interactive?.work || {};
    devices.set(w.device);
    const dev = node.devices.find((d) => d.id === w.device) || null;
    if (flowFor !== (dev?.id ?? null)) {
      flowFor = dev?.id ?? null;
      const vals = flowValues(node, dev); // wartości z pokrętła — wyłącznie z pliku scenariusza
      flowGroup = radioGroup({ label: `Przepływ tlenu, ${unit}`, testid: "flow", cols: 4, items: vals.map((v) => ({ id: v, label: String(v) })), onPick: (v) => api.act((e) => e.setFlow(v)) });
      flowBox.replaceChildren(flowGroup.el);
    }
    flowGroup.set(w.flow);
    value.textContent = w.flow == null ? "Przepływ: nie ustawiono" : `Przepływ: ${w.flow} ${unit}`;
    gas.textContent = dev?.drivingGas?.length ? `Gaz napędowy: ${dev.drivingGas.map((g) => g.label).join(" / ")}` : "";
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
  const max = node.selection?.maxItems || null;
  const counter = h("p", { class: "small", "data-testid": "drug-counter", "aria-live": "polite" });
  const filter = h("input", { class: "ix-filter", type: "search", placeholder: "Szukaj leku w torbie…", "aria-label": "Szukaj leku w torbie", "data-testid": "drug-filter" });
  const btns = (node.items || []).map((it) => ({ it, b: h("button", { class: "ix-btn", "data-testid": `drug-${it.id}`, "aria-pressed": "false", onclick: () => api.act((e) => e.pickDrug(it.id)) }, it.label) }));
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
        if (!needsDose(it)) return h("p", { class: "small" }, icon("check"), ` ${it.label}`);
        const chosen = it.doseStep.options.find((o) => o.id === d.doseId);
        return h("div", { class: "ix-dose", "data-testid": `dose-${it.id}` },
          h("p", { class: "small" }, h("b", {}, it.label)),
          chosen ? h("p", { class: "small" }, icon("check"), ` ${chosen.label}`)
            : [h("p", { class: "small", id: `dq-${it.id}` }, it.doseStep.question || "Dawka i droga podania"),
              h("div", { class: "ix-list", role: "group", "aria-labelledby": `dq-${it.id}` },
                seededOrder(it.doseStep.options, it.id).map((o) => h("button", { class: "ix-btn", "data-testid": `dose-${it.id}-${o.id}`, onclick: () => api.act((e) => e.pickDose(it.id, o.id)) }, o.label)))]);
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
    d.lost?.length ? h("p", { class: "small", "data-testid": "lost-measurements" }, h("b", {}, "Pomiary przerwane (bez wyniku): "), d.lost.join("; ")) : null,
    d.results?.length ? h("ul", { class: "small" }, d.results.map((r) => h("li", {}, h("b", {}, `${r.label}: `), r.result))) : null,
    d.findings?.length ? h("details", { class: "rv-details" }, h("summary", {}, `Osłuchane miejsca (${d.findings.length})`), h("ul", { class: "small" }, d.findings.map((f) => h("li", {}, h("b", {}, `${f.label}: `), f.finding)))) : null,
    d.answers?.length ? h("details", { class: "rv-details" }, h("summary", {}, `Odpowiedzi (${d.answers.length})`), h("ul", { class: "small" }, d.answers.map((a) => h("li", {}, h("b", {}, `${a.label} `), a.answer)))) : null,
    d.band?.explanation ? h("p", { class: "small" }, h("b", {}, "Przepływ: "), d.band.explanation) : null,
    d.device?.explanation ? h("p", { class: "small" }, h("b", {}, "Sposób podania: "), d.device.explanation) : null,
    d.schema?.explanation ? h("p", { class: "small" }, h("b", {}, "Schemat: "), d.schema.explanation) : null,
  ];
}
