/**
 * Wiedza → Leki → „Jednostki i stężenia” v1 — statyczna karta edukacyjna, build 0.8.5-55.
 * Dane: content/jednostki-i-stezenia-v1.1.json (kopia 1:1, md5 7cfcd1dab48dac84d39b144e59f0d930).
 * Zero pól wprowadzania, zero kalkulatora. Pola wewnętrzne (status, id bloków) nie trafiają do UI.
 */
import { h, icon } from "../ui.js";
import { subScreen, loadJSON, go } from "../core.js";

export const JEDNOSTKI_URL = "./content/jednostki-i-stezenia-v1.1.json";
let cache = null;
export async function loadJednostki() {
  if (!cache) cache = await loadJSON(JEDNOSTKI_URL);
  return cache;
}

/** Wyróżniona karta wejściowa nad listą leków. */
export function jednostkiEntryCard(d) {
  return h("a", { class: "jed-entry", href: "#/wiedza/jednostki-i-stezenia", "data-testid": "jednostki-entry" },
    h("span", { class: "jed-entry-ico", "aria-hidden": "true" }, "∑"),
    h("span", { class: "grow" },
      h("span", { class: "jed-entry-t" }, d?.tytul_krotki || "Jednostki i stężenia"),
      h("span", { class: "jed-entry-s" }, "Karta edukacyjna: jednostki, stężenia i roztwory — podstawy")),
    h("span", { class: "jed-entry-chev", "aria-hidden": "true" }, "→"));
}

function table(t, testid) {
  if (!t || !Array.isArray(t.wiersze)) return null;
  return h("div", { class: "jed-table-wrap" },
    h("table", { class: "jed-table", "data-testid": testid },
      h("thead", {}, h("tr", {}, (t.kolumny || []).map((k) => h("th", { scope: "col" }, k)))),
      h("tbody", {}, t.wiersze.map((row) => h("tr", {}, row.map((cell, i) => (i === 0 ? h("th", { scope: "row" }, cell) : h("td", {}, cell))))))));
}
const paras = (arr) => (arr || []).map((p) => h("p", {}, p));
function notes(arr, cls, titleKey = "tytul", textKey = "tresc") {
  return (arr || []).map((n) => h("div", { class: "jed-note " + cls }, n[titleKey] ? h("b", {}, n[titleKey]) : null, h("p", {}, n[textKey])));
}

function block(b) {
  const kids = [...paras(b.akapity)];
  if (b.tabela) kids.push(table(b.tabela, "jed-tabela"));
  kids.push(...notes(b.ostrzezenia, "warn"));
  kids.push(...notes(b.uwagi, "info"));
  if (b.przyklad_etykiety) kids.push(...notes([b.przyklad_etykiety], "info"));
  for (const w of b.wzory || []) {
    kids.push(h("div", { class: "jed-formula", "data-testid": "jed-wzor" }, h("b", {}, w.nazwa), h("p", { class: "jed-formula-eq" }, w.wzor), w.objasnienie ? h("p", { class: "jed-formula-note" }, w.objasnienie) : null));
  }
  if (b.krople) kids.push(h("div", { class: "jed-note info", "data-testid": "jed-krople" }, h("p", {}, b.krople.standard), h("p", {}, b.krople.uwaga)));
  for (const p of b.przyklady || []) {
    kids.push(h("div", { class: "jed-example", "data-testid": "jed-przyklad" },
      h("h3", {}, `${p.numer}. ${p.tytul}`),
      h("p", {}, p.tresc),
      h("ol", {}, (p.kroki || []).map((k) => h("li", {}, k))),
      p.wynik ? h("p", { class: "jed-result" }, h("b", {}, "Wynik: "), p.wynik.replace(/^Wynik:\s*/, "")) : null));
  }
  return h("section", { class: "jed-block", "data-testid": "jed-blok", "data-numer": String(b.numer) },
    h("h2", { class: "jed-block-t" }, h("span", { class: "jed-block-n", "aria-hidden": "true" }, String(b.numer)), h("span", {}, b.tytul)),
    ...kids);
}

export async function jednostkiScreen() {
  const d = await loadJednostki();
  const bannerLines = d.baner || [d.status_etykieta, d.zastrzezenie_glowne, d.zastrzezenie_p13];
  const iu = d.uwaga_iu;
  const parts = [
    h("div", { class: "jed-banner", role: "note", "data-testid": "jed-banner" },
      h("p", { class: "jed-banner-status" }, icon("info"), h("b", {}, bannerLines[0])),
      ...bannerLines.slice(1).map((t) => h("p", {}, t))),
    h("p", { class: "jed-lead", "data-testid": "jed-tytul" }, d.tytul),
    ...(d.bloki || []).map(block),
  ];
  if (iu) {
    parts.push(h("section", { class: "jed-block jed-iu", "data-testid": "jed-iu" },
      h("h2", { class: "jed-block-t" }, iu.tytul),
      h("p", {}, iu.tresc),
      (iu.przyklady || []).length ? h("ul", { class: "jed-ul" }, iu.przyklady.map((p) => h("li", {}, p))) : null));
  }
  if (d.zrodlo_etykieta || (d.zrodla || []).length) parts.push(h("section", { class: "jed-sources", "data-testid": "jed-zrodla" },
    h("h2", { class: "jed-block-t" }, "Źródła"),
    h("p", {}, d.zrodlo_etykieta),
    h("ul", { class: "jed-ul" }, (d.zrodla || []).map((z) => h("li", {}, z)))));
  const stopka = d.stopka || bannerLines;
  parts.push(h("footer", { class: "jed-footer", "data-testid": "jed-stopka" },
    ...stopka.map((t) => h("p", {}, t)),
    h("p", {}, d.zastrzezenie_wyrob)));
  return subScreen("wiedza-jednostki", d.tytul_krotki || "Jednostki i stężenia", parts, {
    backTo: "#/wiedza",
    onBack: () => { sessionStorage.setItem("zrm-wiedza-seg", "leki"); go("#/wiedza"); },
  });
}
