
/** Build 95: kafelek glikemii K03, monitor po paramsAfter w K09 i K10, baner niepełnego leczenia, stopka torby. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServer, launch, onboard, openCard, wait, curNode } from "/workspace/zrm-trener/testy/build-testowy-94/osl/common-0.8.5-74.mjs";
import { play } from "/workspace/zrm-trener/testy/build-testowy-94/osl/driver-0.8.5-74.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { createEngine } = await import(path.join(ROOT, "js/engine.js"));
const idx = JSON.parse(fs.readFileSync(path.join(ROOT, "scenarios/index.json"), "utf8"));
const load = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, "scenarios", idx.scenarios.find((x) => x.file.startsWith(p)).file), "utf8"));
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { if (ok) pass++; else fail++; console.log((ok ? "PASS: " : "FAIL: ") + name + (ok || !detail ? "" : " -> " + detail)); };

function advanceAssessment(e, clock, node) {
  for (const a of node.actions || []) {
    e.startAction(a.id);
    clock.t += ((Number(a.delaySec) || 0) + 1) * 1000;
  }
  e.finishStep();
}
function playTo(sc, target, variant = "A") {
  const clock = { t: 100000 };
  const e = createEngine(sc, { now: () => clock.t, variant });
  e.start();
  let snap = e.getSnapshot();
  let guard = 0;
  while (snap.nodeId !== target && snap.phase === "decision" && guard++ < 16) {
    const n = sc.nodes[snap.nodeId];
    if (n.type === "assessment") advanceAssessment(e, clock, n);
    else if (n.type === "decision") e.choose(((n.options || []).find((o) => o.correct) || n.options[0]).id);
    else if (n.type === "checklist" || n.type === "handover") {
      const items = n.items || n.elements || [];
      const req = new Set(n.requiredItemIds || items.filter((it) => it.required).map((it) => it.id));
      for (const it of items) if (req.has(it.id)) e.toggleItem(it.id);
      e.finishStep();
    } else if (n.type === "oxygenTherapy") {
      const d = (n.devices || []).find((x) => x.correct) || n.devices[0];
      e.setDevice(d.id);
      e.setFlow(2);
      e.finishStep();
    } else e.finishStep();
    snap = e.getSnapshot();
  }
  return { e, clock, snap };
}

const k3 = load("03");
check("K03 ma glikemię w paramSchema", k3.paramSchema.some((p) => p.id === "glikemia"));
for (const m of idx.scenarios.filter((x) => /^\d{2}-/.test(x.file) && !x.file.startsWith("03"))) {
  const c = JSON.parse(fs.readFileSync(path.join(ROOT, "scenarios", m.file), "utf8"));
  check("K" + m.file.slice(0, 2) + " bez glikemii w paramSchema", !(c.paramSchema || []).some((p) => p.id === "glikemia"));
}
{
  const clock = { t: 100000 };
  const e = createEngine(k3, { now: () => clock.t, variant: "A" });
  e.start();
  for (const it of k3.nodes["krok-w"].items || []) if (it.required) e.toggleItem(it.id);
  e.finishStep();
  let snap = e.getSnapshot();
  check("K03 przed glukometrem: glikemia nie zmierzona", snap.params.glikemia?.measured === false, JSON.stringify(snap.params.glikemia));
  for (const a of k3.nodes["krok-1"].actions || []) {
    if (a.id === "a-glikemia") continue;
    e.startAction(a.id);
    clock.t += ((Number(a.delaySec) || 0) + 1) * 1000;
  }
  snap = e.getSnapshot();
  check("K03 po innych pomiarach glikemia nadal nie zmierzona", snap.params.glikemia?.measured === false, JSON.stringify(snap.params.glikemia));
  e.startAction("a-glikemia");
  clock.t += 16000;
  snap = e.getSnapshot();
  check("K03 po glukometrze glikemia 31", snap.params.glikemia?.value === "31" && snap.params.glikemia?.measured !== false, JSON.stringify(snap.params.glikemia));
}
{
  const { e } = playTo(k3, "krok-3");
  e.pickDrug("lp-21"); e.pickDose("lp-21", "g1"); e.finishStep();
  const snap = e.getSnapshot();
  check("K03 po glukozie glikemia 112", snap.params.glikemia?.value === "112" && !snap.params.glikemia?.stale, JSON.stringify(snap.params.glikemia));
}
{
  const sc = load("09");
  const { e } = playTo(sc, "krok-3");
  e.pickDrug("lp-23"); e.pickDose("lp-23", "h1"); e.finishStep();
  const snap = e.getSnapshot();
  check("K09 po sterydzie następny krok to ponowna ocena", snap.nodeId === "krok-3r", snap.nodeId);
  check("K09 po sterydzie SpO2 91 bez poprzedniego pomiaru", snap.params.spo2?.value === "91" && !snap.params.spo2?.stale, JSON.stringify(snap.params.spo2));
  const last = snap.history.at(-1);
  check("K09 sam steryd: błędy tylko pominiętych grup", (last.errors || []).length > 0 && last.errors.every((x) => x.kind === "group"), JSON.stringify(last.errors));
}
{
  const sc = load("10");
  const { e } = playTo(sc, "krok-2");
  e.pickDrug("lp-39"); e.pickDose("lp-39", "d1"); e.finishStep();
  const snap = e.getSnapshot();
  check("K10 po paracetamolu następny krok to ponowna ocena", snap.nodeId === "krok-2r", snap.nodeId);
  check("K10 po paracetamolu tętno bez poprzedniego pomiaru", snap.params.tetno?.measured !== false && !snap.params.tetno?.stale, JSON.stringify(snap.params.tetno));
  check("K10 po paracetamolu tętno zmienione względem 108", snap.params.tetno?.value === "86", JSON.stringify(snap.params.tetno));
  const last = snap.history.at(-1);
  check("K10 sam paracetamol: błędy tylko pominiętych grup", (last.errors || []).length > 0 && last.errors.every((x) => x.kind === "group"), JSON.stringify(last.errors));
}

const { server, BASE } = await startServer(ROOT);
const browser = await launch();
async function bannerText(page) {
  return page.locator("[data-testid='wenfl-warning-step']").innerText().catch(() => "");
}
async function openAt(card, file, node, viewport) {
  const ctx = await browser.newContext({ viewport, isMobile: true, hasTouch: true, colorScheme: "light" });
  const page = await ctx.newPage();
  await ctx.route("**/scenarios/" + file + "*", async (route) => {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "scenarios", file), "utf8"));
    raw.startNodeId = node;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(raw) });
  });
  await onboard(page, BASE);
  await openCard(page, BASE, card, "[data-screen]");
  return { ctx, page };
}

// Baner: start od kroku lekowego nie ma poprzedniego kroku, więc baner sprawdzamy po przejściu sterownikiem.
{
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, colorScheme: "light" });
  const page = await ctx.newPage();
  await onboard(page, BASE);
  await openCard(page, BASE, "pochp-01", "[data-screen]");
  const sc = load("09");
  await play(page, sc, "pochp-01", { stop: async (p, n, id) => id === "krok-3" }).catch((e) => console.log("play", e.message));
  await wait(page, 400);
  const pick = async (id) => {
    const loc = page.locator("[data-testid='drug-" + id + "']");
    await loc.scrollIntoViewIfNeeded();
    await loc.click();
    await wait(page, 200);
  };
  await pick("lp-23");
  const next = page.locator("[data-testid='drugs-next']");
  if (await next.isVisible().catch(() => false)) { await next.click(); await wait(page, 200); }
  const dose = page.locator("[data-testid='dose-lp-23-h1']");
  if (await dose.count()) { await dose.click(); await wait(page, 200); }
  const finish = page.locator("[data-testid='finish-step']");
  await finish.click();
  await wait(page, 500);
  const text = await bannerText(page);
  check("K09 baner po samym sterydzie mówi o niepełnym leczeniu", text.includes("leczenie jest niepełne") && !text.includes("błędna"), text);
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, colorScheme: "light" });
  const page = await ctx.newPage();
  await onboard(page, BASE);
  await openCard(page, BASE, "kolka-01", "[data-screen]");
  const sc = load("10");
  await play(page, sc, "kolka-01", { stop: async (p, n, id) => id === "krok-2" }).catch((e) => console.log("play", e.message));
  await wait(page, 400);
  const loc = page.locator("[data-testid='drug-lp-39']");
  if (!(await loc.isVisible().catch(() => false))) {
    for (const tab of await page.$$("[data-testid^='bag-tab-']")) { await tab.click(); await wait(page, 100); if (await loc.isVisible().catch(() => false)) break; }
  }
  await loc.scrollIntoViewIfNeeded();
  await loc.click();
  await wait(page, 200);
  const next = page.locator("[data-testid='drugs-next']");
  if (await next.isVisible().catch(() => false)) { await next.click(); await wait(page, 200); }
  const dose = page.locator("[data-testid='dose-lp-39-d1']");
  if (await dose.count()) { await dose.click(); await wait(page, 200); }
  await page.locator("[data-testid='finish-step']").click();
  await wait(page, 500);
  const text = await bannerText(page);
  check("K10 baner po samym paracetamolu 1000 mg mówi o niepełnym leczeniu", text.includes("leczenie jest niepełne") && !text.includes("błędna"), text);
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
  const page = await ctx.newPage();
  await onboard(page, BASE);
  await openCard(page, BASE, "hipoglikemia-01", "[data-screen]");
  const sc = load("03");
  await play(page, sc, "hipoglikemia-01", { stop: async (p, n, id) => id === "krok-1" }).catch((e) => console.log("play", e.message));
  const before = await page.locator("[data-testid='mon-glikemia']").innerText().catch(() => "");
  check("K03 kafelek glikemii jest na monitorze", (await page.locator("[data-testid='mon-glikemia']").count()) === 1, before);
  check("K03 kafelek przed pomiarem: nie zmierzono", before.includes("– –") || (await page.locator("[data-testid='mon-glikemia']").getAttribute("data-measured")) === "0", before);
  await page.locator("[data-testid='act-a-glikemia'], [data-testid='a-glikemia']").first().click().catch(() => {});
  await wait(page, 16000);
  const after = await page.locator("[data-testid='mon-glikemia']").innerText().catch(() => "");
  check("K03 kafelek po glukometrze pokazuje 31", after.includes("31"), after);
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
  const page = await ctx.newPage();
  await onboard(page, BASE);
  await openCard(page, BASE, "anafilaksja-01", "[data-screen]");
  check("K02 nie ma kafelka glikemii", (await page.locator("[data-testid='mon-glikemia']").count()) === 0);
  await ctx.close();
}

const sc9 = load("09");
for (const vp of [{ width: 360, height: 800 }, { width: 390, height: 844 }, { width: 412, height: 915 }]) {
  const ctx = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true, colorScheme: "light" });
  const page = await ctx.newPage();
  await onboard(page, BASE);
  await openCard(page, BASE, "pochp-01", "[data-screen]");
  await play(page, sc9, "pochp-01", { stop: async (p, n, id) => id === "krok-3" }).catch((e) => console.log("play", e.message));
  await wait(page, 1800);
  await page.evaluate(() => document.querySelector("[data-testid='drug-lp-42n']").scrollIntoView({ block: "end" }));
  await wait(page, 200);
  const hit = await page.evaluate(() => {
    const el = document.querySelector("[data-testid='drug-lp-42n']");
    const r = el.getBoundingClientRect();
    const foot = [...document.querySelectorAll(".ix-foot")].find((f) => !f.hidden).getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height * 0.5;
    const top = document.elementFromPoint(x, y);
    return { hit: Boolean(top && el.contains(top)), cellBottom: r.bottom, footTop: foot.top, disabled: el.disabled, footH: getComputedStyle(document.documentElement).getPropertyValue("--foot-h") };
  });
  const box = await page.locator("[data-testid='drug-lp-42n']").boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.5);
  await wait(page, 250);
  const pressed = await page.locator("[data-testid='drug-lp-42n']").getAttribute("aria-pressed");
  check("K09 salbutamol " + vp.width + " px: środek ampułki nie jest pod stopką", hit.hit && hit.cellBottom <= hit.footTop + 1, JSON.stringify(hit));
  check("K09 salbutamol " + vp.width + " px: dotknięcie środka zaznacza ampułkę", pressed === "true", pressed);
  await ctx.close();
}

await browser.close();
server.close();
console.log("WYNIK: " + pass + " PASS, " + fail + " FAIL");
if (fail) process.exit(1);
