/**
 * Ampularium (krok „Leki”, karta 09+) i rysunki sposobów podania tlenu.
 * Specyfikacja: projekt/07-tlenoterapia/ampularium-spec-v4.md (realistyczny v3, dane substancji v4; v2 i v1 zostają jako warianty w manifestach). Dane substancji i rysunki są PLIKAMI (scenarios/grafika/ampularium/):
 * zmiana stylu albo składu torby = podmiana plików i wpisów manifestu, bez zmian w kodzie.
 *  - każdy SVG wstawiany inline dostaje unikalny prefiks id (gradienty, maski, klipy kolidują w jednym dokumencie);
 *  - motyw (jasny/ciemny) ustala przodek `[data-mode]` z themes.css (arkusz rysunków obsługuje oba), nie atrybut na <svg>;
 *  - pozycje z karty bez rysunku w zestawie dostają neutralny rysunek zastępczy (manifest.neutralny), nigdy nie są pomijane.
 *  - na opakowaniu tylko nazwa substancji z karty i postać, jeśli JSON podaje `rozroznienie_formy`; bez nazw handlowych, logo i ®; warunek z karty (np. „po teletransmisji EKG i konsultacji”) zostaje w karcie i w debriefie (`items[].label`), nie na opakowaniu;
 *  - procent (stężenie w rozumieniu concentrationRule) na etykiecie tylko przy `concentrationConfirmed` z karty (flaga w pliku ampularium tylko dla pozycji bez wpisu w karcie) albo przy nazwie standardowej „Sodu chlorek 0,9%” / „NaCl 0,9%”;
 *  - kolejność losowana raz na podejście (ziarno), osobno kieszeń z tabletkami; salbutamole (`blok`) zawsze obok siebie w jednym rzędzie;
 *  - brak wyszukiwarki, licznika i limitu na ekranie (limit tylko w ocenie).
 */
import { h, icon } from "../ui.js";
import { needsDose, pendingDrugItems } from "../interactive.js";
import { reviewModeOn } from "../core.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const mk = (tag, attrs = {}) => { const e = document.createElementNS(SVG_NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

/* ---------------- wczytanie plików rysunków ---------------- */
let G = null; // { man, subst: Map(id→wpis), tpl: Map(opakowanie→{svg, slot}), tlen: Map(deviceId→svgText) }
export const ampulariumReady = () => Boolean(G?.subst?.size);
export const grafikaReady = () => G;

async function getJson(u) { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json(); }
async function getText(u) { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.text(); }
/** Dzieli CSS na reguły najwyższego poziomu (z @media w całości) — do deduplikacji z zachowaniem kolejności pierwszego wystąpienia. */
function topRules(css) {
  const out = []; let depth = 0, cur = "";
  for (const ch of css) { cur += ch; if (ch === "{") depth++; else if (ch === "}" && --depth === 0) { out.push(cur.trim()); cur = ""; } }
  return out;
}
/** Dodaje reguły do uporządkowanego zbioru; powtórzona reguła (np. ten sam arkusz w kilku plikach SVG) nie przesuwa się na koniec i nie nadpisuje późniejszych. */
const addRules = (set, css) => { for (const r of topRules(css)) set.add(r); };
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
  const out = { man: null, subst: new Map(), tpl: new Map(), tlen: new Map(), butla: null };
  try {
    const amBase = `${baseUrl}ampularium/`;
    const man = await getJson(`${amBase}manifest.json`);
    const data = await getJson(`${amBase}${man.substancje}`);
    for (const s of data.substancje) out.subst.set(s.id, s);
    out.man = man;
    const styles = new Set();
    const addTpl = async (kind, def) => {
      const { css: c, body } = splitStyle(await getText(`${amBase}${def.plik}`));
      addRules(styles, c);
      const doc = new DOMParser().parseFromString(body, "image/svg+xml").documentElement;
      const samples = [...doc.querySelectorAll("text.op-nazwa")];
      const sample = samples[0];
      const vertical = /rotate\(-90\)/.test(sample?.getAttribute("transform") || "");
      // środek pola napisu = średnia położeń wszystkich przykładowych linii (szablon może mieć kilka linii, np. ampułka 10 ml)
      const pos = samples.map((s) => { const m = (s.getAttribute("transform") || "").match(/translate\(\s*([-\d.]+)[ ,]+([-\d.]+)\s*\)/); return vertical ? { x: Number(m?.[1]), y: Number(m?.[2]) } : { x: Number(s.getAttribute("x")), y: Number(s.getAttribute("y")) }; });
      const avg = (k) => pos.reduce((a, b) => a + b[k], 0) / pos.length;
      const slot = sample ? { vertical, cx: avg("x"), cy: avg("y"), size: Number(sample.getAttribute("font-size")), style: sample.getAttribute("style") || "" } : null;
      out.tpl.set(kind, { doc, slot, def: def.etykieta || {} });
    };
    for (const [kind, def] of Object.entries(man.opakowania)) await addTpl(kind, def);
    if (man.neutralny) await addTpl("neutralny", man.neutralny);
    let css = man.style ? await getText(`${amBase}${man.style}`) : [...styles].join("\n");
    ensureStyleOnce("zrm-ampularium-style", css);
  } catch { out.subst = new Map(); }
  try {
    const tBase = `${baseUrl}tlen/`;
    const man = await getJson(`${tBase}manifest.json`);
    // Kolejność arkuszy ma znaczenie: butla (tylko wartości domyślne `svg.rz`) idzie PIERWSZA, żeby jej bazowy CSS nie nadpisał
    // wzmocnienia kontrastu (CONTRAST_CSS: kontur głowy i sprzętu, WCAG 1.4.11) wbudowanego w pliki sposobów podania.
    const styles = new Set();
    if (man.butla) { const { css: c, body } = splitStyle(await getText(`${tBase}${man.butla}`)); addRules(styles, c); out.butla = body; }
    for (const [id, file] of Object.entries(man.sposoby || {})) {
      const { css: c, body } = splitStyle(await getText(`${tBase}${file}`));
      addRules(styles, c);
      out.tlen.set(id, body);
    }
    ensureStyleOnce("zrm-tlen-style", [...styles].join("\n"));
  } catch { out.tlen = new Map(); }
  G = out;
  return true;
}


/** Czy nazwa to standardowa „Sodu chlorek 0,9%” / „NaCl 0,9%” (procent zostaje mimo braku concentrationConfirmed). */
export const isStandardNacl = (n) => /^\s*(?:sodu\s+chlorek|nacl)\s+0,9\s*%\s*$/i.test(String(n ?? ""));
/** Usuwa końcowe stężenie typu „ 15%”, „ 8,4%”, „ 20%, 2 g/10 ml”. */
const STRIP_PCT = /\s+\d+(?:,\d+)?\s*%(?:\s*,\s*[^,]+)?\s*$/u;
/**
 * Tekst na opakowaniu: nazwa substancji, bez niepotwierdzonego stężenia (procent w nazwie płynu = stężenie w rozumieniu concentrationRule).
 * Potwierdzenie: `concentrationConfirmed` w kopii ampularium albo w pozycji karty; wyjątek: nazwa standardowa NaCl 0,9%.
 */
export function etykietaOpakowania(s, cardItem = null) {
  let n = String(s?.nazwa ?? "").trim();
  // źródłem potwierdzenia jest karta (items[].concentrationConfirmed); flaga w pliku ampularium liczy się tylko dla pozycji bez wpisu w karcie
  const confirmed = cardItem ? cardItem.concentrationConfirmed === true : Boolean(s?.concentrationConfirmed);
  if (s?.fromCard) return n; // nazwa została już przygotowana wyłącznie z karty
  if (!confirmed && !isStandardNacl(n)) n = n.replace(STRIP_PCT, "").trim() || n;
  return n;
}

const MISSING = "brak danych w karcie";
const txt = (v) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");
const MAGNESIUM_20 = "Magnezu siarczan 20%, 2 g/10 ml";
const APPROVED_LABELS = new Set(["Glukoza 20%", MAGNESIUM_20, "Glukoza 5%", "Sodu wodorowęglan 8,4%"]);

function legacyCardName(label) {
  return txt(label).split(/\s*\(|,(?!\d)|\s+[–—]\s+|\s+\d+(?:,\d+)?\s*(?:mg|µg|mcg|g|ml|j\.)(?![\p{L}])/iu)[0].trim();
}

const DRUG_INTERNAL = /recenz|do\s+(?:weryfikacji|potwierdzenia|uzupełnienia|ustalenia)|niepotwierdz|\bTODO\b|\bFIXME\b|\bpawe[łl]|\bpaw[łl]|\bhouse\b|\bchpl\b|\buwag[ai]\s*:|\[|\]|\bPROPOZYCJA\b|\bP\d{2}-\d+\b|\breview(?:er|Note|Status)?\b|\bsourceFormula\b|\bwg\s+zaopatrzenia\b|rejestr\s+produktów\s+leczniczych|\bDz\.\s*U\./iu;
export const hasInternalDrugText = (v) => DRUG_INTERNAL.test(String(v ?? ""));

/** Usuwa tylko wyraźnie wydzielone notatki; null oznacza, że pola nie da się bezpiecznie pokazać uczniowi. */
export function studentDrugText(value) {
  let v = txt(value);
  if (!v || !hasInternalDrugText(v)) return v;
  v = v.replace(/\s*\[[^\[\]]*\]/gu, "");
  for (let i = 0; i < 5; i++) {
    const next = v.replace(/\s*\([^()]*\)/gu, (m) => hasInternalDrugText(m) ? "" : m);
    if (next === v) break;
    v = next;
  }
  // Zachowaj kliniczną część dawki, usuwając wyłącznie odwołanie do źródła.
  v = v.replace(/\s+wg\s+ChPL\b/giu, "").trim();
  // Średniki oddzielają samodzielne części. Nie wycinaj wcześniejszej dawki
  // tylko dlatego, że jej opis zawiera pauzę, np. „tabletki: lęk – 50 mg”.
  if (hasInternalDrugText(v) && v.includes(";")) {
    const parts = [];
    let depth = 0, part = "";
    for (const ch of v) {
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      if (ch === ";" && depth === 0) { parts.push(part.trim()); part = ""; }
      else part += ch;
    }
    parts.push(part.trim());
    const kept = parts.map((x) => hasInternalDrugText(x) ? studentDrugText(x) : x).filter(Boolean);
    if (kept.length && parts.some((x) => x && !hasInternalDrugText(x))) v = kept.join("; ");
  }
  // Końcowa notatka po pauzie lub średniku, poza nawiasami.
  if (hasInternalDrugText(v)) {
    let depth = 0;
    for (let i = 0; i < v.length; i++) {
      if (v[i] === "(") depth++;
      else if (v[i] === ")") depth--;
      if (depth !== 0) continue;
      const m = v.slice(i).match(/^(?:\s+[–—]\s+|\s*;\s*)/u);
      if (m) {
        const prefix = v.slice(0, i).trim();
        const suffix = v.slice(i + m[0].length).trim();
        if (prefix && suffix && hasInternalDrugText(suffix)) { v = prefix; break; }
      }
    }
  }
  v = v.trim();
  if (!v || hasInternalDrugText(v)) return null;
  let depth = 0;
  for (const ch of v) { if (ch === "(") depth++; if (ch === ")") depth--; if (depth < 0) return null; }
  return depth === 0 ? v : null;
}

function concentrationFromSameItem(it) {
  for (const source of [txt(it?.name), txt(it?.label)]) {
    if (!source || hasInternalDrugText(source)) continue;
    const head = legacyCardName(source);
    const named = head.match(/\s(\d+(?:[.,]\d+)?\s*%)$/u);
    if (named) return named[1];
    const conc = source.match(/(?<![\p{L}\d,.])(\d+(?:[.,]\d+)?\s*(?:mg|g|µg|mcg)\s*\/\s*(?:\d+(?:[.,]\d+)?\s*)?ml)(?![\p{L}\d])/iu);
    if (conc) return conc[1];
  }
  return "";
}

/** Kopia do wyświetlania uczniowi; dane karty i identyfikatory oceny pozostają bez zmian. */
function studentDrugItem(it) {
  const out = { ...it };
  delete out.reviewNote;
  const hidden = new Set();
  for (const k of ["name", "label", "form", "dose", "dawka", "route", "droga"]) {
    if (!txt(it?.[k]) || !hasInternalDrugText(it[k])) continue;
    const cleaned = studentDrugText(it[k]);
    out[k] = cleaned ?? "";
    if (cleaned == null) hidden.add(k);
  }
  if (txt(it?.concentration)) {
    if (it.concentrationConfirmed === true) {
      if (hasInternalDrugText(it.concentration)) {
        out.concentration = studentDrugText(it.concentration) || concentrationFromSameItem(out);
        if (!out.concentration) hidden.add("concentration");
      }
    } else {
      out.concentration = "do potwierdzenia";
    }
  }
  if (it?.doseStep) {
    out.doseStep = { ...it.doseStep };
    if (txt(it.doseStep.question) && hasInternalDrugText(it.doseStep.question)) {
      out.doseStep.question = studentDrugText(it.doseStep.question) || "Dawka i droga podania";
    }
    out.doseStep.options = (it.doseStep.options || []).map((o) => {
      const c = { ...o };
      for (const k of ["label", "dose", "dawka", "route", "droga"]) {
        if (txt(o[k]) && hasInternalDrugText(o[k])) c[k] = studentDrugText(o[k]) || "";
      }
      return c;
    });
  }
  return { item: out, hidden };
}

/** Dane leku w torbie pochodzą wyłącznie z pozycji karty. */
export function cardDrugData(it, { review = false } = {}) {
  if (review) {
    const d = buildCardDrugData(it);
    if (txt(it?.concentration)) d.concentration = txt(it.concentration);
    return d;
  }
  const { item, hidden } = studentDrugItem(it);
  const d = buildCardDrugData(item);
  d.hidden = hidden;
  return d;
}
function buildCardDrugData(it) {
  const label = txt(it?.label);
  let fullName = txt(it?.name);
  // Uszkodzona nazwa w karcie, ucięta w środku ułamka (np. „Sodu chlorek 0”): użyj label tej samej pozycji karty.
  const truncated = Boolean(fullName && /\d$/.test(fullName) && label.startsWith(fullName) && /^,\d/.test(label.slice(fullName.length)));
  const issues = [];
  if (truncated) { fullName = legacyCardName(label); issues.push("ucięta nazwa w polu name"); }
  if (!fullName) fullName = legacyCardName(label);
  fullName = fullName.replace(/\s*\(po teletransmisji EKG i konsultacji\)/giu, "").trim();
  let name = fullName;
  if (name && it.concentrationConfirmed !== true && !APPROVED_LABELS.has(name) && !isStandardNacl(name) && !/^chlorek sodu 0,9%$/i.test(name)) {
    name = name.replace(STRIP_PCT, "").trim() || name;
  }
  const concentration = txt(it?.concentration);
  const options = (it?.doseStep?.options || []).map((o) => ({
    id: o.id, label: txt(o.label),
    dose: txt(o.dose) || txt(o.dawka),
    route: txt(o.route) || txt(o.droga),
  }));
  const form = txt(it?.form);
  const dose = txt(it?.dose) || txt(it?.dawka);
  const route = txt(it?.route) || txt(it?.droga);
  // Oryginalny opis z karty zachowuje rozróżnienie dystraktorów zapisanych pod tą samą nazwą.
  const baseLabel = txt(it?.name);
  const onlyBasicLabel = !label || label === baseLabel || label === fullName || label === baseLabel + ", " + form;
  return {
    name: name || "Brak nazwy w karcie",
    label,
    form,
    concentration: concentration ? (it.concentrationConfirmed === true ? concentration : "do potwierdzenia") : "",
    dose, route, options,
    description: onlyBasicLabel ? "" : label,
    missing: [
      ...(!name ? ["nazwa"] : []),
      ...(!concentration ? ["stężenie"] : []),
      ...(!dose && !options.length ? ["dawka"] : []),
      ...(!route && !options.length ? ["droga podania"] : []),
    ],
    issues,
  };
}

const GENERIC_WORDS = new Set(["kwas", "sodu", "sodowa", "sodowy", "sodowe", "siarczan", "siarczanu", "fosforan", "winian", "roztwor", "plyn", "plyny"]);
function nameTokens(v) {
  return String(v ?? "").toLowerCase().replace(/\s*\(po teletransmisji[^)]*\)/giu, "")
    .normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l")
    .split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !/^\d/.test(w) && !GENERIC_WORDS.has(w));
}
function tokenMatch(a, b) {
  if (a === b) return true;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i >= 5 && i >= Math.min(a.length, b.length) - 2;
}
/** Dopasowanie dotyczy tylko grafiki i kategorii, nigdy tekstu wyświetlanego uczniowi. */
function sameSubstance(cardName, s) {
  if (!cardName || !s) return false;
  const pct = (v) => (String(v ?? "").match(/\d+(?:,\d+)?\s*%/) || [""])[0].replace(/\s/g, "");
  const cp = pct(cardName), sp = pct(s.nazwa);
  if (cp && sp && cp !== sp) return false;
  const card = nameTokens(cardName);
  // Pierwszy składnik wpisu ampularium to substancja; dalsza część może opisywać postać.
  const catalog = [...nameTokens(s.nazwa), ...nameTokens(String(s.nazwa_karta ?? "").split(",")[0])];
  return card.some((a) => catalog.some((b) => tokenMatch(a, b)));
}
function visualForCard(it, data, catalog) {
  const byId = catalog.get(it.id);
  // Zachowaj dotychczasowe „Pozostałe pozycje” dla identyfikatorów spoza ampularium.
  if (!byId) return null;
  const name = data.name === "Brak nazwy w karcie" ? "" : data.name;
  let src = sameSubstance(name, byId) ? byId : null;
  if (!src && name) {
    const candidates = [...catalog.values()].filter((s) => sameSubstance(name, s));
    const exact = candidates.find((s) => [s.nazwa, s.nazwa_karta].some((n) => txt(n).toLowerCase() === name.toLowerCase()));
    const tablets = /^tabletki$/iu.test(data.form);
    src = exact || candidates.find((s) => (s.kieszen === "tabletki") === tablets) || candidates[0] || null;
  }
  if (!src) return null;
  const out = { id: it.id, nazwa: data.name, concentrationConfirmed: it.concentrationConfirmed === true, fromCard: true };
  for (const k of ["opakowanie", "zawartosc", "szklo", "kieszen", "grupa", "blok"]) if (src[k] !== undefined) out[k] = src[k];
  const formTag = data.form.match(/(?:do|dla)\s+[\p{L}]+/u)?.[0] || data.form;
  out.rozroznienie_formy = src.rozroznienie_formy ? (formTag || "Brak postaci w karcie") : null;
  return out;
}

/**
 * Opakowanie z karty (items[].packaging: container, glass, pocket) — źródło prawdy dla postaci, koloru szkła i kieszeni.
 * Plik ampularium podaje wygląd (np. ampulka10 = ta sama ampułka, większa pojemność); karta nadpisuje tylko to, z czym się nie zgadza.
 * Zwraca poprawki dla wpisu ampularium (puste, gdy karta nic nie mówi albo plik jest zgodny).
 */
const CONTAINER_KIND = { "ampułka": ["ampulka", "ampulka10"], "ampułkostrzykawka": ["ampulkostrzykawka"], "fiolka": ["fiolka"], "tabletki (blister)": ["tabletki"] };
const GLASS = { "bezbarwne": "bezbarwne", "brązowe": "brazowe" };
export function packagingOverrides(s, cardItem) {
  const p = cardItem?.packaging;
  if (!p || !s) return {};
  const out = {};
  const kinds = CONTAINER_KIND[p.container];
  if (kinds && !kinds.includes(s.opakowanie)) out.opakowanie = kinds[0];
  const glass = GLASS[p.glass];
  if (glass && glass !== s.szklo) out.szklo = glass;
  if (p.container === "tabletki (blister)" && s.kieszen !== "tabletki") out.kieszen = "tabletki";
  if (p.container && p.container !== "tabletki (blister)" && kinds && s.kieszen === "tabletki") out.kieszen = "torba";
  return out;
}

/* ---------------- pomiar tekstu, żeby dopasować nazwę do etykiety ---------------- */
let ctx = null;
function textLen(s, size) {
  ctx ||= document.createElement("canvas").getContext("2d");
  ctx.font = `800 100px "Atkinson Hyperlegible Next", "Atkinson Hyperlegible", sans-serif`;
  return ctx.measureText(s).width * size / 100;
}
function splitLines(it, cardItem = null) {
  const nazwa = etykietaOpakowania(it, cardItem);
  if (it.etykieta?.length) return [...it.etykieta];
  if (it.fromCard && nazwa === MAGNESIUM_20) return ["Magnezu", "siarczan", "20%, 2 g/10 ml"];
  if (nazwa.length > 13 && nazwa.includes(" ")) {
    const i = nazwa.indexOf(" ");
    const rest = nazwa.slice(i + 1);
    if (it.fromCard && rest.length > 22 && rest.includes(" ")) {
      const words = nazwa.split(" ");
      const count = nazwa.length > 36 ? 3 : 2;
      const lines = Array(count).fill("");
      let li = 0;
      for (const w of words) {
        if (lines[li] && li < count - 1 && (lines[li] + " " + w).length > Math.ceil(nazwa.length / count) + 2) li++;
        lines[li] = lines[li] ? lines[li] + " " + w : w;
      }
      return lines.filter(Boolean);
    }
    return [nazwa.slice(0, i), rest];
  }
  return [nazwa];
}
function fit(lines, d) {
  let size = lines.length === 1 ? d.smax : Math.min(d.smax, d.smaxWiele ?? d.smax);
  const w = Math.max(...lines.map((l) => textLen(l, size)));
  if (w > d.dostepne) size = Math.max(d.smin, size * d.dostepne / w);
  size = Math.round(size * 10) / 10;
  return { size, tls: lines.map((l) => (textLen(l, size) > d.dostepne ? d.dostepne : null)) };
}

let uidN = 0;
/** Unikalny prefiks id w jednym SVG (gradienty, klipy i maski nie mogą się zderzać między rysunkami); zwraca prefiks. */
function prefixIds(svg, uid) {
  const ids = new Set(); svg.querySelectorAll("[id]").forEach((e) => ids.add(e.id));
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = ids.size ? new RegExp(`#(${[...ids].sort((x, y) => y.length - x.length).map(esc).join("|")})(?![\\w-])`, "g") : null;
  const rename = (v) => (re ? v.replace(re, (_, id) => `#${uid}-${id}`) : v);
  svg.querySelectorAll("[id]").forEach((e) => { e.id = `${uid}-${e.id}`; });
  svg.querySelectorAll("*").forEach((e) => { for (const a of [...e.attributes]) if (a.value.includes("#")) e.setAttribute(a.name, rename(a.value)); });
  return uid;
}
/** Rysunek jednej pozycji: kopia szablonu opakowania z nazwą substancji; zwraca <svg> dekoracyjny (nazwę niesie przycisk). */
export function substanceSvg(it) {
  const t = G.tpl.get(it.opakowanie);
  if (!t) return null;
  const svg = t.doc.cloneNode(true);
  prefixIds(svg, `ap${++uidN}`);
  svg.removeAttribute("role"); svg.removeAttribute("aria-label");
  svg.querySelectorAll("title").forEach((e) => e.remove());
  svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
  if (it.grupa) svg.setAttribute("data-grupa", it.grupa); else svg.removeAttribute("data-grupa");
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
      if (t.slot.style) te.setAttribute("style", t.slot.style);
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
  prefixIds(svg, `dv${++uidN}`);
  svg.removeAttribute("role"); svg.removeAttribute("aria-label"); svg.querySelectorAll("title").forEach((e) => e.remove());
  svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
  return svg;
}

/**
 * Butla z reduktorem (krok 2, viewBox 260×440). Pokrętło skokowe obraca aplikacja (styl wbudowany w SVG odwołuje się do id z prefiksem,
 * więc obrót ustawiamy inline), okienko wartości pokazuje bieżący przepływ. Zwraca { svg, set(index, wartość, liczbaPozycji) } albo null.
 */
export function butlaSvg() {
  if (!G?.butla) return null;
  const svg = new DOMParser().parseFromString(G.butla, "image/svg+xml").documentElement;
  prefixIds(svg, `bu${++uidN}`);
  svg.removeAttribute("role"); svg.removeAttribute("aria-label"); svg.querySelectorAll("title").forEach((e) => e.remove());
  svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
  svg.removeAttribute("width"); svg.removeAttribute("height");
  const knob = svg.querySelector('[id$="-pokretlo-skokowe"]'), win = svg.querySelector('[id$="-przeplyw-wartosc"]');
  if (knob) { knob.style.transformOrigin = "176px 106px"; knob.style.transition = "transform .2s ease-out"; }
  const set = (idx, value, n = 12) => {
    const i = idx ?? 0;
    svg.setAttribute("data-przeplyw-index", String(i)); svg.setAttribute("data-przeplyw", value == null ? "0" : String(value));
    svg.style.setProperty("--to-przeplyw-index", String(i)); svg.style.setProperty("--to-przeplyw", value == null ? "0" : String(value));
    if (knob) knob.style.transform = `rotate(${i * 360 / n}deg)`;
    if (win) win.textContent = value == null ? "0" : String(value).replace(".", ",");
  };
  return { svg, set };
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
/** K02 krok 3: celowo puste dystraktory adrenaliny nie mogą zdradzać odpowiedzi. */
export function uniformDrugStep(node, scenarioId = null) {
  if (!node || node.id !== "krok-3") return false;
  if (scenarioId != null) return scenarioId === "anafilaksja-01";
  const items = (node.items || []).filter((it) => !it.neutral);
  return items.some((it) => needsDose(it)) && items.some((it) => !it.doseStep && !txt(it.dose || it.dawka) && !txt(it.route || it.droga));
}

/** Wspólna blokada zakończenia podawania leków — torba i widok zapasowy. */
export function drugFinishLock(node, finish, api, id) {
  const note = h("div", {
    class: "warn-box small drug-lock-note", id,
    "data-testid": "dose-pending", hidden: true,
    style: { display: "none", maxHeight: "25vh", overflowY: "auto", margin: "0 0 8px", padding: "8px 12px", overflowWrap: "anywhere" }
  });
  // Obszar statusu pozostaje w drzewie dostępności, aby zmiany były odczytywane.
  const box = h("div", { class: "drug-lock", role: "status", "aria-live": "polite", "aria-atomic": "true", id: id + "-live" }, note);
  let current = [];
  let last = null;
  const clean = (v) => reviewModeOn() ? txt(v) : (studentDrugText(v) || "");
  const name = (it) => clean(it?.name) || clean(it?.label) || "Lek";
  const fullName = name;
  finish.setAttribute("aria-describedby", id + "-live");
  finish.addEventListener("click", (ev) => {
    if (current.length) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
    }
  }, true);
  function update(drugs) {
    current = pendingDrugItems(node, drugs);
    const blocked = current.length > 0;
    finish.setAttribute("aria-disabled", blocked ? "true" : "false");
    finish.classList.toggle("drug-finish-blocked", blocked);
    finish.style.opacity = blocked ? "0.55" : "";
    finish.style.cursor = blocked ? "not-allowed" : "";
    const key = JSON.stringify(current.map((it) => it.id));
    if (key === last) return;
    last = key;
    note.hidden = !blocked;
    note.style.display = blocked ? "block" : "none";
    note.replaceChildren();
    if (blocked) {
      note.append(
        h("p", { style: { margin: "0 0 4px", fontWeight: "700" } }, current.length === 1
          ? "Brakuje dawki lub drogi podania dla leku:"
          : "Brakuje dawki lub drogi podania dla leków:"),
        h("ul", { style: { margin: "0 0 4px", paddingLeft: "20px" } }, current.map((it) => h("li", {}, fullName(it)))),
        h("p", { style: { margin: "0" } }, "Wybierz dawkę i drogę podania albo cofnij wybór leku.")
      );
    }
  }
  function undo(it, onDone) {
    if (!it) return null;
    return h("button", {
      class: "btn btn-outline btn-block drug-undo", type: "button",
      "data-testid": "drug-undo-" + it.id,
      "aria-label": "Cofnij wybór leku: " + fullName(it),
      style: { marginTop: "8px" },
      onclick: () => {
        api.act((e) => e.removeDrug(it.id));
        if (onDone) onDone(fullName(it));
      }
    }, "Cofnij wybór: " + name(it));
  }
  return { box, update, undo, blocked: () => current.length > 0 };
}

export function toggleDrugSelection(e, id) {
  const drugs = e.getSnapshot().interactive?.work?.drugs || [];
  if (drugs.some((d) => d.itemId === id)) e.removeDrug(id);
  else e.pickDrug(id);
}
export function toggleDoseSelection(e, id, doseId) {
  const d = (e.getSnapshot().interactive?.work?.drugs || []).find((x) => x.itemId === id);
  e.pickDose(id, d?.doseId === doseId ? null : doseId);
}
export function preserveDrugView(container) {
  const active = document.activeElement;
  const focusId = container.contains(active) ? active.dataset?.testid : null;
  const opened = [...container.querySelectorAll("details[open]")].map((d) => d.dataset.testid).filter(Boolean);
  return () => {
    for (const d of container.querySelectorAll("[data-testid]")) {
      if (d.tagName === "DETAILS" && opened.includes(d.dataset.testid)) d.open = true;
      if (focusId && d.dataset.testid === focusId) d.focus({ preventScroll: true });
    }
  };
}

function routeChoices(it) {
  const r = it?.routeStep;
  return Array.isArray(r?.options) ? r.options : Array.isArray(it?.routeOptions) ? it.routeOptions : [];
}

export function renderBag(node, snap, api, helpers) {
  if (!ampulariumReady()) return null;
  const { questionBlock, stickyFoot, finishBtn } = helpers;
  const nodeItems = new Map((node.items || []).map((i) => [i.id, i]));
  const review = reviewModeOn();
  const uniform = !review && uniformDrugStep(node, helpers.scenarioId ?? null);
  const cardData = new Map([...nodeItems].map(([id, it]) => [id, cardDrugData(it, { review })]));
  const subst = new Map(); // ampularium daje torbie tylko grafikę i kategorię
  for (const [id, it] of nodeItems) {
    const visual = visualForCard(it, cardData.get(id), G.subst);
    if (visual) subst.set(id, { ...visual, ...packagingOverrides(visual, it) });
  }
  if (uniform) {
    // Jednakowy rysunek dla każdej pozycji; nazwa pozostaje rozróżnieniem treści.
    const pack = G.tpl.has("ampulka") ? "ampulka" : [...G.tpl.keys()][0];
    for (const it of node.items || []) {
      if (it.neutral) continue;
      subst.set(it.id, { id: it.id, nazwa: cardData.get(it.id).name, fromCard: true, grupa: null, szklo: null,
        opakowanie: pack, rozroznienie_formy: null, blok: null });
    }
  }
  const visible = (kieszen) => [...subst.values()].filter((s) => s.kieszen === kieszen && nodeItems.has(s.id) && G.tpl.has(s.opakowanie)).map((s) => s.id);
  const seed = `bag:${snap.startedAt ?? ""}:${Math.random().toString(36).slice(2)}`; // układ torby: nowy przy każdym wyświetleniu kroku (zasady blokowe z kolejnosc() bez zmian)
  const bagIds = kolejnosc(visible("torba"), subst, seed, 3);
  const pocketIds = kolejnosc(visible("tabletki"), subst, `${seed}+1`, 2);
  // Pozycje karty bez rysunku w zestawie (np. płyny do wlewu, aerozol, butelka; wpis poza_v2 albo brak w JSON) NIE znikają: dostają neutralny rysunek
  // zastępczy w sekcji „Pozostałe pozycje” — ocena i silnik widzą je jak każdą inną. `neutral: true` (tlen — krok 2) zostaje poza listą, jak w karcie.
  const drawn = new Set([...bagIds, ...pocketIds]);
  const restItems = (node.items || []).filter((it) => !it.neutral && !drawn.has(it.id));
  for (const it of restItems) {
    subst.set(it.id, { id: it.id, nazwa: cardData.get(it.id).name, fromCard: true, grupa: null, szklo: null, opakowanie: "neutralny", rozroznienie_formy: null, blok: null, zastepczy: true });
  }
  for (const [id, d] of cardData) {
    if (d.issues.length) console.warn("Ampularium:", node.id, id, d.issues.join(", "));
  }
  const restIds = kolejnosc(restItems.map((it) => it.id), subst, `${seed}+2`, 3);
  const nameOf = (id) => { const s = subst.get(id); return s.rozroznienie_formy ? `${s.nazwa}, ${s.rozroznienie_formy}` : s.nazwa; };

  const live = h("div", { class: "sr-only", role: "status", "aria-live": "polite", "data-testid": "drug-live" });
  const cells = new Map();
  const cell = (id, pocket) => {
    const s = subst.get(id);
    const svg = substanceSvg(s);
    const b = h("button", { class: `ap-cell${pocket ? " ap-pocket" : ""}${s.zastepczy ? " ap-rest-cell" : ""}`, type: "button", "aria-pressed": "false", "aria-label": nameOf(id), "data-testid": `drug-${id}`, "data-id": id,
      "data-dose": uniform ? null : JSON.stringify(cardData.get(id).options.length ? cardData.get(id).options.map((o) => ({ id: o.id, label: o.label })) : (cardData.get(id).dose || null)),
      "data-route": uniform ? null : JSON.stringify(cardData.get(id).options.length ? cardData.get(id).options.map((o) => ({ id: o.id, label: o.label })) : (cardData.get(id).route || null)),
      "data-missing": review ? cardData.get(id).missing.join(",") : null,
      onclick: () => api.act((e) => toggleDrugSelection(e, id)) },
      pocket ? null : h("span", { class: "ap-loop", "aria-hidden": "true" }), svg || h("span", { class: "ap-fallback", "aria-hidden": "true" }, s.nazwa),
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
  const bagPanel = h("div", { class: "ap-bagwrap" }, strip(bagIds, 3, "ap-bag", false),
    restIds.length ? h("section", { class: "ap-rest", "aria-labelledby": "ap-rest-h", "data-testid": "bag-rest" }, h("h3", { class: "ap-rest-h", id: "ap-rest-h" }, "Pozostałe pozycje"), strip(restIds, 3, "ap-restbag", false)) : null);
  const tabs = [{ id: "torba", label: "Torba", panel: bagPanel }, { id: "tabletki", label: "Kieszeń z tabletkami", panel: strip(pocketIds, 2, "ap-pockets", true) }];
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
  const finish = finishBtn(node.finish?.label || "Zakończ podawanie leków", () => api.finish());
  const pickView = h("div", { class: "ap-pick", "data-testid": "bag-view" }, tabBar, ...tabs.map((t) => t.panel));
  const doseView = h("div", { class: "ap-doseview", hidden: true }, h("p", { class: "overline", id: "dose-h", tabindex: "-1" }, "Dawka i droga podania"), doseBox);
  const lock = drugFinishLock(node, finish, api, "dose-lock-note");
  const footPick = stickyFoot(shelf, next), footDose = stickyFoot(lock.box, backBtn, finish);
  footDose.hidden = true;
  const el = h("div", { class: "ix", "data-ix": "drugSelection" }, questionBlock(node), pickView, doseView, footPick, footDose);
  let phase = "pick";
  function setPhase(p) {
    phase = p;
    pickView.hidden = p !== "pick"; doseView.hidden = p !== "dose";
    footPick.hidden = p !== "pick"; footDose.hidden = p !== "dose";
    window.scrollTo?.(0, 0);
    if (p === "dose") equalizeUniform();
    if (p === "dose") doseView.querySelector("#dose-h")?.focus({ preventScroll: true });
    else (cells.get([...cells.keys()][0]))?.focus({ preventScroll: true });
  }
  selectTab("torba");

  let sig = "", prev = [], pendingRestore = null;
  const shownItem = (id) => {
    const it = nodeItems.get(id);
    return review ? it : studentDrugItem(it).item;
  };
  const studentDoseLabel = (id, doseId) => shownItem(id).doseStep?.options?.find((o) => o.id === doseId)?.label ?? "";
  const detailsOf = (id, chosen = null) => {
    const d = cardData.get(id);
    const hidden = d.hidden || new Set();
    const it = nodeItems.get(id);
    const clean = (v) => helpers.studentText ? helpers.studentText(v) : v;
    const rows = [["Nazwa", d.name, "name"]];
    const CHOICE = "do wyboru poniżej";
    if (uniform) {
      if (d.concentration) rows.push(["Stężenie", d.concentration, "concentration"]);
      const description = d.description || d.label;
      if (description) rows.push(["Opis z karty", description, "description"]);
    } else if (review) {
      rows.push(["Stężenie", d.concentration || MISSING, "concentration"]);
      if (d.options.length) {
        if (it.doseStepPending) {
          rows.push(["Dawka", d.dose || MISSING, "dose"]);
          rows.push(["Droga podania", d.route || MISSING, "route"]);
        } else if (chosen) {
          const doseLabel = studentDoseLabel(id, chosen.id);
          if (doseLabel) rows.push(["Dawka i droga podania", doseLabel, "dose-route"]);
        } else {
          rows.push(["Dawka i droga podania", CHOICE, "dose-route"]);
        }
      } else {
        rows.push(["Dawka", d.dose || MISSING, "dose"]);
        rows.push(["Droga podania", d.route || (routeChoices(it).length ? CHOICE : MISSING), "route"]);
      }
      if (d.description) rows.push(["Opis z karty", d.description, "description"]);
    } else {
      const add = (label, value, field) => {
        const v = clean(txt(value));
        if (v) rows.push([label, v, field]);
      };
      if (!hidden.has("concentration")) add("Stężenie", d.concentration, "concentration");
      const doseHidden = hidden.has("dose") || hidden.has("dawka");
      const routeHidden = hidden.has("route") || hidden.has("droga");
      if (needsDose(it)) {
        if (chosen) {
          add("Dawka i droga podania", studentDoseLabel(id, chosen.id), "dose-route");
        } else if (!d.dose && !d.route) {
          add("Dawka i droga podania", CHOICE, "dose-route");
        } else {
          add("Dawka", doseHidden ? "" : (d.dose || CHOICE), "dose");
          add("Droga podania", routeHidden ? "" : (d.route || CHOICE), "route");
        }
      } else {
        if (!doseHidden) add("Dawka", d.dose, "dose");
        if (!routeHidden) add("Droga podania", d.route || (routeChoices(it).length ? CHOICE : ""), "route");
      }
      add("Opis z karty", d.description, "description");
    }
    return h("details", { class: "ap-details", "data-testid": "details-" + id }, h("summary", {}, "Szczegóły"),
      h("dl", { class: "small" }, rows.map(([k, v, f]) => [h("dt", {}, k), h("dd", { "data-field": f }, clean(v))]),
        review && reviewModeOn() && typeof nodeItems.get(id)?.reviewNote === "string" && nodeItems.get(id).reviewNote
          ? [h("dt", {}, "Notatka recenzenta"), h("dd", { "data-field": "reviewNote", "data-testid": "review-note-" + id, style: { overflowWrap: "anywhere", whiteSpace: "pre-wrap" } }, nodeItems.get(id).reviewNote)] : null));
  };

  /** Wyrównuje wysokość jednakowych pól wszystkich pozycji K02 kroku 3. */
  let equalizing = false;
  function equalizeUniform() {
    if (!uniform || equalizing || !el.isConnected || doseView.hidden) return;
    const width = doseBox.getBoundingClientRect().width;
    if (!width) return;
    equalizing = true;
    const holder = h("div", { "aria-hidden": "true", class: "ap-uniform-measure",
      style: { position: "absolute", visibility: "hidden", pointerEvents: "none", width: width + "px", left: "0", top: "0" } });
    try {
      const pairs = [];
      for (const it of node.items || []) {
        if (it.neutral) continue;
        const det = detailsOf(it.id, null);
        det.open = true;
        det.removeAttribute("data-testid");
        const title = h("p", { class: "small" }, h("b", {}, nameOf(it.id)));
        holder.append(h("div", { class: "ix-dose" }, title, det));
        pairs.push({ title, det });
      }
      doseBox.append(holder);
      const max = new Map();
      for (const { title, det } of pairs) {
        max.set("title", Math.max(max.get("title") || 0, title.getBoundingClientRect().height));
        for (const dd of det.querySelectorAll("dd")) {
          const f = dd.dataset.field;
          max.set(f, Math.max(max.get(f) || 0, dd.getBoundingClientRect().height));
        }
      }
      for (const box of doseBox.querySelectorAll(":scope > .ix-dose")) {
        const title = box.querySelector(":scope > p");
        if (title) title.style.minHeight = Math.ceil(max.get("title") || 0) + "px";
        for (const dd of box.querySelectorAll(".ap-details dd")) {
          if (max.has(dd.dataset.field)) dd.style.minHeight = Math.ceil(max.get(dd.dataset.field)) + "px";
        }
      }
    } finally {
      holder.remove();
      equalizing = false;
    }
  }

  function refresh(s) {
    const drugs = s.interactive?.work?.drugs || [];
    const sel = new Set(drugs.map((d) => d.itemId));
    const max = node.selection?.enforceOnScreen === false ? null : node.selection?.maxItems;
    const counted = drugs.filter((d) => !(nodeItems.get(d.itemId)?.neutral)).length;
    const limitReached = Boolean(max && counted >= max);
    for (const [id, b] of cells) {
      const isSel = sel.has(id);
      b.setAttribute("aria-pressed", isSel ? "true" : "false");
      const dis = s.phase != null ? s.phase !== "decision" : false;
      b.disabled = dis;
      b.setAttribute("aria-disabled", dis ? "true" : "false");
    }
    const shown = drugs.filter((d) => cells.has(d.itemId));
    const total = drugs.length;
    count.textContent = max ? `Wybrane: ${counted} / ${max}` : `Wybrane: ${total}`;
    const nsig = JSON.stringify(drugs);
    if (nsig !== sig) {
      const restoreView = preserveDrugView(doseBox);
      const added = drugs.filter((d) => !prev.includes(d.itemId)).map((d) => d.itemId).filter((id) => subst.has(id));
      if (added.length && sig !== "") live.textContent = `Wybrano: ${added.map(nameOf).join(", ")}. Wybrane: ${total}`;
      prev = drugs.map((d) => d.itemId);
      sig = nsig;
      chips.replaceChildren(...(shown.length ? shown.map((d) => {
        const remove = () => api.act((e) => e.removeDrug(d.itemId));
        return h("li", { class: "ap-chip ap-chip-toggle", "data-testid": "chip-" + d.itemId, role: "button", tabindex: "0",
          "aria-label": "Odznacz: " + nameOf(d.itemId), onclick: remove,
          onkeydown: (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); remove(); } } }, nameOf(d.itemId));
      }) : []));
      doseBox.replaceChildren(...(drugs.length ? drugs.map((d) => {
        const it = nodeItems.get(d.itemId);
        const name = subst.has(d.itemId) ? nameOf(d.itemId) : cardData.get(d.itemId).name;
        const det = detailsOf(d.itemId, it.doseStep?.options?.find((o) => o.id === d.doseId) || null);
        if (uniform && !needsDose(it)) return h("div", { class: "ix-dose", "data-testid": "given-" + it.id }, h("p", { class: "small" }, h("b", {}, name)), det);
        if (!needsDose(it)) return h("div", { class: "ix-dose", "data-testid": `given-${it.id}` }, h("p", { class: "small" }, icon("check"), ` ${name}`), det,
          it.doseStepPending ? h("p", { class: "xs muted", "data-testid": `dose-pending-${it.id}` }, "Dawka i schemat tego leku nie są jeszcze ustalone — bez podkroku dawki.") : null);
        return h("div", { class: "ix-dose", "data-testid": `dose-${it.id}` },
          h("p", { class: "small" }, h("b", {}, name)), det,
          [h("p", { class: "small", id: `dq-${it.id}` }, shownItem(it.id).doseStep.question || "Dawka i droga podania"),
              h("div", { class: "ix-list", role: "group", "aria-labelledby": `dq-${it.id}` },
                (helpers.order ? helpers.order(`dose:${it.id}`, it.doseStep.options, it.doseStep) : helpers.seeded(it.doseStep.options, `${it.id}:${s.startedAt ?? ""}`)).filter((o) => studentDoseLabel(it.id, o.id) || !o.label).map((o) => h("button", { class: "ix-btn", type: "button", "data-testid": `dose-${it.id}-${o.id}`, "aria-pressed": d.doseId === o.id ? "true" : "false", onclick: () => api.act((e) => toggleDoseSelection(e, it.id, o.id)) }, (d.doseId === o.id ? "✓ " : "") + studentDoseLabel(it.id, o.id))))]);
      }) : [h("p", { class: "xs muted" }, "Nie wybrano jeszcze żadnego leku.")]));
      pendingRestore = restoreView;
    }
    for (const d of drugs) {
      const it = nodeItems.get(d.itemId);
      if (!it) continue;
      const box = [...doseBox.children].find((x) => x.dataset.testid === (needsDose(it) ? "dose-" : "given-") + d.itemId);
      if (box && !box.querySelector(".drug-undo")) {
        box.append(lock.undo(it, (n) => {
          live.textContent = "Cofnięto wybór leku: " + n + ".";
          doseView.querySelector("#dose-h")?.focus({ preventScroll: true });
        }));
      }
    }
    if (pendingRestore) { pendingRestore(); pendingRestore = null; }
    lock.update(drugs);
  }
  el.append(live);
  refresh(snap);
  if (uniform) {
    doseBox.style.position = "relative";
    const onLayout = () => equalizeUniform();
    doseBox.addEventListener("toggle", onLayout, true);
    if (typeof ResizeObserver !== "undefined") {
      let lastWidth = 0;
      const observer = new ResizeObserver(() => {
        if (!el.isConnected && lastWidth) { observer.disconnect(); return; }
        const w = doseBox.getBoundingClientRect().width;
        if (w && w !== lastWidth) { lastWidth = w; equalizeUniform(); }
      });
      observer.observe(doseBox);
    }
    requestAnimationFrame(onLayout);
  }
  return { el, refresh: (s) => { refresh(s); equalizeUniform(); } };
}
