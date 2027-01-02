/** Karta 10, krok-2: Metamizol (lp-30) można odznaczyć lub zmienić do wspólnego zatwierdzenia kroku. */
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
  if (true) console.log((ok ? "PASS: " : "FAIL: ") + name + (ok ? "" : " -> " + detail));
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

const M = "lp-30", OTHER = "lp-24", NID = "krok-2";
const entry = json("scenarios/index.json").scenarios.find(s => s.file.startsWith("10-"));
const sc = json("scenarios/" + entry.file);
for (const n of Object.values(sc.nodes)) {
 if (n.timeLimitSec == null && typeof n.timeLimitProposalSec === "number") { n.timeLimitSec = n.timeLimitProposalSec; n.timeLimitMissing = false; }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function savedFor(scenario, nid) {
 const e = createEngine(scenario, { now: () => 100000, variant: "A" });
 e.start();
 const s = e.serialize();
 s.nodeId = nid;
 if (s.ext) s.ext.stage = 0;
 return s;
}
const start = (scenario = sc, nid = NID, saved = savedFor(scenario, nid)) => {
 const e = createEngine(scenario, { now: () => 100000, variant: "A", restore: structuredClone(saved) });
 e.resume();
 return e;
};
const drugs = e => (e.serialize().ext.work.drugs || []).map(d => d.itemId);
const view = e => {
 const s = e.serialize(), h = s.history[0];
 return { node: s.nodeId, hadCritical: s.hadCritical, critical: h?.critical, errors: (h?.errors || []).map(x => [x.kind, x.id || null, x.severity]),
   given: (h?.details?.given || []).map(x => x.id), variantSetBy: h?.variantSetBy || null, considered: (h?.consideredDrugs || []).map(x => x.id) };
};
const info = o => JSON.stringify(o);

const node = sc.nodes[NID];
check("karta 10 krok-2: Metamizol lp-30 nadal ustawia wariant B", node.type === "drugSelection" && node.items.find(i => i.id === M)?.setsVariant === "B");

{
 const e = start();
 const params = e.getSnapshot().params;
 e.pickDrug(M);
 let s = e.serialize();
 check("wybór Metamizolu nie kończy kroku", s.nodeId === NID && s.phase === "decision" && s.history.length === 0 && eq(drugs(e), [M]), info(s.history));
 check("wybór Metamizolu przed zatwierdzeniem nie jest błędem krytycznym", !s.hadCritical && eq(e.getSnapshot().params, params));
 const r = start(sc, NID, s);
 check("wznowienie zachowuje niezatwierdzony wybór Metamizolu", r.serialize().nodeId === NID && r.serialize().history.length === 0 && eq(drugs(r), [M]));
 e.removeDrug(M);
 s = e.serialize();
 check("odznaczenie Metamizolu usuwa wybór", eq(drugs(e), []) && s.nodeId === NID && s.history.length === 0);
 check("po odznaczeniu brak śladu wyboru w stanie roboczym", !(s.ext.work.withdrawnDrugs || []).length && !s.hadCritical, info(s.ext.work));
 e.finishStep();
 const empty = start(); empty.finishStep();
 check("odznaczony Metamizol: ocena jak bez jego wyboru", eq(view(e), view(empty)), info([view(e), view(empty)]));
 check("odznaczony Metamizol nie występuje w historii ani omówieniu", !info(e.serialize().history).includes(M) && !info(stepDebrief(e.serialize().history[0], node)).includes("PUŁAPKA. Metamizol"));
 check("po odznaczeniu krok prowadzi do zwykłej gałęzi", e.serialize().nodeId === node.nextByVariant.A);
}
{
 const e = start();
 e.pickDrug(M); e.removeDrug(M); e.pickDrug(OTHER); e.finishStep();
 const ref = start(); ref.pickDrug(OTHER); ref.finishStep();
 check("zmiana Metamizolu na inny lek: ocena tylko innego leku", eq(view(e), view(ref)), info([view(e), view(ref)]));
}
{
 const e = start();
 e.pickDrug(OTHER); e.removeDrug(OTHER); e.pickDrug(M);
 check("zamiana innego leku na Metamizol czeka na zatwierdzenie", e.serialize().history.length === 0 && e.serialize().nodeId === NID);
 e.finishStep();
 const v = view(e);
 check("wspólne zatwierdzenie Metamizolu: błąd krytyczny i gałąź anafilaksji", v.node === node.nextByVariant.B && v.critical === true && v.variantSetBy === M && eq(v.given, [M]), info(v));
 check("wycofany inny lek nie jest oceniany", !v.errors.some(x => x[1] === OTHER), info(v));
}
{
 const e = start();
 e.pickDrug(OTHER); e.pickDrug(M);
 check("Metamizol i inny lek czekają na wspólne zatwierdzenie", e.serialize().history.length === 0 && eq(drugs(e), [OTHER, M]));
 e.finishStep();
 const v = view(e);
 check("wspólne zatwierdzenie ocenia wszystkie końcowe wybory", v.node === node.nextByVariant.B && eq(v.given, [OTHER, M]) && v.errors.some(x => x[1] === OTHER) && v.errors.some(x => x[1] === M), info(v));
 e.removeDrug(M);
 check("po zatwierdzeniu nie można cofnąć zatwierdzonego wyboru", e.serialize().history[0]?.details?.given?.some(g => g.id === M));
}
{
 const max = node.selection.maxItems;
 const ids = node.items.filter(i => !i.neutral && i.id !== M).slice(0, max).map(i => i.id);
 const e = start();
 for (const id of ids) e.pickDrug(id);
 e.pickDrug(M);
 check("przy limicie Metamizol zastępuje ostatni wybór bez kończenia kroku", eq(drugs(e), [...ids.slice(0, -1), M]) && e.serialize().history.length === 0, info(drugs(e)));
 e.pickDrug(ids[0]); 
 e.removeDrug(M);
 check("przy limicie Metamizol można odznaczyć", !drugs(e).includes(M));
}
{
 const a = start(); a.pickDrug(M); a.removeDrug(M); a.expireTimer();
 const b = start(); b.expireTimer();
 check("koniec czasu: odznaczony Metamizol nie wpływa na ocenę", eq(view(a), view(b)), info([view(a), view(b)]));
}

// Kroki decision: wybór odpowiedzi nadal zapisuje decyzję od razu.
{
 let count = 0;
 const bad = [];
 for (const c of json("scenarios/index.json").scenarios.slice(0, 12)) {
   const card = json("scenarios/" + c.file);
   for (const [nid, n] of Object.entries(card.nodes)) {
     if (n.type !== "decision") continue;
     count++;
     try {
       const e = start(card, nid);
       const opts = n.options || n.choices || [];
       e.choose(opts[0].id);
       const s = e.serialize();
       if (s.history.length !== 1 || s.history[0].nodeId !== nid || s.history[0].optionId !== opts[0].id) bad.push(c.file + " " + nid);
     } catch (err) { bad.push(c.file + " " + nid + " " + err.message); }
   }
 }
 check("139 kroków decision: decyzja nadal ostateczna od razu", count === 139 && bad.length === 0, info({ count, bad: bad.slice(0, 10) }));
}

let browser;
try {
 browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
 const errors = [];
 for (const fallback of [false, true]) {
   const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, colorScheme: fallback ? "dark" : "light", serviceWorkers: "block" });
   const p = await ctx.newPage();
   p.on("pageerror", e => errors.push(e.message));
   p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
   await p.goto(BASE);
   await p.evaluate(async ({ base, fallback }) => {
     const [amp, eng, steps] = await Promise.all([import(base + "js/screens/ampularium.js"), import(base + "js/engine.js"), import(base + "js/screens/steps.js")]);
     if (!fallback) await amp.loadGrafika(base + "scenarios/grafika/");
     window.run = ({ sc, nid, saved, M, OTHER }) => {
       const out = [];
       const ok = (name, value, detail = "") => out.push({ name, value: Boolean(value), detail: value ? "" : JSON.stringify(detail ?? null) });
       let e, view;
       const mount = () => {
         e = eng.createEngine(sc, { now: () => 100000, variant: "A", restore: structuredClone(saved) });
         e.resume();
         const api = {
           act(fn) { fn(e); view?.refresh(e.getSnapshot()); },
           finish() { e.finishStep(); view?.refresh(e.getSnapshot()); return true; }
         };
         view = steps.renderStep(sc.nodes[nid], e.getSnapshot(), api, sc);
         document.body.replaceChildren(view.el);
       };
       const find = id => [...view.el.querySelectorAll("[data-testid]")].find(x => x.dataset.testid === id);
       const click = id => { const x = find(id); if (!x) throw new Error("brak elementu " + id); if (x.disabled) throw new Error("zablokowany element " + id); x.click(); };
       const sel = () => (e.serialize().ext.work.drugs || []).map(d => d.itemId);
       const pending = () => e.serialize().history.length === 0 && e.serialize().nodeId === nid;
       const finish = () => {
         if (find("drugs-next") && !find("finish-step")?.getClientRects().length) click("drugs-next");
         const f = [...view.el.querySelectorAll("[data-testid=finish-step]")].at(-1);
         if (!f) throw new Error("brak zatwierdzenia");
         f.click();
       };

       mount();
       click("drug-" + M);
       ok("kliknięcie zaznacza Metamizol i nie kończy kroku", pending() && sel().join() === M, e.serialize().history.map(h => h.nodeId));
       click("drug-" + M);
       ok("ponowne kliknięcie odznacza Metamizol", pending() && sel().length === 0, sel());
       click("drug-" + M);
       if (find("drugs-next")) click("drugs-next");
       click("drug-undo-" + M);
       ok("przycisk cofnięcia usuwa Metamizol", pending() && sel().length === 0, sel());
       finish();
       ok("zatwierdzenie po odznaczeniu nie przechodzi do anafilaksji", e.serialize().nodeId === sc.nodes[nid].nextByVariant.A && !e.serialize().hadCritical, e.serialize().nodeId);

       mount();
       click("drug-" + M);
       click("drug-" + M);
       click("drug-" + OTHER);
       ok("zmiana na inny lek czeka na zatwierdzenie", pending() && sel().join() === OTHER, sel());
       finish();
       ok("zatwierdzono tylko inny lek", e.serialize().nodeId === sc.nodes[nid].nextByVariant.A && (e.serialize().history[0]?.details?.given || []).map(g => g.id).join() === OTHER);

       mount();
       click("drug-" + OTHER);
       click("drug-" + M);
       ok("dwa leki przed wspólnym zatwierdzeniem", pending() && sel().join() === [OTHER, M].join(), sel());
       finish();
       const s = e.serialize();
       ok("wspólne zatwierdzenie z Metamizolem przechodzi do anafilaksji", s.nodeId === sc.nodes[nid].nextByVariant.B && s.history.length === 1 && s.history[0].critical === true && (s.history[0].details?.given || []).length === 2, { node: s.nodeId, history: s.history.map(h => h.nodeId) });
       return out;
     };
   }, { base: BASE, fallback });
   const out = await p.evaluate(args => window.run(args), { sc, nid: NID, saved: savedFor(sc, NID), M, OTHER });
   for (const o of out) check((fallback ? "widok zapasowy" : "ampularium") + ": " + o.name, o.value, o.detail);
   await ctx.close();
 }
 check("0 błędów JS", errors.length === 0, errors.join(" | "));
} catch (err) {
 check("wykonanie testu", false, err.stack || String(err));
} finally {
 await browser?.close();
 server.close();
}
console.log("WYNIK: " + pass + " PASS, " + fail + " FAIL");
process.exitCode = fail ? 1 : 0;
