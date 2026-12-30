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

  async function render(node) {
    return page.evaluate(async (node) => {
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
            rec.chosen.push({ id: o.id, fields: details(it.id), text: [...(after?.querySelectorAll(":scope > p") || [])].map((p) => p.textContent) });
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
    }, node);
  }

  let total = 0;
  const missingCounts = {};
  for (const { m, steps } of work) {
    let cardItems = 0;
    for (const node of steps) {
      const nid = Object.entries(json("scenarios/" + m.file).nodes || {}).find(([, n]) => JSON.stringify(n) === JSON.stringify(node))?.[0] || node.id;
      const prefix = "K" + m.file.slice(0, 2) + "/" + nid;
      const res = await render(node);
      check(prefix + ": render torby", Boolean(res));
      if (!res) continue;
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
        if (!r) { check(where, false, "brak pozycji"); continue; }
        if (r.count !== 1) problems.push("liczba pozycji w torbie: " + r.count);
        eq("nazwa na opakowaniu", r.svg || r.fallback, name);
        eq("aria-label", r.aria, name + (r.tag ? ", " + r.tag : ""));
        if (r.tag && !norm(it.form).includes(norm(r.tag))) problems.push("postać spoza karty: " + r.tag);
        if (r.tag === "" && amp.get(it.id)?.rozroznienie_formy && norm(amp.get(it.id).nazwa) === norm(it.name)) problems.push("brak rozróżnienia postaci");
        eq("szczegóły: nazwa", r.initial["Nazwa"], name);
        eq("szczegóły: stężenie", r.initial["Stężenie"], it.concentration ? (it.concentrationConfirmed === true ? it.concentration : "do potwierdzenia") : "brak danych w karcie");
        if ("Ampułka" in r.initial) problems.push("szczegóły zawierają ampułkę z ampularium");
        const options = it.doseStep?.options || [];
        if (options.length) {
          const expected = JSON.stringify(options.map((o) => ({ id: o.id, label: norm(o.label) })));
          eq("torba: dawka", r.dataDose, expected);
          eq("torba: droga", r.dataRoute, expected);
          if (!it.doseStepPending) {
            eq("opcje dawki i drogi", r.shownOptions.map((o) => o.testid + "=" + o.label).sort().join(" | "), options.map((o) => "dose-" + it.id + "-" + o.id + "=" + o.label).sort().join(" | "));
            for (const o of options) {
              const ch = r.chosen.find((x) => x.id === o.id);
              eq("wybrana dawka i droga " + o.id, ch?.fields["Dawka i droga podania"], o.label);
              if (!ch?.text.some((t) => norm(t) === norm(o.label))) problems.push("nie wyświetlono wybranej opcji " + o.id);
              if (!res.picked.doses.some(([id, dose]) => id === it.id && dose === o.id)) problems.push("wybór dawki nie przekazał id " + o.id);
            }
          }
        } else {
          eq("szczegóły: dawka", r.initial["Dawka"], it.dose || it.dawka || "brak danych w karcie");
          eq("szczegóły: droga", r.initial["Droga podania"], it.route || it.droga || "brak danych w karcie");
          eq("torba: dawka", r.dataDose, JSON.stringify(it.dose || it.dawka || null));
          eq("torba: droga", r.dataRoute, JSON.stringify(it.route || it.droga || null));
        }
        if (r.initial["Opis z karty"]) eq("opis z karty", r.initial["Opis z karty"], it.label);
        if (!res.picked.drugs.includes(it.id)) problems.push("wybór leku nie przekazał id");
        for (const f of (r.dataMissing || "").split(",").filter(Boolean)) missingCounts[f] = (missingCounts[f] || 0) + 1;
        check(where, problems.length === 0, problems.join("; "));
        if (process.env.GRAPHICS) console.log("GRAFIKA " + where + " " + name + " | " + (r.rest ? "pozostałe" : r.pocket ? "tabletki" : "torba") + " | " + r.group);
      }
    }
    const failed = fail;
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
    check("braki nie są uzupełniane z ampularium", ["Stężenie", "Dawka", "Droga podania"].every((k) => none.initial[k] === "brak danych w karcie" && txa.initial[k] === "brak danych w karcie"), JSON.stringify([none.initial, txa.initial]));
    check("dozwolona etykieta Glukoza 20%", glu.svg === "Glukoza 20%", glu.svg);
    check("dozwolona etykieta Magnezu siarczan", mag.svg === "Magnezu siarczan 20%, 2 g/10 ml", mag.svg);
  } else check("test brakujących pól", false, "brak widoku");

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
