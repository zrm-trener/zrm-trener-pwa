/**
 * Ampularium (krok „Leki”, karta 09+) i rysunki sposobów podania tlenu.
 * Specyfikacja: projekt/07-tlenoterapia/ampularium-spec-v2.md. Dane substancji i rysunki są PLIKAMI (scenarios/dev/grafika/ampularium/):
 * zmiana stylu (np. realistyczny v3) albo składu torby = podmiana plików i wpisów manifestu, bez zmian w kodzie.
 *  - na opakowaniu tylko nazwa substancji (pole `nazwa` / `etykieta` z JSON-a), bez nazw handlowych, logo i ®;
 *  - kolejność losowana raz na podejście (ziarno), osobno kieszeń z tabletkami; salbutamole (`blok`) zawsze obok siebie w jednym rzędzie;
 *  - brak wyszukiwarki, licznika i limitu na ekranie (limit tylko w ocenie).
 */
import { h, icon } from "../ui.js";
import { needsDose } from "../interactive.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const mk = (tag, attrs = {}) => { const e = document.createElementNS(SVG_NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

/* ---------------- wczytanie plików rysunków ---------------- */
let G = null; // { man, subst: Map(id→wpis), tpl: Map(opakowanie→{svg, slot}), tlen: Map(deviceId→svgText) }
export const ampulariumReady = () => Boolean(G?.subst?.size);
export const grafikaReady = () => G;

async function getJson(u) { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json(); }
async function getText(u) { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.text(); }
function ensureStyleOnce(id, css) {
  if (!css || document.getElementById(id)) return;
  const s = document.createElement("style"); s.id = id; s.textContent = css; document.head.append(s);
}
/** Wyciąga <style> z pliku SVG (wspólny arkusz wstawiamy do <head> raz, nie w każdej ampułce). */
function splitStyle(svgText) {
  const css = []; const body = svgText.replace(/<style>([\s\S]*?)<\/style>/g, (_, c) => { css.push(c); return ""; });
  return { css: css.join("\n"), body };
}

export async function loadGrafika(baseUrl) {
  if (G) return true;
  const out = { man: null, subst: new Map(), tpl: new Map(), tlen: new Map() };
  try {
    const amBase = `${baseUrl}ampularium/`;
    const man = await getJson(`${amBase}manifest.json`);
    const data = await getJson(`${amBase}${man.substancje}`);
    for (const s of data.substancje) out.subst.set(s.id, s);
    out.man = man;
    let css = "";
    for (const [kind, def] of Object.entries(man.opakowania)) {
      const { css: c, body } = splitStyle(await getText(`${amBase}${def.plik}`));
      css += c + "\n";
      const doc = new DOMParser().parseFromString(body, "image/svg+xml").documentElement;
      const sample = doc.querySelector("text.op-nazwa");
      const tr = sample?.getAttribute("transform") || "";
      const m = tr.match(/translate\(\s*([-\d.]+)[ ,]+([-\d.]+)\s*\)/);
      const vertical = /rotate\(-90\)/.test(tr);
      const slot = sample ? { vertical, cx: vertical ? Number(m?.[1]) : Number(sample.getAttribute("x")), cy: vertical ? Number(m?.[2]) : Number(sample.getAttribute("y")), size: Number(sample.getAttribute("font-size")) } : null;
      out.tpl.set(kind, { doc, slot, def: def.etykieta || {} });
    }
    if (man.style) css += `\n${await getText(`${amBase}${man.style}`)}`;
    ensureStyleOnce("zrm-ampularium-style", css);
  } catch { out.subst = new Map(); }
  try {
    const tBase = `${baseUrl}tlen/`;
    const man = await getJson(`${tBase}manifest.json`);
    let css = "";
    for (const [id, file] of Object.entries(man.sposoby || {})) {
      const { css: c, body } = splitStyle(await getText(`${tBase}${file}`));
      css += c + "\n"; out.tlen.set(id, body);
    }
    ensureStyleOnce("zrm-tlen-style", css);
  } catch { out.tlen = new Map(); }
  G = out;
  return true;
}

/* ---------------- pomiar tekstu, żeby dopasować nazwę do etykiety ---------------- */
let ctx = null;
function textLen(s, size) {
  ctx ||= document.createElement("canvas").getContext("2d");
  ctx.font = `800 100px "Atkinson Hyperlegible Next", "Atkinson Hyperlegible", sans-serif`;
  return ctx.measureText(s).width * size / 100;
}
function splitLines(it) {
  if (it.etykieta?.length) return [...it.etykieta];
  if (it.nazwa.length > 13 && it.nazwa.includes(" ")) { const i = it.nazwa.indexOf(" "); return [it.nazwa.slice(0, i), it.nazwa.slice(i + 1)]; }
  return [it.nazwa];
}
function fit(lines, d) {
  let size = lines.length === 1 ? d.smax : Math.min(d.smax, d.smaxWiele ?? d.smax);
  const w = Math.max(...lines.map((l) => textLen(l, size)));
  if (w > d.dostepne) size = Math.max(d.smin, size * d.dostepne / w);
  size = Math.round(size * 10) / 10;
  return { size, tls: lines.map((l) => (textLen(l, size) > d.dostepne ? d.dostepne : null)) };
}

let uidN = 0;
/** Rysunek jednej pozycji: kopia szablonu opakowania z nazwą substancji; zwraca <svg> dekoracyjny (nazwę niesie przycisk). */
export function substanceSvg(it) {
  const t = G.tpl.get(it.opakowanie);
  if (!t) return null;
  const svg = t.doc.cloneNode(true);
  const uid = `ap${++uidN}`;
  // unikalne id i odwołania (url(#…), href="#…") — kilkadziesiąt rysunków w jednym dokumencie
  const ids = new Set(); svg.querySelectorAll("[id]").forEach((e) => { ids.add(e.id); });
  const rename = (v) => { let o = v; for (const id of ids) o = o.split(`#${id})`).join(`#${uid}-${id})`).split(`#${id}"`).join(`#${uid}-${id}"`); return o; };
  svg.querySelectorAll("[id]").forEach((e) => { e.id = `${uid}-${e.id}`; });
  svg.querySelectorAll("*").forEach((e) => { for (const a of [...e.attributes]) if (a.value.includes("#")) e.setAttribute(a.name, rename(a.value)); });
  svg.removeAttribute("role"); svg.removeAttribute("aria-label");
  svg.querySelectorAll("title").forEach((e) => e.remove());
  svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
  svg.setAttribute("data-mode", "light"); // motyw ustala przodek `[data-mode="dark"]`, nie preferencja systemu
  svg.setAttribute("data-grupa", it.grupa);
  svg.setAttribute("data-szklo", it.szklo || "bezbarwne");
  if (it.opakowanie === "fiolka") svg.setAttribute("data-zawartosc", it.zawartosc || "plyn");
  // nazwa: podmiana tekstu wzorcowego
  const samples = [...svg.querySelectorAll("text.op-nazwa")];
  const sample = samples[0];
  if (sample && t.slot) {
    const parent = sample.parentNode;
    samples.forEach((e) => e.remove());
    const lines = splitLines(it);
    const { size, tls } = fit(lines, t.def);
    const gap = t.def.przerwa ?? 2.5;
    lines.forEach((ln, i) => {
      const off = (i - (lines.length - 1) / 2) * (size + gap);
      const te = mk("text", { class: "op-nazwa", "text-anchor": "middle", "font-size": String(size), dy: ".36em" });
      if (t.slot.vertical) te.setAttribute("transform", `translate(${(t.slot.cx + off).toFixed(1)} ${t.slot.cy}) rotate(-90)`);
      else { te.setAttribute("x", String(t.slot.cx)); te.setAttribute("y", (t.slot.cy + off).toFixed(1)); }
      if (tls[i]) { te.setAttribute("textLength", tls[i].toFixed(1)); te.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
      te.textContent = ln;
      parent.append(te);
    });
  }
  const vb = svg.getAttribute("viewBox").split(/\s+/).map(Number);
  const hDp = it.opakowanie === "tabletki" ? null : (G.man.wysokoscAmpulkiDp || 184);
  if (hDp) { svg.style.height = `${hDp}px`; svg.style.width = `${(hDp * vb[2] / vb[3]).toFixed(1)}px`; }
  return svg;
}

/** Rysunek sposobu podania tlenu (id urządzenia z karty) albo null. */
export function deviceSvg(id) {
  const txt = G?.tlen?.get(id);
  if (!txt) return null;
  const svg = new DOMParser().parseFromString(txt, "image/svg+xml").documentElement;
  const uid = `dv${++uidN}`;
  const ids = new Set(); svg.querySelectorAll("[id]").forEach((e) => ids.add(e.id));
  svg.querySelectorAll("[id]").forEach((e) => { e.id = `${uid}-${e.id}`; });
  svg.querySelectorAll("*").forEach((e) => { for (const a of [...e.attributes]) if (a.value.includes("#")) { let v = a.value; for (const id2 of ids) v = v.split(`#${id2})`).join(`#${uid}-${id2})`).split(`#${id2}"`).join(`#${uid}-${id2}"`); e.setAttribute(a.name, v); } });
  svg.removeAttribute("role"); svg.removeAttribute("aria-label"); svg.querySelectorAll("title").forEach((e) => e.remove());
  svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false"); svg.setAttribute("data-mode", "light");
  return svg;
}

/* ---------------- kolejność (ziarno = podejście), blok salbutamoli ---------------- */
function rng(seedStr) {
  let a = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) { a = Math.imul(a ^ seedStr.charCodeAt(i), 3432918353); a = (a << 13) | (a >>> 19); }
  return () => { a = Math.imul(a ^ (a >>> 16), 2246822507); a = Math.imul(a ^ (a >>> 13), 3266489909); a ^= a >>> 16; return (a >>> 0) / 4294967296; };
}
function shuffle(arr, r) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }
/** Wersja algorytmu z spec. §5: bloki (to samo `blok`) w jednym rzędzie obok siebie; pojedyncze pozycje tasowane z ziarna. */
export function kolejnosc(ids, subst, seed, perRow) {
  const r = rng(String(seed));
  const blocks = new Map();
  for (const id of ids) { const b = subst.get(id)?.blok; if (b) { if (!blocks.has(b)) blocks.set(b, []); blocks.get(b).push(id); } }
  const singles = shuffle(ids.filter((id) => !subst.get(id)?.blok), r);
  const n = ids.length;
  const caps = Array(Math.floor(n / perRow)).fill(perRow); if (n % perRow) caps.push(n % perRow);
  const free = caps.map((_, i) => i);
  const rows = new Map();
  for (const [, members] of blocks) {
    const ok = free.filter((i) => caps[i] >= members.length);
    const row = ok[Math.floor(r() * ok.length)];
    free.splice(free.indexOf(row), 1);
    rows.set(row, shuffle(members.slice(), r));
  }
  const out = [];
  caps.forEach((cap, ri) => {
    let row = (rows.get(ri) || []).slice();
    while (row.length < cap) row.splice(Math.floor(r() * (row.length + 1)), 0, singles.pop());
    if (rows.has(ri)) { const blk = rows.get(ri); const sing = row.filter((x) => !blk.includes(x)); row = r() < 0.5 ? [...sing, ...blk] : [...blk, ...sing]; }
    out.push(...row);
  });
  return out;
}

/* ---------------- widok kroku „Leki” ---------------- */
/**
 * @param helpers { questionBlock, stickyFoot, finishBtn, studentText }
 * @returns {{el, refresh}} albo null, gdy rysunków nie wczytano (wtedy wywołujący pokazuje prostą listę)
 */
export function renderBag(node, snap, api, helpers) {
  if (!ampulariumReady()) return null;
  const { questionBlock, stickyFoot, finishBtn } = helpers;
  const nodeItems = new Map((node.items || []).map((i) => [i.id, i]));
  const subst = G.subst;
  const visible = (kieszen) => [...subst.values()].filter((s) => s.kieszen === kieszen && nodeItems.has(s.id) && G.tpl.has(s.opakowanie)).map((s) => s.id);
  const seed = `bag:${snap.startedAt ?? ""}`;
  const bagIds = kolejnosc(visible("torba"), subst, seed, 3);
  const pocketIds = kolejnosc(visible("tabletki"), subst, `${seed}+1`, 2);
  const nameOf = (id) => { const s = subst.get(id); return s.rozroznienie_formy ? `${s.nazwa}, ${s.rozroznienie_formy}` : s.nazwa; };

  const live = h("div", { class: "sr-only", role: "status", "aria-live": "polite", "data-testid": "drug-live" });
  const cells = new Map();
  const cell = (id, pocket) => {
    const s = subst.get(id);
    const svg = substanceSvg(s);
    const b = h("button", { class: `ap-cell${pocket ? " ap-pocket" : ""}`, type: "button", "aria-pressed": "false", "aria-label": nameOf(id), "data-testid": `drug-${id}`, "data-id": id,
      onclick: () => api.act((e) => { if (!(e.getSnapshot().interactive?.work?.drugs || []).some((d) => d.itemId === id)) e.pickDrug(id); }) },
      pocket ? null : h("span", { class: "ap-loop", "aria-hidden": "true" }), svg,
      s.rozroznienie_formy ? h("span", { class: "ap-tag", "aria-hidden": "true" }, s.rozroznienie_formy) : null,
      h("span", { class: "ap-check", "aria-hidden": "true" }, icon("check")));
    cells.set(id, b);
    return b;
  };
  const strip = (ids, per, cls, pocket) => {
    const rows = [];
    for (let i = 0; i < ids.length; i += per) rows.push(ids.slice(i, i + per));
    return h("div", { class: `ap-strips ${cls}` }, rows.map((r) => {
      const cs = r.map((id) => cell(id, pocket));
      return h("div", { class: `ap-strip${pocket ? " ap-pstrip" : ""}`, "data-tag": r.some((id) => subst.get(id).rozroznienie_formy) ? "1" : "0", "data-per": String(per) }, cs);
    }));
  };
  // zakładki
  const tabs = [{ id: "torba", label: "Torba", panel: strip(bagIds, 3, "ap-bag", false) }, { id: "tabletki", label: "Kieszeń z tabletkami", panel: strip(pocketIds, 2, "ap-pockets", true) }];
  tabs.forEach((t) => { t.panel.setAttribute("role", "tabpanel"); t.panel.id = `ap-panel-${t.id}`; t.panel.setAttribute("aria-labelledby", `ap-tab-${t.id}`); });
  const tabEls = tabs.map((t) => h("button", { class: "ap-tab", type: "button", role: "tab", id: `ap-tab-${t.id}`, "aria-controls": `ap-panel-${t.id}`, "aria-selected": "false", "data-testid": `bag-tab-${t.id}`, onclick: () => selectTab(t.id) }, t.label));
  let curTab = "torba";
  function selectTab(id, focus = false) {
    curTab = id;
    tabs.forEach((t, i) => { t.panel.hidden = t.id !== id; tabEls[i].setAttribute("aria-selected", t.id === id ? "true" : "false"); tabEls[i].tabIndex = t.id === id ? 0 : -1; });
    if (focus) tabEls[tabs.findIndex((t) => t.id === id)].focus();
  }
  const tabBar = h("div", { class: "ap-tabs", role: "tablist", "aria-label": "Skąd bierzesz lek" }, tabEls);
  tabBar.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.id === curTab);
    selectTab(tabs[(i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length].id, true);
  });

  /* półka „Wybrane” */
  const count = h("span", { class: "ap-count", "data-testid": "drug-counter" });
  const chips = h("ul", { class: "ap-chips", "aria-label": "Wybrane leki", "data-testid": "drug-chips" });
  const next = h("button", { class: "btn btn-filled btn-big btn-block", type: "button", "data-testid": "drugs-next", onclick: () => setPhase("dose") }, "Dalej: dawka i droga podania");
  const shelf = h("div", { class: "ap-shelf" }, h("div", { class: "ap-shelf-head" }, count), chips);

  /* faza dawki i drogi podania */
  const doseBox = h("div", { class: "stack ap-dose", "data-testid": "drug-given" });
  const backBtn = h("button", { class: "btn btn-outline btn-block", type: "button", "data-testid": "drugs-back", onclick: () => setPhase("pick") }, "Wróć do wyboru ampułek");
  const pendingNote = h("p", { class: "xs muted", hidden: true, "data-testid": "dose-pending" }, "Wybierz dawkę dla każdego wybranego leku albo zakończ — lek bez wybranej dawki nie zostanie podany.");
  const finish = finishBtn(node.finish?.label || "Zakończ podawanie leków", () => api.finish());
  const pickView = h("div", { class: "ap-pick", "data-testid": "bag-view" }, tabBar, ...tabs.map((t) => t.panel));
  const doseView = h("div", { class: "ap-doseview", hidden: true }, h("p", { class: "overline", id: "dose-h", tabindex: "-1" }, "Dawka i droga podania"), doseBox, pendingNote);
  const footPick = stickyFoot(shelf, next), footDose = stickyFoot(backBtn, finish);
  footDose.hidden = true;
  const el = h("div", { class: "ix", "data-ix": "drugSelection" }, questionBlock(node), pickView, doseView, footPick, footDose);
  let phase = "pick";
  function setPhase(p) {
    phase = p;
    pickView.hidden = p !== "pick"; doseView.hidden = p !== "dose";
    footPick.hidden = p !== "pick"; footDose.hidden = p !== "dose";
    window.scrollTo?.(0, 0);
    if (p === "dose") doseView.querySelector("#dose-h")?.focus({ preventScroll: true });
    else (cells.get([...cells.keys()][0]))?.focus({ preventScroll: true });
  }
  selectTab("torba");

  let sig = "", prev = [];
  const detailsOf = (id) => {
    const d = subst.get(id)?.szczegoly;
    if (!d) return null;
    const rows = [["Nazwa", d.nazwa_pelna], ["Stężenie", d.stezenie], ["Ampułka", d.ampulka]].filter(([, v]) => v);
    return rows.length ? h("details", { class: "ap-details", "data-testid": `details-${id}` }, h("summary", {}, "Szczegóły"), h("dl", { class: "small" }, rows.map(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]))) : null;
  };
  function refresh(s) {
    const drugs = s.interactive?.work?.drugs || [];
    const sel = new Set(drugs.map((d) => d.itemId));
    for (const [id, b] of cells) b.setAttribute("aria-pressed", sel.has(id) ? "true" : "false");
    const shown = drugs.filter((d) => cells.has(d.itemId));
    const total = drugs.length;
    count.textContent = `Wybrane: ${total}`;
    const nsig = JSON.stringify(drugs);
    if (nsig !== sig) {
      const added = drugs.filter((d) => !prev.includes(d.itemId)).map((d) => d.itemId).filter((id) => subst.has(id));
      if (added.length && sig !== "") live.textContent = `Wybrano: ${added.map(nameOf).join(", ")}. Wybrane: ${total}`;
      prev = drugs.map((d) => d.itemId);
      sig = nsig;
      chips.replaceChildren(...(shown.length ? shown.map((d) => h("li", { class: "ap-chip", "data-testid": `chip-${d.itemId}` }, nameOf(d.itemId))) : []));
      doseBox.replaceChildren(...(drugs.length ? drugs.map((d) => {
        const it = nodeItems.get(d.itemId);
        const name = subst.has(d.itemId) ? nameOf(d.itemId) : it.label;
        const det = detailsOf(d.itemId);
        if (!needsDose(it)) return h("div", { class: "ix-dose", "data-testid": `given-${it.id}` }, h("p", { class: "small" }, icon("check"), ` ${name}`), det,
          it.doseStepPending ? h("p", { class: "xs muted", "data-testid": `dose-pending-${it.id}` }, "Dawka i schemat tego leku nie są jeszcze ustalone — bez podkroku dawki.") : null);
        const chosen = it.doseStep.options.find((o) => o.id === d.doseId);
        return h("div", { class: "ix-dose", "data-testid": `dose-${it.id}` },
          h("p", { class: "small" }, h("b", {}, name)), det,
          chosen ? h("p", { class: "small" }, icon("check"), ` ${chosen.label}`)
            : [h("p", { class: "small", id: `dq-${it.id}` }, it.doseStep.question || "Dawka i droga podania"),
              h("div", { class: "ix-list", role: "group", "aria-labelledby": `dq-${it.id}` },
                helpers.seeded(it.doseStep.options, `${it.id}:${s.startedAt ?? ""}`).map((o) => h("button", { class: "ix-btn", type: "button", "data-testid": `dose-${it.id}-${o.id}`, onclick: () => api.act((e) => e.pickDose(it.id, o.id)) }, o.label)))]);
      }) : [h("p", { class: "xs muted" }, "Nie wybrano jeszcze żadnego leku.")]));
    }
    pendingNote.hidden = !drugs.some((d) => needsDose(nodeItems.get(d.itemId)) && !d.doseId);
  }
  el.append(live);
  refresh(snap);
  return { el, refresh };
}
