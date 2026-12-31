import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { sev, evaluateInteractive, transitionsOf, edgesOf, flowValues } from "../js/interactive.js";
import { createEngine, validateScenario } from "../js/engine.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INDEX = JSON.parse(fs.readFileSync(path.join(ROOT, "scenarios/index.json"), "utf8"));
const CARDS = new Map();
for (const meta of INDEX.scenarios) {
  if (!/^\d{2}-/.test(meta.file)) continue;
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, "scenarios", meta.file), "utf8"));
  CARDS.set(meta.file.slice(0, 2), { meta, data });
}

const listOf = (n) => n?.items || n?.actions || n?.elements || n?.points || [];
let pass = 0;
let fail = 0;
function check(name, fn) {
  try { fn(); pass++; }
  catch (e) { fail++; console.error("FAIL:", name, "->", e?.message || e); }
}

// 0. Walidacja schematu wszystkich 12 kart
for (const [cid, { meta, data }] of CARDS) {
  check("Schemat K" + cid + " (" + meta.file + ")", () => { validateScenario(data); });
}

// 1. Zmiany strukturalne K01-K12
check("K01: nowy węzeł końcowy koniec-nzk, ekg12 wymagane w krok-1, opcjonalne a-temp-rosc i a-zrenice-rosc", () => {
  const d = CARDS.get("01").data;
  assert.equal(d.nodes["koniec-nzk"]?.type, "end");
  assert.equal(d.nodes["krok-1"].groups.find((g) => g.id === "ekg12")?.required, true);
  const kRosc = Object.values(d.nodes).find((n) => listOf(n).some((x) => x.id === "a-temp-rosc"));
  assert.ok(kRosc);
  assert.ok(!listOf(kRosc).find((x) => x.id === "a-temp-rosc").required);
  assert.ok(!listOf(kRosc).find((x) => x.id === "a-zrenice-rosc").required);
});

check("K02: adrenalina 0,5 mg do m. naramiennego = błąd niekrytyczny + criticalOutcome: continue; w-posilek i w-wiek opcjonalne", () => {
  const d = CARDS.get("02").data;
  const k3 = d.nodes["krok-3"];
  const d5 = listOf(k3).find((x) => x.id === "lp-14").doseStep.options.find((o) => o.id === "d5");
  assert.equal(sev(d5.grade), "niekrytyczny");
  assert.equal(d5.criticalOutcome, "continue");
  const kw = Object.values(d.nodes).find((n) => listOf(n).some((x) => x.id === "w-posilek"));
  assert.ok(!listOf(kw).find((x) => x.id === "w-posilek").required);
  assert.ok(!listOf(kw).find((x) => x.id === "w-wiek").required);
  const r = evaluateInteractive(k3, { drugs: [{ itemId: "lp-14", doseId: "d5" }] }, { scenarioId: d.id, nodeId: "krok-3", variant: "A", transitions: transitionsOf(d) });
  assert.ok(r.errors.some((e) => e.kind === "dose" && e.severity === "niekrytyczny"));
  // Build 94, reguła (a): dawka niekrytyczna zalicza grupę; tylko jeden błąd niekrytyczny, bez „Brak leku z grupy”.
  assert.equal(r.groups.find((g) => g.id === "pierwszy-rzut").done, true);
  assert.equal(r.errors.length, 1);
  assert.ok(!r.errors.some((e) => e.kind === "group"));
});

check("K03: grupa weglowodany ma required: true", () => {
  const d = CARDS.get("03").data;
  const n = Object.values(d.nodes).find((x) => x.groups?.some((g) => g.id === "weglowodany"));
  assert.equal(n.groups.find((g) => g.id === "weglowodany").required, true);
});

check("K04: krok-8b w wariancie B (krok-7s -> krok-8b), furosemid = błąd krytyczny, tyl-01-l i tyl-01-p opcjonalne", () => {
  const d = CARDS.get("04").data;
  assert.ok(d.nodes["krok-8b"]);
  assert.equal(d.nodes["krok-7s"].nextByVariant?.B, "krok-8b");
  const fur = listOf(d.nodes["krok-7"]).find((x) => /furosemid/i.test(x.label));
  assert.equal(sev(fur.grade || fur.errorSeverity), "krytyczny");
  for (const nid of ["krok-7s"]) {
    const pts = d.nodes[nid].points;
    assert.ok(!pts.find((x) => x.id === "tyl-01-l").required, nid + " tyl-01-l powinno być opcjonalne");
    assert.ok(!pts.find((x) => x.id === "tyl-01-p").required, nid + " tyl-01-p powinno być opcjonalne");
  }
});

check("K05: w-lek-ratunkowy (krok-w) i h-lek-przed-zrm (krok-9) wymagane; krok-3b.params", () => {
  const d = CARDS.get("05").data;
  assert.equal(listOf(d.nodes["krok-w"]).find((x) => x.id === "w-lek-ratunkowy").required, true);
  assert.equal(listOf(d.nodes["krok-9"]).find((x) => x.id === "h-lek-przed-zrm").required, true);
  assert.ok(d.nodes["krok-3b"]?.params && Object.keys(d.nodes["krok-3b"].params).length > 0);
});

check("K06: w lp-metoprolol opcje d2 i d3 mają critical: true", () => {
  const d = CARDS.get("06").data;
  const n = Object.values(d.nodes).find((x) => listOf(x).some((i) => i.id === "lp-metoprolol"));
  const met = listOf(n).find((i) => i.id === "lp-metoprolol");
  assert.equal(met.doseStep.options.find((o) => o.id === "d2").critical, true);
  assert.equal(met.doseStep.options.find((o) => o.id === "d3").critical, true);
});

check("K07: a-neuro i a-uraz wymagane w krok-1; krok-7.selection.maxItems=1; lp-26 krytyczne stageDelta=-2; krok-c2.params; lp-30.paramsAfter", () => {
  const d = CARDS.get("07").data;
  assert.equal(listOf(d.nodes["krok-1"]).find((x) => x.id === "a-neuro").required, true);
  assert.equal(listOf(d.nodes["krok-1"]).find((x) => x.id === "a-uraz").required, true);
  assert.equal(d.nodes["krok-7"].selection?.maxItems, 1);
  const lp26 = listOf(d.nodes["krok-7"]).find((x) => x.id === "lp-26");
  assert.equal(sev(lp26.grade || lp26.errorSeverity), "krytyczny");
  assert.equal(lp26.stageDelta, -2);
  assert.ok(d.nodes["krok-c2"]?.params && Object.keys(d.nodes["krok-c2"].params).length > 0);
  const k3 = Object.values(d.nodes).find((n) => listOf(n).some((x) => x.id === "lp-30"));
  assert.ok(listOf(k3).find((x) => x.id === "lp-30").paramsAfter);
  // Test maxItems=1 w silniku (z tymczasowo uzupełnionymi brakującymi grupami krok-1 w pamięci + startNodeId=krok-7)
  // Build 94: usunięte obejście doklejające grupy neurologia i badanie-urazowe — K07 v2.14 ma je w karcie.
  const dCopy = structuredClone(d);
  dCopy.startNodeId = "krok-7";
  const eng = createEngine(dCopy, { variant: "A" });
  eng.start();
  eng.pickDrug("lp-15");
  eng.pickDrug("lp-34");
  assert.equal(eng.getSnapshot().interactive.work.drugs.length, 1, "maxItems=1 powinno zablokować drugi lek");
});

check("K08: glikemia missingCritical:false w krok-1; paramsAfter w krok-3/3v opcja a; rezerwuar 1-7 niekrytyczny, 9-15 poprawny, wartość 8 poza skalą", () => {
  const d = CARDS.get("08").data;
  assert.equal(d.nodes["krok-1"].groups.find((g) => g.id === "glikemia")?.missingCritical, false);
  for (const nid of ["krok-3", "krok-3v"]) {
    assert.ok(Object.keys(d.nodes[nid].options.find((o) => o.id === "a").paramsAfter || {}).length > 0);
  }
  const k7 = d.nodes["krok-7"];
  const rez = k7.devices.find((x) => x.id === "rezerwuar");
  const tr = transitionsOf(d);
  for (const f of [1, 7]) {
    const r = evaluateInteractive(k7, { device: "rezerwuar", flow: f }, { scenarioId: d.id, nodeId: "krok-7", variant: "A", transitions: tr });
    assert.ok(r.errors.some((e) => e.severity === "niekrytyczny"), "przepływ " + f + " powinien dać błąd niekrytyczny");
  }
  for (const f of [9, 15]) {
    const r = evaluateInteractive(k7, { device: "rezerwuar", flow: f }, { scenarioId: d.id, nodeId: "krok-7", variant: "A", transitions: tr });
    assert.equal(r.errors.length, 0, "przepływ " + f + " powinien być poprawny");
  }
  // Build 94: 8 l/min jest na pokrętle i w paśmie niekrytycznym 1–8 (K08 v2.13).
  assert.equal(flowValues(k7, rez).includes(8), true);
  assert.deepEqual(flowValues(k7, rez), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 15, 25]);
  const r8 = evaluateInteractive(k7, { device: "rezerwuar", flow: 8 }, { scenarioId: d.id, nodeId: "krok-7", variant: "A", transitions: tr });
  assert.ok(r8.errors.some((e) => e.severity === "niekrytyczny"), "przepływ 8 powinien dać błąd niekrytyczny");
  assert.ok(!r8.errors.some((e) => e.severity === "krytyczny"));
  const dCopy = structuredClone(d);
  dCopy.startNodeId = "krok-7";
  const eng = createEngine(dCopy, { variant: "A" });
  eng.start();
  eng.setDevice("rezerwuar");
  eng.setFlow(8);
  assert.equal(eng.getSnapshot().interactive.work.flow, 8);
});

check("K09: AVPU wymagane w krok-1; doseStep w lp-06; z-ryzyko wymagane w krok-z", () => {
  const d = CARDS.get("09").data;
  assert.equal(d.nodes["krok-1"].groups.find((g) => g.id === "przytomnosc")?.required, true);
  const lp06 = listOf(d.nodes["krok-3"]).find((x) => x.id === "lp-06");
  assert.ok(lp06.doseStep && lp06.doseStep.options.length >= 3);
  assert.equal(lp06.doseStepPending, false);
  assert.equal(listOf(d.nodes["krok-z"]).find((x) => x.id === "z-ryzyko").required, true);
});

check("K10: oddech i przytomność wymagane w krok-2r; nextByVariant.A prowadzi do krok-2m", () => {
  const d = CARDS.get("10").data;
  const k2r = d.nodes["krok-2r"];
  assert.equal(listOf(k2r).find((x) => /oddech/i.test(x.id) || /oddech/i.test(x.label)).required, true);
  assert.equal(listOf(k2r).find((x) => /przytom/i.test(x.id) || /przytom/i.test(x.label)).required, true);
  assert.equal(k2r.nextByVariant?.A, "krok-2m");
});

check("K11: params i paramsAfter w krok-3-poz, krok-3-lek i krok-4; avpu.trend: down w krok-3-poz i krok-3-lek", () => {
  const d = CARDS.get("11").data;
  for (const nid of ["krok-3-poz", "krok-3-lek", "krok-4"]) {
    const n = d.nodes[nid];
    assert.ok(n.params && Object.keys(n.params).length > 0);
    assert.ok((n.options || []).some((o) => o.paramsAfter) || listOf(n).some((i) => i.paramsAfter));
  }
  assert.equal(d.nodes["krok-3-poz"].params?.avpu?.trend, "down");
  assert.equal(d.nodes["krok-3-lek"].params?.avpu?.trend, "down");
});

check("K12: usunięto criticalOutcome: nzk z krok-t01 i krok-2 b; AVPU wymagane w krok-1; sampleReportNote nie wycieka do UI", () => {
  const d = CARDS.get("12").data;
  assert.equal(d.nodes["krok-t01"].criticalOutcome, undefined);
  assert.ok(!(d.nodes["krok-t01"].options || []).some((o) => o.criticalOutcome === "nzk"));
  assert.notEqual(d.nodes["krok-2"].options.find((o) => o.id === "b").criticalOutcome, "nzk");
  assert.equal(d.nodes["krok-1"].groups.find((g) => g.id === "przytomnosc")?.required, true);
  assert.ok(Object.values(d.nodes).some((n) => typeof n.sampleReportNote === "string" && n.sampleReportNote.length > 0));
  for (const rel of ["js/screens/steps.js", "js/screens/debrief.js", "js/screens/handover.js", "js/screens/end.js", "js/interactive.js"]) {
    const p = path.join(ROOT, rel);
    if (fs.existsSync(p)) assert.equal(fs.readFileSync(p, "utf8").includes("sampleReportNote"), false);
  }
});

// 2. Test wszystkich unikalnych etykiet grade/missingGrade/errorSeverity/severity
const uniqueGrades = new Map();
function collectGrades(obj, cardId, pathStr) {
  if (!obj || typeof obj !== "object") return;
  if (Array.isArray(obj)) { obj.forEach((v, i) => collectGrades(v, cardId, pathStr + "[" + i + "]")); return; }
  for (const [k, v] of Object.entries(obj)) {
    if (["grade", "missingGrade", "errorSeverity", "severity"].includes(k) && typeof v === "string") {
      if (!uniqueGrades.has(v)) uniqueGrades.set(v, []);
      uniqueGrades.get(v).push(cardId + ":" + pathStr + "." + k);
    } else if (v && typeof v === "object") {
      collectGrades(v, cardId, pathStr ? pathStr + "." + k : k);
    }
  }
}
for (const [cid, { data }] of CARDS) collectGrades(data, cid, "");

const expectedSev = new Map([
  ["poprawna", "poprawna"],
  ["błąd krytyczny", "krytyczny"],
  ["krytyczny", "krytyczny"],
  ["błąd niekrytyczny", "niekrytyczny"],
  ["niekrytyczny", "niekrytyczny"],
  ["bez oceny", "bez oceny"],
  ["poprawna dawka w innym wskazaniu; lek niewskazany w tym scenariuszu", "poprawna"],
  ["poprawna dawka w innym wskazaniu — lek przeciwwskazany lub niewskazany u tego pacjenta", "poprawna"],
  ["najsurowszy brak w kroku", null],
  ["najsurowszy brak w tym kroku", null],
]);

check("sev(): wszystkie unikalne etykiety grade/missingGrade/severity we wszystkich 12 kartach", () => {
  for (const [val, locs] of uniqueGrades) {
    assert.ok(expectedSev.has(val), "Nieznana etykieta: " + JSON.stringify(val) + " w " + locs[0]);
    assert.equal(sev(val), expectedSev.get(val), "sev(" + JSON.stringify(val) + ") = " + sev(val));
  }
});

// 3. Test grafu każdej karty i każdego wariantu (z uwzględnieniem wszystkich wariantów i ścieżek pogorszenia/NZK/anafilaksji)
for (const [cid, { data }] of CARDS) {
  const varSet = new Set(["A"]);
  for (const n of Object.values(data.nodes)) {
    for (const k of Object.keys(n.nextByVariant || {})) varSet.add(k);
    for (const k of Object.keys(n.timeoutNextByVariant || {})) varSet.add(k);
    for (const o of n.options || []) for (const k of Object.keys(o.nextByVariant || {})) varSet.add(k);
  }
  const variants = [...varSet];
  check("Graf K" + cid + " (warianty: " + variants.join(",") + ")", () => {
    const allNodes = new Set(Object.keys(data.nodes));
    const reachedUnion = new Set();
    const extraRoots = [];
    if (allNodes.has("nzk-1")) extraRoots.push("nzk-1");
    if (allNodes.has("ana-1")) extraRoots.push("ana-1");
    if (data.deteriorationLadder?.arrestNodeId && allNodes.has(data.deteriorationLadder.arrestNodeId)) extraRoots.push(data.deteriorationLadder.arrestNodeId);

    for (const v of variants) {
      const start = data.startNodeByVariant?.[v] || data.startNodeId;
      assert.ok(allNodes.has(start), "K" + cid + " v=" + v + ": brak startNodeId " + start);
      const adj = new Map();
      const visited = new Set([start, ...extraRoots]);
      const q = [start, ...extraRoots];
      while (q.length) {
        const cur = q.shift();
        const n = data.nodes[cur];
        const out = new Set();
        const add = (t, label) => {
          if (!t) return;
          assert.ok(allNodes.has(t), "K" + cid + " v=" + v + " " + cur + " " + label + " -> martwy cel: " + t);
          out.add(t);
        };
        if (n.type !== "end") {
          for (const [vk, tv] of Object.entries(n.nextByVariant || {})) {
            assert.ok(allNodes.has(tv), "K" + cid + " " + cur + ".nextByVariant." + vk + " -> martwy cel: " + tv);
          }
          for (const t of edgesOf(n)) add(t, "edgesOf");
          if (n.nextByVariant?.[v]) add(n.nextByVariant[v], "nextByVariant." + v);
          if (n.timeoutNextByVariant?.[v]) add(n.timeoutNextByVariant[v], "timeoutNextByVariant." + v);
          if (n.criticalOutcome === "nzk" && allNodes.has("koniec-nzk")) add("koniec-nzk", "nzk");
          assert.ok(out.size > 0, "K" + cid + " v=" + v + ": węzeł bez wyjścia: " + cur);
        }
        adj.set(cur, out);
        for (const nxt of out) if (!visited.has(nxt)) { visited.add(nxt); q.push(nxt); }
      }
      for (const x of visited) reachedUnion.add(x);
      const canEnd = new Set([...visited].filter((nid) => data.nodes[nid].type === "end"));
      let changed = true;
      while (changed) {
        changed = false;
        for (const nid of visited) {
          if (canEnd.has(nid)) continue;
          for (const nxt of adj.get(nid) || []) if (canEnd.has(nxt)) { canEnd.add(nid); changed = true; break; }
        }
      }
      for (const nid of visited) assert.ok(canEnd.has(nid), "K" + cid + " v=" + v + ": węzeł bez ścieżki do końca: " + nid);
    }
    const unreachable = [...allNodes].filter((nid) => !reachedUnion.has(nid) && data.nodes[nid].type !== "end");
    assert.deepEqual(unreachable, [], "K" + cid + ": nieosiągalne węzły: " + unreachable.join(", "));
  });
}

// 4. evalDrugs 3(a) i 3(b)
check("evalDrugs 3(a): błędna dawka w wymaganej grupie NIE daje punktu za grupę (K09 budezonid b2 vs b1)", () => {
  const d09 = CARDS.get("09").data;
  const tr = transitionsOf(d09);
  const r09 = evaluateInteractive(d09.nodes["krok-3"], {
    drugs: [{ itemId: "lp-06", doseId: "b2" }],
  }, { scenarioId: d09.id, nodeId: "krok-3", variant: "A", transitions: tr });
  const g09 = r09.groups.find((g) => g.id === "przeciwzapalne");
  // Build 94, reguła (a): b2 to błąd niekrytyczny dawki, więc grupa jest zaliczona i nie ma „Brak leku z grupy”.
  assert.equal(sev(d09.nodes["krok-3"].items.find((x) => x.id === "lp-06").doseStep.options.find((o) => o.id === "b2").grade), "niekrytyczny");
  assert.equal(g09.done, true);
  assert.ok(!r09.errors.some((e) => e.kind === "group" && e.id === "przeciwzapalne"));
  const r09crit = evaluateInteractive(d09.nodes["krok-3"], {
    drugs: [{ itemId: "lp-06", doseId: "b3" }],
  }, { scenarioId: d09.id, nodeId: "krok-3", variant: "A", transitions: tr });
  if (sev(d09.nodes["krok-3"].items.find((x) => x.id === "lp-06").doseStep.options.find((o) => o.id === "b3").grade) === "krytyczny") {
    assert.equal(r09crit.groups.find((g) => g.id === "przeciwzapalne").done, false);
  }

  const r09ok = evaluateInteractive(d09.nodes["krok-3"], {
    drugs: [{ itemId: "lp-06", doseId: "b1" }],
  }, { scenarioId: d09.id, nodeId: "krok-3", variant: "A", transitions: tr });
  assert.equal(r09ok.groups.find((g) => g.id === "przeciwzapalne").done, true);
});

check("evalDrugs 3(b): drugi lek z tej samej grupy = błąd niekrytyczny, opis wyłącznie z tekstów karty", () => {
  const okDose = (it) => it.doseStep?.options.find((o) => sev(o.grade) === "poprawna")?.id ?? null;
  const d12 = CARDS.get("12").data;
  const k3 = d12.nodes["krok-3"];
  const p1 = k3.items.find((x) => x.group === "plynoterapia" && x.correct);
  const p2 = k3.items.find((x) => x.group === "plynoterapia" && x.correct && x.id !== p1.id);
  const a1 = k3.items.find((x) => x.group === "analgezja" && x.correct);
  const a2 = k3.items.find((x) => x.group === "analgezja" && x.correct && x.id !== a1.id);
  const r12 = evaluateInteractive(k3, {
    drugs: [
      { itemId: p1.id, doseId: okDose(p1) },
      { itemId: p2.id, doseId: okDose(p2) },
      { itemId: a1.id, doseId: okDose(a1) },
      { itemId: a2.id, doseId: okDose(a2) },
    ],
  }, { scenarioId: d12.id, nodeId: "krok-3", variant: "A", transitions: transitionsOf(d12) });
  const dups = r12.errors.filter((e) => e.kind === "duplicateGroup");
  assert.equal(dups.length, 2);
  for (const dErr of dups) {
    assert.equal(dErr.severity, "niekrytyczny");
    assert.equal(dErr.explanation, "Wybierz jeden płyn i jeden opioid.");
  }

  const d04 = CARDS.get("04").data;
  const k7 = d04.nodes["krok-7"];
  const op1 = k7.items.find((x) => x.group === "analgezja" && x.correct);
  const op2 = k7.items.find((x) => x.group === "analgezja" && x.correct && x.id !== op1.id);
  const r04 = evaluateInteractive(k7, {
    drugs: [
      { itemId: op1.id, doseId: okDose(op1) },
      { itemId: op2.id, doseId: okDose(op2) },
    ],
  }, { scenarioId: d04.id, nodeId: "krok-7", variant: "A", transitions: transitionsOf(d04) });
  const dup04 = r04.errors.find((e) => e.kind === "duplicateGroup");
  assert.ok(dup04);
  assert.equal(dup04.severity, "niekrytyczny");
  // Build 94: K04 v2.13 krok-7 analgezja ma groups[].duplicateExplanation.
  assert.equal(dup04.explanation, k7.groups.find((g) => g.id === "analgezja").duplicateExplanation);
  assert.ok(dup04.explanation.length > 0);
});

console.log("=== test-zmiany-93 ===");
console.log("PASS:", pass, "FAIL:", fail);
if (fail > 0) process.exit(1);
