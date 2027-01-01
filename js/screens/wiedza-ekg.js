/**
 * Wiedza → EKG v1 (build 0.8.5-68, gałąź testowa feature/wiedza-ekg-v1).
 * Dane: content/ekg-wiedza-v1.1.json (kopia 1:1 od Doktora House, md5 9fabc837c5acf9bb26a403cfcf6e4807).
 * 20 kart w 6 działach. Paski SVG: js/ekg-strips.js (według stripSpec każdej karty).
 * Układ jak Wiedza → Objawy (wspólne klasy obj-*): stały baner z JSON, wyszukiwarka, chipy działów zawijane w wiersze (układ D).
 * Bez kalkulatorów, bez pól na dane pacjenta, bez dawek leków i bez energii defibrylacji — UI pokazuje wyłącznie treści z JSON.
 * Pola wewnętrzne (status, reviewStatus, meta, version, date, id, order, cardType, schemaNotes, stripSpec) NIE trafiają do UI jako tekst.
 */
import { h, icon } from "../ui.js";
import { subScreen, loadJSON, loadIndex, go } from "../core.js";
import { loadAlgorytmy } from "./algorytmy.js";
import { loadObjawy, norm } from "./objawy.js";
import { ekgStrip, fitLabels } from "../ekg-strips.js";
import { mountEkgMotion, arrangeEkgHeader, ekgMotionLeaveModule } from "../ekg-motion.js";
import { isConductionCard, mountConduction, conductionControls } from "../ekg-przewodzenie.js";

export const EKG_URL = "./content/ekg-wiedza-v1.1.json";
export const EKG_PRZEWODZENIE_URL = "./content/ekg-zaburzenia-przewodzenia-v1.json";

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

let cache = null;
export async function loadEkg() {
  if (cache) return cache;
  let raw = await loadJSON(EKG_URL);
  // Zaburzenia przewodzenia (plik 1:1 od Doktora House): nowy dział po „Bloki przedsionkowo-komorowe”.
  // Różnica schematu: karty mają pole source (tekst źródła karty), a lista źródeł to sources z usedFor.
  // Obsługa w kodzie, bez zmiany pliku: źródła z obu plików łączone są bez scalania wpisów o tym samym id
  // (cytaty różnią się zakresem), a gdy karta ma source i żadne źródło jej nie wymienia, pokazujemy source.
  try {
    const extra = await loadJSON(EKG_PRZEWODZENIE_URL);
    const cats = [...raw.categories];
    const at = cats.findIndex((c) => c.id === "bloki-av");
    const add = (extra.categories || []).filter((c) => !cats.some((x) => x.id === c.id));
    cats.splice(at >= 0 ? at + 1 : cats.length, 0, ...add);
    const sources = [...(raw.sources || []), ...(extra.sources || [])];
    const cards = [...raw.cards, ...(extra.cards || []).map((c) => {
      const listed = sources.some((z) => (z.usedFor || []).includes(c.id));
      return !listed && typeof c.source === "string" && c.source.trim() ? { ...c, _sourceText: c.source } : c;
    })];
    raw = { ...raw, categories: cats, sources, cards };
  } catch {}
  const catOrder = new Map(raw.categories.map((c, i) => [c.id, i]));
  const items = [...raw.cards].sort((a, b) => (catOrder.get(a.category) - catOrder.get(b.category)) || ((a.order || 0) - (b.order || 0)));
  cache = { raw, items, byId: new Map(items.map((s) => [s.id, s])), cats: new Map(raw.categories.map((c) => [c.id, c])) };
  return cache;
}

function catVars(c) {
  if (!c) return {};
  return { "--oc-l": c.accentLight, "--ocb-l": c.bgLight, "--oc-d": c.accentDark, "--ocb-d": c.bgDark };
}
function banner(raw) {
  return h("p", { class: "obj-banner", role: "note", "data-testid": "ekg-banner" }, icon("info"), h("span", {}, raw.banner));
}
function footer(raw) {
  return h("footer", { class: "obj-footer", "data-testid": "ekg-footer" },
    h("p", { "data-testid": "ekg-p13" }, raw.p13Notice),
    h("p", { "data-testid": "ekg-disclaimer" }, raw.disclaimer),
    h("p", { "data-testid": "ekg-erc" }, raw.ercFormula));
}
function sec(cls, title, testid, ...children) {
  return h("section", { class: "obj-sec " + cls, "data-testid": testid }, h("h2", { class: "obj-sec-t" }, title), ...children);
}
const nonEmpty = (a) => Array.isArray(a) && a.length > 0;

/* ---------------- Lista ---------------- */
export async function ekgPanel() {
  const E = await loadEkg();
  const { raw, items: all } = E;
  let cat = sessionStorage.getItem("zrm-ekg-cat") || "all";
  if (cat !== "all" && !E.cats.has(cat)) cat = "all";
  let q = "";

  const blockText = (s) => (s.assessmentBlocks || []).flatMap((b) => [b.title, ...(b.items || []).flatMap((it) => [it.label, it.detail])]);
  const hay = new Map(all.map((s) => [s.id, norm([s.name, s.shortHint, ...(s.aliases || []), s.definition, ...blockText(s), E.cats.get(s.category)?.name, E.cats.get(s.category)?.chipLabel].join(" | "))]));

  const list = h("div", { class: "obj-list", "data-testid": "ekg-list" });
  const count = h("p", { class: "obj-count", "data-testid": "ekg-count", "aria-live": "polite" });

  const card = (s) => {
    const c = E.cats.get(s.category);
    return h("a", { class: "obj-card", href: "#/wiedza/ekg/" + s.id, "data-testid": "ekg-card-" + s.id, "data-cat": s.category, style: catVars(c) },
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
      const emptyBox = h("div", { class: "obj-empty-box", "data-testid": "ekg-empty-box" }, h("p", { class: "muted obj-empty", "data-testid": "ekg-empty" }, "Nic nie znaleziono. Spróbuj innego słowa."));
      if (words.length && cat !== "all") {
        const allHits = all.filter((s) => words.every((w) => hay.get(s.id).includes(w))).length;
        if (allHits) emptyBox.append(h("button", { type: "button", class: "btn btn-tonal obj-all-btn", "data-testid": "ekg-pokaz-wszystkie", onclick: () => {
          cat = "all"; sessionStorage.setItem("zrm-ekg-cat", cat);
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
    ...raw.categories.map((c) => ({ id: c.id, label: c.chipLabel, c })),
  ];
  const chips = chipDefs.map((d) => h("button", { type: "button", class: "obj-chip" + (d.id === "all" ? " all" : ""), "data-cat": d.id, "data-testid": "ekg-chip-" + d.id, "aria-pressed": String(d.id === cat), style: catVars(d.c), onclick: () => {
    cat = d.id; sessionStorage.setItem("zrm-ekg-cat", cat);
    chips.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === cat)));
    draw();
  } }, h("span", { class: "obj-chip-chk", "aria-hidden": "true" }, "✓"), d.label));
  const chipsWrap = h("div", { class: "obj-chips obj-chips-wrap ekg-chips", role: "group", "aria-label": "Filtruj zapisy EKG według działu", "data-testid": "ekg-chips" }, chips);

  const input = h("input", { type: "search", "data-testid": "ekg-szukaj", placeholder: "Szukaj zapisu EKG, np. STEMI, Mobitz, VF...", autocomplete: "off", enterkeyhint: "search", "aria-label": "Szukaj zapisu EKG" });
  const clear = h("button", { type: "button", class: "obj-clear", "aria-label": "Wyczyść wyszukiwanie", "data-testid": "ekg-clear", hidden: true, onclick: () => { input.value = ""; q = ""; clear.hidden = true; draw(); input.focus(); } }, "×");
  input.addEventListener("input", () => { q = input.value; clear.hidden = !q; draw(); });
  draw();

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
  const searchBtn = h("button", { type: "submit", class: "obj-search-btn", "aria-label": "Szukaj", "data-testid": "ekg-szukaj-btn" }, icon("search"));
  const searchForm = h("form", { class: "obj-search", role: "search", onsubmit: submitSearch }, searchBtn, input, clear);

  return h("div", { class: "stack obj-panel ekg-panel", "data-testid": "ekg-panel" },
    banner(raw),
    searchForm,
    chipsWrap,
    count,
    list,
    footer(raw));
}

/* ---------------- Karta ---------------- */
function stripFigure(card) {
  const svg = ekgStrip(card);
  if (!svg) return null;
  const fig = h("figure", { class: "ekg-fig", "data-testid": "ekg-strip", "data-strip": card.id }, svg);
  const sp = card.stripSpec || {};
  const meta = [sp.recordingType, sp.paperSpeed, sp.amplitude].filter(Boolean).join(" · ");
  if (meta) fig.append(h("figcaption", { class: "ekg-cap", "data-testid": "ekg-strip-cap" }, meta));
  requestAnimationFrame(() => { if (svg.isConnected) fitLabels(svg); });
  return fig;
}

export async function ekgDetailScreen(id) {
  const E = await loadEkg();
  const s = E.byId.get(id);
  if (!s) return go("#/wiedza/ekg");
  const { raw } = E;
  const c = E.cats.get(s.category);
  const parts = [banner(raw)];

  const conduction = isConductionCard(s.id) ? mountConduction(s) : null;
  const fig = conduction ? null : stripFigure(s);
  // EKG statyczne i ruchome (spec. Projektanta v1.1): przełącznik pod banerem, tylko dla pasków rytmu.
  const motion = fig ? mountEkgMotion(s, fig) : null;
  if (motion) parts.push(motion.controls, ...motion.notes);
  if (fig) parts.push(fig);
  // Zaburzenia przewodzenia: zapis 12-odprowadzeniowy tylko statyczny, widok Całość | Powiększenie.
  if (conduction) parts.push(h("p", { class: "ekgp-review", role: "note", "data-testid": "ekgp-weryfikacja-medyczna" }, "DO WERYFIKACJI MEDYCZNEJ"), ...conductionControls(), ...conduction.nodes);

  parts.push(sec("def", "Definicja", "ekg-definicja", h("p", {}, s.definition)));

  if (nonEmpty(s.recognitionSteps)) {
    parts.push(sec("tech", "Jak rozpoznać zapis krok po kroku", "ekg-rozpoznanie", h("ol", { class: "obj-ol" }, s.recognitionSteps.map((t) => h("li", {}, t)))));
  }

  for (const [i, b] of (s.assessmentBlocks || []).entries()) {
    parts.push(h("section", { class: "obj-sec bad-block ekg-block", "data-testid": "ekg-blok", "data-block": String(i + 1), style: catVars(c) },
      h("h2", { class: "obj-sec-t" }, b.title),
      h("ul", { class: "bad-block-list" }, (b.items || []).map((it) => h("li", { "data-testid": "ekg-blok-item" },
        it.label ? h("span", { class: "bad-block-label" }, it.label) : null,
        h("span", { class: "bad-block-detail" }, it.detail || ""))))));
  }

  if (s.clinicalMeaning) parts.push(sec("pos", "✓ Znaczenie kliniczne", "ekg-znaczenie", h("p", {}, s.clinicalMeaning)));
  if (nonEmpty(s.redFlags)) parts.push(sec("red", "⚑ Czerwone flagi w ZRM", "ekg-czerwone-flagi", h("ul", { class: "obj-ul" }, s.redFlags.map((t) => h("li", {}, t)))));
  if (nonEmpty(s.zrmPitfalls)) parts.push(sec("pit", "⚠ Pułapki i ograniczenia w ZRM", "ekg-pulapki", h("ul", { class: "obj-ul" }, s.zrmPitfalls.map((t) => h("li", {}, t)))));

  const links = [];
  try {
    const A = await loadAlgorytmy();
    for (const r of s.relatedAlgorithms || []) if (A.byId.has(r.algorithmId)) links.push(h("a", { class: "obj-link", href: "#/wiedza/algorytmy/" + r.algorithmId, "data-testid": "ekg-alg-" + r.algorithmId }, h("span", { class: "grow" }, r.title), h("span", { "aria-hidden": "true" }, "→")));
  } catch {}
  try {
    const idx = await loadIndex();
    const have = new Set((idx.scenarios || []).map((x) => x.id));
    for (const r of s.relatedScenarios || []) {
      const sid = SCENARIO_MAP[r.scenarioId] || r.scenarioId;
      if (have.has(sid)) links.push(h("a", { class: "obj-link", href: "#/scenariusz/" + sid, "data-testid": "ekg-scen" }, h("span", { class: "grow" }, r.title), h("span", { "aria-hidden": "true" }, "→")));
    }
  } catch {}
  if (links.length) parts.push(sec("rel", "Powiązane algorytmy i scenariusze", "ekg-powiazane", h("div", { class: "obj-links" }, links)));

  const rel = (s.relatedCards || []).map((x) => E.byId.get(x.cardId)).filter(Boolean);
  if (rel.length) parts.push(sec("relek", "Powiązane zapisy EKG", "ekg-powiazane-karty", h("div", { class: "obj-sim-chips" }, rel.map((x) => h("a", { class: "obj-sim", href: "#/wiedza/ekg/" + x.id, "data-testid": "ekg-rel", style: catVars(E.cats.get(x.category)) }, x.name)))));

  try {
    const O = await loadObjawy();
    const sims = (s.similarSymptoms || []).map((x) => O.byId.get(x.symptomId)).filter(Boolean);
    if (sims.length) parts.push(sec("sim", "Powiązane objawy", "ekg-objawy", h("div", { class: "obj-sim-chips" }, sims.map((x) => h("a", { class: "obj-sim", href: "#/wiedza/objawy/" + x.id, "data-testid": "ekg-sim", style: catVars(O.cats.get(x.category)) }, x.name)))));
  } catch {}

  const src = (raw.sources || []).filter((z) => (z.usedFor || []).includes(s.id));
  if (src.length) parts.push(h("section", { class: "bad-sources", "data-testid": "ekg-zrodla" }, h("h2", {}, "Źródła"), h("ul", {}, src.map((z) => h("li", {}, z.citation)))));
  else if (s._sourceText) parts.push(h("section", { class: "bad-sources", "data-testid": "ekg-zrodla" }, h("h2", {}, "Źródła"), h("p", {}, s._sourceText)));

  parts.push(footer(raw));

  const badge = h("span", { class: "obj-cat-badge", "data-testid": "ekg-cat-badge", style: catVars(c) }, c?.name || "");
  const el = subScreen("wiedza-ekg", s.name, parts, { backTo: "#/wiedza/ekg", actions: [badge], onBack: () => { sessionStorage.setItem("zrm-wiedza-seg", "ekg"); go("#/wiedza/ekg"); } });
  el.classList.add("obj-detail", "ekg-detail");
  arrangeEkgHeader(el);
  el._onLeave = () => {
    if (motion) motion.cleanup();
    if (conduction) conduction.cleanup();
    else if (!/^#\/wiedza\/ekg(\/|$|\?)/.test(location.hash)) ekgMotionLeaveModule();
  };
  if (motion) el._ekgLoopRunning = motion.loopRunning;
  return el;
}
