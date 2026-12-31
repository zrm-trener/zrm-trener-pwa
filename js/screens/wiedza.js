/**
 * Wiedza → Leki (0.8.5-wiedza): lista i karta leku wg makiety Projektanta v2 (makieta-wiedza-leki-spec-v2.md) ze zmianami z 15.12.
 * Dane: content/leki-wiedza-v4.2.json = kopia 1:1 leki-wiedza-v4.1.json od Doktora House (md5 a47b5b043f05ee2c5c914d5639bff3bb), z dawkowaniem.
 *  - v4.1: na karcie „Przygotowanie i rozcieńczenie” (przygotowanie_i_rozcienczenie) zaraz po „Sposób podania”; erc_formula widoczne na liście i karcie;
 *  - na karcie: „Wskazania” i „Przeciwwskazania” (pole `opis` nie trafia do UI);
 *  - v4.0.0: na karcie „Dawkowanie” (dawkowanie) i „Sposób podania” (sposob_podania), w źródle zrodlo_dawkowania obok source_public;
 *    etykiety z root: status_etykieta („Treść do weryfikacji”) i zastrzezenie („Materiał edukacyjny, nie do użytku przy pacjencie”) — zawsze widoczne;
 *    pola wewnętrzne (do_recenzji_pawel, source, dawkowanie_debrief, pytania, chpl_rejestr, chpl_braki, opis_zrodlo) NIE trafiają do UI;
 *    v4 nie ma nazwa_wyswietlana — wyliczana jak w tools/build-wiedza-leki.py; tytuł karty 06 w Wiedzy zostaje bez „, dawki na kg” (decyzja House'a 15.12).
 *  - znacznik „Treść do weryfikacji” gdy status = do-weryfikacji-pawel;
 *  - źródło: jedna linia z source_public; torba_wyboru: lista identyfikatorów kart (albo wartość logiczna).
 */
import { h, icon, catChip } from "../ui.js";
import { subScreen, loadJSON, loadIndex, go, openFeedback } from "../core.js";
import { loadResults } from "../storage.js";
import { loadGrafika, grafikaReady, substanceSvg } from "./ampularium.js";
import { jednostkiEntryCard, loadJednostki } from "./jednostki.js";

export const LEKI_URL = "./content/leki-wiedza-v4.2.json";
export const VERIFY_STATUS = "do-weryfikacji-pawel";
export const VERIFY_LABEL = "Treść do weryfikacji";
export const KONS_LABEL = "Po konsultacji lub teletransmisji EKG";
export const LEGAL_LINE = "Materiał edukacyjny, nie do użytku przy pacjencie.";
export const ERC_FORMULA = "Oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału.";
export const NO_SCEN_TEXT = "Ten lek pojawi się w kolejnych scenariuszach";
export const EMPTY_PRACTICED = "Nie ćwiczyłeś jeszcze żadnego leku w scenariuszu.";

/* ---------------- dane ---------------- */
// Nazwa wyświetlana (gdy plik jej nie ma): wyjątki stężeń jak w tools/build-wiedza-leki.py, poza tym nazwa_pl z wielkiej litery.
const CONC = { 20: "Glukoza", 21: "Glukoza", 36: "Sodu chlorek", 37: "Sodu wodorowęglan" };
export function displayName(x) {
  if (x.nazwa_wyswietlana) return x.nazwa_wyswietlana;
  const c = CONC[String(x.lp)];
  const m = c ? String(x.nazwa || "").match(/(\d+(?:,\d+)?)\s*%/) : null;
  if (c && m) return c + " " + m[1] + "%";
  const n = String(x.nazwa_pl || "").trim();
  return n.charAt(0).toUpperCase() + n.slice(1);
}
// Tytuł karty 06 w zakładce Wiedza bez „, dawki na kg” (decyzja House'a 15.12) — bez zmiany pliku danych.
const TYTULY_WIEDZA = { "06": "Pediatria – NZK u dziecka, VF" };
function prepareLeki(raw) {
  const karty = Object.fromEntries(Object.entries(raw.karty || {}).map(([k, v]) => [k, TYTULY_WIEDZA[k] ? { ...v, tytul: TYTULY_WIEDZA[k] } : v]));
  return { ...raw, karty, drugs: raw.drugs.map((d) => ({ ...d, nazwa_wyswietlana: displayName(d) })) };
}
/** Podział tekstu na akapity przed kolejnym wskazaniem (po kropce i spacji, przed „Dorośli”, „Dzieci”, „Niemowlęta”, „Uwaga”…); tekst bez zmian. */
export function splitDawki(t) {
  return String(t || "").split(/\n+/).flatMap((line) => line.split(/(?<=\.)\s+(?=(?:Dorośli|Dzieci|Niemowlęta|Młodzież|Uwaga|Orientacyjnie)(?![a-ząęółśżźć]))/)).map((x) => x.trim()).filter(Boolean);
}
let cached = null;
export async function loadLeki() {
  if (cached) return cached;
  const raw = await loadJSON(LEKI_URL);
  const data = prepareLeki(raw);
  const byId = new Map(data.drugs.map((d) => [d.id, d]));
  cached = { data, byId, karty: data.karty };
  return cached;
}
/** torba_wyboru: lista identyfikatorów kart (["09","10"]) albo wartość logiczna; zawsze zwraca tablicę kart (przy true: pusta, ale sekcja się pokazuje). */
export function torbaInfo(d) {
  const t = d.torba_wyboru;
  if (Array.isArray(t)) return { show: t.length > 0, ids: t };
  if (t === true) return { show: true, ids: [] };
  return { show: false, ids: [] };
}
export const isKons = (d) => d.warunek !== "samodzielnie";
export const scenIds = (L, d) => (d.scenariusze || []).map((k) => L.karty[k]?.scenariusz_id).filter(Boolean);
export const scenTitle = (L, k) => L.karty[k]?.tytul || k;
export function practicedScenarios() {
  return new Set(loadResults().filter((r) => !r.aborted).map((r) => r.scenarioId));
}
export const isPracticed = (L, d, done = practicedScenarios()) => scenIds(L, d).some((id) => done.has(id));

/* ---------------- wyszukiwanie: tylko nazwa i Lp. ---------------- */
export const norm = (s) => String(s ?? "").toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.]/g, "").replace(/\s+/g, " ").trim();
/** Indeks: wyłącznie nazwa wyświetlana, nazwa polska i Lp. Żadnych dawek, opisów ani wskazań. */
export function buildSearchIndex(drugs) {
  return drugs.map((d) => ({ id: d.id, hay: norm(`${d.nazwa_wyswietlana} ${d.nazwa_pl} lp ${d.lp}`) }));
}
export const sortPl = (a, b) => a.nazwa_wyswietlana.localeCompare(b.nazwa_wyswietlana, "pl", { sensitivity: "base" });

/* ---------------- rysunki opakowań ---------------- */
const lpId = (lp) => { const m = String(lp).match(/^(\d+)([a-z]?)$/); return m ? `lp-${m[1].padStart(2, "0")}${m[2]}` : null; };
/** Wpis ampularium dla Lp. (salbutamol: jeden rysunek, wariant „n”); brak rysunku → null. */
function ampEntry(d) {
  const G = grafikaReady();
  if (!G?.subst?.size) return null;
  const id = String(d.lp) === "42" ? "lp-42n" : lpId(d.lp);
  const s = G.subst.get(id);
  return s && s.kieszen !== "poza_v2" ? s : null;
}
/* Placeholdery wg postaci leku (QA Projektanta 0.8.5, pkt 2): płyny do wlewu, butelka i paracetamol — neutralny pojemnik
 * ampularium-neutralny-v3.svg z PUSTĄ etykietą (bez nazwy i bez stężenia); tlen (Lp. 46) — ikona Material Symbols air;
 * aerozol (Lp. 18) — ikona Material Symbols medication. Tło kafla zostaje. */
const PH_NEUTRAL = new Set(["20", "29", "36", "39", "40", "41", "43"]);
const MS_PATH = {
  air: "M460-160q-32 0-59.5-16T356-220q-11-20-.5-40t32.5-20q13 0 23 8t18 18q5 7 13.5 10.5T460-240q17 0 28.5-11.5T500-280q0-17-11.5-28.5T460-320H120q-17 0-28.5-11.5T80-360q0-17 11.5-28.5T120-400h340q50 0 85 35t35 85q0 50-35 85t-85 35ZM120-560q-17 0-28.5-11.5T80-600q0-17 11.5-28.5T120-640h500q25 0 42.5-17.5T680-700q0-25-17.5-42.5T620-760q-16 0-30 7.5T568-731q-7 12-17 21.5t-24 9.5q-20 0-32.5-15t-6.5-32q14-42 50.5-67.5T620-840q58 0 99 41t41 99q0 58-41 99t-99 41H120Zm678 308q-20 9-39-2.5T740-288q0-14 9.5-23.5T771-328q14-8 21.5-22t7.5-30q0-25-17.5-42.5T740-440H120q-17 0-28.5-11.5T80-480q0-17 11.5-28.5T120-520h620q58 0 99 41t41 99q0 42-22 76.5T798-252Z",
  medication: "M420-360v40q0 25 17.5 42.5T480-260q25 0 42.5-17.5T540-320v-40h40q25 0 42.5-17.5T640-420q0-25-17.5-42.5T580-480h-40v-40q0-25-17.5-42.5T480-580q-25 0-42.5 17.5T420-520v40h-40q-25 0-42.5 17.5T320-420q0 25 17.5 42.5T380-360h40ZM280-120q-33 0-56.5-23.5T200-200v-440q0-33 23.5-56.5T280-720h400q33 0 56.5 23.5T760-640v440q0 33-23.5 56.5T680-120H280Zm0-80h400v-440H280v440Zm0-560q-17 0-28.5-11.5T240-800q0-17 11.5-28.5T280-840h400q17 0 28.5 11.5T720-800q0 17-11.5 28.5T680-760H280Zm0 120v440-440Z",
};
function msIcon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 -960 960 960"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
  svg.setAttribute("data-ms", name); svg.classList.add("lek-ms");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", MS_PATH[name]); path.setAttribute("fill", "currentColor");
  svg.append(path);
  return svg;
}
function placeholder(d) {
  const lp = String(d.lp);
  if (PH_NEUTRAL.has(lp)) {
    const svg = substanceSvg({ opakowanie: "neutralny", etykieta: [""], grupa: null, szklo: null });
    if (svg) { svg.style.height = "100%"; svg.style.width = "100%"; svg.setAttribute("data-ph", "neutralny"); return h("span", { class: "lek-ph lek-ph-neutral" }, svg); }
  }
  if (lp === "46") return h("span", { class: "lek-ph lek-ph-ms", "data-ph": "air" }, msIcon("air"));
  if (lp === "18") return h("span", { class: "lek-ph lek-ph-ms", "data-ph": "medication" }, msIcon("medication"));
  return h("span", { class: "lek-ph", "data-ph": "pill" }, icon("pill"));
}
export function artwork(d, big = false) {
  const wrap = h("span", { class: big ? "lek-art lek-art-big" : "lek-art", "aria-hidden": "true" });
  const s = ampEntry(d);
  const svg = s ? substanceSvg(s) : null;
  if (svg) { svg.style.height = "100%"; svg.style.width = "100%"; wrap.append(svg); }
  else wrap.append(placeholder(d));
  return wrap;
}
const loadArt = () => loadGrafika(new URL("./scenarios/grafika/", document.baseURI).href).catch(() => false);

/* ---------------- lista ---------------- */
function statusBadge(done) {
  return done
    ? h("span", { class: "lek-badge on" }, icon("check"), "Ćwiczony w scenariuszu")
    : h("span", { class: "lek-badge" }, h("span", { "aria-hidden": "true" }, "○"), "Jeszcze nie ćwiczony");
}
function row(d, done) {
  return h("a", { class: "lek-row", href: `#/wiedza/${d.id}`, "data-testid": `lek-${d.id}`, "data-lp": d.lp,
    "aria-label": `${d.nazwa_wyswietlana}, Lp. ${d.lp}, ${done ? "ćwiczony w scenariuszu" : "jeszcze nie ćwiczony"}` },
    artwork(d),
    h("span", { class: "grow lek-main" }, h("span", { class: "lek-name" }, d.nazwa_wyswietlana), h("span", { class: "lek-meta" }, h("span", { class: "lek-lp" }, `Lp. ${d.lp}`), statusBadge(done))),
    h("span", { class: "chev" }, icon("chev")));
}
function sectionHead(ico, title, sub, count) {
  return h("div", { class: "lek-sh" }, h("span", { class: "lek-sh-ico" }, icon(ico)),
    h("div", { class: "grow" }, h("h2", { class: "lek-sh-t" }, title), sub ? h("p", { class: "lek-sh-s" }, sub) : null),
    h("span", { class: "lek-count", "aria-label": `${count}` }, String(count)));
}

export async function lekiPanel() {
  const [L] = await Promise.all([loadLeki(), loadArt()]);
  const index = buildSearchIndex(L.data.drugs);
  const done = practicedScenarios();
  let filter = sessionStorage.getItem("zrm-leki-filter") || "wszystkie";
  let q = "";
  const listBox = h("div", { class: "stack", "data-testid": "leki-lista" });
  const draw = () => {
    const hits = new Set(q ? index.filter((x) => x.hay.includes(q)).map((x) => x.id) : index.map((x) => x.id));
    const items = L.data.drugs.filter((d) => hits.has(d.id)
      && (filter === "wszystkie" || (filter === "samodzielnie" && !isKons(d)) || (filter === "konsultacja" && isKons(d)) || (filter === "cwiczone" && isPracticed(L, d, done)))).sort(sortPl);
    const sam = items.filter((d) => !isKons(d)), kons = items.filter(isKons);
    const sec = (list, head) => (list.length ? [head, h("div", { class: "list lek-list" }, list.map((d) => row(d, isPracticed(L, d, done))))] : []);
    let emptyState = null;
    if (!items.length) {
      emptyState = h("div", { class: "lek-empty-box", "data-testid": "leki-empty-box" }, h("p", { class: "muted", "data-testid": "leki-pusto", style: { textAlign: "center", padding: "24px" } }, filter === "cwiczone" && !q ? EMPTY_PRACTICED : "Nic nie znaleziono. Spróbuj innego słowa."));
      // Build 0.8.5-70: wybrany filtr bez trafień, a w „Wszystkie” są leki pasujące do frazy — przycisk przełączenia na „Wszystkie”.
      if (q && filter !== "wszystkie" && hits.size) emptyState.append(h("button", { type: "button", class: "btn btn-tonal lek-all-btn", "data-testid": "leki-pokaz-wszystkie", onclick: () => {
        filter = "wszystkie"; sessionStorage.setItem("zrm-leki-filter", filter);
        chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.f === filter)));
        refreshIcons();
        draw();
        listBox.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      } }, "Pokaż we wszystkich lekach (" + hits.size + ")"));
    }
    listBox.replaceChildren(
      h("div", { class: "lek-mark-row lek-labels", "data-testid": "leki-etykiety" }, h("span", { class: "vf-mark", "data-testid": "verify-mark-list" }, L.data.status_etykieta || VERIFY_LABEL), h("span", { class: "lek-zastrz", "data-testid": "zastrzezenie-list" }, L.data.zastrzezenie || LEGAL_LINE), h("span", { class: "lek-zastrz lek-erc", "data-testid": "erc-formula-list" }, (typeof L.data.erc_formula === "string" && L.data.erc_formula.trim()) || ERC_FORMULA)),
      ...(items.length
        ? [...sec(sam, sectionHead("user", "Podajesz samodzielnie", "Wg wykazu, bez dodatkowego warunku.", sam.length)),
           ...sec(kons, sectionHead("phone", KONS_LABEL, "Tylko po teletransmisji EKG i konsultacji z lekarzem oceniającym zapis.", kons.length))]
        : [emptyState]));
  };
  const FILTERS = [["wszystkie", "Wszystkie"], ["samodzielnie", "Samodzielnie"], ["konsultacja", "Po konsultacji"], ["cwiczone", "Ćwiczone"]];
  const chips = FILTERS.map(([k, label]) => h("button", { class: "chip", type: "button", "data-f": k, "data-testid": `leki-chip-${k}`, "aria-pressed": String(k === filter), onclick: () => {
    filter = k; sessionStorage.setItem("zrm-leki-filter", k);
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.f === filter)));
    draw();
  } }, k === filter ? icon("check") : null, label));
  const refreshIcons = () => chips.forEach((c) => { const on = c.getAttribute("aria-pressed") === "true"; const ic = c.querySelector(".mark"); if (on && !ic) c.prepend(icon("check")); if (!on && ic) ic.remove(); });
  chips.forEach((c) => c.addEventListener("click", refreshIcons));
  // QA2 pkt 3: po wybraniu chipu przewiń rząd tak, żeby zaznaczony chip był cały widoczny (tylko w poziomie, bez przewijania strony)
  const chipsRow = h("div", { class: "chips lek-chips", role: "group", "aria-label": "Filtry leków" }, chips);
  const revealChip = (chip) => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const x = window.scrollX, y = window.scrollY;
    chip.scrollIntoView({ inline: "nearest", block: "nearest", behavior: reduce ? "auto" : "smooth" });
    // rząd ma padding 16 px: jeśli chip stoi w strefie paddingu (przy krawędzi), dosuń go o tę różnicę
    const fix = () => {
      const rr = chipsRow.getBoundingClientRect(), cr = chip.getBoundingClientRect();
      const padL = parseFloat(getComputedStyle(chipsRow).paddingLeft) || 0, padR = parseFloat(getComputedStyle(chipsRow).paddingRight) || 0;
      let dx = 0;
      if (cr.left < rr.left + padL) dx = cr.left - (rr.left + padL);
      else if (cr.right > rr.right - padR) dx = cr.right - (rr.right - padR);
      if (Math.abs(dx) > 0.5) chipsRow.scrollBy({ left: dx, behavior: reduce ? "auto" : "smooth" });
      if (window.scrollX !== x || window.scrollY !== y) window.scrollTo(x, y); // strona nie przewija się w pionie
    };
    if (reduce) fix(); else setTimeout(fix, 450);
  };
  chips.forEach((c) => c.addEventListener("click", () => revealChip(c)));
  draw();
  // Build 0.8.5-70: wyszukiwarka leków jako formularz z przyciskiem-lupką „Szukaj” i przyciskiem czyszczenia × (jak w Objawy/Badania/EKG).
  const lekInput = h("input", { type: "search", "data-testid": "leki-szukaj", placeholder: "Szukaj leku po nazwie", autocomplete: "off", enterkeyhint: "search", "aria-label": "Szukaj leku po nazwie", oninput: (e) => { q = norm(e.target.value); lekClear.hidden = !e.target.value; draw(); } });
  const lekClear = h("button", { type: "button", class: "lek-clear", "aria-label": "Wyczyść wyszukiwanie", "data-testid": "leki-clear", hidden: true, onclick: () => { lekInput.value = ""; q = ""; lekClear.hidden = true; draw(); lekInput.focus(); } }, "×");
  const lekSearch = h("form", { class: "row lek-search", role: "search", onsubmit: (e) => {
    e.preventDefault();
    q = norm(lekInput.value);
    if (!lekInput.value.trim()) { lekInput.focus(); return; }
    draw();
    lekInput.blur();
    listBox.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  } },
    h("button", { type: "submit", class: "lek-search-btn", "aria-label": "Szukaj", "data-testid": "leki-szukaj-btn" }, icon("search")),
    lekInput,
    lekClear);
  let jedCard = null;
  try { jedCard = jednostkiEntryCard(await loadJednostki()); } catch { jedCard = null; }
  return h("div", { class: "stack", "data-testid": "leki-panel" },
    jedCard,
    lekSearch,
    h("div", { class: "lek-chips-wrap" }, chipsRow),
    listBox,
    h("p", { class: "small muted row", "data-testid": "leki-offline", style: { justifyContent: "center" } }, icon("download"), "Wszystko dostępne offline"));
}

/* ---------------- karta leku ---------------- */
function section(title, ...children) {
  return h("section", { class: "card lek-sec" }, h("h2", { class: "lek-sec-t" }, title), ...children);
}
function scenRow(L, idx, k, label = null) {
  const sid = L.karty[k]?.scenariusz_id;
  const meta = idx.scenarios.find((s) => s.id === sid);
  return h("a", { class: "lek-scen", href: `#/scenariusz/${sid}`, "data-testid": `scen-${k}` },
    h("span", { class: "grow" }, h("span", { class: "lek-scen-t" }, label ? `${label}${scenTitle(L, k)}` : scenTitle(L, k)), meta?.category ? catChip(meta.category) : null),
    h("span", { class: "chev" }, icon("chev")));
}

export async function lekCardScreen(id) {
  const [L, idx] = await Promise.all([loadLeki(), loadIndex(), loadArt()]);
  const d = L.byId.get(id);
  if (!d) return go("#/wiedza");
  const sc = d.scenariusze || [];
  const torba = torbaInfo(d);
  const kons = isKons(d);
  const verify = true; // etykieta „Treść do weryfikacji” zawsze widoczna (także bez ?recenzja=1)
  const verifyText = L.data.status_etykieta || VERIFY_LABEL;
  const zastrz = L.data.zastrzezenie || LEGAL_LINE;
  const erc = (typeof L.data.erc_formula === "string" && L.data.erc_formula.trim()) || ERC_FORMULA;

  const title = h("h1", { class: "lek-bar-title", "aria-hidden": "false" }, d.nazwa_wyswietlana);
  const name = h("h2", { class: "lek-hero-name", "data-testid": "lek-nazwa" }, d.nazwa_wyswietlana);
  const chip = h("div", { class: "lek-chiprow" },
    h("span", { class: "lek-lpchip", "data-testid": "lek-lp" }, icon("doc"), `Lp. ${d.lp} · Dz.U. 2025 poz. 576`),
    verify ? h("span", { class: "vf-mark", "data-testid": "verify-mark" }, verifyText) : null,
    h("span", { class: "lek-zastrz", "data-testid": "zastrzezenie" }, zastrz));

  const hero = h("section", { class: "lek-hero", "aria-label": "Lek" },
    h("div", { class: "lek-hero-top" },
      artwork(d, true),
      h("div", { class: "grow lek-hero-tx" },
        h("p", { class: "lek-over" }, "Nazwa międzynarodowa"), name,
        h("p", { class: "lek-over" }, "Postać wg wykazu"), h("p", { class: "lek-form", "data-testid": "lek-postac" }, d.postac))),
    chip);
  const warunek = section("Warunek podania", h("div", { class: "lek-cond" },
    h("span", { class: "lek-sh-ico" }, icon(kons ? "phone" : "user")),
    h("div", {}, h("b", {}, kons ? "Po konsultacji" : "Podajesz samodzielnie"),
      h("span", { class: "lek-cond-s" }, kons ? "Po teletransmisji EKG i konsultacji z lekarzem oceniającym zapis EKG." : "Wykaz nie wiąże podania z konsultacją."))));
  const wskazania = section("Wskazania", h("p", { class: "lek-body", "data-testid": "lek-wskazania" }, d.wskazania));
  const przeciw = section("Przeciwwskazania", h("p", { class: "lek-body", "data-testid": "lek-przeciwwskazania" }, d.przeciwwskazania));

  const txt = (v) => (typeof v === "string" ? v.trim() : "");
  const dawk = txt(d.dawkowanie), sposob = txt(d.sposob_podania);
  const srcPub = txt(d.source_public), srcDawk = txt(d.zrodlo_dawkowania);
  const dawkowanie = dawk ? section("Dawkowanie", h("div", { class: "lek-body lek-dawki", "data-testid": "lek-dawkowanie" }, splitDawki(dawk).map((p) => h("p", {}, p)))) : null;
  const sposobSec = sposob ? section("Sposób podania", h("div", { class: "lek-body", "data-testid": "lek-sposob" }, splitDawki(sposob).map((p) => h("p", {}, p)))) : null;
  // v4.1: statyczne pole „Przygotowanie i rozcieńczenie” (przygotowanie_i_rozcienczenie) zaraz po „Sposób podania” — wyłącznie tekst z JSON-a.
  const przyg = txt(d.przygotowanie_i_rozcienczenie);
  const przygSec = przyg ? section("Przygotowanie i rozcieńczenie", h("div", { class: "lek-body", "data-testid": "lek-przygotowanie" }, splitDawki(przyg).map((p) => h("p", {}, p)))) : null;
  const sameSrc = srcPub && srcDawk && srcPub.replace(/\s+/g, " ") === srcDawk.replace(/\s+/g, " ");
  const zrodlo = (srcPub || srcDawk)
    ? h("section", { class: "card lek-sec", "data-testid": "lek-zrodla" }, h("h2", { class: "lek-sec-t" }, "Źródło"),
        srcPub ? h("p", { class: "lek-source", "data-testid": "lek-zrodlo" }, srcPub) : null,
        srcDawk && !sameSrc ? h("p", { class: "lek-source", "data-testid": "lek-zrodlo-dawkowania" }, h("b", {}, "Dawkowanie: "), srcDawk) : null)
    : null;

  const gdzieTitle = h("h2", { class: "lek-sec-t", id: "gdzie-cwiczysz", tabindex: "-1" }, "Gdzie ćwiczysz");
  const gdzie = h("section", { class: "card lek-sec", "data-testid": "lek-gdzie", "aria-labelledby": "gdzie-cwiczysz" }, gdzieTitle,
    sc.length
      ? h("div", { class: "lek-scenlist" }, sc.map((k) => scenRow(L, idx, k)))
      : h("p", { class: "lek-none", "data-testid": "lek-brak-scen" }, h("span", { class: "lek-sh-ico" }, icon("info")), NO_SCEN_TEXT));
  const torbaSec = torba.show
    ? h("section", { class: "card lek-sec", "data-testid": "lek-torba", "aria-labelledby": "w-torbie" },
        h("h2", { class: "lek-sec-t", id: "w-torbie" }, "W torbie leków"),
        h("p", { class: "lek-cap" }, "Lek występuje jako pozycja do wyboru w kroku „torba”."),
        torba.ids.length ? h("div", { class: "lek-scenlist" }, torba.ids.map((k) => scenRow(L, idx, k, "W torbie leków scenariusza: "))) : null)
    : null;

  // przycisk główny: 1 scenariusz → otwiera; kilka → przewija do „Gdzie ćwiczysz”; 0 → brak przycisku
  let primary = null;
  if (sc.length === 1) primary = h("a", { class: "btn btn-filled btn-big grow", href: `#/scenariusz/${L.karty[sc[0]]?.scenariusz_id}`, "data-testid": "lek-cwicz" }, "Ćwicz w scenariuszu");
  else if (sc.length > 1)
    primary = h("button", { class: "btn btn-filled btn-big grow", type: "button", "data-testid": "lek-cwicz", "aria-label": "Ćwicz w scenariuszu, przejdź do listy scenariuszy", onclick: () => {
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      gdzieTitle.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      gdzieTitle.focus({ preventScroll: true });
    } }, "Ćwicz w scenariuszu", icon("chevDown"));
  const flag = h("button", { class: "icon-btn lek-flag", type: "button", "aria-label": "Zgłoś wątpliwość", "data-testid": "lek-zglos", onclick: () => openFeedback({ type: "watpliwosc", screen: `wiedza/${id}` }) }, icon("flag"));
  const bar = h("div", { class: "actionbar no-print lek-actions" },
    h("div", { class: "row lek-actions-row", style: { justifyContent: sc.length ? "stretch" : "flex-end" } }, primary, flag),
    h("p", { class: "lek-legal", "data-testid": "lek-legal" }, zastrz),
    h("p", { class: "lek-legal lek-erc", "data-testid": "lek-erc" }, erc));

  const el = subScreen("wiedza-lek", "", [hero, warunek, wskazania, przeciw, dawkowanie, sposobSec, przygSec, zrodlo, gdzie, torbaSec, bar], { backTo: "#/wiedza" });
  // pasek tytułu: po przewinięciu poza nazwę z hero pokazuje nazwę leku
  const topH1 = el.querySelector(".topbar h1");
  topH1.replaceWith(title);
  title.classList.add("lek-bar-title");
  if ("IntersectionObserver" in window)
    new IntersectionObserver(([e]) => { const on = !e.isIntersecting && e.boundingClientRect.top < 0; title.classList.toggle("shown", on); el.querySelector(".topbar")?.classList.toggle("lek-scrolled", on); }, { rootMargin: "-64px 0px 0px 0px" }).observe(name);
  return el;
}
