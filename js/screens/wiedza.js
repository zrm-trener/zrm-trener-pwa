/**
 * Wiedza → Leki (0.8.5-wiedza): lista i karta leku wg makiety Projektanta v2 (makieta-wiedza-leki-spec-v2.md) ze zmianami z 15.12.
 * Dane: content/leki-wiedza.json (kopia pól karty leku z leki-wiedza-v3.json, bez dawek; buduje tools/build-wiedza-leki.py).
 *  - na karcie: „Wskazania” i „Przeciwwskazania” (pole `opis` nie trafia do UI);
 *  - dawkowanie_debrief nie istnieje w paczce PWA i nie ma go na liście, karcie ani w indeksie wyszukiwania;
 *  - znacznik „Treść do weryfikacji” gdy status = do-weryfikacji-pawel;
 *  - źródło: jedna linia z source_public; torba_wyboru: lista identyfikatorów kart (albo wartość logiczna).
 */
import { h, icon, catChip } from "../ui.js";
import { subScreen, loadJSON, loadIndex, go, openFeedback } from "../core.js";
import { loadResults } from "../storage.js";
import { loadGrafika, grafikaReady, substanceSvg } from "./ampularium.js";

export const LEKI_URL = "./content/leki-wiedza.json";
export const VERIFY_STATUS = "do-weryfikacji-pawel";
export const VERIFY_LABEL = "Treść do weryfikacji";
export const KONS_LABEL = "Po konsultacji lub teletransmisji EKG";
export const LEGAL_LINE = "Materiał edukacyjny. Dawek nie podajemy poza omówieniem scenariusza. Nie do użytku przy pacjencie.";
export const NO_SCEN_TEXT = "Ten lek pojawi się w kolejnych scenariuszach";

/* ---------------- dane ---------------- */
let cached = null;
export async function loadLeki() {
  if (cached) return cached;
  const data = await loadJSON(LEKI_URL);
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
export function artwork(d, big = false) {
  const wrap = h("span", { class: big ? "lek-art lek-art-big" : "lek-art", "aria-hidden": "true" });
  const s = ampEntry(d);
  const svg = s ? substanceSvg(s) : null;
  if (svg) { svg.style.height = "100%"; svg.style.width = "100%"; wrap.append(svg); }
  else wrap.append(h("span", { class: "lek-ph" }, icon("pill")));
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
    const showMark = items.some((d) => d.status === VERIFY_STATUS);
    listBox.replaceChildren(
      showMark ? h("div", { class: "lek-mark-row" }, h("span", { class: "vf-mark", "data-testid": "verify-mark-list" }, VERIFY_LABEL)) : null,
      ...(items.length
        ? [...sec(sam, sectionHead("user", "Podajesz samodzielnie", "Wg wykazu, bez dodatkowego warunku.", sam.length)),
           ...sec(kons, sectionHead("phone", KONS_LABEL, "Tylko po teletransmisji EKG i konsultacji z lekarzem oceniającym zapis.", kons.length))]
        : [h("p", { class: "muted", style: { textAlign: "center", padding: "24px" } }, "Nic nie znaleziono. Spróbuj innego słowa.")]));
  };
  const FILTERS = [["wszystkie", "Wszystkie"], ["samodzielnie", "Samodzielnie"], ["konsultacja", "Po konsultacji"], ["cwiczone", "Ćwiczone"]];
  const chips = FILTERS.map(([k, label]) => h("button", { class: "chip", type: "button", "data-f": k, "data-testid": `leki-chip-${k}`, "aria-pressed": String(k === filter), onclick: () => {
    filter = k; sessionStorage.setItem("zrm-leki-filter", k);
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.f === filter)));
    draw();
  } }, k === filter ? icon("check") : null, label));
  const refreshIcons = () => chips.forEach((c) => { const on = c.getAttribute("aria-pressed") === "true"; const ic = c.querySelector("svg"); if (on && !ic) c.prepend(icon("check")); if (!on && ic) ic.remove(); });
  chips.forEach((c) => c.addEventListener("click", refreshIcons));
  draw();
  return h("div", { class: "stack", "data-testid": "leki-panel" },
    h("label", { class: "row lek-search" }, icon("search"), h("span", { class: "sr-only" }, "Szukaj leku po nazwie"),
      h("input", { type: "search", "data-testid": "leki-szukaj", placeholder: "Szukaj leku po nazwie", autocomplete: "off", oninput: (e) => { q = norm(e.target.value); draw(); } })),
    h("div", { class: "chips lek-chips", role: "group", "aria-label": "Filtry leków" }, chips),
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
  const verify = d.status === VERIFY_STATUS;

  const title = h("h1", { class: "lek-bar-title", "aria-hidden": "false" }, d.nazwa_wyswietlana);
  const name = h("h2", { class: "lek-hero-name", "data-testid": "lek-nazwa" }, d.nazwa_wyswietlana);
  const chip = h("div", { class: "lek-chiprow" },
    h("span", { class: "lek-lpchip", "data-testid": "lek-lp" }, icon("doc"), `Lp. ${d.lp} · Dz.U. 2025 poz. 576`),
    verify ? h("span", { class: "vf-mark", "data-testid": "verify-mark" }, VERIFY_LABEL) : null);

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
  const przeciw = section("Przeciwwskazania", h("p", { class: "lek-body", "data-testid": "lek-przeciwwskazania" }, d.przeciwwskazania),
    d.source_public ? h("p", { class: "lek-source", "data-testid": "lek-zrodlo" }, `Źródło: ${d.source_public}`) : null);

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
    h("p", { class: "lek-legal", "data-testid": "lek-legal" }, LEGAL_LINE));

  const el = subScreen("wiedza-lek", "", [hero, warunek, wskazania, przeciw, gdzie, torbaSec, bar], { backTo: "#/wiedza" });
  // pasek tytułu: po przewinięciu poza nazwę z hero pokazuje nazwę leku
  const topH1 = el.querySelector(".topbar h1");
  topH1.replaceWith(title);
  title.classList.add("lek-bar-title");
  if ("IntersectionObserver" in window)
    new IntersectionObserver(([e]) => { const on = !e.isIntersecting && e.boundingClientRect.top < 0; title.classList.toggle("shown", on); el.querySelector(".topbar")?.classList.toggle("lek-scrolled", on); }, { rootMargin: "-64px 0px 0px 0px" }).observe(name);
  return el;
}
