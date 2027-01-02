/**
 * 93 pozycje z raportu rozbieżności 2026-12-30 oraz pole reviewNote.
 * Użycie: node tools/test-ampularium-93.mjs [katalog-aplikacji]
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
const txtReview = (v) => v == null ? "" : String(v).trim();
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

const fixturePath = path.join(repo, "tools/fixtures/ampularium-93-2026-12-30.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
check("93 unikalne pozycje z raportu", fixture.items.length === 93 && new Set(fixture.items.map(x => [x.card,x.node,x.id].join("/"))).size === 93);
const sourceDoc = process.env.AMP_REPORT;
if (sourceDoc) {
  const md5 = (await import("node:crypto")).createHash("md5").update(fs.readFileSync(sourceDoc)).digest("hex");
  check("MD5 raportu rozbieżności", md5 === fixture.md5 && md5 === "e86da8aaa6a81c38c08dec5ab3a29165", md5);
}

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
    }, {node, scenarioId});
  }


  const results = [];
  const allNodes = [];
  for (const m of cards) {
    const sc = json("scenarios/" + m.file);
    for (const [nid, node] of Object.entries(sc.nodes || {})) {
      if (node?.type === "drugSelection") allNodes.push({ card: "K" + m.file.slice(0, 2), nid, node });
    }
  }

  for (const card of [...new Set(fixture.items.map(x => x.card))]) {
    const nodes = [...new Set(fixture.items.filter(x => x.card === card).map(x => x.node))];
    for (const nid of nodes) {
      const node = allNodes.find(x => x.card === card && x.nid === nid)?.node;
      const entries = fixture.items.filter(x => x.card === card && x.node === nid);
      const res = node ? await render(node) : null;
      await page.evaluate(() => localStorage.setItem("zrm-trener-recenzja", "1"));
      const reviewRes = node ? await render(node) : null;
      await page.evaluate(() => localStorage.removeItem("zrm-trener-recenzja"));
      for (const e of entries) {
        const key = [card,nid,e.id].join("/");
        const it = node?.items.find(x => x.id === e.id);
        const r = res?.items.find(x => x.id === e.id);
        const problems = [];
        // K02 v2.6 połączyła dawne osobne adrenaliny w opcje lp-14.
        const merged = {"K02/krok-3/lp-01": "d5", "K02/krok-3/lp-30": "d6"};
        const m02 = cards.find(m => m.file.startsWith("02-"));
        if (merged[key] && ["02-anafilaksja-v2.7.json", "02-anafilaksja-v2.8.json", "02-anafilaksja-v2.9.json", "02-anafilaksja-v2.10.json", "02-anafilaksja-v2.11.json", "02-anafilaksja-v2.12.json", "02-anafilaksja-v2.13.json", "02-anafilaksja-v2.14.json"].includes(m02.file)) {
          const parent = node?.items.find(x => x.id === "lp-14");
          const option = parent?.doseStep?.options.find(o => o.id === merged[key]);
          const rendered = res?.items.find(x => x.id === "lp-14");
          const ok = Boolean(node && !it && !r && option && rendered &&
            (key.endsWith("lp-30") ? option.label === "Inhalacja z nebulizatora" : option.label === "0,5 mg domięśniowo (i.m.) w mięsień naramienny ramienia") &&
            rendered.chosen?.some(c => c.id === option.id));
          if (!ok) problems.push("dawna pozycja nie została prawidłowo połączona z lp-14");
          check("93: " + key + " połączono z lp-14/" + merged[key], ok, problems.join("; "));
          results.push({key, ok, missing: [], pending: false, problems, mergedInto: "lp-14/" + merged[key]});
          console.log((ok ? "PASS" : "FAIL") + " POZYCJA " + key + " (połączono z lp-14/" + merged[key] + ")");
          continue;
        }
        const eq = (label, actual, expected) => {
          if (norm(actual) !== norm(expected)) problems.push(label + ": jest «" + show(actual) + "», oczekiwano «" + show(expected) + "»");
        };
        if (!it || !r) {
          problems.push(!it ? "brak pozycji w karcie" : "brak pozycji w torbie");
        } else {
          eq("liczba", r.count, 1);
          const name = expectedName(it);
          eq("nazwa", r.initial["Nazwa"], name);
          eq("nazwa na opakowaniu", r.svg || r.fallback, name);
          const rr = reviewRes?.items.find(x => x.id === e.id);
          if (!rr) problems.push("brak pozycji w trybie recenzji");
          const MISSING = "brak danych w karcie";
          const cleaned = {
            "hipoglikemia u dzieci: 0,5 g/kg mc. wg ChPL (ERC 2025 PLS: bolus 0,2 g/kg mc.)": "hipoglikemia u dzieci: 0,5 g/kg mc. (ERC 2025 PLS: bolus 0,2 g/kg mc.)",
            "tabletki: lęk – 50 mg na dobę w 2–3 dawkach; dla roztworu do wstrzykiwań brak ważnej ChPL w RPL": "tabletki: lęk – 50 mg na dobę w 2–3 dawkach",
            "zwykle 50 mg raz na dobę (postać o przedłużonym uwalnianiu); ChPL nie podaje dawkowania w stanach nagłych": "zwykle 50 mg raz na dobę (postać o przedłużonym uwalnianiu)",
            "nadciśnienie: początkowo 25–50 mg 2 razy na dobę; ChPL nie podaje dawkowania w stanach nagłych": "nadciśnienie: początkowo 25–50 mg 2 razy na dobę",
          };
          // Build 94: K02 krok-3 ma podkrok dawki (od v2.13), więc torba pokazuje dawkę i drogę jak w innych krokach.
          const uniform = card === "K02" && nid === "krok-3" && !it.doseStep?.options?.length;
          const concentration = !it.concentration ? MISSING : it.concentrationConfirmed === true ? it.concentration : "do potwierdzenia";
          if (it.concentration) eq("stężenie", r.initial["Stężenie"], concentration);
          else if ("Stężenie" in r.initial) problems.push("uczeń widzi puste stężenie");
          eq("recenzja: nazwa", rr?.initial["Nazwa"], name);
          eq("recenzja: stężenie", rr?.initial["Stężenie"], txtReview(it.concentration) || MISSING);
          const options = it.doseStep?.options || [];
          const dose = it.dose || it.dawka || "";
          const route = it.route || it.droga || "";
          const expectedDoseAttr = JSON.stringify(options.length ? options.map(o => ({id:o.id,label:norm(o.label)})) : (cleaned[dose] || dose || null));
          const expectedRouteAttr = JSON.stringify(options.length ? options.map(o => ({id:o.id,label:norm(o.label)})) : (route || null));
          if (uniform) {
            eq("K02 krok 3: jednakowe pola", Object.keys(r.initial).join("|"), ["Nazwa", ...(it.concentration ? ["Stężenie"] : []), ...(it.label ? ["Opis z karty"] : [])].join("|"));
            eq("K02 krok 3: opis", r.initial["Opis z karty"], it.label);
          }
          eq("torba dawka", r.dataDose, uniform ? "" : expectedDoseAttr);
          eq("torba droga", r.dataRoute, uniform ? "" : expectedRouteAttr);
          if (options.length) {
            if (it.doseStepPending) {
              eq("odroczona dawka", r.initial["Dawka"], dose);
              eq("odroczona droga", r.initial["Droga podania"], route);
              eq("recenzja: odroczona dawka", rr?.initial["Dawka"], dose || MISSING);
              eq("recenzja: odroczona droga", rr?.initial["Droga podania"], route || MISSING);
            } else {
              if (!uniform) {
                if (!dose && !route) eq("dawka i droga do wyboru", r.initial["Dawka i droga podania"], "do wyboru poniżej");
                else {
                  eq("dawka do wyboru", r.initial["Dawka"], (cleaned[dose] || dose) || "do wyboru poniżej");
                  eq("droga do wyboru", r.initial["Droga podania"], route || "do wyboru poniżej");
                }
              }
              eq("recenzja: wybór", rr?.initial["Dawka i droga podania"], "do wyboru poniżej");
              eq("liczba opcji", r.chosen.length, options.length);
              for (const o of options) {
                const chosen = r.chosen.find(c => c.id === o.id);
                if (!uniform) eq("wybrana dawka i droga " + o.id, chosen?.fields["Dawka i droga podania"], o.label);
                else if (!chosen?.text.some(t => norm(t).includes(norm(o.label)))) problems.push("nie wyświetlono wybranej opcji " + o.id);
                eq("recenzja: wybrana opcja " + o.id, rr?.chosen.find(c => c.id === o.id)?.fields["Dawka i droga podania"], o.label);
              }
            }
          } else {
            for (const [label, raw] of [["Dawka", dose], ["Droga podania", route]]) {
              eq("recenzja: " + label, rr?.initial[label], raw || MISSING);
              if (uniform || !raw) {
                if (label in r.initial) problems.push("uczeń widzi pole " + label);
              } else eq(label, r.initial[label], cleaned[raw] || raw);
            }
          }
          if (Object.values(r.initial).some(v => v.includes(MISSING) || v === "")) problems.push("uczeń widzi komunikat o braku lub puste pole");
        }
        check("93: " + key, problems.length === 0, problems.join("; "));
        const missing = it ? [
          ...(!it.concentration ? ["stężenie"] : []),
          ...(!(it.doseStep?.options || []).length && !it.dose && !it.dawka ? ["dawka"] : []),
          ...(!(it.doseStep?.options || []).length && !it.route && !it.droga ? ["droga"] : []),
        ] : [];
        results.push({key, ok: problems.length === 0, missing, pending: Boolean(it?.doseStepPending), problems});
        console.log((problems.length ? "FAIL" : "PASS") + " POZYCJA " + key + (missing.length ? " (brak w karcie: " + missing.join(", ") + ")" : ""));
      }
    }
  }
  console.log("POZYCJE 93: " + results.filter(x => x.ok).length + " PASS, " + results.filter(x => !x.ok).length + " FAIL");

  const snapshot = () => page.evaluate(() => document.body.innerHTML);
  let notes = 0;
  const original = JSON.stringify(allNodes);
  for (const mode of ["student", "review", "student-again"]) {
    const review = mode === "review";
    await page.evaluate(review => {
      if (review) localStorage.setItem("zrm-trener-recenzja", "1");
      else localStorage.removeItem("zrm-trener-recenzja");
    }, review);
    for (const {card,nid,node} of allNodes) {
      const res = await render(node);
      const html = await snapshot();
      const rendered = await page.evaluate(() => {
        const root = document.querySelector("body > .ix");
        const all = [];
        if (root) for (const el of [root,...root.querySelectorAll("*")]) {
          all.push(...[...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent));
          for (const a of el.attributes) all.push(a.value);
        }
        return all.join("\n");
      });
      const problems = [];
      if (!res) problems.push("brak renderu");
      for (const it of node.items) {
        const has = typeof it.reviewNote === "string" && it.reviewNote.length > 0;
        const r = res?.items.find(x => x.id === it.id);
        if (has && mode === "student") notes++;
        if (review && has && r) {
          if (r.initial["Notatka recenzenta"] !== it.reviewNote) problems.push(it.id + ": brak pełnej notatki");
          for (const c of r.chosen) if (c.fields["Notatka recenzenta"] !== it.reviewNote) problems.push(it.id + ": notatka zniknęła po wyborze dawki");
        } else if (review && has && !it.neutral) {
          problems.push(it.id + ": brak pozycji");
        } else if (r && "Notatka recenzenta" in r.initial) {
          problems.push(it.id + ": nieoczekiwana notatka");
        }
        if (!review && has && (rendered.includes(it.reviewNote) || rendered.includes("Notatka recenzenta"))) problems.push(it.id + ": wyciek reviewNote");
        if (!review) {
          if (typeof it.concentration === "string" && /recenz|ChPL|wg zaopatrzenia|TODO|uwaga\s*:|przeniesiona notatka/iu.test(it.concentration)) problems.push(it.id + ": notatka w concentration");
        }
      }
      if (!review && /data-(?:testid="review-note-|field="reviewNote")/u.test(html)) problems.push("element reviewNote w DOM ucznia");
      check(mode + " reviewNote " + card + "/" + nid, problems.length === 0, problems.join("; "));
    }
  }
  check("247 notatek reviewNote w kartach (po dopisaniu uwag o skróconych źródłach)", notes === 247, String(notes));


  // Znacznik bez charakterystycznych słów oraz treść podobna do HTML.
  const marker = "Tekst wewnętrzny <img src=x onerror=alert(1)> & test";
  try {
    for (const review of [false,true]) {
      await page.evaluate(review => {
        if (review) localStorage.setItem("zrm-trener-recenzja","1");
        else localStorage.removeItem("zrm-trener-recenzja");
      },review);
      const node={id:"test-note-node",type:"drugSelection",items:[
        {id:"t1",name:"Adrenalina",reviewNote:marker},
        {id:"t2",name:"Adrenalina",reviewNote:marker,doseStep:{question:"Dawka?",options:[{id:"a",label:"1 mg i.v."}]}},
      ]};
      const res=await render(node);
      check("syntetyczna notatka, recenzja=" + review,
        Boolean(res) && res.items.every(r => review ? r.initial["Notatka recenzenta"]===marker : !("Notatka recenzenta" in r.initial)),
        JSON.stringify(res?.items.map(r=>r.initial)));
      const html=await page.evaluate(()=>({text:document.body.textContent,imgs:document.querySelectorAll("body img").length}));
      check("notatka renderowana jako tekst, recenzja="+review, html.imgs===0 && (review || !html.text.includes(marker)), JSON.stringify(html));

      // Zapasowa lista używana bez grafiki; renderDrugs nie jest eksportowane.
      const fallback=await page.evaluate(async ({node,base})=>{
        const source=await (await fetch(base+"js/screens/steps.js")).text();
        const start=source.indexOf("function renderDrugs(");
        const end=source.indexOf("/* ---------------- checklist",start);
        if(start<0 || end<0) throw new Error("Nie znaleziono renderDrugs");
        const {h,icon}=await import(base+"js/ui.js");
        const {needsDose}=await import(base+"js/interactive.js");
        const {reviewModeOn}=await import(base+"js/core.js");
        const {studentDrugText,drugFinishLock}=window.ampTest;
        const ampHelpers=await import(base+"js/screens/ampularium.js");
        const el=()=>document.createElement("div");
        const fn=new Function("orderMemo","renderBag","questionBlock","stickyFoot","finishBtn","seededOrder","studentText","reviewModeOn","studentDrugText","h","icon","needsDose","drugFinishLock","toggleDrugSelection","toggleDoseSelection","preserveDrugView",
          source.slice(start,end)+"\nreturn renderDrugs;");
        const render=fn(()=>(list)=>[...list],()=>null,el,el,el,()=>[],v=>v,reviewModeOn,studentDrugText,h,icon,needsDose,drugFinishLock,ampHelpers.toggleDrugSelection,ampHelpers.toggleDoseSelection,ampHelpers.preserveDrugView);
        const state={startedAt:1,interactive:{work:{drugs:node.items.map(i=>({itemId:i.id}))}}};
        const view=render(node,state,{act(){}});
        return [...node.items].map(i=>({
          text:[...view.el.querySelectorAll("[data-testid]")].filter(e=>e.dataset.testid==="review-note-"+i.id).map(e=>e.textContent),
          all:view.el.textContent
        }));
      },{node,base:BASE});
      check("lista zapasowa, recenzja="+review,
        fallback.every(r=>review ? r.text.length===1 && r.text[0].includes(marker) : r.text.length===0 && !r.all.includes(marker)),
        JSON.stringify(fallback));
    }
  } finally {
    await page.evaluate(()=>localStorage.removeItem("zrm-trener-recenzja"));
  }
  check("renderowanie nie zmienia kart",JSON.stringify(allNodes)===original);
  if(process.env.OUT) fs.writeFileSync(process.env.OUT,JSON.stringify(results,null,2));
  check("brak błędów JS",errors.length===0,errors.join(" | "));
  console.log("Sprawdzono notatek reviewNote: "+notes);
} catch(e) {
 fail++; console.error("FAIL: wyjątek",e);
} finally {
 await browser?.close();
 server.close();
}
console.log("WYNIK: "+pass+" PASS, "+fail+" FAIL");
process.exitCode=fail?1:0;
