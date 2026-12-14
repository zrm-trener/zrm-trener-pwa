/**
 * Rysunek poglądowy klatki piersiowej (karta 09+): przód i tył, jako SVG rysowany w kodzie.
 * Tylko sama anatomia — żadnych podpisów medycznych ani oznaczeń punktów osłuchiwania (to ma znaleźć ratownik).
 * Kolory z klas CSS `.ausk-*` (jasny i ciemny motyw). Rysunek wersji roboczej: docelową grafikę przygotuje Projektant.
 * Układ współrzędnych: viewBox 200×200, oś ciała x = 100 (patrz js/anatomy.js).
 */
import { VIEW_W, VIEW_H, useDrawing, drawingBox } from "../anatomy.js";

const NS = "http://www.w3.org/2000/svg";
const mk = (tag, attrs = {}, parent = null) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent?.append(e);
  return e;
};
const path = (parent, d, cls, extra = {}) => mk("path", { d, class: cls, ...extra }, parent);
/** Kość: ciemniejszy kontur pod jaśniejszą wypełnioną linią (cienki, czytelny zarys). */
const boneLine = (parent, d, w) => { path(parent, d, "ausk-bone-out", { "stroke-width": String(w + 1.3) }); path(parent, d, "ausk-bone-line", { "stroke-width": String(w) }); };
const mirror = (parent) => mk("g", { transform: `translate(${VIEW_W} 0) scale(-1 1)` }, parent);

const TORSO = "M89 2 C89 12 90 17 86 22 C72 26 54 30 40 37 C30 42 24 54 25 70 L27 140 C28 170 30 190 32 204 L168 204 C170 190 172 170 173 140 L175 70 C176 54 170 42 160 36 C146 30 128 26 114 22 C110 17 111 12 111 2 Z";


function sideLabels(parent, view) {
  const left = view === "back" ? "L" : "P";
  const right = view === "back" ? "P" : "L";
  const put = (txt, x) => { const t = mk("text", { x, y: VIEW_H - 10, class: "ausk-lr", "text-anchor": "middle" }, parent); t.textContent = txt; };
  put(left, 16); put(right, VIEW_W - 16);
}
function front(svg) {
  const g = mk("g", { class: "ausk-front" }, svg);
  path(g, TORSO, "ausk-skin");
  // przepona (pod płucami): kopuły prawa wyżej, lewa niżej
  path(g, "M36 156 C46 128 66 112 84 112 C94 112 99 118 100 124 C106 116 120 114 132 120 C148 128 158 140 164 156 C132 172 68 172 36 156 Z", "ausk-diaph");
  // tchawica i oskrzela
  path(g, "M100 20 V54 M100 54 L84 68 M100 54 L116 68", "ausk-trachea");
  // płuco prawe (po lewej stronie rysunku): 3 płaty
  path(g, "M72 26 C60 26 51 40 47 60 C42 86 40 112 43 130 C44 140 50 147 57 145 C65 134 73 124 83 121 C90 121 95 125 96 132 L96 64 C96 44 86 26 72 26 Z", "ausk-lung");
  path(g, "M44 80 C62 76 80 77 96 80", "ausk-fissure");           // szczelina pozioma
  path(g, "M44 76 C54 100 70 122 90 134", "ausk-fissure");         // szczelina skośna
  // płuco lewe (po prawej stronie rysunku): 2 płaty, wcięcie sercowe
  path(g, "M128 26 C140 26 149 40 153 60 C158 86 160 112 157 130 C156 140 150 147 143 145 C135 138 128 136 120 138 C115 140 111 142 108 144 C110 136 118 128 124 116 C128 104 120 92 110 82 C104 74 104 62 104 50 C104 38 114 26 128 26 Z", "ausk-lung");
  path(g, "M153 74 C148 100 134 122 112 140", "ausk-fissure");     // szczelina skośna
  // serce: mniejsze, przesunięte w lewo pacjenta (w prawo rysunku), wystaje spod mostka, koniuszek w dół-prawo
  path(g, "M102 68 C106 60 116 62 122 70 C130 80 134 94 130 108 C126 118 118 122 112 116 C106 110 102 98 101 86 C100 76 100 70 102 68 Z", "ausk-heart");
  // kości: mostek, obojczyki, żebra (połowa lewa rysowana i odbijana)
  const b = mk("g", { class: "ausk-bones" }, g);
  path(b, "M93 33 Q100 31 107 33 L108 46 H92 Z", "ausk-bone"); // rękojeść mostka
  path(b, "M94 46 H106 L105 108 H95 Z", "ausk-bone");          // trzon
  path(b, "M97 108 H103 L100 120 Z", "ausk-bone");             // wyrostek mieczykowaty
  const half = (parent) => {
    // obojczyk: od rękojeści mostka do barku, kształt litery S, wyraźny
    path(parent, "M95 36 C86 32 74 31 62 34 C52 37 44 42 38 46 C40 50 46 50 54 46 C66 40 80 40 95 42 Z", "ausk-bone");
    mk("circle", { cx: 37, cy: 46, r: 3.2, class: "ausk-bone" }, parent);
    // żebra 2–7: równomierny wachlarz od mostka, końce tworzą łuk bez krzyżowania
    const ribs = [
      [46, 42, 54],
      [54, 38, 70],
      [66, 36, 88],
      [78, 36, 106],
      [90, 36, 122],
      [102, 38, 136],
    ];
    ribs.forEach(([sy, ex, ey], i) => {
      const midy = sy + (ey - sy) * 0.35, midx = 70 - i;
      boneLine(parent, `M95 ${sy} C${84} ${sy - 2} ${ex + 24} ${midy} ${ex} ${ey}`, 1.7);
    });
    // łuk żebrowy: jeden płynny łuk od wyrostka, żebra 8–10 dochodzą do niego i się nie krzyżują
    boneLine(parent, "M100 120 C78 132 52 146 38 154", 2.2);
    boneLine(parent, "M94 108 C72 118 50 136 40 148", 1.6);
    boneLine(parent, "M94 114 C76 124 54 140 42 151", 1.6);
  };
  half(b); half(mirror(b));
  sideLabels(g, "front");
  return g;
}

function back(svg) {
  const g = mk("g", { class: "ausk-back" }, svg);
  path(g, TORSO, "ausk-skin");
  // płuca z tyłu: dolne płaty sięgają niżej niż z przodu
  path(g, "M72 28 C60 28 50 42 46 62 C42 90 40 122 42 148 C44 162 56 170 72 170 C86 170 96 162 98 150 L98 70 C98 46 88 28 72 28 Z", "ausk-lung");
  path(g, "M97 62 C80 76 58 100 43 128", "ausk-fissure");
  path(g, "M128 28 C140 28 150 42 154 62 C158 90 160 122 158 148 C156 162 144 170 128 170 C114 170 104 162 102 150 L102 70 C102 46 112 28 128 28 Z", "ausk-lung");
  path(g, "M103 62 C120 76 142 100 157 128", "ausk-fissure");
  path(g, "M157 106 C152 104 148 102 144 100", "ausk-fissure");
  const b = mk("g", { class: "ausk-bones" }, g);
  // kręgosłup: trzony, wyrostki poprzeczne, wyrostki kolczyste (Th1–Th12, lędźwiowe)
  for (let i = 0; i < 12; i++) {
    const y = 26 + i * 10.4;
    path(b, `M86 ${y + 2} H114`, "ausk-bone-line", { "stroke-width": "1.4" });
    mk("rect", { x: 95.5, y, width: 9, height: 8.4, rx: 3, class: "ausk-bone" }, b);
    path(b, `M98.5 ${y + 8} L100 ${y + 12} L101.5 ${y + 8} Z`, "ausk-bone");
  }
  for (let i = 0; i < 4; i++) {
    const y = 153 + i * 14;
    mk("rect", { x: 93, y, width: 14, height: 11, rx: 3.5, class: "ausk-bone" }, b);
  }
  const half = (parent) => {
    // żebra od kręgosłupa
    for (let n = 0; n < 12; n++) {
      const sy = 30 + n * 10.4;
      const floating = n >= 10;
      const ex = floating ? 58 - (n - 10) * 4 : 34 + (n > 7 ? (n - 7) * 2 : 0);
      const ey = sy + (floating ? 22 : 26 + n * 1.4);
      boneLine(parent, `M93 ${sy + 3} C${78} ${sy - 3} ${ex + 18} ${ey - 12} ${ex} ${ey}`, 1.7);
    }
    // łopatka z grzebieniem
    path(parent, "M74 46 L58 44 L44 42 C41 50 43 60 47 70 C53 84 62 94 70 99 C74 99 75 98 74 94 L73 70 Z", "ausk-scap");
    boneLine(parent, "M76 57 C66 52 56 48 45 44", 3);
    mk("circle", { cx: 41, cy: 46, r: 3, class: "ausk-bone" }, parent);
  };
  half(b); half(mirror(b));
  sideLabels(g, "back");
  return g;
}

/* ---------- rysunek Projektanta: przód v6b (zaakceptowany przez Michała 13.12.2026), tył v4; domyślny dla karty 09 ---------- */
let designer = null; // aktywny zestaw: { front: <svg>, back: <svg> }
/**
 * Zestawy rysunków: klatka (osłuchiwanie, karta 09: przód v6b + tył v6c; ?rysunek=tylv4 → awaryjny tył v4) i brzuch (palpacja, karta 10, S1).
 * Kadry: klatka 0 50 400 480 (przekazanie v4), brzuch 0 50 400 500 (strefy-brzuch-v3).
 */
export const DRAWING_SETS = {
  chest: { name: "projektant-v6b-v6c", files: { front: "klatka-przod-v6b.svg", back: "klatka-tyl-v6c.svg" }, box: [0, 50, 400, 480] },
  chestV4: { name: "projektant-v6b-v4", files: { front: "klatka-przod-v6b.svg", back: "klatka-tyl-v4.svg" }, box: [0, 50, 400, 480] },
  abdomen: { name: "projektant-brzuch-v3", files: { front: "brzuch-przod-v3.svg", back: "brzuch-tyl-v3.svg" }, box: [0, 50, 400, 500] },
};
const loaded = new Map(); // klucz zestawu → { svgs, provider }
let DESIGNER_BOX = DRAWING_SETS.chest.box;
let CHEST = "chest";
/** Zestaw klatki dla osłuchiwania: "chest" (tył v6c) albo "chestV4" (awaryjny tył v4, ?dev=09&rysunek=tylv4). */
export function setChestKey(k) { CHEST = DRAWING_SETS[k] ? k : "chest"; }
export const drawingKeyFor = (node) => (node?.subtype === "palpation" ? "abdomen" : CHEST);
/** Ustawia rysunek dla węzła (palpacja → brzuch, osłuchiwanie → klatka). */
export function selectForNode(node) { return selectDrawing(drawingKeyFor(node)); }
/** Przełącza aktywny zestaw (musi być wczytany). Zwraca false, gdy brak — wtedy zostaje rysunek własny. */
export function selectDrawing(key) {
  const L = loaded.get(key);
  if (!L) { designer = null; useDrawing(null); return false; }
  designer = L.svgs; DESIGNER_BOX = L.box; useDrawing(L.provider);
  return true;
}
/** Wczytuje oba pliki SVG zestawu, czyta strefy trafienia (koła .zk-hit w grupach ausk-<id>) i podłącza je jako geometrię rysunku. */
export async function loadDesigner(baseUrl, key = "chest") {
  if (loaded.has(key)) return selectDrawing(key);
  const set = DRAWING_SETS[key];
  if (!set) return false;
  const out = {}; const zones = new Map();
  for (const [view, file] of Object.entries(set.files)) {
    const r = await fetch(`${baseUrl}${file}`);
    if (!r.ok) return false;
    const svg = new DOMParser().parseFromString(await r.text(), "image/svg+xml").documentElement;
    for (const g of svg.querySelectorAll('g[id^="ausk-"]')) {
      const c = g.querySelector("circle.zk-hit");
      zones.set(g.id.slice(5), { id: g.id.slice(5), view, cx: Number(c.getAttribute("cx")), cy: Number(c.getAttribute("cy")), r: Number(c.getAttribute("r")) });
    }
    // Tryb próby (przekazanie Projektanta, pkt 4): strefy tylko jako przezroczyste warstwy trafień; .zk-dot i .zk-num ukryte stylem
    // (svg.zk.zk-tryb-test), grupa stref poza drzewem dostępności, bez <title>/aria-label z opisem. Linie orientacyjne (punkty kostne) zostają.
    // data-label/order/group/required/state to metadane pliku: przed próbą nic z tego nie może być w DOM (żadnych podpowiedzi)
    svg.querySelectorAll("[data-label],[data-order],[data-group],[data-required],[data-state]").forEach((e) => { for (const n of ["data-label", "data-order", "data-group", "data-required", "data-state"]) e.removeAttribute(n); });
    svg.classList.add("zk-tryb-test");
    svg.querySelector("#strefy")?.setAttribute("aria-hidden", "true");
    svg.querySelectorAll("title").forEach((t) => t.remove());
    svg.removeAttribute("aria-label"); svg.removeAttribute("role");
    out[view] = svg;
  }
  loaded.set(key, { svgs: out, box: set.box, provider: { name: set.name, viewBox: set.box, zoneOf: (pt) => { const z = zones.get(pt.id); return z && z.view === pt.view ? z : null; } } });
  return selectDrawing(key);
}
export const designerLoaded = () => Boolean(designer);

/** Unikalny prefiks id w jednym wstawieniu rysunku: przód v6b i tył v4 mają te same id (sylwetka, zebra, etykiety, strefy…), a oba widoki i mapa debriefu bywają w DOM naraz. */
let uidN = 0;
function prefixIds(svg) {
  const pre = "r" + (++uidN) + "-";
  const ids = new Set(); svg.querySelectorAll("[id]").forEach((e) => ids.add(e.id));
  const fix = (v) => v.replace(/url\(\s*(['"]?)#([^)'"\s]+)\1\s*\)/g, (m, q, id) => (ids.has(id) ? "url(#" + pre + id + ")" : m));
  for (const e of [svg, ...svg.querySelectorAll("*")]) {
    for (const at of [...e.attributes]) {
      if (at.name === "id") continue;
      if ((at.name === "href" || at.name === "xlink:href") && at.value.startsWith("#") && ids.has(at.value.slice(1))) e.setAttribute(at.name, "#" + pre + at.value.slice(1));
      else if (at.value.includes("url(")) e.setAttribute(at.name, fix(at.value));
    }
  }
  svg.querySelectorAll("[id]").forEach((e) => { e.id = pre + e.id; });
  svg.querySelectorAll("style").forEach((s) => { s.textContent = s.textContent.replace(/url\(\s*#([^)\s]+)\s*\)/g, (m, id) => (ids.has(id) ? "url(#" + pre + id + ")" : m)); });
}

/** Cały rysunek (SVG) dla widoku `front` albo `back`. */
export function anatomySvg(view) {
  if (designer) {
    const svg = document.importNode(designer[view], true);
    prefixIds(svg);
    svg.setAttribute("viewBox", drawingBox().join(" "));
    svg.setAttribute("class", "zk zk-tryb-test ausk-svg ausk-designer");
    svg.setAttribute("data-view", view); svg.setAttribute("focusable", "false");
    return svg;
  }
  const svg = mk("svg", { viewBox: `0 0 ${VIEW_W} ${VIEW_H}`, class: "ausk-svg", "data-view": view, focusable: "false" });
  (view === "back" ? back : front)(svg);
  return svg;
}

/**
 * Znacznik stetoskopu w (x, y) (przekazanie Projektanta v1): tarcza 36 dp z krótkim ramieniem; k = skala dp → jednostki rysunku (bw / 360).
 * Trafienie: wypełniona tarcza + ✓, obrys ciągły. Poza strefą: pusta tarcza z obrysem kreskowanym i krzyżykiem.
 * `small`: wcześniejsze przyłożenie (≈18 dp, bez ramienia i ikony). Kursor klawiatury: stan neutralny.
 */
export function stethoMark(x, y, hit, k = 1, small = false) {
  const g = mk("g", { class: `ausk-mark${hit ? " hit" : " miss"}${small ? " small" : ""}`, transform: `translate(${x} ${y}) scale(${k})`, "data-hit": hit ? "1" : "0" });
  if (small) { mk("circle", { r: 9, class: "ausk-mark-disc" }, g); return g; }
  if (hit) path(g, "M0 -18 L0 -30", "ausk-mark-arm");
  mk("circle", { r: 18, class: "ausk-mark-disc" }, g);
  if (hit) path(g, "M-8 1 L-2.5 7 L8.5 -6", "ausk-mark-icon");
  else path(g, "M-6 -6 L6 6 M6 -6 L-6 6", "ausk-mark-icon");
  return g;
}
/** Kursor stetoskopu sterowany strzałkami (stan neutralny, pierścień fokusu wokół kursora, nigdy wokół strefy). */
export function stethoCursor(k = 1) {
  const g = mk("g", { class: "ausk-cursor" });
  const inner = mk("g", { transform: `scale(${k})` }, g);
  mk("circle", { r: 25, class: "ausk-cursor-ring" }, inner);
  path(inner, "M0 -18 L0 -30", "ausk-cursor-arm");
  mk("circle", { r: 18, class: "ausk-cursor-disc" }, inner);
  return { g, inner };
}
