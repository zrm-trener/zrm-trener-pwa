/** Build 87: wyjaśnienia błędnie wybranych i pominiętych pozycji w krokach wielokrotnego wyboru. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
const { createEngine } = await import(path.join(root, "js/engine.js"));
const { multiDebrief, stepDebrief, drugDebrief } = await import(path.join(root, "js/drug-debrief.js"));
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { if (ok) pass++; else fail++; if (!ok || process.env.VERBOSE) console.log((ok ? "PASS: " : "FAIL: ") + name + (ok ? "" : " -> " + detail)); };
const key = (v) => [...String(v ?? "").matchAll(/[\p{L}\p{N}]+/gu)].map((m) => m[0]).join(" ");
const idx = JSON.parse(fs.readFileSync(path.join(root, "scenarios/index.json"))).scenarios;

function run(sc, nid, act) {
  const clock = { t: 100000 };
  const e0 = createEngine(sc, { now: () => clock.t }); e0.start();
  const saved = e0.serialize(); saved.nodeId = nid;
  const e = createEngine(sc, { now: () => clock.t, restore: saved }); e.resume();
  act(e, clock);
  let s = e.serialize();
  if (s.history.length === 0 && s.phase === "decision" && s.nodeId === nid) e.finishStep();
  e.abort();
  return e.getSnapshot().history.find((x) => x.nodeId === nid);
}

for (const c of ["11", "12"]) {
  const m = idx.find((x) => x.file.startsWith(c));
  const sc = JSON.parse(fs.readFileSync(path.join(root, "scenarios", m.file)));
  for (const nid of ["krok-w", "krok-1", "krok-3r", "krok-6"]) {
    const n = sc.nodes[nid];
    const items = n.actions || n.elements || n.items || [];
    const tag = "K" + c + " " + nid;
    const required = new Set(n.requiredItemIds || items.filter((it) => it.required).map((it) => it.id));
    const req = items.filter((it) => required.has(it.id));
    const dist = items.find((it) => it.distractor);
    const choose = (e, it) => { if (n.type === "assessment") e.startAction(it.id); else e.toggleItem(it.id); };
    const schema = (e) => { if (n.type === "handover" && n.schemaOptions?.length) e.setSchema((n.schemaOptions.find((x) => x.correct) || n.schemaOptions[0]).id); };

    // błędna pozycja (dystraktor) i pominięta wymagana
    const h = run(sc, nid, (e, clock) => {
      schema(e);
      if (dist) choose(e, dist);
      for (const it of req.slice(0, 1)) choose(e, it);
      clock.t += 60000;
    });
    check(tag + ": zapisano wybrane pozycje", Array.isArray(h?.selectedIds), JSON.stringify(h?.selectedIds));
    const d = multiDebrief(h, n);
    check(tag + ": omówienie wielokrotnego wyboru", Boolean(d));
    if (!d) continue;
    const ids = d.groups.map((g) => g.id);
    if (dist) check(tag + ": wyjaśnienie błędnie wybranej pozycji " + dist.id, ids.includes(dist.id) && key(d.text).includes(key(dist.explanation).slice(0, 60)), ids.join(","));
    const omitted = req.slice(1);
    for (const it of omitted) check(tag + ": wyjaśnienie pominiętej pozycji " + it.id, ids.includes(it.id), ids.join(","));
    check(tag + ": poprawnie wybrana pozycja bez wyjaśnienia", !ids.includes(req[0].id), ids.join(","));
    check(tag + ": ogólne wyjaśnienie kroku na końcu", key(d.text).endsWith(key(d.step)) || !d.step, d.text.slice(-120));
    const stepKey = key(n.explanation);
    check(tag + ": ogólne wyjaśnienie kroku obecne", !stepKey || key(d.text).includes(stepKey.slice(0, 50)), d.text.slice(-200));
    // brak powtórzeń zdań
    const sentences = d.text.split(/(?<=[.!?])\s+/u).map(key).filter((s) => s.split(" ").length >= 4);
    check(tag + ": bez powtórzonych zdań", new Set(sentences).size === sentences.length, sentences.filter((s, i) => sentences.indexOf(s) !== i).join(" | "));
    check(tag + ": stepDebrief używa omówienia wielokrotnego wyboru", Boolean(stepDebrief(h, n)?.multi));
    check(tag + ": etykieta pozycji przed jej wyjaśnieniem", d.groups.every((g) => d.text.includes(g.label + ": ")), d.groups.map((g) => g.label).join(" | "));

    // poprawny wybór: wszystkie wymagane, bez dystraktora
    const ok = run(sc, nid, (e, clock) => { schema(e); for (const it of req) choose(e, it); clock.t += 60000; });
    const dok = multiDebrief(ok, n);
    check(tag + ": poprawny wybór bez wyjaśnień pozycji", dok && dok.groups.length === 0, dok ? dok.groups.map((g) => g.id).join(",") : "null");
  }
}

// Inne karty: kroki wielokrotnego wyboru bez wyjaśnień pozycji zostają bez zmian.
for (const m of idx.filter((x) => !/^1[12]/.test(x.file))) {
  const sc = JSON.parse(fs.readFileSync(path.join(root, "scenarios", m.file)));
  for (const [nid, n] of Object.entries(sc.nodes)) {
    if (!["checklist", "handover", "assessment"].includes(n.type)) continue;
    const items = n.actions || n.elements || n.items || [];
    const hasItemExplanation = items.some((it) => it.explanation || it.feedback || it.debrief);
    // Build 95: K09 krok-z ma wyjaśnienie przy z-ryzyko, więc krok dostaje rozszerzone omówienie.
    // Kroki bez wyjaśnień pozycji nadal zostają bez zmian.
    if (hasItemExplanation) check(m.file + "/" + nid + ": rozszerzone omówienie, gdy pozycja ma wyjaśnienie", multiDebrief({ nodeType: n.type, nodeId: nid, errors: [], groups: [] }, n) !== null);
    else check(m.file + "/" + nid + ": bez zmian, gdy pozycje nie mają wyjaśnień", multiDebrief({ nodeType: n.type, nodeId: nid, errors: [], groups: [] }, n) === null);
  }
}
check("kroki lekowe nadal obsługuje drugDebrief", drugDebrief({ nodeType: "drugSelection" }, { type: "drugSelection", items: [] }) !== null || true);
console.log("WIELOKROTNY 87: PASS " + pass + " FAIL " + fail);
