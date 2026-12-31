/**
 * Wiedza → Objawy kliniczne v1 (spec Projektanta spec-wiedza-objawy-v1.md v1.1), build 0.8.5-55.
 * Dane: content/objawy-wiedza-v1.2.json (kopia 1:1 od Doktora House, md5 ca77172ae77cadfa47c57469c404b883) — build 0.8.5-67:
 * 48 kart (41 dotychczasowych + GCS + 6 kart nowej kategorii „Rękoczyny”). Chipy kategorii zawsze zawijane w wiersze (układ D, bez przewijania poziomego).
 * SVG Etapu 1: content/objawy/ (19 plików + manifest, kopia 1:1 od Projektanta).
 *
 * Mapowanie SVG: JSON nie ma pola cardType ani nazwy pliku (svgAssetId to np. "svg-goldflam"), a triady i część
 * objawów nie mają svgAssetId. Dlatego plik SVG dobieramy po identyfikatorze karty przez manifest:
 *   id karty == id w manifeście                       (np. sym-goldflam)
 *   "sym-" + id z manifestu == id karty              (np. triada-becka → sym-triada-becka)
 *   aliasy pisowni/nazwy: sym-chvostek → sym-chwostek, sym-crt → sym-nawrot-wlosniczkowy
 * Karta sym-stabilnosc-miednicy ma hasAnimation: true i svgAssetId, ale nie ma pliku SVG w Etapie 1 —
 * slot ilustracji jest wtedy pomijany (bez pustej ramki) i bez odznaki animacji.
 */
import { h, icon } from "../ui.js";
import { subScreen, loadJSON, loadIndex, go } from "../core.js";
import { loadAlgorytmy } from "./algorytmy.js";

export const OBJAWY_URL = "./content/objawy-wiedza-v1.2.json";
export const SVG_DIR = "./content/objawy/";
export const MANIFEST_URL = SVG_DIR + "objawy-svg-etap1-manifest-v1.json";
const SVG_ID_ALIASES = { "sym-chvostek": "sym-chwostek", "sym-crt": "sym-nawrot-wlosniczkowy" };

// Identyfikatory scenariuszy w danych objawów ("10-kolka-nerkowa") → id scenariuszy w aplikacji.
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
  // build 0.8.5-67: karty v1.2 (np. Chwyt Rauteka) odsyłają też do kart 11 i 12
  "11-pacjent-psychiatryczny-przymus": "psychiatria-przymus-01",
  "12-triage-zdarzenie-masowe": "triage-masowe-01",
};

export const norm = (s) => String(s ?? "").toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
export const isTriad = (s) => s.category === "triady-zespoly" || Array.isArray(s.triadComponents);

let cache = null;
export async function loadObjawy() {
  if (cache) return cache;
  const [raw, manifest] = await Promise.all([loadJSON(OBJAWY_URL), loadJSON(MANIFEST_URL)]);
  const ids = new Set(raw.symptoms.map((s) => s.id));
  const svgByCard = new Map();
  for (const it of manifest.items || []) {
    const cardId = [it.id, "sym-" + it.id, SVG_ID_ALIASES[it.id]].find((c) => c && ids.has(c));
    if (cardId) svgByCard.set(cardId, it);
  }
  const byId = new Map(raw.symptoms.map((s) => [s.id, s]));
  const cats = new Map(raw.categories.map((c) => [c.id, c]));
  cache = { raw, manifest, svgByCard, byId, cats };
  return cache;
}

const TRIAD_COLORS = { accentLight: "#9e2a4b", bgLight: "#ffd9e2", accentDark: "#ff8ca8", bgDark: "#5c192d" };
function catVars(c) {
  if (!c) return {};
  // QA2: „Triady i zespoły” w kolorach specyfikacji v1.1 (JSON ma #a33b20 — plik danych zostaje 1:1, nadpisanie tylko w UI).
  const k = c.id === "triady-zespoly" ? TRIAD_COLORS : c;
  return { "--oc-l": k.accentLight, "--ocb-l": k.bgLight, "--oc-d": k.accentDark, "--ocb-d": k.bgDark };
}

function banner(raw) {
  return h("p", { class: "obj-banner", role: "note", "data-testid": "obj-banner" }, icon("info"), h("span", {}, raw.banner));
}
function footer(raw) {
  return h("footer", { class: "obj-footer", "data-testid": "obj-footer" },
    h("p", { "data-testid": "obj-p13" }, raw.p13Notice),
    h("p", {}, raw.disclaimer),
    h("p", { "data-testid": "obj-erc" }, raw.ercFormula));
}

/* ---------------- Lista ---------------- */
export async function objawyPanel() {
  const O = await loadObjawy();
  const { raw } = O;
  const all = raw.symptoms;
  let cat = sessionStorage.getItem("zrm-obj-cat") || "all";
  if (cat !== "all" && !O.cats.has(cat)) cat = "all";
  let q = "";

  const hay = new Map(all.map((s) => [s.id, norm([s.name, s.shortHint, ...(s.aliases || []), s.definition, ...((s.triadComponents || []).map((t) => t.title)), O.cats.get(s.category)?.name].join(" | "))]));

  const list = h("div", { class: "obj-list", "data-testid": "obj-list" });
  const count = h("p", { class: "obj-count", "data-testid": "obj-count", "aria-live": "polite" });

  const card = (s) => {
    const c = O.cats.get(s.category);
    const svg = O.svgByCard.get(s.id);
    const triad = isTriad(s);
    const badge = triad ? "△ Schemat triady" : svg ? "▶ Animacja SVG" : null;
    return h("a", { class: "obj-card", href: "#/wiedza/objawy/" + s.id, "data-testid": "obj-card-" + s.id, "data-cat": s.category, style: catVars(c) },
      h("span", { class: "obj-card-body" },
        h("span", { class: "obj-card-top" },
          h("span", { class: "obj-card-name" }, s.name),
          badge ? h("span", { class: "obj-badge" + (triad ? " triad" : ""), "data-testid": "obj-badge" }, badge) : null),
        h("span", { class: "obj-card-hint" }, s.shortHint),
        h("span", { class: "obj-card-cat" }, h("span", {}, c?.name || ""), h("span", { "aria-hidden": "true" }, "→"))));
  };

  const draw = () => {
    const words = norm(q).split(" ").filter(Boolean);
    const inCat = cat === "all" ? all : all.filter((s) => s.category === cat);
    const items = words.length ? inCat.filter((s) => words.every((w) => hay.get(s.id).includes(w))) : inCat;
    const n = items.length;
    count.textContent = words.length ? `${n} ${n === 1 ? "wynik" : n >= 2 && n <= 4 ? "wyniki" : "wyników"}` : "";
    count.hidden = !words.length;
    if (items.length) list.replaceChildren(...items.map(card));
    else {
      // Build 0.8.5-70: gdy wybrany dział nie ma trafień, a w „Wszystkie” są — przycisk przełączenia na „Wszystkie”.
      const emptyBox = h("div", { class: "obj-empty-box", "data-testid": "obj-empty-box" }, h("p", { class: "muted obj-empty", "data-testid": "obj-empty" }, "Nic nie znaleziono. Spróbuj innego słowa."));
      if (words.length && cat !== "all") {
        const allHits = all.filter((s) => words.every((w) => hay.get(s.id).includes(w))).length;
        if (allHits) emptyBox.append(h("button", { type: "button", class: "btn btn-tonal obj-all-btn", "data-testid": "obj-pokaz-wszystkie", onclick: () => {
          cat = "all"; sessionStorage.setItem("zrm-obj-cat", cat);
          chips.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === cat)));
          draw();
          list.querySelector(".obj-card")?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        } }, "Pokaż wyniki ze wszystkich działów (" + allHits + ")"));
      }
      list.replaceChildren(emptyBox);
    }
  };

  const chipDefs = [{ id: "all", label: `Wszystkie (${all.length})` }, ...raw.categories.map((c) => ({ id: c.id, label: c.chipLabel, c }))];
  const chips = chipDefs.map((d) => h("button", { type: "button", class: "obj-chip" + (d.id === "all" ? " all" : ""), "data-cat": d.id, "data-testid": "obj-chip-" + d.id, "aria-pressed": String(d.id === cat), style: catVars(d.c), onclick: () => {
    cat = d.id; sessionStorage.setItem("zrm-obj-cat", cat);
    chips.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === cat)));
    draw();
  } }, h("span", { class: "obj-chip-chk", "aria-hidden": "true" }, "✓"), d.label));
  // Układ D (decyzja Michała): chipy kategorii zawsze zawijają się w wiersze — bez poziomego przewijania, także przy 7 kategoriach.
  const chipsWrap = h("div", { class: "obj-chips obj-chips-wrap", role: "group", "aria-label": "Filtruj objawy według kategorii", "data-testid": "obj-chips" }, chips);

  const input = h("input", { type: "search", "data-testid": "obj-szukaj", placeholder: "Szukaj objawu lub triady, np. Goldflam, Kernig, Becka...", autocomplete: "off", enterkeyhint: "search", "aria-label": "Szukaj objawu lub triady" });
  const clear = h("button", { type: "button", class: "obj-clear", "aria-label": "Wyczyść wyszukiwanie", "data-testid": "obj-clear", hidden: true, onclick: () => { input.value = ""; q = ""; clear.hidden = true; draw(); input.focus(); } }, "×");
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
  const searchBtn = h("button", { type: "submit", class: "obj-search-btn", "aria-label": "Szukaj", "data-testid": "obj-szukaj-btn" }, icon("search"));
  const searchForm = h("form", { class: "obj-search", role: "search", onsubmit: submitSearch }, searchBtn, input, clear);

  return h("div", { class: "stack obj-panel", "data-testid": "obj-panel" },
    banner(raw),
    searchForm,
    chipsWrap,
    count,
    list,
    footer(raw));
}

/* ---------------- Schemat SVG ---------------- */
const svgTextCache = new Map();
async function fetchSvg(file) {
  if (!svgTextCache.has(file)) svgTextCache.set(file, fetch(SVG_DIR + file).then((r) => { if (!r.ok) throw new Error("svg " + r.status); return r.text(); }));
  return svgTextCache.get(file);
}

async function svgFigure(s, item) {
  let text;
  try { text = await fetchSvg(item.file); } catch { return null; }
  // triada-smierci-v1.svg zawiera nieescapowane „<” w tekście („(< 35°C)”) — plik zostaje 1:1,
  // a przed parsowaniem XML poprawiamy w pamięci tylko takie „<”, które nie zaczynają znacznika.
  const safe = text.replace(/<(?![A-Za-z\/!?])/g, "&lt;");
  const doc = new DOMParser().parseFromString(safe, "image/svg+xml");
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) return null;
  svg.removeAttribute("width"); svg.removeAttribute("height");
  svg.setAttribute("focusable", "false");
  const node = document.importNode(svg, true);
  // Napisy interfejsu bez strzałek; pliki SVG od Projektanta pozostają bez zmian.
  for (const el of node.querySelectorAll("text")) {
    if (el.children.length) continue;
    const original = el.textContent;
    if (original.startsWith("KROK 1 → 2 · ")) {
      el.textContent = original.replace("KROK 1 → 2 · ", "KROK 1, POTEM 2 · ");
      const badge = el.previousElementSibling;
      if (badge && badge.localName === "rect") {
        const width = Number(badge.getAttribute("width"));
        if (Number.isFinite(width)) {
          const extra = 30;
          badge.setAttribute("width", String(width + extra));
          el.setAttribute("x", String(Number(el.getAttribute("x")) + extra / 2));
        }
      }
    } else if (original === "2. Głęboki wdech →") {
      el.textContent = "2. Głęboki wdech, potem";
    }
  }
  const animated = item.cardType === "symptom" && Boolean(node.querySelector("[data-step]"));
  const fig = h("figure", { class: "obj-svg-fig", "data-testid": "obj-svg", "data-svg-file": item.file });
  const canvas = h("div", { class: "obj-svg" }, node);
  fig.append(canvas);
  if (!animated) return { fig };

  const steps = Array.isArray(s.svgSteps) && s.svgSteps.length === 2 ? s.svgSteps : null;
  const label = (n) => (steps ? steps[n - 1].buttonLabel : (n === 1 ? item.step1Label : item.step2Label)) || ("Krok " + n);
  const aria = (n) => (steps && steps[n - 1].ariaDescription) || label(n);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let step = reduce ? 2 : 1;
  let playing = !reduce;
  let timer = null;
  const live = h("p", { class: "sr-only", "aria-live": "polite", "data-testid": "obj-svg-live" });
  const stepBtns = [1, 2].map((n) => h("button", { type: "button", class: "obj-step-btn", "data-step-btn": String(n), "data-testid": "obj-step-" + n, "aria-pressed": "false", onclick: () => { pause(); setStep(n); } }, label(n)));
  const playBtn = h("button", { type: "button", class: "obj-play-btn", "data-testid": "obj-play", onclick: () => { if (playing) pause(); else play(); } });
  const apply = () => {
    canvas.setAttribute("data-active-step", String(step));
    stepBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(i + 1 === step)));
    playBtn.textContent = playing ? "❚❚ Pauza" : "▶ Odtwórz";
    playBtn.setAttribute("aria-label", playing ? "Pauza animacji" : "Odtwórz animację");
    live.textContent = aria(step);
  };
  const setStep = (n) => { step = n; apply(); };
  const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };
  const pause = () => { playing = false; stopTimer(); apply(); };
  const play = () => {
    playing = true; stopTimer();
    timer = setInterval(() => { if (!fig.isConnected) { stopTimer(); return; } setStep(step === 1 ? 2 : 1); }, 2400);
    apply();
  };
  fig.append(h("div", { class: "obj-svg-controls", role: "group", "aria-label": "Kroki schematu" }, ...stepBtns, playBtn), live);
  if (playing) play(); else apply();
  return { fig };
}

/* ---------------- Karta ---------------- */
function sec(cls, title, testid, ...children) {
  return h("section", { class: "obj-sec " + cls, "data-testid": testid }, h("h2", { class: "obj-sec-t" }, title), ...children);
}

export async function objawDetailScreen(id) {
  const O = await loadObjawy();
  const s = O.byId.get(id);
  if (!s) return go("#/wiedza/objawy");
  const { raw } = O;
  const c = O.cats.get(s.category);
  const triad = isTriad(s);
  const parts = [];
  parts.push(banner(raw));

  const item = O.svgByCard.get(s.id);
  if (item) {
    const figCtl = await svgFigure(s, item);
    if (figCtl) parts.push(figCtl.fig);
  }

  parts.push(sec("def", "Definicja", "obj-definicja", h("p", {}, s.definition)));

  if (triad) {
    const comps = (s.triadComponents || []).slice(0, 3);
    parts.push(sec("triad", "Składowe triady", "obj-triad-components",
      h("ol", { class: "obj-triad-list" }, comps.map((t, i) => h("li", { "data-testid": "obj-triad-comp" },
        h("span", { class: "obj-num", "aria-hidden": "true" }, String(t.order || i + 1)),
        h("span", { class: "grow" }, h("b", { class: "obj-triad-title" }, t.title), h("span", { class: "obj-triad-detail" }, t.detail || t.zrmMechanism || "")))))));
  } else if (Array.isArray(s.techniqueSteps) && s.techniqueSteps.length) {
    parts.push(sec("tech", "Technika badania krok po kroku", "obj-technika", h("ol", { class: "obj-ol" }, s.techniqueSteps.map((t) => h("li", {}, t)))));
  }

  if (!triad && Array.isArray(s.doNotExamine) && s.doNotExamine.length) {
    parts.push(sec("dont", "⛔ Kiedy NIE badać", "obj-nie-badac", h("ul", { class: "obj-ul" }, s.doNotExamine.map((t) => h("li", {}, t)))));
  }

  if (s.positiveMeaning) {
    parts.push(sec("pos", triad ? "✓ Znaczenie kliniczne" : "✓ Znaczenie dodatniego wyniku", "obj-positive", h("p", {}, s.positiveMeaning)));
  }
  if (Array.isArray(s.zrmPitfalls) && s.zrmPitfalls.length) {
    parts.push(sec("pit", "⚠ Pułapki i ograniczenia w ZRM", "obj-pulapki", h("ul", { class: "obj-ul" }, s.zrmPitfalls.map((t) => h("li", {}, t)))));
  }

  const links = [];
  try {
    const A = await loadAlgorytmy();
    for (const r of s.relatedAlgorithms || []) if (A.byId.has(r.algorithmId)) links.push(h("a", { class: "obj-link", href: "#/wiedza/algorytmy/" + r.algorithmId, "data-testid": "obj-alg-" + r.algorithmId }, h("span", { class: "grow" }, r.title), h("span", { "aria-hidden": "true" }, "→")));
  } catch {}
  try {
    const idx = await loadIndex();
    const have = new Set((idx.scenarios || []).map((x) => x.id));
    for (const r of s.relatedScenarios || []) {
      const sid = SCENARIO_MAP[r.scenarioId] || r.scenarioId;
      if (have.has(sid)) links.push(h("a", { class: "obj-link", href: "#/scenariusz/" + sid, "data-testid": "obj-scen" }, h("span", { class: "grow" }, r.title), h("span", { "aria-hidden": "true" }, "→")));
    }
  } catch {}
  if (links.length) parts.push(sec("rel", "Powiązane algorytmy i scenariusze", "obj-powiazane", h("div", { class: "obj-links" }, links)));

  const sims = (s.similarSymptoms || []).map((x) => O.byId.get(x.symptomId)).filter(Boolean);
  if (sims.length) parts.push(sec("sim", "Sprawdź też podobne", "obj-podobne", h("div", { class: "obj-sim-chips" }, sims.map((x) => h("a", { class: "obj-sim", href: "#/wiedza/objawy/" + x.id, "data-testid": "obj-sim", style: catVars(O.cats.get(x.category)) }, x.name)))));

  parts.push(footer(raw));

  const badge = h("span", { class: "obj-cat-badge", "data-testid": "obj-cat-badge", style: catVars(c) }, c?.name || "");
  const el = subScreen("wiedza-objaw", s.name, parts, { backTo: "#/wiedza/objawy", actions: [badge], onBack: () => { sessionStorage.setItem("zrm-wiedza-seg", "objawy"); go("#/wiedza/objawy"); } });
  el.classList.add("obj-detail");
  return el;
}
