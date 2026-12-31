import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sev, evaluateInteractive, transitionsOf, flowValues, bandFor, duplicateGroupExplanation } from "../js/interactive.js";
import { createEngine, validateScenario } from "../js/engine.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INDEX = JSON.parse(fs.readFileSync(path.join(ROOT, "scenarios/index.json"), "utf8"));
const CARDS = new Map();
for (const meta of INDEX.scenarios) {
  if (!/^\d{2}-/.test(meta.file)) continue;
  CARDS.set(meta.file.slice(0, 2), { meta, data: JSON.parse(fs.readFileSync(path.join(ROOT, "scenarios", meta.file), "utf8")) });
}
let pass = 0, fail = 0;
function check(name, fn) {
  try { fn(); pass++; }
  catch (e) { fail++; console.error("FAIL:", name, "->", e?.message || e); }
}
const doseSev = (o) => sev(o.grade) || (o.correct ? "poprawna" : o.critical ? "krytyczny" : "niekrytyczny");

// ---------- Reguła (a): grupy z missingCritical: true w K02, K03, K04, K05, K07 ----------
const ruleRows = [];
for (const cid of ["02", "03", "04", "05", "07"]) {
  const d = CARDS.get(cid).data;
  for (const [nid, n] of Object.entries(d.nodes)) {
    if (n.type !== "drugSelection") continue;
    for (const g of n.groups || []) {
      if (!g.required || !g.missingCritical) continue;
      const ctx = { scenarioId: d.id, nodeId: nid, variant: "A", transitions: transitionsOf(d) };
      const members = (n.items || []).filter((it) => it.correct && it.group === g.id);
      const opts = [];
      for (const it of members) for (const o of it.doseStep?.options || []) opts.push({ it, o, s: doseSev(o) });
      const pick = (s) => opts.find((x) => x.s === s);
      const good = pick("poprawna");
      const other = (n.items || []).find((it) => !it.neutral && it.group !== g.id);
      const otherDose = other?.doseStep?.options?.find((o) => doseSev(o) === "poprawna")?.id ?? null;
      const grpErr = (r) => r.errors.filter((e) => e.kind === "group" && e.id === g.id);
      const label = "K" + cid + " " + nid + " " + g.id;

      check(label + " — dawka poprawna: grupa zaliczona, bez „Brak leku z grupy”", () => {
        assert.ok(good, "brak poprawnej dawki dla grupy");
        const r = evaluateInteractive(n, { drugs: [{ itemId: good.it.id, doseId: good.o.id }] }, ctx);
        assert.equal(r.groups.find((x) => x.id === g.id).done, true);
        assert.equal(grpErr(r).length, 0);
        ruleRows.push([label, "poprawna", good.it.id + "/" + good.o.id, "zaliczona", "brak"]);
      });
      const nc = pick("niekrytyczny");
      check(label + " — dawka niekrytyczna: grupa zaliczona, tylko błąd niekrytyczny dawki", () => {
        if (!nc) { ruleRows.push([label, "niekrytyczna", "brak takiej opcji w karcie", "-", "-"]); return; }
        const r = evaluateInteractive(n, { drugs: [{ itemId: nc.it.id, doseId: nc.o.id }] }, ctx);
        assert.equal(r.groups.find((x) => x.id === g.id).done, true);
        assert.equal(grpErr(r).length, 0, "nie powinno być „Brak leku z grupy”");
        const doseErrs = r.errors.filter((e) => e.kind === "dose");
        assert.equal(doseErrs.length, 1);
        assert.equal(doseErrs[0].severity, "niekrytyczny");
        ruleRows.push([label, "niekrytyczna", nc.it.id + "/" + nc.o.id, "zaliczona", r.errors.map((e) => e.kind + ":" + e.severity).join(", ")]);
      });
      const cr = pick("krytyczny");
      check(label + " — dawka krytyczna: grupa niezaliczona, krytyczny „Brak leku z grupy”", () => {
        if (!cr) { ruleRows.push([label, "krytyczna", "brak takiej opcji w karcie", "-", "-"]); return; }
        const r = evaluateInteractive(n, { drugs: [{ itemId: cr.it.id, doseId: cr.o.id }] }, ctx);
        assert.equal(r.groups.find((x) => x.id === g.id).done, false);
        assert.ok(grpErr(r).some((e) => e.severity === "krytyczny"));
        ruleRows.push([label, "krytyczna", cr.it.id + "/" + cr.o.id, "niezaliczona", r.errors.map((e) => e.kind + ":" + e.severity).join(", ")]);
      });
      check(label + " — brak leku z grupy: krytyczny „Brak leku z grupy”", () => {
        assert.ok(other, "brak innego leku do podania");
        const drugs = [{ itemId: other.id, doseId: otherDose }].filter((x) => !other.doseStep || x.doseId);
        const r = evaluateInteractive(n, { drugs }, ctx);
        assert.equal(r.groups.find((x) => x.id === g.id).done, false);
        assert.ok(grpErr(r).some((e) => e.severity === "krytyczny") || r.errors.some((e) => e.kind === "skip" && e.severity === "krytyczny"));
        ruleRows.push([label, "brak leku", other.id, "niezaliczona", r.errors.map((e) => e.kind + ":" + e.severity).join(", ")]);
      });
    }
  }
}

check("K02 krok-3 lp-14/d5: tylko błąd niekrytyczny i continue", () => {
  const d = CARDS.get("02").data;
  const k3 = d.nodes["krok-3"];
  const d5 = k3.items.find((x) => x.id === "lp-14").doseStep.options.find((o) => o.id === "d5");
  assert.equal(sev(d5.grade), "niekrytyczny");
  assert.equal(d5.criticalOutcome, "continue");
  const r = evaluateInteractive(k3, { drugs: [{ itemId: "lp-14", doseId: "d5" }] }, { scenarioId: d.id, nodeId: "krok-3", variant: "A", transitions: transitionsOf(d) });
  assert.deepEqual(r.errors.map((e) => [e.kind, e.severity]), [["dose", "niekrytyczny"]]);
  assert.equal(r.critical, false);
});

// ---------- Pokrętło tlenu ----------
const oxyRows = [];
for (const [cid, { data }] of CARDS) {
  for (const [nid, n] of Object.entries(data.nodes)) {
    if (!n.devices) continue;
    for (const dev of n.devices) {
      const vals = flowValues(n, dev);
      check("Pokrętło K" + cid + " " + nid + " " + dev.id + ": skala zawiera 8 między 7 a 9", () => {
        if (vals.includes(7) && vals.includes(9)) {
          assert.equal(vals[vals.indexOf(7) + 1], 8);
          assert.deepEqual(vals, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 15, 25]);
        }
      });
      const bands = dev.flowBands || [];
      const listed = bands.filter((b) => Array.isArray(b.values) && b.values.map(Number).includes(8));
      const band = bandFor(dev, 8);
      oxyRows.push({
        card: "K" + cid, node: nid, device: dev.id,
        where: listed.length ? "pasmo (values)" : band ? "pasmo wg min–max (values pasma nie wymieniają 8)" : "LUKA",
        band: band ? band.min + "–" + band.max + " " + band.severity : "-",
      });
      check("Pokrętło K" + cid + " " + nid + " " + dev.id + ": 8 ma pasmo i daje się ustawić", () => {
        assert.ok(band, "8 bez pasma");
        const c = structuredClone(data);
        c.startNodeId = nid;
        const eng = createEngine(c, { variant: "A" });
        eng.start();
        eng.setDevice(dev.id);
        eng.setFlow(8);
        assert.equal(eng.getSnapshot().interactive.work.flow, 8);
        const r = evaluateInteractive(n, { device: dev.id, flow: 8 }, { scenarioId: data.id, nodeId: nid, variant: "A", transitions: transitionsOf(data) });
        assert.ok(Array.isArray(r.errors));
      });
    }
  }
}
check("K08 krok-7 rezerwuar: 8 l/min w paśmie niekrytycznym 1–8", () => {
  const d = CARDS.get("08").data;
  const n = d.nodes["krok-7"];
  const rez = n.devices.find((x) => x.id === "rezerwuar");
  const b = bandFor(rez, 8);
  assert.equal(b.min, 1); assert.equal(b.max, 8); assert.equal(sev(b.severity), "niekrytyczny");
  const r = evaluateInteractive(n, { device: "rezerwuar", flow: 8 }, { scenarioId: d.id, nodeId: "krok-7", variant: "A", transitions: transitionsOf(d) });
  assert.deepEqual(r.errors.map((e) => e.severity), ["niekrytyczny"]);
});

// ---------- duplicateExplanation ----------
const dupRows = [];
const dupTargets = [["02", "krok-5", "plynoterapia"], ["04", "krok-7", "plynoterapia"], ["04", "krok-7", "analgezja"], ["05", "krok-3v", "benzo-alt"], ["05", "krok-5v", "benzo-2"], ["07", "krok-5", "krystaloid"], ["08", "krok-5v", "antidotum-alt"], ["08", "krok-5bv", "antidotum-alt"]];
for (const [cid, nid, gid] of dupTargets) {
  check("duplicateExplanation K" + cid + " " + nid + " " + gid, () => {
    const d = CARDS.get(cid).data;
    const n = d.nodes[nid];
    const g = n.groups.find((x) => x.id === gid);
    assert.ok(g && typeof g.duplicateExplanation === "string" && g.duplicateExplanation.trim(), "brak duplicateExplanation");
    const ok = n.items.filter((x) => x.correct && x.group === gid);
    assert.ok(ok.length >= 2, "mniej niż 2 poprawne leki w grupie");
    const okDose = (it) => it.doseStep?.options.find((o) => doseSev(o) === "poprawna")?.id ?? null;
    const r = evaluateInteractive(n, { drugs: ok.slice(0, 2).map((it) => ({ itemId: it.id, doseId: okDose(it) })) }, { scenarioId: d.id, nodeId: nid, variant: "A", transitions: transitionsOf(d) });
    const dup = r.errors.filter((e) => e.kind === "duplicateGroup");
    assert.equal(dup.length, 1, "oczekiwano jednego błędu duplicateGroup, jest " + dup.length + ": " + JSON.stringify(r.errors.map((e) => e.kind)));
    assert.equal(dup[0].severity, "niekrytyczny");
    assert.equal(dup[0].explanation, g.duplicateExplanation.trim());
    dupRows.push(["K" + cid, nid, gid, ok[0].id + "+" + ok[1].id, dup[0].explanation]);
  });
}

// ---------- K05 krok-w: pominięcie w-lek-ratunkowy ----------
check("K05 krok-w: pominięcie w-lek-ratunkowy daje błąd niekrytyczny", () => {
  const d = CARDS.get("05").data;
  const n = d.nodes["krok-w"];
  assert.ok(n.requiredItemIds.includes("w-lek-ratunkowy"));
  const chosen = n.requiredItemIds.filter((x) => x !== "w-lek-ratunkowy");
  const r = evaluateInteractive(n, { items: chosen, selected: chosen, checked: chosen }, { scenarioId: d.id, nodeId: "krok-w", variant: "A", transitions: transitionsOf(d) });
  const miss = r.errors.filter((e) => JSON.stringify(e).includes("w-lek-ratunkowy") || /lek ratunkowy/i.test(e.label || ""));
  assert.ok(miss.length >= 1, "brak błędu za pominięcie: " + JSON.stringify(r.errors));
  assert.ok(miss.every((e) => e.severity === "niekrytyczny"));
});

for (const [cid, { data }] of CARDS) check("Schemat K" + cid, () => validateScenario(data));

console.log("=== test-zmiany-94 ===");
console.log("PASS:", pass, "FAIL:", fail);
console.log("REGULA_A", JSON.stringify(ruleRows));
console.log("POKRETLO", JSON.stringify(oxyRows));
console.log("DUPLIKATY", JSON.stringify(dupRows));
if (fail > 0) process.exit(1);
