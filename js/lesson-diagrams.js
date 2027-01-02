/**
 * Schematy i karty lekcji z paczki Projektanta (build 0.8.5-100).
 * Treść: schemat badania urazowego v1.1 (JSON Doktora House'a, skopiowany 1:1),
 * karty HT I–IV (struktura danych z hipotermia-stopnie-v1.1.md Projektanta)
 * i schemat ECLS (SVG Projektanta). Pliki content/nauka-urazy-*.json bez zmian.
 */
import { h } from "./ui.js";
import { effectiveMode } from "./theme.js";
import { getState } from "./storage.js";

// KONFIGURACJA MIEJSC PODPIĘCIA
export const TRAUMA_SCHEMA = {
  pathId: "urazy",
  lessonId: "l1",
  // Po wszystkich sekcjach lekcji, przed przyciskiem pytań kontrolnych.
  file: "./content/schemat-badania-urazowego-v1.1.json",
  light: "ilustracje/schemat-badania-urazowego-jasny-v1.1.svg",
  dark: "ilustracje/schemat-badania-urazowego-ciemny-v1.1.svg",
  width: 360,
  height: 2546,
  // Widoczna część osadzonej grafiki: bez tytułu i banerów (u góry i na dole).
  // Legenda czerwonych flag i treść medyczna pozostają widoczne.
  crop: [111, 2458],
  alt: "Schemat badania pacjenta po urazie",
};

export const HYPOTHERMIA_CARDS = {
  "version": "1.1",
  "lessonId": "als/l13",
  "status": "Treść do weryfikacji",
  "banner": "Treść do weryfikacji · Materiał edukacyjny, nie do użytku przy pacjencie",
  "labels": {
    "classic": "Orientacyjna temp. głęboka (klasyczna skala, jeśli zmierzona)",
    "revised": "Zmodyfikowany system szwajcarski",
    "consciousness": "Stan świadomości (AVPU / GCS)",
    "arrestRisk": "Ryzyko NZK (Revised Swiss System)",
    "vitalSigns": "Oznaki życia",
    "emsAction": "Główne działanie ZRM"
  },
  "cards": [
    {
      "id": "ht-1",
      "order": 1,
      "stage": "HT I",
      "severity": "łagodna",
      "classic": {
        "coreTemperature": "poniżej 35°C do 32°C włącznie"
      },
      "revised": {
        "consciousness": "A — przytomny (GCS 15)",
        "arrestRisk": {
          "label": "Niskie",
          "colorToken": "ht-1"
        }
      },
      "vitalSigns": "Obecne",
      "emsAction": "Ciepłe otoczenie, sucha odzież, izolacja, ciepłe słodkie napoje, ruch jeśli bez urazu; oceń czynniki ryzyka bliskiego NZK (→ ECLS?)"
    },
    {
      "id": "ht-2",
      "order": 2,
      "stage": "HT II",
      "severity": "umiarkowana",
      "classic": {
        "coreTemperature": "poniżej 32°C do 28°C włącznie"
      },
      "revised": {
        "consciousness": "V — reakcja na głos / splątany (GCS 9–14)",
        "arrestRisk": {
          "label": "Umiarkowane",
          "colorToken": "ht-2"
        }
      },
      "vitalSigns": "Obecne",
      "emsAction": "Pozycja pozioma, delikatne przenoszenie, izolacja + aktywne ogrzewanie tułowia; oceń czynniki ryzyka bliskiego NZK (→ ECLS?)"
    },
    {
      "id": "ht-3",
      "order": 3,
      "stage": "HT III",
      "severity": "ciężka",
      "classic": {
        "coreTemperature": "poniżej 28°C"
      },
      "revised": {
        "consciousness": "P lub U (GCS <9)",
        "arrestRisk": {
          "label": "Wysokie",
          "colorToken": "ht-3"
        }
      },
      "vitalSigns": "Obecne (często skrajnie wolne)",
      "emsAction": "Pozycja pozioma, ocena oznak życia do 60 s, izolacja, ochrona przed rescue collapse, oceń czynniki ryzyka bliskiego NZK (→ ECLS?)"
    },
    {
      "id": "ht-4",
      "order": 4,
      "stage": "HT IV",
      "severity": "ciężka / NZK",
      "classic": {
        "coreTemperature": "Zmienna"
      },
      "revised": {
        "consciousness": "U — nieprzytomny",
        "arrestRisk": {
          "label": "Hipotermiczne NZK",
          "colorToken": "ht-4"
        }
      },
      "vitalSigns": "Brak (po ocenie do 60 s + EKG)",
      "emsAction": "Sprawdź wyjątki; jeśli ich brak — ciągła RKO (rozważ mechaniczną), maks. 3 defibrylacje <30°C, bezpośredni transport do ośrodka ECLS (≤6 h)"
    }
  ],
  "notes": [
    {
      "type": "przypis",
      "text": "Dreszcze nie definiują stopnia, ale ich obecność zwykle wskazuje na temp. >30°C. Uraz, zatrucie lub asfiksja mogą obniżać AVPU niezależnie od temperatury."
    },
    {
      "type": "czynniki-ryzyka-ecls",
      "appliesTo": [
        "ht-1",
        "ht-2",
        "ht-3"
      ],
      "text": "U każdego pacjenta z oznakami życia (HT I–III) oceń czynniki ryzyka bliskiego NZK: HR <45/min, SBP <90 mmHg, niestabilność krążenia lub arytmia komorowa, temperatura głęboka <30°C (młodzi zdrowi) lub <32°C (starsi/wielochorobowi). Przy co najmniej jednym czynniku — bezpośredni transport do ośrodka ECLS (≤6 h).",
      "factors": [
        "HR <45/min",
        "SBP <90 mmHg",
        "niestabilność krążenia lub arytmia komorowa",
        "temperatura głęboka <30°C (młodzi zdrowi) lub <32°C (starsi/wielochorobowi)"
      ],
      "minimumFactors": 1
    },
    {
      "type": "ht-iv",
      "text": "HT IV zależy od braku oznak życia, a nie od temperatury: ryzyko NZK rośnie poniżej 30°C, ale niektórzy pacjenci zachowują oznaki życia nawet poniżej 24°C."
    }
  ],
  "colorTokens": {
    "ht-1": {
      "background": "#D8EEFA",
      "text": "#10233D"
    },
    "ht-2": {
      "background": "#A3D1EE",
      "text": "#10233D"
    },
    "ht-3": {
      "background": "#35679F",
      "text": "#FFFFFF"
    },
    "ht-4": {
      "background": "#1F2A6B",
      "text": "#FFFFFF"
    }
  },
  "source": "Opracowanie własne oparte na wytycznych ERC 2025; ERC i Polska Rada Resuscytacji (PRC) nie zatwierdziły tego materiału (ICAR MedCom / Revised Swiss System).",
  "sourceStatus": "Materiał edukacyjny — Treść do weryfikacji.",
  "cardsAlt": "Klasyfikacja hipotermii przypadkowej HT I–IV według klasycznej skali szwajcarskiej i zmodyfikowanego systemu szwajcarskiego: temperatura, świadomość, oznaki życia, ryzyko NZK i działanie ZRM. U każdego pacjenta w HT I–III należy ocenić czynniki ryzyka bliskiego NZK przed decyzją o transporcie do ECLS.",
  "cardsTitle": "Klasyfikacja hipotermii przypadkowej (ERC 2025 / Revised Swiss System) — HT I–IV"
};

export const HYPOTHERMIA_PLACEMENT = {
  pathId: "als",
  lessonId: "l13",
  // Karty HT I–IV po sekcji 1 (klasyfikacja), schemat ECLS po sekcji 4 (transport do ECLS).
  cardsAfterSection: 0,
  eclsAfterSection: 3,
  cardsAlt: "Klasyfikacja hipotermii przypadkowej HT I–IV według klasycznej skali szwajcarskiej i zmodyfikowanego systemu szwajcarskiego: temperatura, świadomość, oznaki życia, ryzyko NZK i działanie ZRM. U każdego pacjenta w HT I–III należy ocenić czynniki ryzyka bliskiego NZK przed decyzją o transporcie do ECLS.",
  cardsTitle: "Klasyfikacja hipotermii przypadkowej (ERC 2025 / Revised Swiss System) — HT I–IV",
  ecls: {
    light: "ilustracje/schemat-ecls-hipotermia-jasny-v1.1.svg",
    dark: "ilustracje/schemat-ecls-hipotermia-ciemny-v1.1.svg",
    width: 360,
    height: 2754,
    crop: [193, 2674],
    alt: "Decyzja transportowa ZRM w hipotermii: u każdego pacjenta z oznakami życia (HT I–III) sprawdza się czynniki ryzyka, a przy braku oznak życia (HT IV) cztery wyjątki. Przy co najmniej jednym wyjątku, w tym ważnym, jednoznacznym pisemnym oświadczeniu pacjenta o niepodejmowaniu resuscytacji (DNAR), rozważa się niepodejmowanie lub zakończenie RKO; decyzję podejmuje kierownik ZRM, a w razie wątpliwości podejmuje się lub kontynuuje RKO. Schemat pokazuje też NZK z innej przyczyny przed wychłodzeniem, transport do ECLS lub najbliższego szpitala oraz RKO przerywaną.",
    title: "Decyzja transportowa ZRM w hipotermii (ERC 2025) — oznaki życia, wyjątki i NZK",
    description: "Decyzja transportowa ZRM w hipotermii (ERC 2025). Treść do weryfikacji · Materiał edukacyjny, nie do użytku przy pacjencie. Podejrzenie hipotermii (<35°C lub zimny w dotyku) → Oceń oznaki życia (do 60 s + EKG). Oznaki życia OBECNE (HT I–III): U każdego pacjenta, niezależnie od stopnia i stanu świadomości → Sprawdź czynniki ryzyka bliskiego NZK: HR <45/min, SBP <90 mmHg, niestabilność krążenia lub arytmia komorowa, temp. <30°C (młodzi zdrowi) lub <32°C (starsi/wielochorobowi). TAK (≥1 czynnik) → Pozycja pozioma, izolacja, bezpośredni transport do ośrodka ECLS (≤6 h). NIE, przytomny (HT I) → Izolacja, ogrzewanie bierne; szpital w razie urazu. NIE, zaburzenia świadomości (HT II–III) → Pozycja pozioma, izolacja + ogrzewanie tułowia, najbliższy odpowiedni szpital. BRAK oznak życia (HT IV): Sprawdź, czy występuje którykolwiek wyjątek: oczywiste znamiona śmierci: dekapitacja, przecięcie tułowia, rozkład całego ciała lub całkowite zamarznięcie całego ciała (klatka piersiowa nie poddaje się uciśnięciom); ważne, jednoznaczne pisemne oświadczenie pacjenta o niepodejmowaniu resuscytacji (DNAR). W Polsce nie ma ustawowego wzoru; oceń autentyczność i jednoznaczność, a przy wątpliwości podejmij RKO. warunki niebezpieczne dla ratownika; lawina: zasypanie >60 min + nos i usta całkowicie zatkane zbitym śniegiem lub innymi zanieczyszczeniami + asystolia. TAK (≥1 wyjątek) → Rozważ niepodejmowanie lub zakończenie RKO. Decyzję podejmuje kierownik ZRM na podstawie aktualnej wiedzy medycznej; w razie wątpliwości podejmij lub kontynuuj RKO. Przy braku bezpieczeństwa najpierw zadbaj o bezpieczeństwo ratownika. NIE (brak wszystkich wyjątków) → Rozpocznij RKO. NZK z innej przyczyny, przed wychłodzeniem (np. zasypanie w lawinie <60 min) → najbliższy odpowiedni szpital lub postępowanie według osoby nadzorującej. NZK hipotermiczne → RKO + bezpośredni transport do ośrodka ECLS (≤6 h) (gdy brak ECLS ≤6 h → najbliższy szpital, ogrzewanie niepozaustrojowe). Trudna ewakuacja bez RKO mechanicznej (jednoznaczne hipotermiczne NZK), tylko w gałęzi bez wyjątków: Temp. od 20°C włącznie do poniżej 28°C (lub nieznana): 5 min RKO / ≤5 min bez RKO. Temp. <20°C (potwierdzona): 5 min RKO / ≤10 min bez RKO. Temp. ≥28°C: bez RKO przerywanej (RKO mechaniczna / śmigłowiec). Przypis: Potas i skala HOPE służą do oceny rokowania w szpitalu; nie są kryteriami decyzji ZRM na tym schemacie. Sama asystolia lub nieobserwowane hipotermiczne NZK nie wykluczają ECLS. Opracowanie własne oparte na wytycznych ERC 2025; ERC i Polska Rada Resuscytacji (PRC) nie zatwierdziły tego materiału.",
  },
};

const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
function currentMode() {
  const mode = getState().settings?.mode;
  if (mode === "light" || mode === "dark") return mode;
  if (mode === "system") return darkQuery.matches ? "dark" : "light";
  return effectiveMode();
}

const themed = new Set();
let listening = false;
function refreshThemes() {
  for (const item of themed) {
    if (item.el.isConnected) { item.attached = true; item.update(); }
    else if (item.attached) themed.delete(item);
  }
  if (!themed.size && listening) {
    listening = false;
    observer.disconnect();
    darkQuery.removeEventListener("change", refreshThemes);
  }
}
const observer = new MutationObserver(refreshThemes);
function watchTheme(el, update) {
  themed.add({ el, update, attached: false });
  if (!listening) {
    listening = true;
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
    observer.observe(document.body, { childList: true, subtree: true });
    darkQuery.addEventListener("change", refreshThemes);
  }
  update();
}

const svgCache = new Map();
function loadSVG(url) {
  if (!svgCache.has(url)) {
    svgCache.set(url, fetch(url).then((res) => {
      if (!res.ok) throw new Error("Nie udało się wczytać grafiki: " + res.status);
      return res.text();
    }).catch((e) => { svgCache.delete(url); throw e; }));
  }
  return svgCache.get(url);
}

let svgInstance = 0;
/** Grafika SVG w motywie aplikacji, z tekstem alternatywnym. */
function themedFigure(cfg, testid, caption) {
  const art = h("div", { class: "lesson-diagram-art", "data-testid": testid + "-art" });
  const figure = h("figure", { class: "lesson-diagram-figure" }, art,
    caption ? h("figcaption", { class: "small" }, caption) : null);
  let requested = "";
  async function update() {
    const mode = currentMode();
    if (requested === mode) return;
    requested = mode;
    const rel = cfg[mode] || cfg.light;
    const url = new URL("../" + rel, import.meta.url).href;
    try {
      const text = await loadSVG(url);
      if (requested !== mode) return;
      const doc = new DOMParser().parseFromString(text, "image/svg+xml");
      const svg = document.importNode(doc.documentElement, true);
      svg.setAttribute("role", "img");
      svg.removeAttribute("aria-labelledby");
      svg.setAttribute("aria-label", cfg.alt);
      svg.setAttribute("data-testid", testid);
      svg.setAttribute("data-theme", mode);
      svg.setAttribute("data-src", rel);
      if (cfg.crop) {
        const [top, bottom] = cfg.crop;
        svg.setAttribute("viewBox", "0 " + top + " " + cfg.width + " " + (bottom - top));
        svg.setAttribute("width", String(cfg.width));
        svg.setAttribute("height", String(bottom - top));
        svg.style.aspectRatio = cfg.width + " / " + (bottom - top);
        svg.style.overflow = "hidden";
        // Ukryj też dla czytników elementy znajdujące się poza przyciętym obszarem.
        for (const el of svg.children) {
          if (!["text", "rect"].includes(el.localName) || !el.hasAttribute("y")) continue;
          const y = Number(el.getAttribute("y"));
          if (y < top && !(el.localName === "rect" && y + Number(el.getAttribute("height")) >= bottom)) {
            el.style.display = "none";
            el.setAttribute("aria-hidden", "true");
            el.setAttribute("data-cropped", "true");
          } else if (y >= bottom) {
            el.style.display = "none";
            el.setAttribute("aria-hidden", "true");
            el.setAttribute("data-cropped", "true");
          }
        }
      }
      svgInstance++;
      const suffix = "-zrm" + svgInstance;
      const ids = [...svg.querySelectorAll("[id]")].map((el) => el.id);
      for (const el of svg.querySelectorAll("[id]")) el.id = el.id + suffix;
      for (const el of svg.querySelectorAll("*")) {
        for (const attr of ["href", "xlink:href", "clip-path", "mask", "fill", "filter"]) {
          const v = el.getAttribute(attr);
          if (!v) continue;
          for (const id of ids) {
            if (v === "#" + id) el.setAttribute(attr, "#" + id + suffix);
            else if (v.includes("url(#" + id + ")")) el.setAttribute(attr, v.split("url(#" + id + ")").join("url(#" + id + suffix + ")"));
          }
        }
      }
      art.replaceChildren(svg);
    } catch (e) {
      if (requested !== mode) return;
      console.error(e);
      art.replaceChildren(h("img", { src: url, alt: cfg.alt, width: String(cfg.width), height: String(cfg.height), "data-testid": testid, "data-theme": mode, "data-src": rel }));
    }
  }
  watchTheme(figure, update);
  return figure;
}

function banner(text, testid) {
  return h("p", { class: "lesson-review lesson-diagram-banner", role: "note", "data-testid": testid }, h("b", {}, text));
}

const str = (v) => (typeof v === "string" ? v : "");

/* ---------- Schemat badania urazowego ---------- */

let traumaPromise = null;
function loadTrauma() {
  if (!traumaPromise) {
    traumaPromise = fetch(TRAUMA_SCHEMA.file).then((res) => {
      if (!res.ok) throw new Error("Nie udało się wczytać schematu: " + res.status);
      return res.json();
    }).catch((e) => { traumaPromise = null; throw e; });
  }
  return traumaPromise;
}

export function hasTraumaSchema(p, l) {
  return Boolean(p && l && p.id === TRAUMA_SCHEMA.pathId && l.id === TRAUMA_SCHEMA.lessonId);
}

function stepDetails(step) {
  const out = [];
  if (str(step.description)) out.push(h("p", {}, step.description));
  if (str(step.decision)) out.push(h("p", {}, step.decision));
  if (Array.isArray(step.branches) && step.branches.length) {
    out.push(h("ul", { class: "lesson-list" }, step.branches.map((b) => h("li", {},
      h("b", {}, str(b.label)), str(b.short) && b.short !== b.label ? " — " + b.short : ""))));
  }
  if (Array.isArray(step.redFlags) && step.redFlags.length) {
    out.push(h("ul", { class: "lesson-list trauma-redflags", "data-testid": "trauma-redflags" },
      step.redFlags.map((f) => h("li", {}, f))));
  }
  return out;
}

function stepItem(step) {
  const same = str(step.short) && step.short === step.label;
  return h("li", { class: "trauma-step" + (step.parallel ? " trauma-step-parallel" : ""), "data-testid": "trauma-step", "data-order": String(step.order) },
    h("details", { class: "trauma-step-details" },
      h("summary", {},
        h("span", { class: "trauma-step-num", "aria-hidden": "true" }, String(step.order)),
        h("span", { class: "trauma-step-text" },
          h("b", {}, str(step.label)),
          str(step.short) && !same ? h("span", { class: "trauma-step-short" }, step.short) : null,
          str(step.parallelNote) ? h("span", { class: "trauma-step-short" }, step.parallelNote) : null)),
      h("div", { class: "trauma-step-body" }, stepDetails(step))));
}

export function traumaSchemaBlock() {
  const host = h("section", { class: "card lesson-diagram trauma-schema", "data-testid": "trauma-schema", "aria-busy": "true" });
  loadTrauma().then((data) => {
    const steps = [...(Array.isArray(data.steps) ? data.steps : [])].sort((a, b) => a.order - b.order);
    const main = steps.filter((s) => !s.parallel);
    const parallel = steps.filter((s) => s.parallel);
    const list = [];
    for (const s of main) {
      list.push(stepItem(s));
      for (const par of parallel) if (par.parallelFrom === s.id) list.push(stepItem(par));
    }
    for (const par of parallel) if (!main.some((s) => s.id === par.parallelFrom)) list.push(stepItem(par));
    host.replaceChildren(
      h("h2", { class: "h3 lesson-h" }, str(data.title)),
      banner(str(data.banner) || str(data.status) || "Treść do weryfikacji", "trauma-schema-banner"),
      str(data.disclaimer) ? h("p", { class: "small lesson-diagram-disclaimer" }, data.disclaimer) : null,
      str(data.intro) ? h("p", {}, data.intro) : null,
      themedFigure(TRAUMA_SCHEMA, "trauma-schema-image"),
      h("ol", { class: "trauma-steps", "data-testid": "trauma-steps" }, list),
      Array.isArray(data.notes) && data.notes.length
        ? h("ul", { class: "lesson-list", "data-testid": "trauma-notes" }, data.notes.map((n) => h("li", {}, n))) : null,
      Array.isArray(data.abbreviations) && data.abbreviations.length
        ? h("dl", { class: "lesson-diagram-abbr", "data-testid": "trauma-abbreviations" },
            data.abbreviations.flatMap((a) => [h("dt", {}, str(a.abbr)), h("dd", {}, str(a.meaning))])) : null,
      str(data.source) ? h("p", { class: "small lesson-source", "data-testid": "trauma-source" }, h("b", {}, "Źródło: "), data.source) : null,
      Array.isArray(data.sources) && data.sources.length
        ? h("ul", { class: "lesson-list small", "data-testid": "trauma-sources" }, data.sources.map((s) => h("li", {}, str(s.text)))) : null,
    );
    host.removeAttribute("aria-busy");
  }).catch((e) => {
    console.error(e);
    host.replaceChildren(banner("Treść do weryfikacji", "trauma-schema-banner"));
    host.removeAttribute("aria-busy");
  });
  return host;
}

/* ---------- Hipotermia: karty HT I–IV i schemat ECLS ---------- */

export function isHypothermiaLesson(p, l) {
  return Boolean(p && l && p.id === HYPOTHERMIA_PLACEMENT.pathId && l.id === HYPOTHERMIA_PLACEMENT.lessonId);
}

function dl(pairs) {
  return h("dl", { class: "ht-dl" }, pairs.flatMap(([dt, dd, cls]) => [h("dt", {}, dt), h("dd", { class: cls || null }, dd)]));
}

export function hypothermiaCards() {
  const d = HYPOTHERMIA_CARDS;
  const L = d.labels;
  const cards = [...d.cards].sort((a, b) => a.order - b.order).map((c) => {
    const token = d.colorTokens?.[c.revised?.arrestRisk?.colorToken] || {};
    const risk = h("span", {
      class: "ht-risk", "data-token": c.revised?.arrestRisk?.colorToken || "",
      style: { "--ht-bg": token.background || "transparent", "--ht-fg": token.text || "inherit" },
    }, str(c.revised?.arrestRisk?.label));
    return h("li", { class: "ht-card", "data-testid": "ht-card", "data-stage": c.id, style: { "--ht-bar": token.background || "transparent" } },
      h("h3", { class: "ht-card-title" }, h("span", { class: "ht-stage" }, c.stage), " (", c.severity, ")"),
      h("div", { class: "ht-classic" }, dl([[L.classic, str(c.classic?.coreTemperature)]])),
      h("div", { class: "ht-revised" },
        h("p", { class: "ht-revised-title" }, L.revised),
        dl([
          [L.consciousness, str(c.revised?.consciousness)],
          [L.arrestRisk, risk],
        ])),
      dl([
        [L.vitalSigns, str(c.vitalSigns)],
        [L.emsAction, str(c.emsAction)],
      ]));
  });
  return h("section", { class: "card lesson-diagram ht-cards", "data-testid": "ht-cards", "aria-label": d.cardsTitle },
    h("h2", { class: "h3 lesson-h" }, d.cardsTitle),
    banner(d.banner, "ht-cards-banner"),
    h("p", { class: "sr-only ht-alt", "data-testid": "ht-cards-alt" }, d.cardsAlt),
    h("ol", { class: "ht-list" }, cards),
    h("div", { class: "ht-notes", "data-testid": "ht-notes" }, d.notes.map((n) => h("p", { class: "small" }, n.text))),
    h("p", { class: "small lesson-source", "data-testid": "ht-source" }, d.source),
    h("p", { class: "small" }, d.sourceStatus));
}

export function hypothermiaEcls() {
  const e = HYPOTHERMIA_PLACEMENT.ecls;
  return h("section", { class: "card lesson-diagram ecls-schema", "data-testid": "ecls-schema" },
    h("h2", { class: "h3 lesson-h" }, e.title),
    banner(HYPOTHERMIA_CARDS.banner, "ecls-banner"),
    themedFigure(e, "ecls-image"),
    h("details", { class: "ecls-description", "data-testid": "ecls-description" },
      h("summary", {}, e.alt),
      h("p", { class: "small" }, e.description)));
}

/** Dodatkowe bloki po sekcji o indeksie index (od 0). */
export function lessonBlocksAfterSection(p, l, index) {
  if (!isHypothermiaLesson(p, l)) return [];
  const out = [];
  if (index === HYPOTHERMIA_PLACEMENT.cardsAfterSection) out.push(hypothermiaCards());
  if (index === HYPOTHERMIA_PLACEMENT.eclsAfterSection) out.push(hypothermiaEcls());
  return out;
}

/** Bloki na końcu treści lekcji. */
export function lessonBlocksAtEnd(p, l) {
  return hasTraumaSchema(p, l) ? [traumaSchemaBlock()] : [];
}
