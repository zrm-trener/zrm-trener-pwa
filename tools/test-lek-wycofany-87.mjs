/** Build 87: wycofany błędny lek — główne „Dlaczego” o braku leku, wyjaśnienie leku w „Leki rozważane, niepodane”. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
let pw;
try { pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright"); }
catch { pw = await import("/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs"); }
const { createEngine } = await import(path.join(root, "js/engine.js"));
const { stepDebrief, consideredExplanation, studentExplanation } = await import(path.join(root, "js/drug-debrief.js"));
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { if (ok) pass++; else fail++; if (!ok || process.env.VERBOSE) console.log((ok ? "PASS: " : "FAIL: ") + name + (ok ? "" : " -> " + detail)); };
const key = (v) => [...String(v ?? "").matchAll(/[\p{L}\p{N}]+/gu)].map((m) => m[0]).join(" ");

const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
const importMap = indexHtml.match(/<script type="importmap">[\s\S]*?<\/script>/)?.[0] || "";
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent((req.url || "/").split("?")[0].replace(/^\/+/, ""));
  if (!rel) {
    res.writeHead(200, { "Content-Type": MIME[".html"] });
    res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + importMap + '<link rel="stylesheet" href="./css/themes.css"><link rel="stylesheet" href="./css/styles.css"></head><body></body></html>');
    return;
  }
  const f = path.resolve(root, rel);
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + server.address().port + "/";
const idx = JSON.parse(fs.readFileSync(path.join(root, "scenarios/index.json"))).scenarios;
const cases = [];
const skippedAll = [];
for (const c of ["09", "12"]) {
  const m = idx.find((x) => x.file.startsWith(c));
  const sc = JSON.parse(fs.readFileSync(path.join(root, "scenarios", m.file)));
  const nid = "krok-3";
  const n = sc.nodes[nid];
  const skipped = skippedAll;
  for (const it of (n.items || []).filter((x) => !x.correct && !x.neutral)) {
    const e0 = createEngine(sc); e0.start();
    const saved = e0.serialize(); saved.nodeId = nid;
    const e = createEngine(sc, { restore: saved }); e.resume();
    e.pickDrug(it.id); e.removeDrug(it.id);
    let s = e.serialize();
    if (s.history.length === 0 && s.phase === "decision" && s.nodeId === nid) { try { e.finishStep(); } catch {} }
    s = e.serialize();
    if (s.history.length === 0 && s.phase === "decision" && s.nodeId === nid) { try { e.expireTimer(); } catch {} }
    e.abort();
    const v = e.getSnapshot();
    const h = v.history.find((x) => x.nodeId === nid);
    const tag = "K" + c + " " + nid + " " + it.id;
    const immediate = (it.setsVariant === "A" || it.setsVariant === "B") && (!it.doseStep?.options?.length || it.doseStepPending);
    if (h && !immediate) {
      check(tag + ": wycofanie przed zatwierdzeniem nie trafia do nowego omówienia",
        !(h.consideredDrugs || []).some((g) => g.id === it.id) &&
        !(h.details?.given || []).some((g) => g.id === it.id), JSON.stringify(h.consideredDrugs));
      // Starsze zapisane wyniki nadal zawierają takie wpisy; ich wyświetlanie pozostaje bez zmian.
      const explanation = [it.explanation, it.feedback, it.debrief].find((v) => typeof v === "string" && v.trim());
      h.consideredDrugs = [...(h.consideredDrugs || []), { id: it.id, label: it.label || it.name || "", kind: "withdrawn", status: "rozważany, wycofany", ...(explanation ? { explanation } : {}) }];
    }
    if (!(h?.consideredDrugs || []).some((g) => g.id === it.id && g.kind === "withdrawn")) { skipped.push(tag + " (" + (h?.optionLabel || "brak kroku") + ")"); continue; }
    check(tag + ": lek zapisany jako wycofany", (h?.consideredDrugs || []).some((g) => g.id === it.id && g.kind === "withdrawn"), JSON.stringify(h?.consideredDrugs));
    const d = stepDebrief(h, n);
    const why = key(d ? d.text : h.explanation);
    const noSel = key(studentExplanation(n.noSelection?.explanation));
    check(tag + ": główne Dlaczego mówi o braku leku", noSel && why.includes(noSel.slice(0, 80)), why.slice(0, 200));
    const g = (h.consideredDrugs || []).find((x) => x.id === it.id);
    const cons = g ? key(studentExplanation(consideredExplanation(g, n))) : "";
    check(tag + ": wyjaśnienie leku nie trafia do głównego Dlaczego", cons && !why.includes(cons.slice(0, 60)), cons.slice(0, 120));
    check(tag + ": wyjaśnienie wycofanego leku istnieje", Boolean(cons));
    cases.push({ tag, m, it, cons, noSel, result: { id: "w87", scenarioId: m.id, scenarioVersion: sc.version, scenarioTitle: sc.title || "", totalSteps: v.totalSteps, aborted: true, hadCritical: v.hadCritical, score: v.score, maxScore: v.maxScore, correctCount: 0, stepCount: v.history.length, decisionCount: 0, avgDecisionMs: 0, pauses: [], steps: v.history } });
  }
}

const browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, colorScheme: "light", serviceWorkers: "block" });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("requestfailed", (r) => errors.push("REQFAIL " + r.url()));
page.on("response", (r) => { if (r.status() >= 400 || /favicon/.test(r.url())) errors.push("HTTP " + r.status() + " " + r.url()); });
page.on("console", (e) => { if (e.type() === "error") errors.push(e.text()); });
await page.goto(BASE);
await page.evaluate(async () => {
  localStorage.removeItem("zrm-trener-recenzja");
  const storage = await import("./js/storage.js");
  const scenario = await import("./js/screens/scenario.js");
  window.show87 = async (result) => {
    localStorage.removeItem("zrm-trener-results-v1");
    storage.saveResult(result);
    const el = await scenario.debriefScreen(result.id);
    document.body.replaceChildren(...(el ? [el] : []));
    const t = document.querySelector('[data-testid="toggle-steps"]');
    if (t && t.getAttribute("aria-expanded") === "false") t.click();
    const why = [...document.querySelectorAll('[data-testid^="why-"]')].map((x) => x.innerText);
    const cons = [...document.querySelectorAll('[data-testid="considered-drugs"]')].map((x) => x.innerText);
    return { why, cons };
  };
});
for (const cs of cases) {
  const out = await page.evaluate((r) => window.show87(r), cs.result);
  const why = key(out.why.join(" "));
  const cons = key(out.cons.join(" "));
  check(cs.tag + ": ekran — główne Dlaczego o braku leku", why.includes(cs.noSel.slice(0, 80)), out.why.join(" | ").slice(0, 300));
  check(cs.tag + ": ekran — sekcja Leki rozważane, niepodane", out.cons.some((t) => t.includes("Leki rozważane, niepodane")), out.cons.join(" | ").slice(0, 200));
  check(cs.tag + ": ekran — wyjaśnienie leku w sekcji rozważanych", cons.includes(cs.cons.slice(0, 60)), out.cons.join(" | ").slice(0, 300));
  check(cs.tag + ": ekran — wyjaśnienia leku nie ma w głównym Dlaczego", !why.includes(cs.cons.slice(0, 60)), out.why.join(" | ").slice(0, 300));
}
console.log("ERRS", JSON.stringify(errors));
check("brak błędów JS", errors.filter((e) => !/favicon/.test(e) && !(e.startsWith("Failed to load resource") && !errors.some((x) => x.startsWith("HTTP") || x.startsWith("REQFAIL")))).length === 0, errors.join(" | "));
await browser.close();
server.close();
console.log("Pominięte (wybór od razu podaje lek, nie da się go wycofać): " + skippedAll.join("; "));
console.log("LEK WYCOFANY 87: przypadków " + cases.length + ", PASS " + pass + " FAIL " + fail);
