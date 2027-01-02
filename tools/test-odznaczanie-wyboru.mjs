/** Odznaczanie, zamiana i zatwierdzanie leków, płynów i tlenu — karty 01–12. */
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
/* eslint-disable */
import { pathToFileURL } from "node:url";
const load = (r, f) => import(pathToFileURL(path.join(r, f)).href);
const { createEngine } = await load(root, "js/engine.js");
const { needsDose, flowValues } = await load(root, "js/interactive.js");
const { stepDebrief } = await load(root, "js/drug-debrief.js");
const oldRoot = process.env.OLD_ROOT ? path.resolve(process.env.OLD_ROOT) : null;
const oldEngine = oldRoot ? (await load(oldRoot, "js/engine.js")).createEngine : null;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const cards = json("scenarios/index.json").scenarios.slice(0, 12);
const scenarios = new Map(cards.map(c => [c.file.slice(0, 2), json("scenarios/" + c.file)]));
for (const sc of scenarios.values()) for (const n of Object.values(sc.nodes)) {
  if (n.timeLimitSec == null && typeof n.timeLimitProposalSec === "number") { n.timeLimitSec = n.timeLimitProposalSec; n.timeLimitMissing = false; }
}
const isFluid = it => /roztwór do (wlewu|infuzji)/i.test(it.label || "") && /płyn|ringer|chlorek|glukoza|mannitol|koloid/i.test(it.label || "");
const immediate = it => !needsDose(it) && (it.setsVariant === "A" || it.setsVariant === "B");
const eligible = it => !it.neutral && !immediate(it);

function savedFor(sc, nid) {
  const e = createEngine(sc, { now: () => 100000, variant: "A" });
  e.start();
  const s = e.serialize();
  s.nodeId = nid;
  if (s.ext) s.ext.stage = 0;
  return s;
}
function restore(sc, saved, create = createEngine) {
  const clock = { t: 100000 };
  const e = create(sc, { now: () => clock.t, variant: "A", restore: structuredClone(saved) });
  e.resume();
  return { e, clock, at(ms) { clock.t = 100000 + ms; } };
}
function fixture(sc, category, card) {
  const donorCard = category === "oxygen" ? "09" : "07";
  const donor = scenarios.get(donorCard);
  const candidates = Object.values(donor.nodes).filter(n => category === "oxygen" ? n.type === "oxygenTherapy" : n.type === "drugSelection");
  const dn = category === "fluid" ? donor.nodes["krok-5"] : candidates.find(n => category === "oxygen" || n.items.some(i => eligible(i) && !isFluid(i)));
  const copy = structuredClone(sc);
  const end = Object.keys(copy.nodes).find(k => copy.nodes[k].type === "end");
  const n = structuredClone(dn);
  n.id = "test-" + category + "-" + card;
  const rewrite = o => {
    if (!o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o)) {
      if (/^(next|timeoutNext|nextNode|branchTo)$/.test(k) && typeof v === "string") o[k] = end;
      else if (/^(nextByVariant|nextByResult)$/.test(k) && v && typeof v === "object") {
        for (const x of Object.keys(v)) if (typeof v[x] === "string") v[x] = end;
      } else rewrite(v);
    }
  };
  rewrite(n);
  copy.nodes[n.id] = n;
  return { sc: copy, nid: n.id, fixture: donorCard + "/" + dn.id };
}

const cases = [];
for (const [card, sc] of scenarios) {
  const counts = { drug: 0, fluid: 0, oxygen: 0 };
  for (const [nid, n] of Object.entries(sc.nodes)) {
    if (n.type === "oxygenTherapy") { cases.push({ card, sc, nid, category: "oxygen" }); counts.oxygen++; }
    if (n.type === "drugSelection") {
      if (n.items.some(i => eligible(i) && !isFluid(i))) { cases.push({ card, sc, nid, category: "drug" }); counts.drug++; }
      if (n.items.some(i => eligible(i) && isFluid(i))) { cases.push({ card, sc, nid, category: "fluid" }); counts.fluid++; }
    }
  }
  for (const category of Object.keys(counts)) if (!counts[category]) cases.push({ card, category, ...fixture(sc, category, card) });
}

function evaluate(sc, saved, nid, category, selection) {
  const t = restore(sc, saved);
  t.at(30000);
  if (category === "oxygen") { t.e.setDevice(selection.device); t.e.setFlow(selection.flow); }
  else {
    for (const d of selection) {
      t.e.pickDrug(d.itemId);
      if (d.doseId != null) t.e.pickDose(d.itemId, d.doseId);
    }
  }
  return t;
}
function resultDebrief(t, sc, nid) {
  const h = t.e.serialize().history[0];
  return h ? stepDebrief(h, sc.nodes[nid]) : null;
}

let browser;
const coverage = [];
try {
  browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: "block" });
  const errors = [];
  async function openPage(fallback = false) {
    const p = await ctx.newPage();
    p.on("pageerror", e => errors.push(e.message));
    p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    await p.goto(BASE);
    await p.evaluate(async ({ base, fallback }) => {
      const [amp, eng, steps] = await Promise.all([import(base + "js/screens/ampularium.js"), import(base + "js/engine.js"), import(base + "js/screens/steps.js")]);
      if (!fallback) await amp.loadGrafika(base + "scenarios/grafika/");
      window.mount = ({ sc, nid, saved }) => {
        const clock = { t: 100000 };
        const e = eng.createEngine(sc, { now: () => clock.t, variant: "A", restore: structuredClone(saved) });
        e.resume();
        const node = sc.nodes[nid];
        let view;
        const api = {
          act(fn) { fn(e); view?.refresh(e.getSnapshot()); },
          finish() { e.finishStep(); view?.refresh(e.getSnapshot()); return true; }
        };
        view = steps.renderStep(node, e.getSnapshot(), api, sc);
        document.body.replaceChildren(view.el);
        const find = id => [...view.el.querySelectorAll("[data-testid]")].find(x => x.dataset.testid === id);
        window.T = { e, node, view, find, clock };
      };
    }, { base: BASE, fallback });
    return p;
  }
  const page = await openPage(false);
  const fallbackPage = await openPage(true);

  for (const c of cases) {
    const { card, sc, nid, category } = c;
    const n = sc.nodes[nid];
    const tag = card + "/" + nid + "/" + category + (c.fixture ? " [kopia testowa " + c.fixture + "]" : "");
    // Dłuższy czas tylko w pamięci testu, aby sprawdzić też opóźnienie monitora tlenu.
    if (n.timeLimitSec != null) n.timeLimitSec = Math.max(n.timeLimitSec, 120);
    const saved = savedFor(sc, nid);
    const p = c.card === "02" && category === "fluid" ? fallbackPage : page;
    coverage.push({ card, nid, category, fixture: c.fixture || null });

    let selection;
    try {
      const ui = await p.evaluate(({ sc, nid, saved, category, fluidIds }) => {
        window.mount({ sc, nid, saved });
        const { e, node, find, clock } = window.T;
        const out = [];
        const ok = (name, value, detail = "") => out.push({ name, value: Boolean(value), detail: value ? "" : JSON.stringify(detail ?? null) });
        const need = id => { const x = find(id); if (!x) throw new Error("brak elementu " + id); return x; };
        const click = id => { const x = need(id); if (x.disabled) throw new Error("zablokowany element " + id); x.click(); };
        const st = () => e.serialize();
        const w = () => e.getSnapshot().interactive?.work || st().ext.work;
        const before = st();
        const initialHistory = JSON.stringify(before.history);
        let selection;
        if (category === "oxygen") {
          const a = node.devices[0], b = node.devices[1];
          const tap = (action = "tap", value) => {
            const slider = need("flow-dial");
            const vals = [...slider.querySelectorAll(".ox-stop")].map(x => Number(x.dataset.value));
            const current = w().flow;
            const i = action === "tap" ? vals.indexOf(Number(value ?? current)) : vals.indexOf(Number(value));
            const r = slider.getBoundingClientRect();
            const clientX = r.left + 14 + (vals.length > 1 ? i / (vals.length - 1) : 0) * (r.width - 28);
            for (const type of ["pointerdown", "pointerup"]) slider.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, clientX }));
          };
          click("dev-" + a.id);
          ok("zaznaczenie urządzenia", w().device === a.id && need("dev-" + a.id).getAttribute("aria-checked") === "true", w());
          click("dev-" + a.id);
          ok("odznaczenie urządzenia", w().device == null && w().flow == null && need("confirm-oxygen").disabled, w());
          click("dev-" + a.id);
          click("dev-" + b.id);
          ok("zamiana urządzenia", w().device === b.id && need("dev-" + a.id).getAttribute("aria-checked") === "false", w());
          const vals = [...need("flow-dial").querySelectorAll(".ox-stop")].map(x => Number(x.dataset.value));
          const f1 = vals[vals.length - 1], f2 = vals.find(v => v !== f1 && v !== vals[0]) ?? vals[0];
          if (w().flow !== f1) tap("tap", f1);
          ok("zaznaczenie przepływu", w().flow === f1, w());
          tap("tap", f1);
          ok("odznaczenie przepływu", w().flow == null && need("confirm-oxygen").disabled, w());
          tap("tap", f2);
          tap("tap", f1);
          ok("zamiana przepływu", w().flow === f1 && !need("confirm-oxygen").disabled, w());
          need("flow-dial").dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
          ok("odznaczenie przepływu klawiaturą", w().flow == null, w());
          ok("przed zatwierdzeniem brak wpisu w historii", JSON.stringify(st().history) === initialHistory && !st().hadCritical, st().history);
          clock.t = 130000;
          click("dev-" + b.id);
          click("dev-" + b.id);
          if (w().flow !== f2) tap("tap", f2);
          selection = { device: b.id, flow: f2 };
          clock.t = 131000;
          click("confirm-oxygen");
        } else {
          const usable = node.items.filter(i => !i.neutral && !(i.setsVariant && (!i.doseStep || i.doseStepPending)));
          const preferred = usable.filter(i => (category === "fluid" ? fluidIds.includes(i.id) : !fluidIds.includes(i.id)));
          const a = preferred[0];
          const b = preferred.find(i => i.id !== a.id) || usable.find(i => i.id !== a.id);
          const initialOrder = () => [...need("dose-" + b.id).querySelectorAll(".ix-btn")].map(x => x.dataset.testid);
          click("drug-" + a.id);
          ok("zaznaczenie pozycji", w().drugs.length === 1 && w().drugs[0].itemId === a.id && need("drug-" + a.id).getAttribute("aria-pressed") === "true", w());
          click("drug-" + a.id);
          ok("odznaczenie pozycji", w().drugs.length === 0 && need("drug-" + a.id).getAttribute("aria-pressed") === "false", w());
          click("drug-" + b.id);
          const bd = !b.doseStepPending && b.doseStep?.options?.length ? b.doseStep.options : [];
          if (find("drugs-next")) click("drugs-next");
          if (bd.length) {
            const order = initialOrder();
            const d1 = bd[0], d2 = bd[1] || bd[0];
            click("dose-" + b.id + "-" + d1.id);
            ok("zaznaczenie dawki i drogi", w().drugs[0]?.doseId === d1.id && need("dose-" + b.id + "-" + d1.id).getAttribute("aria-pressed") === "true", w());
            click("dose-" + b.id + "-" + d1.id);
            ok("odznaczenie dawki i drogi", w().drugs[0]?.doseId == null, w());
            const f = [...window.T.view.el.querySelectorAll("[data-testid=finish-step]")].at(-1);
            f.click();
            ok("bez dawki nie można zatwierdzić", st().history.length === 0 && f.getAttribute("aria-disabled") === "true", st().history);
            click("dose-" + b.id + "-" + d1.id);
            if (d2.id !== d1.id) click("dose-" + b.id + "-" + d2.id);
            const selected = [...need("dose-" + b.id).querySelectorAll("[aria-pressed=true]")].filter(x => x.dataset.testid.startsWith("dose-"));
            ok("zamiana dawki i drogi", w().drugs[0]?.doseId === d2.id && selected.length === 1 && selected[0].dataset.testid === "dose-" + b.id + "-" + d2.id, w());
            ok("kolejność opcji stała", JSON.stringify(order) === JSON.stringify(initialOrder()));
          }
          click("drug-undo-" + b.id);
          ok("cofnięcie pozycji razem z dawką", w().drugs.length === 0, w());
          if (find("drugs-back")) click("drugs-back");

          const max = node.selection?.enforceOnScreen === false ? null : node.selection?.maxItems;
          click("drug-" + b.id);
          if (max === 1) {
            click("drug-" + a.id);
            ok("zamiana pozycji jednokrotnego wyboru", w().drugs.length === 1 && w().drugs[0].itemId === a.id, w());
          } else {
            click("drug-" + a.id);
            ok("wielokrotny wybór dodaje pozycję", w().drugs.length === 2, w());
            click("drug-" + b.id);
            ok("zamiana pozycji wielokrotnego wyboru", w().drugs.length === 1 && w().drugs[0].itemId === a.id, w());
            if (max && usable.length > max) {
              for (const i of usable) {
                if (w().drugs.length >= max) break;
                if (!w().drugs.some(d => d.itemId === i.id)) click("drug-" + i.id);
              }
              const extra = usable.find(i => !w().drugs.some(d => d.itemId === i.id));
              const last = w().drugs.at(-1).itemId;
              click("drug-" + extra.id);
              ok("zamiana po osiągnięciu limitu", w().drugs.length === max && w().drugs.some(d => d.itemId === extra.id) && !w().drugs.some(d => d.itemId === last), w());
            }
          }
          ok("przed zatwierdzeniem brak wpisu w historii", JSON.stringify(st().history) === initialHistory && !st().hadCritical, st().history);
          clock.t = 130000;
          if (find("drugs-next")) click("drugs-next");
          for (const d of [...w().drugs]) click("drug-undo-" + d.itemId);
          if (find("drugs-back")) click("drugs-back");
          click("drug-" + a.id);
          if (find("drugs-next")) click("drugs-next");
          const ad = !a.doseStepPending && a.doseStep?.options?.length ? a.doseStep.options : [];
          const dose = ad.find(o => o.correct === true || o.grade === "poprawna") || ad[0] || null;
          if (dose) click("dose-" + a.id + "-" + dose.id);
          selection = [{ itemId: a.id, doseId: dose?.id ?? null }];
          clock.t = 131000;
          [...window.T.view.el.querySelectorAll("[data-testid=finish-step]")].at(-1).click();
        }
        const end = st();
        ok("zatwierdzenie zapisuje jeden krok", end.history.length === 1, end.history.length);
        const h = end.history[0];
        if (category === "oxygen") {
          const dev = node.devices.find(d => d.id === selection.device);
          ok("zapisane urządzenie i przepływ", h?.details?.device?.label === dev.label && h?.optionLabel?.includes(String(selection.flow)), h?.details);
        } else {
          const it = node.items.find(i => i.id === selection[0].itemId);
          const dose = it.doseStep?.options?.find(o => o.id === selection[0].doseId);
          ok("zapisana pozycja, dawka i droga", h?.details?.given?.some(g => g.id === it.id && (!dose || g.dose === dose.label)), h?.details);
        }
        return { out, selection, end };
      }, { sc, nid, saved, category, fluidIds: n.items ? n.items.filter(isFluid).map(i => i.id) : [] });

      for (const r of ui.out) check(tag + ": " + r.name, r.value, r.detail);
      selection = ui.selection;
      const direct = evaluate(sc, saved, nid, category, selection);
      direct.at(31000);
      direct.e.finishStep();
      const ds = direct.e.serialize();
      const h1 = ui.end.history[0] || {}, h2 = ds.history[0] || {};
      check(tag + ": ocena i liczba błędów jak bez zmian wyboru",
        h1.points === h2.points && h1.maxPoints === h2.maxPoints && h1.correct === h2.correct &&
        eq(h1.errors, h2.errors) && h1.nonCriticalErrors === h2.nonCriticalErrors &&
        h1.critical === h2.critical && eq(h1.criticalOutcome ?? null, h2.criticalOutcome ?? null),
        JSON.stringify({ changed: { points: h1.points, errors: h1.errors }, direct: { points: h2.points, errors: h2.errors } }));
      check(tag + ": cały stan po zatwierdzeniu jak bez zmian wyboru", eq(ui.end, ds), diff(ui.end, ds));

      // Dodatkowe warianty: zatwierdzenie wyniku błędnego oraz upływ czasu.
      const finals = [selection];
      if (category !== "oxygen") {
        const wrong = n.items.find(i => eligible(i) && !i.correct && needsDose(i) && (category === "fluid" ? isFluid(i) : !isFluid(i)))
          || n.items.find(i => eligible(i) && !i.correct && needsDose(i));
        if (wrong) {
          const dose = wrong.doseStep.options.find(o => o.critical || o.grade === "krytyczny" || o.criticalOutcome) || wrong.doseStep.options.at(-1);
          finals.push([{ itemId: wrong.id, doseId: dose.id }]);
        }
      }
      for (let fi = 0; fi < finals.length; fi++) for (const ending of ["finish", "timeout"]) {
        const fin = finals[fi];
        const changed = restore(sc, saved);
        const baseState = changed.e.serialize();
        changed.at(1000);
        if (category === "oxygen") {
          changed.e.setDevice(n.devices[0].id);
          changed.e.setFlow(flowValues(n, n.devices[0]).at(-1));
          changed.at(26000);
          changed.e.setFlow(null);
          changed.e.setDevice(null);
        } else {
          const tried = n.items.filter(eligible).slice(0, 4);
          for (const it of tried) {
            changed.e.pickDrug(it.id);
            if (needsDose(it)) {
              changed.e.pickDose(it.id, it.doseStep.options.at(-1).id);
              changed.e.pickDose(it.id, null);
              changed.e.pickDose(it.id, it.doseStep.options[0].id);
            }
            changed.e.removeDrug(it.id);
          }
          changed.at(26000);
        }
        const mid = changed.e.serialize();
        check(tag + ": zmiany przed zatwierdzeniem nie zapisują oceny (" + fi + ", " + ending + ")",
          eq(mid.history, baseState.history) && mid.hadCritical === baseState.hadCritical && mid.ext.stage === baseState.ext.stage && eq(mid.ext.patient, baseState.ext.patient),
          diff(mid, baseState));
        // Wznowienie starej zapisanej sesji nie przywraca wpisów o wycofanych lekach.
        mid.ext.work.withdrawnDrugs = n.items ? n.items.filter(i => !i.correct && !i.neutral).slice(0, 1).map(i => i.id) : [];
        const legacy = createEngine(sc, { now: () => changed.clock.t, variant: "A", restore: structuredClone(mid) });
        check(tag + ": wznowiona sesja nie zachowuje wycofanych leków (" + fi + ", " + ending + ")", !legacy.serialize().ext.work.withdrawnDrugs);

        changed.at(30000);
        if (category === "oxygen") { changed.e.setDevice(fin.device); changed.e.setFlow(fin.flow); }
        else for (const d of fin) { changed.e.pickDrug(d.itemId); if (d.doseId != null) changed.e.pickDose(d.itemId, d.doseId); }
        const ref = evaluate(sc, saved, nid, category, fin);
        for (const t of [changed, ref]) {
          if (ending === "finish") { t.at(31000); t.e.finishStep(); }
          else t.e.expireTimer();
        }
        const A = changed.e.serialize(), B = ref.e.serialize();
        check(tag + ": identyczny wynik, log i omówienie (" + fi + ", " + ending + ")",
          eq(A, B) && eq(resultDebrief(changed, sc, nid), resultDebrief(ref, sc, nid)), diff(A, B));

        if (ending === "finish") {
          if (oldEngine) {
            const old = evaluateOld(sc, saved, category, fin);
            check(tag + ": bezpośrednie zatwierdzenie jak w poprzednim silniku (" + fi + ")", eq(old.e.serialize(), B), diff(old.e.serialize(), B));
          }
          // Zamknięcie scenariusza blokuje dalsze zmiany zatwierdzonego wyniku.
          changed.e.abort();
          const closed = changed.e.serialize();
          if (category === "oxygen") { changed.e.setDevice(null); changed.e.setFlow(null); }
          else { changed.e.removeDrug(fin[0].itemId); changed.e.pickDrug(fin[0].itemId); }
          changed.e.finishStep();
          const afterClosed = changed.e.serialize();
          check(tag + ": zatwierdzony krok nie zmienia się po zakończeniu", eq(afterClosed.history, closed.history) && eq(afterClosed.history, B.history));
        }
      }
    } catch (err) {
      check(tag + ": wykonanie testu", false, err.stack || String(err));
    }
  }

  for (const card of scenarios.keys()) for (const category of ["drug", "fluid", "oxygen"])
    check(card + ": pokrycie " + category, coverage.some(c => c.card === card && c.category === category));

  // Karta 10: Metamizol, tak jak pozostałe leki, czeka na zatwierdzenie kroku (decyzja Doktora House'a).
  {
    const sc = scenarios.get("10");
    const found = Object.entries(sc.nodes).flatMap(([nid, n]) => (n.type === "drugSelection" ? n.items : []).filter(immediate).map(it => ({ nid, it })));
    check("karta 10: pozycja ustawiająca wariant", found.length > 0);
    for (const { nid, it } of found) {
      const t = restore(sc, savedFor(sc, nid));
      t.e.pickDrug(it.id);
      check("10/" + nid + ": Metamizol czeka na zatwierdzenie", t.e.serialize().history.length === 0 && t.e.serialize().nodeId === nid);
      t.e.removeDrug(it.id);
      check("10/" + nid + ": Metamizol można odznaczyć", t.e.serialize().ext.work.drugs.length === 0 && t.e.serialize().history.length === 0);
      t.e.pickDrug(it.id);
      t.e.finishStep();
      check("10/" + nid + ": zatwierdzenie Metamizolu zmienia wariant", t.e.serialize().history.length === 1 && t.e.serialize().history[0].variantSetBy === it.id);
    }
  }

  // Przekazywanie raportu: odznaczenie schematu.
  for (const [card, sc] of scenarios) {
    for (const [nid, n] of Object.entries(sc.nodes)) {
      if (n.type !== "handover") continue;
      const saved = savedFor(sc, nid);
      const r = await page.evaluate(({ sc, nid, saved }) => {
        window.mount({ sc, nid, saved });
        const { e, node, find } = window.T;
        const [a, b] = node.schemaOptions;
        const schema = () => e.serialize().ext.work.schema;
        find("schema-" + a.id).click();
        const one = schema() === a.id;
        find("schema-" + a.id).click();
        const none = schema() == null;
        find("schema-" + a.id).click();
        find("schema-" + b.id).click();
        const two = b ? schema() === b.id : false;
        return { one, none, two: b ? two : true };
      }, { sc, nid, saved });
      check(card + "/" + nid + "/handover: zaznaczenie, odznaczenie i zamiana schematu", r.one && r.none && r.two, JSON.stringify(r));
    }
  }
  check("0 błędów JS", errors.length === 0, errors.join(" | "));
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify({ pass, fail, coverage, errors }, null, 2));
} catch (err) {
  check("wyjątek testu", false, err.stack || String(err));
} finally {
  await browser?.close();
  server.close();
}

function evaluateOld(sc, saved, category, selection) {
  const t = restore(sc, saved, oldEngine);
  t.at(30000);
  if (category === "oxygen") { t.e.setDevice(selection.device); t.e.setFlow(selection.flow); }
  else for (const d of selection) { t.e.pickDrug(d.itemId); if (d.doseId != null) t.e.pickDose(d.itemId, d.doseId); }
  t.at(31000);
  t.e.finishStep();
  return t;
}
function diff(a, b, p = "") {
  if (eq(a, b)) return "";
  if (a && b && typeof a === "object" && typeof b === "object") {
    const out = [];
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const d = diff(a[k], b[k], p ? p + "." + k : k);
      if (d) out.push(d);
      if (out.length >= 5) break;
    }
    return out.join("; ");
  }
  return p + ": " + JSON.stringify(a)?.slice(0, 180) + " != " + JSON.stringify(b)?.slice(0, 180);
}
console.log("WYNIK: " + pass + " PASS, " + fail + " FAIL");
process.exitCode = fail ? 1 : 0;
