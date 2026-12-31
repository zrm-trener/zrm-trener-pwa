/**
 * Wiedza → Badania v1 (build 0.8.5-67, gałąź testowa feature/wiedza-objawy-v1-2-badania-v1).
 * Dane: content/badania-wiedza-v1.1.json (kopia 1:1 od Doktora House, md5 8b28ba158c004f34e40c644f56bb8248).
 * 10 kart w 2 działach: badanie-neurologiczne (6) + badanie-brzucha (4). Karty tekstowe (hasAnimation: false).
 * Układ jak Wiedza → Objawy (wspólne klasy obj-*): stały baner z JSON, wyszukiwarka, chipy działów zawijane w wiersze (układ D).
 * Bez kalkulatorów, bez pól na dane pacjenta, bez dawek leków — UI pokazuje wyłącznie treści z JSON.
 * Pola wewnętrzne (status, reviewStatus, meta.reviewer, version, date, id, order, cardType, schemaNotes) NIE trafiają do UI.
 */
import { h, icon } from "../ui.js";
import { subScreen, loadJSON, loadIndex, go } from "../core.js";
import { loadAlgorytmy } from "./algorytmy.js";
import { loadObjawy, norm } from "./objawy.js";

export const BADANIA_URL = "./content/badania-wiedza-v1.1.json";

// Identyfikatory scenariuszy w danych badań ("12-triage-zdarzenie-masowe") → id scenariuszy w aplikacji.
const SCENARIO_MAP = {
  "01-nzk-vf": "nzk-vf-01",
  "02-anafilaksja": "anafilaksja-01",
  "03-hipoglikemia": "hipoglikemia-01",
  "04-stemi-dolny": "stemi-dolny-01",
  "05-stan-padaczkowy": "stan-padaczkowy-01",
  "06-pediatria-nzk-vf": "pediatria-nzk-vf-01",
  "07-wstrzas-krwotoczny": "wstrzas-krwotoczny-01",
  "08-przedawkowanie-opioidow": "opioidy-01",
  "09-zaostrzenie-pochp": "pochp-01",
  "10-kolka-nerkowa": "kolka-01",
  "11-pacjent-psychiatryczny-przymus": "psychiatria-przymus-01",
  "12-triage-zdarzenie-masowe": "triage-masowe-01",
};

// Etykiety filtrów działów wg zlecenia: „Badanie neurologiczne (6)”, „Badanie brzucha (4)”.
const CHIP_LABELS = { "badanie-neurologiczne": "Badanie neurologiczne", "badanie-brzucha": "Badanie brzucha" };

let cache = null;
export async function loadBadania() {
  if (cache) return cache;
  const raw = await loadJSON(BADANIA_URL);
  const catOrder = new Map(raw.categories.map((c, i) => [c.id, i]));
  const items = [...raw.examinations].sort((a, b) => (catOrder.get(a.category) - catOrder.get(b.category)) || ((a.order || 0) - (b.order || 0)));
  const byId = new Map(items.map((s) => [s.id, s]));
  const cats = new Map(raw.categories.map((c) => [c.id, c]));
  cache = { raw, items, byId, cats };
  return cache;
}

function catVars(c) {
  if (!c) return {};
  return { "--oc-l": c.accentLight, "--ocb-l": c.bgLight, "--oc-d": c.accentDark, "--ocb-d": c.bgDark };
}
function banner(raw) {
  return h("p", { class: "obj-banner", role: "note", "data-testid": "bad-banner" }, icon("info"), h("span", {}, raw.banner));
}
function footer(raw) {
  return h("footer", { class: "obj-footer", "data-testid": "bad-footer" },
    h("p", { "data-testid": "bad-p13" }, raw.p13Notice),
    h("p", { "data-testid": "bad-disclaimer" }, raw.disclaimer),
    h("p", { "data-testid": "bad-erc" }, raw.ercFormula));
}
function sec(cls, title, testid, ...children) {
  return h("section", { class: "obj-sec " + cls, "data-testid": testid }, h("h2", { class: "obj-sec-t" }, title), ...children);
}
const nonEmpty = (a) => Array.isArray(a) && a.length > 0;

/* ---------------- Lista ---------------- */
export async function badaniaPanel() {
  const B = await loadBadania();
  const { raw, items: all } = B;
  let cat = sessionStorage.getItem("zrm-bad-cat") || "all";
  if (cat !== "all" && !B.cats.has(cat)) cat = "all";
  let q = "";

  const blockText = (s) => (s.assessmentBlocks || []).flatMap((b) => [b.title, ...(b.items || []).flatMap((it) => [it.label, it.detail])]);
  const hay = new Map(all.map((s) => [s.id, norm([s.name, s.shortHint, ...(s.aliases || []), s.definition, ...blockText(s), B.cats.get(s.category)?.name].join(" | "))]));

  const list = h("div", { class: "obj-list", "data-testid": "bad-list" });
  const count = h("p", { class: "obj-count", "data-testid": "bad-count", "aria-live": "polite" });

  const card = (s) => {
    const c = B.cats.get(s.category);
    return h("a", { class: "obj-card", href: "#/wiedza/badania/" + s.id, "data-testid": "bad-card-" + s.id, "data-cat": s.category, style: catVars(c) },
      h("span", { class: "obj-card-body" },
        h("span", { class: "obj-card-top" }, h("span", { class: "obj-card-name" }, s.name)),
        h("span", { class: "obj-card-hint" }, s.shortHint),
        h("span", { class: "obj-card-cat" }, h("span", {}, c?.name || ""), h("span", { "aria-hidden": "true" }, "→"))));
  };

  const draw = () => {
    const words = norm(q).split(" ").filter(Boolean);
    const inCat = cat === "all" ? all : all.filter((s) => s.category === cat);
    const found = words.length ? inCat.filter((s) => words.every((w) => hay.get(s.id).includes(w))) : inCat;
    const n = found.length;
    count.textContent = words.length ? n + " " + (n === 1 ? "wynik" : n >= 2 && n <= 4 ? "wyniki" : "wyników") : "";
    count.hidden = !words.length;
    if (found.length) list.replaceChildren(...found.map(card));
    else {
      // Build 0.8.5-70: gdy wybrany dział nie ma trafień, a w „Wszystkie” są — przycisk przełączenia na „Wszystkie”.
      const emptyBox = h("div", { class: "obj-empty-box", "data-testid": "bad-empty-box" }, h("p", { class: "muted obj-empty", "data-testid": "bad-empty" }, "Nic nie znaleziono. Spróbuj innego słowa."));
      if (words.length && cat !== "all") {
        const allHits = all.filter((s) => words.every((w) => hay.get(s.id).includes(w))).length;
        if (allHits) emptyBox.append(h("button", { type: "button", class: "btn btn-tonal obj-all-btn", "data-testid": "bad-pokaz-wszystkie", onclick: () => {
          cat = "all"; sessionStorage.setItem("zrm-bad-cat", cat);
          chips.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === cat)));
          draw();
          list.querySelector(".obj-card")?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        } }, "Pokaż wyniki ze wszystkich działów (" + allHits + ")"));
      }
      list.replaceChildren(emptyBox);
    }
  };

  const chipDefs = [
    { id: "all", label: "Wszystkie (" + all.length + ")" },
    ...raw.categories.map((c) => ({ id: c.id, label: (CHIP_LABELS[c.id] || c.name) + " (" + all.filter((s) => s.category === c.id).length + ")", c })),
  ];
  const chips = chipDefs.map((d) => h("button", { type: "button", class: "obj-chip" + (d.id === "all" ? " all" : ""), "data-cat": d.id, "data-testid": "bad-chip-" + d.id, "aria-pressed": String(d.id === cat), style: catVars(d.c), onclick: () => {
    cat = d.id; sessionStorage.setItem("zrm-bad-cat", cat);
    chips.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === cat)));
    draw();
  } }, h("span", { class: "obj-chip-chk", "aria-hidden": "true" }, "✓"), d.label));
  const chipsWrap = h("div", { class: "obj-chips obj-chips-wrap", role: "group", "aria-label": "Filtruj badania według działu", "data-testid": "bad-chips" }, chips);

  const input = h("input", { type: "search", "data-testid": "bad-szukaj", placeholder: "Szukaj badania, np. źrenice, GCS, palpacja...", autocomplete: "off", enterkeyhint: "search", "aria-label": "Szukaj badania" });
  const clear = h("button", { type: "button", class: "obj-clear", "aria-label": "Wyczyść wyszukiwanie", "data-testid": "bad-clear", hidden: true, onclick: () => { input.value = ""; q = ""; clear.hidden = true; draw(); input.focus(); } }, "×");
  input.addEventListener("input", () => { q = input.value; clear.hidden = !q; draw(); });
  draw();

  const sources = nonEmpty(raw.sources)
    ? h("section", { class: "bad-sources", "data-testid": "bad-zrodla" }, h("h2", {}, "Źródła"), h("ul", {}, raw.sources.map((z) => h("li", {}, z.citation))))
    : null;

  // Build 0.8.5-70: lupka jako przycisk „Szukaj” w formularzu — tapnięcie lupki przy pustym polu otwiera klawiaturę,
  // a po wpisaniu frazy (lub klawisz Szukaj/Enter na klawiaturze) zatwierdza wyszukiwanie, chowa klawiaturę i pokazuje wyniki.
  const submitSearch = (e) => {
    e.preventDefault();
    q = input.value;
    if (!input.value.trim()) { input.focus(); return; }
    draw();
    input.blur();
    list.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const searchBtn = h("button", { type: "submit", class: "obj-search-btn", "aria-label": "Szukaj", "data-testid": "bad-szukaj-btn" }, icon("search"));
  const searchForm = h("form", { class: "obj-search", role: "search", onsubmit: submitSearch }, searchBtn, input, clear);

  return h("div", { class: "stack obj-panel bad-panel", "data-testid": "bad-panel" },
    banner(raw),
    searchForm,
    chipsWrap,
    count,
    list,
    sources,
    footer(raw));
}

/* ---------------- Karta ---------------- */
export async function badanieDetailScreen(id) {
  const B = await loadBadania();
  const s = B.byId.get(id);
  if (!s) return go("#/wiedza/badania");
  const { raw } = B;
  const c = B.cats.get(s.category);
  const parts = [banner(raw)];

  parts.push(sec("def", "Definicja", "bad-definicja", h("p", {}, s.definition)));

  if (nonEmpty(s.techniqueSteps)) {
    parts.push(sec("tech", "Technika badania krok po kroku", "bad-technika", h("ol", { class: "obj-ol" }, s.techniqueSteps.map((t) => h("li", {}, t)))));
  }

  for (const [i, b] of (s.assessmentBlocks || []).entries()) {
    parts.push(h("section", { class: "obj-sec bad-block", "data-testid": "bad-blok", "data-block": String(i + 1), style: catVars(c) },
      h("h2", { class: "obj-sec-t" }, b.title),
      h("ul", { class: "bad-block-list" }, (b.items || []).map((it) => h("li", { "data-testid": "bad-blok-item" },
        it.label ? h("span", { class: "bad-block-label" }, it.label) : null,
        h("span", { class: "bad-block-detail" }, it.detail || ""))))));
  }

  if (nonEmpty(s.doNotExamine)) {
    parts.push(sec("dont", "⛔ Kiedy NIE badać", "bad-nie-badac", h("ul", { class: "obj-ul" }, s.doNotExamine.map((t) => h("li", {}, t)))));
  }
  if (s.positiveMeaning) {
    parts.push(sec("pos", "✓ Znaczenie wyniku", "bad-znaczenie", h("p", {}, s.positiveMeaning)));
  }
  if (nonEmpty(s.redFlags)) {
    parts.push(sec("red", "⚑ Czerwone flagi w ZRM", "bad-czerwone-flagi", h("ul", { class: "obj-ul" }, s.redFlags.map((t) => h("li", {}, t)))));
  }
  if (nonEmpty(s.zrmPitfalls)) {
    parts.push(sec("pit", "⚠ Pułapki i ograniczenia w ZRM", "bad-pulapki", h("ul", { class: "obj-ul" }, s.zrmPitfalls.map((t) => h("li", {}, t)))));
  }

  const links = [];
  try {
    const A = await loadAlgorytmy();
    for (const r of s.relatedAlgorithms || []) if (A.byId.has(r.algorithmId)) links.push(h("a", { class: "obj-link", href: "#/wiedza/algorytmy/" + r.algorithmId, "data-testid": "bad-alg-" + r.algorithmId }, h("span", { class: "grow" }, r.title), h("span", { "aria-hidden": "true" }, "→")));
  } catch {}
  try {
    const idx = await loadIndex();
    const have = new Set((idx.scenarios || []).map((x) => x.id));
    for (const r of s.relatedScenarios || []) {
      const sid = SCENARIO_MAP[r.scenarioId] || r.scenarioId;
      if (have.has(sid)) links.push(h("a", { class: "obj-link", href: "#/scenariusz/" + sid, "data-testid": "bad-scen" }, h("span", { class: "grow" }, r.title), h("span", { "aria-hidden": "true" }, "→")));
    }
  } catch {}
  if (links.length) parts.push(sec("rel", "Powiązane algorytmy i scenariusze", "bad-powiazane", h("div", { class: "obj-links" }, links)));

  const rel = (s.relatedExaminations || []).map((x) => B.byId.get(x.examinationId)).filter(Boolean);
  if (rel.length) parts.push(sec("relbad", "Powiązane badania", "bad-powiazane-badania", h("div", { class: "obj-sim-chips" }, rel.map((x) => h("a", { class: "obj-sim", href: "#/wiedza/badania/" + x.id, "data-testid": "bad-rel", style: catVars(B.cats.get(x.category)) }, x.name)))));

  try {
    const O = await loadObjawy();
    const sims = (s.similarSymptoms || []).map((x) => O.byId.get(x.symptomId)).filter(Boolean);
    if (sims.length) parts.push(sec("sim", "Powiązane objawy", "bad-objawy", h("div", { class: "obj-sim-chips" }, sims.map((x) => h("a", { class: "obj-sim", href: "#/wiedza/objawy/" + x.id, "data-testid": "bad-sim", style: catVars(O.cats.get(x.category)) }, x.name)))));
  } catch {}

  parts.push(footer(raw));

  const badge = h("span", { class: "obj-cat-badge", "data-testid": "bad-cat-badge", style: catVars(c) }, c?.name || "");
  const el = subScreen("wiedza-badanie", s.name, parts, { backTo: "#/wiedza/badania", actions: [badge], onBack: () => { sessionStorage.setItem("zrm-wiedza-seg", "badania"); go("#/wiedza/badania"); } });
  el.classList.add("obj-detail", "bad-detail");
  return el;
}
