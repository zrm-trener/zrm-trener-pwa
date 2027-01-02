/**
 * Zgodność torby leków z kartami 01–12.
 * Użycie: node tools/test-ampularium-zgodnosc.mjs [katalog-aplikacji]
 * Rozbieżności karta–ampularium są zawsze wypisywane; UI musi pokazywać dane z karty.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(process.argv[2] || repo);
let pw;
try { pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright"); }
catch (e) {
  if (process.env.PLAYWRIGHT_MODULE) throw e;
  pw = await import("/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs");
}
const json = (f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
let pass = 0, fail = 0;
function check(name, ok, detail = "") {
  if (ok) pass++; else fail++;
  if (!ok || process.env.VERBOSE) console.log((ok ? "PASS: " : "FAIL: ") + name + (ok ? "" : " -> " + detail));
}
const show = (v) => v == null || v === "" ? "(brak)" : Array.isArray(v) ? v.join(" / ") : String(v);
const norm = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

// Oczekiwana nazwa wyprowadzona niezależnie z danych karty.
function expectedName(it) {
  let name = norm(it.name);
  const label = norm(it.label);
  if (!name || (/\d$/.test(name) && label.startsWith(name) && /^,\d/.test(label.slice(name.length)))) {
    name = label.split(/\s*\(|,(?!\d)|\s+[–—]\s+|\s+\d+(?:,\d+)?\s*(?:mg|µg|mcg|g|ml|j\.)(?![\p{L}])/iu)[0].trim();
  }
  name = name.replace(/\s*\(po teletransmisji EKG i konsultacji\)/giu, "").trim();
  const allowed = ["Glukoza 20%", "Magnezu siarczan 20%, 2 g/10 ml", "Glukoza 5%", "Sodu wodorowęglan 8,4%", "Sodu chlorek 0,9%", "NaCl 0,9%", "Chlorek sodu 0,9%"];
  if (name && it.concentrationConfirmed !== true && !allowed.includes(name)) name = name.replace(/\s+\d+(?:,\d+)?\s*%(?:\s*,\s*[^,]+)?\s*$/u, "").trim() || name;
  return name || "Brak nazwy w karcie";
}

const cards = json("scenarios/index.json").scenarios.filter((m) => /^(0[1-9]|1[0-2])-/.test(m.file)).sort((a, b) => a.file.localeCompare(b.file));
check("12 aktywnych kart", cards.length === 12, String(cards.length));
const manifest = json("scenarios/grafika/ampularium/manifest.json");
const amp = new Map(json("scenarios/grafika/ampularium/" + manifest.substancje).substancje.map((s) => [s.id, s]));

const work = [];
let discrepancies = 0;
const counts = {};
function diff(where, field, card, catalog) {
  discrepancies++;
  counts[field] = (counts[field] || 0) + 1;
  console.log("ROZBIEŻNOŚĆ " + where + " [" + field + "] karta: " + show(card) + " | ampularium: " + show(catalog));
}
console.log("=== Rozbieżności między kartami a ampularium (także usunięte z widoku przez poprawkę) ===");
for (const m of cards) {
  const sc = json("scenarios/" + m.file);
  const steps = [];
  const seen = new Set();
  (function walk(x) {
    if (!x || typeof x !== "object") return;
    if (x.type === "drugSelection" && Array.isArray(x.items)) {
      if (!seen.has(x)) { seen.add(x); steps.push(x); }
      return;
    }
    for (const v of Object.values(x)) walk(v);
  })(sc);
  // Użyj klucza węzła, jeśli sam węzeł nie ma id.
  work.push({ m, steps });
  for (const [nid, node] of Object.entries(sc.nodes || {})) if (node?.type === "drugSelection") node.__testId = nid;
  if (!steps.length) console.log("INFO K" + m.file.slice(0, 2) + ": brak kroków drugSelection");
  for (const node of steps) {
    for (const it of node.items) {
      if (it.neutral) continue;
      const where = "K" + m.file.slice(0, 2) + "/" + (node.__testId || node.id) + "/" + it.id;
      const a = amp.get(it.id);
      if (!a) { diff(where, "brak pozycji w ampularium", it.name || it.label, null); continue; }
      const expected = expectedName(it);
      if (norm(it.name || expected) !== norm(a.nazwa)) diff(where, "nazwa", it.name || expected, a.nazwa);
      if (a.nazwa_karta && norm(it.name || expected) !== norm(a.nazwa_karta) && norm(a.nazwa_karta) !== norm(a.nazwa)) diff(where, "nazwa_karta", it.name || expected, a.nazwa_karta);
      if (a.etykieta && norm(a.etykieta.join(" ")) !== norm(expected)) diff(where, "etykieta", expected, a.etykieta.join(" "));
      const c = it.concentration ? (it.concentrationConfirmed === true ? it.concentration : "do potwierdzenia") : null;
      const d = a.szczegoly || {};
      if (d.nazwa_pelna && norm(d.nazwa_pelna) !== norm(it.name || expected)) diff(where, "szczegóły.nazwa", it.name || expected, d.nazwa_pelna);
      if (d.stezenie && norm(d.stezenie) !== norm(c)) diff(where, "stężenie", c, d.stezenie);
      if (d.ampulka && !JSON.stringify([it.label, it.concentration, it.form, ...(it.doseStep?.options || []).map((o) => o.label)]).includes(d.ampulka)) diff(where, "ampułka", [it.label, it.concentration].filter(Boolean).join("; "), d.ampulka);
      if (a.rozroznienie_formy && !norm(it.form).includes(norm(a.rozroznienie_formy))) diff(where, "postać", it.form, a.rozroznienie_formy);
      for (const [key, field] of [["dose", "dawka"], ["dawka", "dawka"], ["route", "droga"], ["droga", "droga"]]) {
        if (a[key] != null || d[key] != null) {
          const av = a[key] ?? d[key];
          const cv = it[key] ?? (it.doseStep?.options || []).map((o) => o.label).join(" / ");
          if (norm(av) !== norm(cv)) diff(where, field, cv, av);
        }
      }
    }
  }
  for (const node of steps) delete node.__testId;
}
console.log("=== Liczba rozbieżności: " + discrepancies + " " + JSON.stringify(counts) + " ===");

const MIME = { ".html":"text/html; charset=utf-8", ".js":"application/javascript", ".css":"text/css", ".json":"application/json", ".svg":"image/svg+xml", ".woff2":"font/woff2" };
const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
const importMap = index.match(/<script type="importmap">[\s\S]*?<\/script>/)?.[0] || "";
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent((req.url || "/").split("?")[0].replace(/^\/+/, ""));
  if (!rel) {
    res.writeHead(200, { "Content-Type": MIME[".html"] });
    res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + importMap + '<link rel="icon" href="data:,"><link rel="stylesheet" href="./css/themes.css"><link rel="stylesheet" href="./css/styles.css"></head><body></body></html>');
    return;
  }
  const f = path.resolve(root, rel);
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + server.address().port + "/";
let browser;
try {
  browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("response", (r) => { if (r.status() >= 400) errors.push("HTTP " + r.status() + " " + r.url()); });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(BASE);
  const loaded = await page.evaluate(async (base) => {
    const mod = await import(base + "js/screens/ampularium.js");
    window.ampTest = mod;
    return mod.loadGrafika(base + "scenarios/grafika/");
  }, BASE);
  check("wczytanie ampularium", loaded);

  // Tak jak w aplikacji: przekaż identyfikator scenariusza.
  const scenarioIds = new Map();
  for (const m of cards) {
    const sc = json("scenarios/" + m.file);
    for (const n of Object.values(sc.nodes || {})) scenarioIds.set(JSON.stringify(n), sc.id);
  }
  async function render(node) {
    node = { ...node, selection: { ...(node.selection || {}), enforceOnScreen: false } };
    const scenarioId = scenarioIds.get(JSON.stringify(node)) ?? null;
    return page.evaluate(async ({node, scenarioId}) => {
      const mod = window.ampTest;
      const state = { startedAt: 1, interactive: { work: { drugs: [] } } };
      const picked = { drugs: [], doses: [] };
      let view;
      const engine = {
        getSnapshot: () => state,
        pickDrug: (id) => { picked.drugs.push(id); state.interactive.work.drugs.push({ itemId: id }); },
        pickDose: (id, doseId) => { picked.doses.push([id, doseId]); const d = state.interactive.work.drugs.find((x) => x.itemId === id); if (d) d.doseId = doseId; },
        finish() {},
      };
      const api = { act: (fn) => { fn(engine); view.refresh(state); } };
      const helpers = {
        questionBlock: () => document.createElement("div"),
        stickyFoot: (...els) => { const e = document.createElement("div"); e.append(...els.filter(Boolean)); return e; },
        finishBtn: (label) => { const e = document.createElement("button"); e.textContent = label; return e; },
        seeded: (list) => [...list],
        order: (_k, list) => [...list],
        scenarioId,
      };
      const out = { items: [], picked };
      view = mod.renderBag(node, state, api, helpers);
      if (!view) return null;
      document.body.replaceChildren(view.el);
      const cells = [...view.el.querySelectorAll("[data-id]")];
      const dosesBefore = new Map();
      for (const c of cells) c.click();
      const details = (id) => {
        const el = [...view.el.querySelectorAll(".ap-details")].find((e) => e.dataset.testid === "details-" + id);
        const fields = {};
        if (!el) return fields;
        // Obsługa poprzedniej wersji ułatwia porównanie przed/po.
        for (const dt of el.querySelectorAll("dt")) fields[dt.textContent] = dt.nextElementSibling?.textContent || "";
        return fields;
      };
      for (const it of node.items || []) {
        if (it.neutral) continue;
        const c = cells.filter((e) => e.dataset.id === it.id);
        const cell = c[0];
        const options = it.doseStep?.options || [];
        const box = [...view.el.querySelectorAll(".ix-dose")].find((e) => ["dose-" + it.id, "given-" + it.id].includes(e.dataset.testid));
        const shownOptions = box ? [...box.querySelectorAll("button.ix-btn")].map((b) => ({ testid: b.dataset.testid, label: b.textContent })) : [];
        const initial = details(it.id);
        dosesBefore.set(it.id, {
          id: it.id, count: c.length,
          aria: cell?.getAttribute("aria-label") || "",
          svg: cell ? [...cell.querySelectorAll("svg text.op-nazwa")].map((t) => t.textContent).join(" ") : "",
          fallback: cell?.querySelector(".ap-fallback")?.textContent || "",
          tag: cell?.querySelector(".ap-tag")?.textContent || "",
          pocket: Boolean(cell?.classList.contains("ap-pocket")),
          rest: Boolean(cell?.classList.contains("ap-rest-cell")),
          group: cell?.querySelector("svg")?.getAttribute("data-grupa") || "",
          dataDose: cell?.getAttribute("data-dose"),
          dataRoute: cell?.getAttribute("data-route"),
          dataMissing: cell?.getAttribute("data-missing"),
          heading: box?.querySelector("p")?.textContent?.trim() || "",
          initial, shownOptions, chosen: [],
        });
        const rec = dosesBefore.get(it.id);
        for (const o of options) {
          if (it.doseStepPending) break;
          const current = [...view.el.querySelectorAll(".ix-dose")].find((e) => e.dataset.testid === "dose-" + it.id);
          const b = current && [...current.querySelectorAll("button.ix-btn")].find((x) => x.dataset.testid === "dose-" + it.id + "-" + o.id);
          if (b) {
            b.click();
            const after = [...view.el.querySelectorAll(".ix-dose")].find((e) => e.dataset.testid === "dose-" + it.id);
            const selected = [...(after?.querySelectorAll('button.ix-btn[aria-pressed="true"]') || [])];
            const selectedMatches = selected.length === 1 && selected[0].dataset.testid === "dose-" + it.id + "-" + o.id;
            const text = [...(after?.querySelectorAll(":scope > p") || [])].map((p) => p.textContent);
            if (selectedMatches) text.push(selected[0].textContent.replace(/^✓ /, ""));
            rec.chosen.push({ id: o.id, fields: details(it.id), text });
            // Umożliw sprawdzenie kolejnej opcji tej samej pozycji.
            const d = state.interactive.work.drugs.find((x) => x.itemId === it.id);
            delete d.doseId;
            view.refresh(state);
          }
        }
        out.items.push(rec);
      }
      out.extra = cells.map((c) => c.dataset.id).filter((id) => !(node.items || []).some((it) => it.id === id));
      out.neutral = cells.filter((c) => (node.items || []).some((it) => it.neutral && it.id === c.dataset.id)).map((c) => ({
        id: c.dataset.id, svg: [...c.querySelectorAll("svg text.op-nazwa")].map((t) => t.textContent).join(" "), name: details(c.dataset.id)["Nazwa"],
      }));
      return out;
    }, {node, scenarioId});
  }

  // Niezależne oczekiwania: część kliniczna stężenia widoczna dla ucznia.
  const cleanConcentrations = new Map([
    ["20 mg/ml (ampułka 2 ml = 40 mg) – ChPL drotaweryna, pkt 2", "20 mg/ml (ampułka 2 ml = 40 mg)"],
    ["1 mg/1 ml (ampułka w ZRM – decyzja recenzenta 2026-12-05)", "1 mg/1 ml"],
    ["50 mg/ml (ampułka 2 ml = 100 mg) – ChPL ketoprofen, pkt 2", "50 mg/ml (ampułka 2 ml = 100 mg)"],
    ["20 mg/ml (2%; ampułka 2 ml = 40 mg) – ChPL lidokaina 2%, pkt 2; opakowanie i dawka w worku potwierdzone przez recenzenta (2026-12-06, 02:53–02:56)", "20 mg/ml (2%; ampułka 2 ml = 40 mg)"],
    ["500 mg/ml (ampułka 2 ml = 1 g, 5 ml = 2,5 g) – ChPL metamizolu, roztwór do wstrzykiwań (Rejestr Produktów Leczniczych: opakowania 5 amp. 2 ml i 5 amp. 5 ml)", "500 mg/ml (ampułka 2 ml = 1 g, 5 ml = 2,5 g)"],
    ["10 mg/ml, butelka 100 ml = 1000 mg, gotowa do infuzji (butelka z karetki – decyzja recenzenta 2026-12-06; ChPL paracetamol, pkt 2)", "10 mg/ml, butelka 100 ml = 1000 mg, gotowa do infuzji"],
  ]);
  function expectedConcentration(it) {
    if (!it.concentration) return "brak danych w karcie";
    if (it.concentrationConfirmed !== true) return "do potwierdzenia";
    if (cleanConcentrations.has(it.concentration)) return cleanConcentrations.get(it.concentration);
    if (it.concentration === "wg zaopatrzenia ZRM (Dz.U. 2025 poz. 576)") {
      if (it.name === "Sodu wodorowęglan 8,4%") return "8,4%";
      if (it.name === "Glukoza 5%") return "5%";
      return "";
    }
    return it.concentration;
  }
  const cleanDrugText = new Map([
    ["hipoglikemia u dzieci: 0,5 g/kg mc. wg ChPL (ERC 2025 PLS: bolus 0,2 g/kg mc.)", "hipoglikemia u dzieci: 0,5 g/kg mc. (ERC 2025 PLS: bolus 0,2 g/kg mc.)"],
    ["tabletki: lęk – 50 mg na dobę w 2–3 dawkach; dla roztworu do wstrzykiwań brak ważnej ChPL w RPL", "tabletki: lęk – 50 mg na dobę w 2–3 dawkach"],
    ["zwykle 50 mg raz na dobę (postać o przedłużonym uwalnianiu); ChPL nie podaje dawkowania w stanach nagłych", "zwykle 50 mg raz na dobę (postać o przedłużonym uwalnianiu)"],
    ["nadciśnienie: początkowo 25–50 mg 2 razy na dobę; ChPL nie podaje dawkowania w stanach nagłych", "nadciśnienie: początkowo 25–50 mg 2 razy na dobę"],
  ]);
  const internalPattern = () => /recenz|do\s+(?:weryfikacji|uzupełnienia)|stężenie niepotwierdzone|niepotwierdz|TODO|FIXME|pawe[łl]|paw[łl]|house|chpl|uwaga\s*:|uwagi\s*:|\[|\]|PROPOZYCJA|\bP\d{2}-\d+\b|wg zaopatrzenia|rejestr produktów|Dz\.\s*U\.|\b\d{4}-\d{2}-\d{2}\b/iu;
  async function findInternal() {
    return page.evaluate((source) => {
      const re = new RegExp(source[0], source[1]);
      const found = [];
      const root = document.querySelector("body > .ix");
      if (!root) return ["brak widoku torby"];
      for (const el of [root, ...root.querySelectorAll("*")]) {
        // „do potwierdzenia” w szczegółach jest dozwolonym komunikatem dla ucznia.
        const own = [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent).join(" ");
        if (re.test(own)) found.push(own);
        for (const a of el.attributes) {
          if (!["aria-label", "title", "alt", "data-dose", "data-route", "data-missing"].includes(a.name)) continue;
          let value = a.value;
          if (a.name === "data-dose" || a.name === "data-route") { try { value = JSON.parse(value); } catch {} }
          const visit = (v, key = "") => {
            if (typeof v === "string") { if (key !== "id" && re.test(v)) found.push(a.name + "=" + v); }
            else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) visit(x, k);
          };
          visit(value);
        }
      }
      return found;
    }, [internalPattern().source, internalPattern().flags]);
  }

  let total = 0;
  let internalLeaks = [];
  const missingCounts = {};
  for (const { m, steps } of work) {
    let cardItems = 0;
    for (const node of steps) {
      const nid = Object.entries(json("scenarios/" + m.file).nodes || {}).find(([, n]) => JSON.stringify(n) === JSON.stringify(node))?.[0] || node.id;
      const prefix = "K" + m.file.slice(0, 2) + "/" + nid;
      const res = await render(node);
      check(prefix + ": render torby", Boolean(res));
      if (!res) continue;
      internalLeaks.push(...await findInternal());
      for (const rec of res.items) {
        const visit = (v, key = "") => {
          if (typeof v === "string") {
            if (key === "dataDose" || key === "dataRoute") { try { visit(JSON.parse(v)); } catch {} return; }
            if (key !== "id" && key !== "testid" && internalPattern().test(v)) internalLeaks.push(rec.id + ": " + key + "=" + v);
          } else if (v && typeof v === "object") {
            for (const [k, x] of Object.entries(v)) visit(x, k);
          }
        };
        visit(rec);
      }
      check(prefix + ": brak pozycji spoza karty", res.extra.length === 0, res.extra.join(","));
      for (const n of res.neutral || []) {
        const it = node.items.find((x) => x.id === n.id);
        cardItems++; total++;
        check(prefix + "/" + n.id + " (neutralna)", norm(n.svg) === expectedName(it) && norm(n.name) === expectedName(it), JSON.stringify(n));
      }
      for (const it of node.items.filter((x) => !x.neutral)) {
        cardItems++; total++;
        const where = prefix + "/" + it.id;
        const r = res.items.find((x) => x.id === it.id);
        const name = expectedName(it);
        const problems = [];
        const eq = (label, actual, expected) => { if (norm(actual) !== norm(expected)) problems.push(label + ": jest «" + show(actual) + "», oczekiwano «" + show(expected) + "»"); };
        // Build 94: K02 krok-3 ma podkrok dawki (od v2.13), więc torba pokazuje dawkę i drogę jak w innych krokach.
        const uniform = prefix === "K02/krok-3" && !it.doseStep?.options?.length;
        if (!r) { check(where, false, "brak pozycji"); continue; }
        if (r.count !== 1) problems.push("liczba pozycji w torbie: " + r.count);
        eq("nazwa na opakowaniu", r.svg || r.fallback, name);
        eq("aria-label", r.aria, name + (r.tag ? ", " + r.tag : ""));
        if (r.tag && !norm(it.form).includes(norm(r.tag))) problems.push("postać spoza karty: " + r.tag);
        if (!uniform && r.tag === "" && amp.get(it.id)?.rozroznienie_formy && norm(amp.get(it.id).nazwa) === norm(it.name)) problems.push("brak rozróżnienia postaci");
        eq("szczegóły: nazwa", r.initial["Nazwa"], name);
        const ec = expectedConcentration(it);
        if (!it.concentration || ec === "") {
          if ("Stężenie" in r.initial) problems.push("uczeń widzi puste stężenie");
        } else eq("szczegóły: stężenie", r.initial["Stężenie"] ?? "", ec);
        if (r.dataMissing != null) problems.push("uczeń ma atrybut data-missing");
        if (uniform) eq("K02 krok 3: jednakowe pola", Object.keys(r.initial).join("|"), ["Nazwa", ...(ec ? ["Stężenie"] : []), ...(it.label ? ["Opis z karty"] : [])].join("|"));
        if ("Ampułka" in r.initial) problems.push("szczegóły zawierają ampułkę z ampularium");
        const options = it.doseStep?.options || [];
        if (options.length) {
          const expected = uniform ? "" : JSON.stringify(options.map((o) => ({ id: o.id, label: norm(o.label) })));
          eq("torba: dawka", r.dataDose, expected);
          eq("torba: droga", r.dataRoute, expected);
          if (!it.doseStepPending) {
            eq("opcje dawki i drogi", r.shownOptions.map((o) => o.testid + "=" + o.label).sort().join(" | "), options.map((o) => "dose-" + it.id + "-" + o.id + "=" + o.label).sort().join(" | "));
            for (const o of options) {
              const ch = r.chosen.find((x) => x.id === o.id);
              if (!uniform) eq("wybrana dawka i droga " + o.id, ch?.fields["Dawka i droga podania"], o.label);
              if (!ch?.text.some((t) => norm(t) === norm(o.label))) problems.push("nie wyświetlono wybranej opcji " + o.id);
              if (!res.picked.doses.some(([id, dose]) => id === it.id && dose === o.id)) problems.push("wybór dawki nie przekazał id " + o.id);
            }
          }
        } else {
          for (const [label, raw, attr, missingName] of [
            ["Dawka", it.dose || it.dawka || "", r.dataDose, "dawka"],
            ["Droga podania", it.route || it.droga || "", r.dataRoute, "droga podania"],
          ]) {
            const expected = cleanDrugText.has(raw) ? cleanDrugText.get(raw) : raw;
            if (uniform || !expected) {
              if (label in r.initial) problems.push("uczeń widzi ukryte pole " + label);
            } else eq("szczegóły: " + label.toLowerCase(), r.initial[label], expected);
            eq("torba: " + missingName, attr, uniform ? "" : JSON.stringify(expected || null));
          }
        }
        if (r.initial["Opis z karty"]) eq("opis z karty", r.initial["Opis z karty"], it.label);
        if (!res.picked.drugs.includes(it.id)) problems.push("wybór leku nie przekazał id");
        for (const [f, missing] of [
          ["stężenie", !it.concentration],
          ["dawka", !options.length && !it.dose && !it.dawka],
          ["droga podania", !options.length && !it.route && !it.droga],
        ]) if (missing) missingCounts[f] = (missingCounts[f] || 0) + 1;
        check(where, problems.length === 0, problems.join("; "));
        if (process.env.GRAPHICS) console.log("GRAFIKA " + where + " " + name + " | " + (r.rest ? "pozostałe" : r.pocket ? "tabletki" : "torba") + " | " + r.group);
      }
    }
    const failed = fail;
    check(m.file + ": widok ucznia bez tekstów wewnętrznych", internalLeaks.length === 0, internalLeaks.slice(0, 10).join(" | "));
    internalLeaks = [];
    console.log("KARTA " + m.file + ": sprawdzono " + cardItems + " pozycji w " + steps.length + " krokach; łącznie FAIL: " + failed);
  }

  // Brak jakiegokolwiek pola nie może uzupełniać danych z ampularium.
  const synthetic = { id: "test-braki", type: "drugSelection", items: [
    { id: "lp-33", label: "" },
    { id: "lp-47", name: "Kwas traneksamowy" },
    { id: "lp-21", name: "Glukoza 20%" },
    { id: "lp-28", name: "Magnezu siarczan 20%, 2 g/10 ml" },
  ] };
  const syn = await render(synthetic);
  if (syn) {
    const [none, txa, glu, mag] = syn.items;
    check("brak nazwy jest jawny", none.aria === "Brak nazwy w karcie", none.aria);
    await page.evaluate(() => localStorage.setItem("zrm-trener-recenzja", "1"));
    const synReview = await render(synthetic);
    await page.evaluate(() => localStorage.removeItem("zrm-trener-recenzja"));
    check("braki nie są uzupełniane z ampularium", ["Stężenie", "Dawka", "Droga podania"].every((k) =>
      !(k in none.initial) && !(k in txa.initial) &&
      synReview?.items[0].initial[k] === "brak danych w karcie" && synReview?.items[1].initial[k] === "brak danych w karcie"),
      JSON.stringify([none.initial, txa.initial, synReview?.items.map(x => x.initial)]));
    check("dozwolona etykieta Glukoza 20%", glu.svg === "Glukoza 20%", glu.svg);
    check("dozwolona etykieta Magnezu siarczan", mag.svg === "Magnezu siarczan 20%, 2 g/10 ml", mag.svg);
  } else check("test brakujących pól", false, "brak widoku");

  // Pola wewnętrzne w nazwie, dawce i drodze; niejednoznaczne pola są ukrywane.
  const internalSynthetic = { id: "test-wewnetrzne", type: "drugSelection", items: [
    { id: "a", name: "Atropina [TODO Paweł]", label: "Atropina [TODO Paweł]", concentration: "decyzja recenzenta: 1 mg/ml", concentrationConfirmed: true, dose: "0,5 mg – uwaga: do weryfikacji", route: "House: sprawdzić" },
    { id: "b", name: "Adrenalina", label: "Adrenalina, roztwór do wstrzykiwań 1 mg/ml", concentration: "TODO", concentrationConfirmed: true,
      doseStep: { question: "Wybierz dawkę [recenzja]", options: [
        { id: "1", label: "1 mg i.v. [do weryfikacji]" },
        { id: "2", label: "TODO: dawkę ustali Paweł" },
      ] } },
  ] };
  const original = JSON.stringify(internalSynthetic);
  const hiddenRes = await render(internalSynthetic);
  if (hiddenRes) {
    const [a, b] = hiddenRes.items;
    check("notatki usunięte z nazwy i dawki", a.aria === "Atropina" && a.initial["Dawka"] === "0,5 mg", JSON.stringify(a));
    check("niejednoznaczne pola ukryte przed uczniem", !("Stężenie" in a.initial) && !("Droga podania" in a.initial) && b.shownOptions.length === 1, JSON.stringify([a.initial, b.shownOptions]));
    check("czyste stężenie z label tej samej pozycji", b.initial["Stężenie"] === "1 mg/ml", JSON.stringify(b.initial));
    const leaks = await findInternal();
    check("test pól syntetycznych bez tekstów wewnętrznych", leaks.length === 0, leaks.join(" | "));
  } else check("test pól wewnętrznych", false, "brak widoku");

  await page.evaluate(() => localStorage.setItem("zrm-trener-recenzja", "1"));
  try {
    let reviewProblems = [];
    let reviewCount = 0;
    for (const { m, steps } of work) {
      for (const node of steps) {
        const res = await render(node);
        for (const it of node.items.filter(x => !x.neutral)) {
          if (!it.concentration) continue;
          reviewCount++;
          const actual = res?.items.find(x => x.id === it.id)?.initial["Stężenie"];
          if (norm(actual) !== norm(it.concentration)) reviewProblems.push(m.file + "/" + it.id + ": " + show(actual));
        }
      }
    }
    check("tryb recenzji pokazuje pełne stężenia (" + reviewCount + ")", reviewCount > 0 && reviewProblems.length === 0, reviewProblems.slice(0, 10).join(" | "));
  } finally {
    await page.evaluate(() => localStorage.removeItem("zrm-trener-recenzja"));
  }
  check("renderowanie nie zmienia danych karty", JSON.stringify(internalSynthetic) === original);

  console.log("INFO braki danych w kartach: " + JSON.stringify(missingCounts));
  check("brak błędów JS", errors.length === 0, errors.join(" | "));
  console.log("Sprawdzono kart: " + cards.length + ", pozycji: " + total);
  await ctx.close();
} catch (e) {
  fail++; console.error("FAIL: wyjątek", e);
} finally {
  await browser?.close();
  server.close();
}
console.log("WYNIK: " + pass + " PASS, " + fail + " FAIL");
process.exitCode = fail ? 1 : 0;
