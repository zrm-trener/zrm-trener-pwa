/**
 * Wiedza → EKG: zaburzenia przewodzenia śródkomorowego (specyfikacja Projektanta v1.1).
 * Zapisy to wzorce SVG Projektanta v1.1, zaakceptowane co do kształtu przez Doktora House'a,
 * skopiowane bez zmian do assets/ekg-przewodzenie/ (układ 3×4 + ciągły pasek II 10 s).
 * Karty są wyłącznie statyczne. Treść do weryfikacji; materiał edukacyjny, nie wyrób medyczny.
 */
import { h } from "./ui.js";

const DIR = "./assets/ekg-przewodzenie/";
const U = 4; // jednostki SVG na 1 mm
const ZOOM_DP_PER_MM = 3; // spec v1.1, sekcja 7: powiększenie ok. 3 dp na 1 mm

export const CONDUCTION_NOTE = "Zapis 12-odprowadzeniowy pokazujemy tylko statycznie, żeby dało się porównać wszystkie odprowadzenia naraz.";
const MOVING_DISABLED_LABEL = "Ruchomy, niedostępny. Zapis 12-odprowadzeniowy pokazujemy tylko statycznie.";
const TRIFASCICULAR_NOTE = "PR > 200 ms przy bloku dwuwiązkowym to pułapka „bloku trójwiązkowego”.";
const CHECK = '<svg class="chk" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z" fill="currentColor"/></svg>';

/* Kolejność standardowa 3×4; kolumny to kolejne okna po 2,5 s. */
const LEADS = [
  ["I", "aVR", "V1", "V4"],
  ["II", "aVL", "V2", "V5"],
  ["III", "aVF", "V3", "V6"],
];
const COL_X = [32, 282, 532, 782];
const ROW_Y = [32, 192, 352];

export const CONDUCTION = {
  "ekg-lbbb": {
    file: "lbbb", short: "LBBB", zoom: "lbbb-powiekszenie",
    highlights: [["I", "zazębiony R, brak q"], ["aVL", "zazębiony R"], ["V1", "dominujące S"], ["V6", "szeroki, zazębiony R, brak q"]],
    desc: "Zapis 12-odprowadzeniowy, blok lewej odnogi. Rytm zatokowy około 75 na minutę, PR 0,16 sekundy. QRS szeroki, około 0,15 sekundy. W V1 głębokie, dominujące S. W I, aVL, V5 i V6 szeroki, zazębiony załamek R bez załamka q. Odcinek ST i załamek T skierowane przeciwnie do głównego wychylenia QRS.",
  },
  "ekg-rbbb": {
    file: "rbbb", short: "RBBB",
    highlights: [["V1", "rsR′"], ["V2", "rsR′"], ["I", "szerokie S"], ["V6", "szerokie S"]],
    desc: "Zapis 12-odprowadzeniowy, blok prawej odnogi. Rytm zatokowy około 80 na minutę, PR 0,16 sekundy. QRS szeroki, około 0,14 sekundy. W V1 i V2 zespół rsR prim, przypominający królicze uszy, z ujemnym załamkiem T. W I i V6 szeroki załamek S. Oś prawidłowa.",
  },
  "ekg-lafb": {
    file: "lafb", short: "LAFB",
    highlights: [["I", "qR"], ["aVL", "qR"], ["II", "rS"], ["III", "rS"], ["aVF", "rS"], ["V1", "bez cech RBBB"]],
    desc: "Zapis 12-odprowadzeniowy, blok przedniej wiązki lewej odnogi. QRS wąski, około 0,10 sekundy. Oś odchylona w lewo, około minus 55 stopni. W I i aVL zespół qR, w II, III i aVF zespół rS. W V1 brak cech bloku prawej odnogi.",
  },
  "ekg-lpfb": {
    file: "lpfb", short: "LPFB",
    highlights: [["I", "rS"], ["aVL", "rS"], ["III", "qR"], ["aVF", "qR"], ["V1", "bez cech RBBB"]],
    desc: "Zapis 12-odprowadzeniowy, blok tylnej wiązki lewej odnogi. QRS wąski, około 0,10 sekundy. Oś odchylona w prawo, około plus 122 stopnie. W I i aVL zespół rS, w III i aVF zespół qR. W V1 brak cech bloku prawej odnogi.",
  },
  "ekg-blok-dwuwiazkowy": {
    file: "dwuwiazkowy-rbbb-lafb", short: "RBBB + LAFB",
    variant: { file: "dwuwiazkowy-rbbb-lpfb", short: "RBBB + LPFB", label: "wariant rzadszy",
      desc: "Zapis 12-odprowadzeniowy, blok dwuwiązkowy: blok prawej odnogi z blokiem tylnej wiązki. QRS szeroki, około 0,14 sekundy, PR 0,18 sekundy. W V1 rsR prim, w V6 szeroki załamek S. Oś odchylona w prawo, około plus 143 stopnie, w I i aVL rS, w III i aVF qR. Długi pasek w odprowadzeniu II, 10 sekund." },
    highlights: [["V1", "RBBB: rsR′"], ["V6", "szerokie S"], ["I", "szerokie S"], ["II", "rS"], ["III", "rS"], ["aVL", "qR"], ["aVF", "rS"]],
    desc: "Zapis 12-odprowadzeniowy, blok dwuwiązkowy: blok prawej odnogi z blokiem przedniej wiązki. QRS szeroki, około 0,14 sekundy, PR 0,18 sekundy. W V1 rsR prim, w V6 szeroki załamek S. Oś odchylona w lewo, około minus 69 stopni, w aVL qR, w II, III i aVF rS. Długi pasek w odprowadzeniu II, 10 sekund, bez wypadania QRS.",
  },
  "ekg-ivcd": {
    file: "ivcd", short: "IVCD",
    highlights: [["I", "R bez zazębienia"], ["V1", "rS bez R′"], ["V6", "R bez zazębienia"]],
    desc: "Zapis 12-odprowadzeniowy, niespecyficzne zaburzenie przewodzenia śródkomorowego. QRS poszerzony, około 0,12 sekundy. W V1 zespół rS bez R prim. W I i V6 załamek R bez zazębienia i bez szerokiego S. Obraz nie spełnia kryteriów bloku lewej ani prawej odnogi.",
  },
  "ekg-wpw": {
    file: "wpw", short: "WPW",
    highlights: [["II", "fala delta"], ["V4", "fala delta"], ["V5", "fala delta"], ["V6", "fala delta"]],
    desc: "Zapis 12-odprowadzeniowy, preekscytacja w rytmie zatokowym. PR krótki, około 0,09 sekundy. Początek QRS zamazany i skośny — fala delta, widoczna w II i V4–V6. QRS poszerzony, około 0,125 sekundy, z wtórnymi zmianami odcinka ST i załamka T.",
  },
};

export const isConductionCard = (id) => Object.prototype.hasOwnProperty.call(CONDUCTION, id);

const dark = () => document.documentElement.dataset.mode === "dark";
const reduceMotion = () => document.documentElement.dataset.motion === "reduce" || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const cache = new Map();
function loadSvgText(name) {
  const key = name + (dark() ? "-ciemny" : "");
  if (!cache.has(key)) {
    cache.set(key, fetch(DIR + "ekg-przewodzenie-" + key + "-v1.1.svg").then((r) => {
      if (!r.ok) throw new Error("Nie udało się wczytać zapisu " + key);
      return r.text();
    }));
  }
  return cache.get(key);
}

let uid = 0;
function parseSvg(text) {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const svg = document.importNode(doc.documentElement, true);
  // Unikalne identyfikatory, gdy na stronie są dwa zapisy (blok dwuwiązkowy).
  const prefix = "ekgp" + (++uid) + "-";
  const ids = new Map();
  for (const el of svg.querySelectorAll("[id]")) { ids.set(el.id, prefix + el.id); el.id = prefix + el.id; }
  for (const el of svg.querySelectorAll("*")) {
    for (const a of [...el.attributes]) {
      let v = a.value;
      if (v.includes("url(#")) v = v.replace(/url\(#([^)]+)\)/g, (m, id) => "url(#" + (ids.get(id) || id) + ")");
      if ((a.name === "href" || a.name === "xlink:href") && v.startsWith("#")) v = "#" + (ids.get(v.slice(1)) || v.slice(1));
      if (v !== a.value) el.setAttribute(a.name, v);
    }
  }
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  svg.classList.add("ekg-svg", "ekgp-svg");
  svg.setAttribute("focusable", "false");
  return svg;
}

function panelOf(lead) {
  for (let r = 0; r < 3; r++) {
    const c = LEADS[r].indexOf(lead);
    if (c >= 0) return { x: COL_X[c], y: ROW_Y[r] };
  }
  return null;
}

/** Nieaktywny przełącznik Statyczny | Ruchomy z wyjaśnieniem (spec v1.1, sekcja 7). */
export function conductionControls() {
  const bStatic = h("button", { type: "button", role: "radio", "aria-checked": "true", "data-mode": "static", "data-testid": "ekg-tryb-statyczny", html: CHECK + "Statyczny" });
  const bMoving = h("button", { type: "button", role: "radio", "aria-checked": "false", "aria-disabled": "true", "aria-label": MOVING_DISABLED_LABEL, "data-mode": "moving", "data-testid": "ekg-tryb-ruchomy" }, "Ruchomy");
  const seg = h("div", { class: "seg ekg-mode-seg", role: "radiogroup", "aria-label": "Sposób wyświetlania zapisu EKG", "data-testid": "ekg-tryb" }, bStatic, bMoving);
  const controls = h("div", { class: "ekg-controls", "data-testid": "ekg-sterowanie" }, seg);
  const note = h("p", { class: "ekgp-note", "data-testid": "ekgp-tylko-statyczny" }, CONDUCTION_NOTE);
  return [controls, note];
}

/**
 * Buduje widok zapisu dla karty przewodzenia.
 * Zwraca { nodes, sources, cleanup }.
 */
export function mountConduction(card) {
  const spec = CONDUCTION[card.id];
  if (!spec) return null;
  let disposed = false;
  let view = "all";
  const cleanups = [];

  const scroll = h("div", { class: "ekgp-scroll", tabindex: "0", role: "region", "aria-label": "Zapis 12-odprowadzeniowy, przewijany w bok", "data-testid": "ekgp-scroll" });
  const holder = h("div", { class: "ekgp-holder", "data-testid": "ekgp-holder" });
  scroll.append(holder);
  const pos = h("div", { class: "ekgp-pos", "aria-hidden": "true", "data-testid": "ekgp-pozycja" }, h("span", {}));
  const hint = h("p", { class: "ekgp-hint", "data-testid": "ekgp-podpowiedz" });

  const mkSeg = (label, value, testid) => h("button", { type: "button", role: "radio", "data-view": value, "data-testid": testid, html: CHECK + label });
  const bAll = mkSeg("Całość", "all", "ekgp-widok-calosc");
  const bZoom = mkSeg("Powiększenie", "zoom", "ekgp-widok-powiekszenie");
  const full = h("button", { type: "button", class: "ekgp-full", "aria-label": "Pełny ekran", "data-testid": "ekgp-pelny-ekran", html: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>' });
  const viewSeg = h("div", { class: "seg ekg-mode-seg ekgp-view-seg", role: "radiogroup", "aria-label": "Widok zapisu", "data-testid": "ekgp-widok" }, bAll, bZoom);
  const viewBar = h("div", { class: "ekg-controls ekgp-viewbar" }, viewSeg, full);

  const fig = h("figure", { class: "ekg-fig ekgp-fig", "data-testid": "ekg-strip", "data-strip": card.id, "data-view": "all" }, scroll, pos);
  const sp = card.stripSpec || {};
  const meta = [sp.recordingType, sp.paperSpeed, sp.amplitude].filter(Boolean).join(" · ");
  if (meta) fig.append(h("figcaption", { class: "ekg-cap", "data-testid": "ekg-strip-cap" }, meta));

  const chips = spec.highlights.map(([lead, txt]) => h("button", { type: "button", class: "ekgp-chip", "data-lead": lead, "data-testid": "ekgp-klucz-" + lead, "aria-label": "Pokaż " + lead + ": " + txt }, lead + " · " + txt));
  const keys = h("div", { class: "ekgp-keys", "data-testid": "ekgp-kluczowe" }, h("p", { class: "ekgp-keys-t" }, "Kluczowe odprowadzenia — dotknij, aby przejść"), h("div", { class: "ekgp-chiprow" }, chips));

  const nodes = [viewBar, fig, hint, keys];

  let variantFig = null;
  if (spec.variant) {
    nodes.push(h("p", { class: "ekgp-sentence", "data-testid": "ekgp-trojwiazkowy" }, TRIFASCICULAR_NOTE));
    variantFig = h("figure", { class: "ekg-fig ekgp-fig ekgp-variant", "data-testid": "ekgp-wariant" },
      h("figcaption", { class: "ekg-cap ekgp-variant-t", "data-testid": "ekgp-wariant-tytul" }, spec.variant.label + ": " + spec.variant.short));
    nodes.push(variantFig);
  }

  let zoomBox = null;
  if (spec.zoom) {
    zoomBox = h("div", { class: "ekgp-zoombox", "data-testid": "ekgp-lbbb-powiekszenie" });
    nodes.push(zoomBox);
  }

  const state = { main: null, variant: null, zoom: null, vb: null };

  function applyView(scrollRight) {
    fig.dataset.view = view;
    bAll.setAttribute("aria-checked", String(view === "all"));
    bZoom.setAttribute("aria-checked", String(view === "zoom"));
    if (state.main && state.vb) {
      const w = state.vb[0];
      if (view === "zoom") state.main.style.width = (w / U) * ZOOM_DP_PER_MM + "px";
      else state.main.style.width = "";
    }
    hint.textContent = view === "zoom"
      ? "Powiększenie w skali ok. 3 dp na 1 mm — przesuń zapis w bok, aby zobaczyć pozostałe odprowadzenia."
      : "Dotknij „Powiększenia” albo zapisu, aby czytać kratki w skali papieru.";
    pos.hidden = view !== "zoom";
    updatePos();
    if (scrollRight && view === "zoom") requestAnimationFrame(() => { scroll.scrollLeft = scroll.scrollWidth; });
  }
  function updatePos() {
    const max = scroll.scrollWidth - scroll.clientWidth;
    const frac = max > 0 ? scroll.scrollLeft / max : 0;
    const bar = pos.firstChild;
    bar.style.width = Math.max(8, (scroll.clientWidth / Math.max(1, scroll.scrollWidth)) * 100) + "%";
    bar.style.marginLeft = frac * (100 - parseFloat(bar.style.width)) + "%";
  }
  scroll.addEventListener("scroll", updatePos, { passive: true });
  scroll.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      scroll.scrollLeft += (e.key === "ArrowRight" ? 1 : -1) * scroll.clientWidth * 0.6;
    }
  });
  let downX = null, moved = false;
  scroll.addEventListener("pointerdown", (e) => { downX = e.clientX; moved = false; });
  scroll.addEventListener("pointermove", (e) => { if (downX != null && Math.abs(e.clientX - downX) > 8) moved = true; });
  scroll.addEventListener("click", () => { if (!moved && view === "all") setView("zoom"); });

  function setView(v) {
    const wasAll = view === "all";
    view = v;
    applyView(v === "zoom" && wasAll);
  }
  bAll.addEventListener("click", () => setView("all"));
  bZoom.addEventListener("click", () => setView("zoom"));

  function scrollToLead(lead) {
    const p = panelOf(lead);
    if (!p || !state.main) return;
    setView("zoom");
    requestAnimationFrame(() => {
      const scale = state.main.getBoundingClientRect().width / state.vb[0];
      scroll.scrollTo({ left: Math.max(0, p.x * scale - 8), behavior: reduceMotion() ? "auto" : "smooth" });
    });
  }
  chips.forEach((c) => c.addEventListener("click", () => scrollToLead(c.dataset.lead)));

  const shell = h("div", { class: "ekgp-fs", "data-testid": "ekgp-fs", hidden: true, role: "dialog", "aria-modal": "true", "aria-label": "Zapis 12-odprowadzeniowy na pełnym ekranie" });
  const fsClose = h("button", { type: "button", class: "ekgp-full", "aria-label": "Zamknij pełny ekran", "data-testid": "ekgp-fs-zamknij" }, "×");
  const fsBody = h("div", { class: "ekgp-fs-body" });
  shell.append(h("div", { class: "ekgp-fs-bar" }, fsClose), fsBody);
  function closeFs() { shell.hidden = true; document.body.classList.remove("ekgp-fs-open"); full.focus(); }
  full.addEventListener("click", async () => {
    try {
      const text = await loadSvgText(spec.file);
      if (disposed) return;
      const svg = parseSvg(text);
      svg.setAttribute("aria-label", spec.desc);
      fsBody.replaceChildren(svg);
      shell.hidden = false;
      document.body.classList.add("ekgp-fs-open");
      fsClose.focus();
    } catch {}
  });
  fsClose.addEventListener("click", closeFs);
  const onKey = (e) => { if (e.key === "Escape" && !shell.hidden) closeFs(); };
  document.addEventListener("keydown", onKey);
  document.body.append(shell);

  async function render() {
    const theme = dark();
    try {
      const [mainText, varText, zoomText] = await Promise.all([
        loadSvgText(spec.file),
        spec.variant ? loadSvgText(spec.variant.file) : null,
        spec.zoom ? loadSvgText(spec.zoom) : null,
      ]);
      if (disposed || theme !== dark()) return;
      const svg = parseSvg(mainText);
      svg.setAttribute("aria-label", spec.desc);
      svg.setAttribute("data-testid", "ekgp-zapis");
      // LBBB: powiększenie V1 i V6 w głównym SVG jest obok siebie; na telefonie pokazujemy osobny układ pionowy pod zapisem.
      if (spec.zoom) svg.setAttribute("viewBox", "0 0 1036 676");
      state.main = svg;
      state.vb = svg.getAttribute("viewBox").split(/\s+/).map(Number).slice(2);
      holder.replaceChildren(svg);
      if (variantFig && varText) {
        const v = parseSvg(varText);
        v.setAttribute("aria-label", spec.variant.desc);
        v.setAttribute("data-testid", "ekgp-zapis-wariant");
        variantFig.querySelector("svg")?.remove();
        variantFig.append(v);
      }
      if (zoomBox && zoomText) {
        const z = parseSvg(zoomText);
        z.setAttribute("data-testid", "ekgp-lbbb-powiekszenie-svg");
        zoomBox.replaceChildren(z);
      }
      applyView(view === "zoom");
    } catch (e) {
      holder.textContent = "";
    }
  }
  const mo = new MutationObserver(() => render());
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
  render();
  applyView(false);

  return {
    nodes,
    cleanup() {
      disposed = true;
      mo.disconnect();
      document.removeEventListener("keydown", onKey);
      shell.remove();
      document.body.classList.remove("ekgp-fs-open");
    },
  };
}
