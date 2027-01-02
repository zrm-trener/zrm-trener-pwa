/** Ilustracje lekcji. Treść: Projektant, regula-dziewiatek-v1.1.md (na podstawie danych Doktora House’a). */
import { h } from "./ui.js";
import { effectiveMode } from "./theme.js";
import { getState } from "./storage.js";

// KONFIGURACJA
export const LESSON_ILLUSTRATIONS = [
  {
    "pathId": "urazy",
    "lessonId": "l7",
    "sectionHeading": "Ocena rozległości i głębokości oparzeń — reguła dziewiątek i dłoń pacjenta",
    "light": "ilustracje/regula-dziewiatek-jasny-v1.1.svg",
    "dark": "ilustracje/regula-dziewiatek-ciemny-v1.1.svg",
    "width": 360,
    "height": 1652,
    "crop": [84, 1571],
    "alt": "Reguła dziewiątek — przód i tył dorosłego i niemowlęcia poniżej 1. roku życia z podziałem powierzchni ciała oraz dłoń pacjenta z palcami odpowiadająca około 1% TBSA.",
    "headers": [
      "Strefa",
      "Dorosły",
      "Niemowlę (< 1. r.ż.)"
    ],
    "rows": [
      [
        "Głowa z szyją",
        "9%",
        "18%"
      ],
      [
        "Kończyny górne",
        "2 × 9% = 18%",
        "2 × 9% = 18%"
      ],
      [
        "Przód tułowia",
        "18%",
        "18%"
      ],
      [
        "Tył tułowia",
        "18%",
        "18%"
      ],
      [
        "Kończyny dolne",
        "2 × 18% = 36%",
        "2 × 14% = 28%"
      ],
      [
        "Krocze",
        "1%",
        "nie wydzielono"
      ],
      [
        "Suma",
        "100%",
        "100%"
      ]
    ],
    "intro": "Wartości dla głowy z szyją i dla kończyn obejmują całą część ciała, czyli przód i tył łącznie. Ich powtórzenie na obu widokach nie oznacza, że należy je dodawać dwukrotnie. Przód i tył tułowia są osobnymi strefami.",
    "childHeading": "Dzieci powyżej 1. roku życia",
    "child": "Dziecko > 1. r.ż.: za każdy rok życia powyżej 1. roku odejmij 1% od głowy i dodaj po 0,5% do każdej kończyny dolnej, aż do proporcji dorosłego (ok. 10. r.ż.).",
    "notes": [
      "U dzieci dokładniejsza jest siatka Lunda–Browdera; reguła dziewiątek to szybkie oszacowanie w terenie.",
      "Dłoń pacjenta z palcami ≈ 1% TBSA. Przydatna przy oparzeniach rozsianych. Rysunek pokazuje wewnętrzną stronę dłoni wraz z pięcioma palcami. TBSA — całkowita powierzchnia ciała.",
      "Do TBSA nie liczymy zaczerwienienia (oparzenie I°)."
    ],
    "source": "Opracowanie własne na podstawie: ATLS 10th ed. (American College of Surgeons) i EMSB (ANZBA) — ocena powierzchni oparzenia. Treść do weryfikacji.",
    "caption": "Ocena rozległości oparzeń. Treść do weryfikacji · Materiał edukacyjny, nie do użytku przy pacjencie."
  }
];

const svgCache = new Map();
function loadSVG(url) {
  if (!svgCache.has(url)) {
    svgCache.set(url, fetch(url).then((r) => {
      if (!r.ok) throw new Error("Nie udało się wczytać ilustracji: " + r.status);
      return r.text();
    }).catch((e) => { svgCache.delete(url); throw e; }));
  }
  return svgCache.get(url);
}

const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
function currentMode() {
  const mode = getState().settings.mode;
  if (mode === "light" || mode === "dark") return mode;
  if (mode === "system") return darkQuery.matches ? "dark" : "light";
  return effectiveMode();
}

const active = new Set();
function currentThemeChanged() {
  for (const item of active) {
    if (item.wrap.isConnected) {
      item.attached = true;
      item.update();
    } else if (item.attached) {
      active.delete(item);
    }
  }
  if (!active.size) detach();
}
const themeObserver = new MutationObserver(currentThemeChanged);
const removalObserver = new MutationObserver(() => {
  for (const item of active) {
    if (item.wrap.isConnected) item.attached = true;
    else if (item.attached) active.delete(item);
  }
  if (!active.size) detach();
});
let listening = false;
function attach() {
  if (listening) return;
  listening = true;
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode"] });
  removalObserver.observe(document.body, { childList: true, subtree: true });
  darkQuery.addEventListener("change", currentThemeChanged);
}
function detach() {
  listening = false;
  themeObserver.disconnect();
  removalObserver.disconnect();
  darkQuery.removeEventListener("change", currentThemeChanged);
}

function findIllustration(p, l, s) {
  return LESSON_ILLUSTRATIONS.find((c) =>
    c.pathId === p.id && c.lessonId === l.id &&
    ((c.sectionId && s.id === c.sectionId) || c.sectionHeading === s.heading));
}

export function hasLessonIllustration(p, l, s) {
  return Boolean(findIllustration(p, l, s));
}

let instance = 0;
export function lessonIllustration(p, l, s) {
  const cfg = findIllustration(p, l, s);
  if (!cfg) return null;
  const art = h("div", { class: "lesson-illustration-art", "data-testid": "lesson-illustration-art" });
  const figure = h("figure", { class: "lesson-illustration-figure" },
    h("figcaption", { class: "small lesson-review lesson-illustration-banner", role: "note", "data-testid": "lesson-illustration-banner" }, cfg.caption), art);

  let requested = "";
  async function update() {
    const mode = currentMode();
    if (requested === mode) return;
    requested = mode;
    const url = new URL("../" + cfg[mode], import.meta.url).href;
    try {
      const text = await loadSVG(url);
      if (requested !== mode) return;
      const doc = new DOMParser().parseFromString(text, "image/svg+xml");
      const svg = document.importNode(doc.documentElement, true);
      svg.setAttribute("role", "img");
      svg.removeAttribute("aria-labelledby");
      svg.setAttribute("aria-label", cfg.alt);
      svg.setAttribute("data-testid", "lesson-illustration-image");
      svg.setAttribute("data-theme", mode);
      svg.setAttribute("data-src", cfg[mode]);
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
      instance++;
      for (const el of svg.querySelectorAll("[id]")) el.id = el.id + "-" + instance;
      art.replaceChildren(svg);
    } catch (e) {
      if (requested !== mode) return;
      console.error(e);
      art.replaceChildren(h("img", {
        src: url, alt: cfg.alt, width: String(cfg.width), height: String(cfg.height),
        "data-testid": "lesson-illustration-image", "data-theme": mode, "data-src": cfg[mode],
      }));
    }
  }

  const table = h("table", { class: "lesson-illustration-table", role: "table", "data-testid": "lesson-illustration-table" },
    h("caption", {}, "Wartości i sumy"),
    h("thead", { role: "rowgroup" }, h("tr", { role: "row" }, cfg.headers.map((v) => h("th", { scope: "col", role: "columnheader" }, v)))),
    h("tbody", { role: "rowgroup" }, cfg.rows.map((r, i) => h("tr", { role: "row", class: i === cfg.rows.length - 1 ? "lesson-illustration-total" : null },
      h("th", { scope: "row", role: "rowheader" }, r[0]), r.slice(1).map((v, j) => h("td", { "data-label": cfg.headers[j + 1], role: "cell" }, v))))));

  const details = h("div", { class: "lesson-illustration-details" }, table,
    h("p", { class: "small" }, cfg.intro),
    h("h3", { class: "lesson-illustration-heading" }, cfg.childHeading),
    h("p", { class: "small" }, cfg.child),
    h("ul", { class: "lesson-list small" }, cfg.notes.map((n) => h("li", {}, n))),
    h("p", { class: "small" }, cfg.source));

  const wrap = h("div", { class: "lesson-illustration", "data-testid": "lesson-illustration" },
    h("div", { class: "lesson-illustration-layout" }, figure, details));
  active.add({ wrap, update, attached: false });
  attach();
  update();
  return wrap;
}
