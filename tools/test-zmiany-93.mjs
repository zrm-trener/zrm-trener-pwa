import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { sev, evaluateInteractive, transitionsOf } from "../js/interactive.js";
import { createEngine, validateScenario } from "../js/engine.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const INDEX = JSON.parse(fs.readFileSync(path.join(ROOT, "scenarios/index.json"), "utf8"));
const CARDS = new Map();
for (const meta of INDEX.scenarios) {
  if (!/^\d{2}-/.test(meta.file)) continue;
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, "scenarios", meta.file), "utf8"));
  CARDS.set(meta.file.slice(0, 2), { meta, data });
}

const listOf = (n) => n?.items || n?.actions || n?.elements || [];
let pass = 0;
let fail = 0;
const failures = [];
function check(name, fn) {
  try {
    fn();
    pass++;
  } catch (e) {
    fail++;
    failures.push({ name, error: e?.message || String(e) });
    console.error("FAIL:", name, "->", e?.message || e);
  }
}

// 0. Walidacja schematu wszystkich 12 kart
for (const [cid, { meta, data }] of CARDS) {
  check("Schemat K" + cid + " (" + meta.file + ")", () => {
    validateScenario(data);
  });
}

// 1. Zmiany strukturalne K01-K12
check("K01: nowy węzeł końcowy koniec-nzk, ekg12 wymagane w krok-1, opcjonalne a-temp-rosc i a-zrenice-rosc", () => {
  const d = CARDS.get("01").data;
  const kNzk = d.nodes["koniec-nzk"];
  assert.ok(kNzk && kNzk.type === "end", "brak węzła końcowego koniec-nzk");
  const ekgGrp = d.nodes["krok-1"].groups.find((g) => g.id === "ekg12");
  assert.ok(ekgGrp && ekgGrp.required === true, "grupa ekg12 nie jest required w krok-1");
  const kRosc = Object.values(d.nodes).find((n) => listOf(n).some((x) => x.id === "a-temp-rosc"));
  assert.ok(kRosc, "brak węzła z a-temp-rosc");
  assert.equal(listOf(kRosc).find((x) => x.id === "a-temp-rosc").required, false);
  assert.equal(listOf(kRosc).find((x) => x.id === "a-zrenice-rosc").required, false);
});

check("K02: adrenalina 0,5 mg do m. naramiennego = błąd niekrytyczny + criticalOutcome: continue; w-posilek i w-wiek opcjonalne", () => {
  const d = CARDS.get("02").data;
  const k3 = d.nodes["krok-3"];
  const adr = listOf(k3).find((x) => x.id === "lp-14");
  const d5 = adr.doseStep.options.find((o) => o.id === "d5");
  assert.ok(d5, "brak opcji d5 w lp-14");
  assert.equal(sev(d5.grade), "niekrytyczny");
  assert.equal(d5.criticalOutcome, "continue");
  const kw = Object.values(d.nodes).find((n) => listOf(n).some((x) => x.id === "w-posilek"));
  assert.equal(listOf(kw).find((x) => x.id === "w-posilek").required, false);
  assert.equal(listOf(kw).find((x) => x.id === "w-wiek").required, false);
  const r = evaluateInteractive(k3, { drugs: [{ itemId: "lp-14", doseId: "d5" }] }, { scenarioId: d.id, nodeId: "krok-3", variant: "A", transitions: transitionsOf(d) });
  assert.ok(r.errors.some((e) => e.kind === "dose" && e.severity === "niekrytyczny"));
  assert.equal(r.groups.find((g) => g.id === "adrenalina").done, false);
});

check("K03: grupa weglowodany ma required: true", () => {
  const d = CARDS.get("03").data;
  const n = Object.values(d.nodes).find((x) => x.groups?.some((g) => g.id === "weglowodany"));
  assert.ok(n, "brak grupy weglowodany");
  assert.equal(n.groups.find((g) => g.id === "weglowodany").required, true);
});

check("K04: krok-8b w wariancie B (krok-7s -> krok-8b), furosemid = błąd krytyczny, tyl-01-l i tyl-01-p opcjonalne", () => {
  const d = CARDS.get("04").data;
  assert.ok(d.nodes["krok-8b"], "brak krok-8b");
  assert.equal(d.nodes["krok-7s"].nextByVariant?.B, "krok-8b");
  const fur = listOf(d.nodes["krok-7"]).find((x) => /furosemid/i.test(x.label));
  assert.ok(fur && sev(fur.grade || fur.errorSeverity) === "krytyczny");
  const kTyl = Object.values(d.nodes).find((n) => listOf(n).some((x) => x.id === "tyl-01-l"));
  assert.equal(listOf(kTyl).find((x) => x.id === "tyl-01-l").required, false);
  assert.equal(listOf(kTyl).find((x) => x.id === "tyl-01-p").required, false);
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
  // Test maxItems=1 w silniku (z tymczasowo uzupełnionymi brakującymi grupami krok-1 w pamięci, bo karta ma błąd schematu w krok-1)
  const dCopy = structuredClone(d);
  dCopy.nodes["krok-1"].groups.push(
    { id: "neurologia", label: "Neurologia", required: true, missingCritical: false },
    { id: "badanie-urazowe", label: "Badanie urazowe", required: true, missingCritical: false }
  );
  const eng = createEngine(dCopy, { variant: "A" });
  eng.state.nodeId = "krok-7";
  eng.state.work = { drugs: [] };
  eng.pickDrug("lp-28", "d1");
  assert.throws(() => eng.pickDrug("lp-16", "d1"), /maksymaln|limit/i);
});

check("K08: glikemia missingCritical:false w krok-1; paramsAfter w krok-3/3v opcja a; rezerwuar 1-7 niekrytyczny, 9-15 poprawny, wartość 8 poza skalą", () => {
  const d = CARDS.get("08").data;
  const glu = d.nodes["krok-1"].groups.find((g) => g.id === "glikemia");
  assert.ok(glu, "brak grupy glikemia w krok-1");
  assert.equal(glu.missingCritical, false);
  for (const nid of ["krok-3", "krok-3v"]) {
    const optA = d.nodes[nid].options.find((o) => o.id === "a");
    assert.ok(optA.paramsAfter && Object.keys(optA.paramsAfter).length > 0);
  }
  const k7 = d.nodes["krok-7"];
  const rez = k7.devices.find((x) => x.id === "rezerwuar");
  const tr = transitionsOf(d);
  for (const f of [1, 7]) {
    const r = evaluateInteractive(k7, { deviceId: "rezerwuar", flow: f }, { scenarioId: d.id, nodeId: "krok-7", variant: "A", transitions: tr });
    assert.ok(r.errors.some((e) => e.severity === "niekrytyczny"), "przepływ " + f + " powinien dać błąd niekrytyczny");
  }
  for (const f of [9, 15]) {
    const r = evaluateInteractive(k7, { deviceId: "rezerwuar", flow: f }, { scenarioId: d.id, nodeId: "krok-7", variant: "A", transitions: tr });
    assert.equal(r.errors.length, 0, "przepływ " + f + " powinien być poprawny");
  }
  assert.equal(k7.flowRange.values.includes(8), false);
  assert.equal(rez.flowBands.find((b) => 8 >= b.min && 8 <= b.max), undefined);
  const eng = createEngine(d, { variant: "A" });
  eng.state.nodeId = "krok-7";
  eng.state.work = { deviceId: "rezerwuar", flow: null };
  assert.throws(() => eng.setFlow(8), /nie jest dostępny/);
});

check("K09: AVPU wymagane w krok-1; doseStep w lp-06; z-ryzyko wymagane w krok-z", () => {
  const d = CARDS.get("09").data;
  const avpu = d.nodes["krok-1"].groups.find((g) => g.id === "przytomnosc");
  assert.ok(avpu && avpu.required === true);
  const lp06 = listOf(d.nodes["krok-3"]).find((x) => x.id === "lp-06");
  assert.ok(lp06.doseStep && lp06.doseStep.options.length >= 3);
  assert.equal(lp06.doseStepPending, false);
  assert.equal(listOf(d.nodes["krok-z"]).find((x) => x.id === "z-ryzyko").required, true);
});

check("K10: oddech i przytomność wymagane w krok-2r; nextByVariant.A prowadzi do krok-2m", () => {
  const d = CARDS.get("10").data;
  const k2r = d.nodes["krok-2r"];
  const odd = listOf(k2r).find((x) => /oddech/i.test(x.id) || /oddech/i.test(x.label));
  const przyt = listOf(k2r).find((x) => /przytom/i.test(x.id) || /przytom/i.test(x.label));
  assert.ok(odd && odd.required === true);
  assert.ok(przyt && przyt.required === true);
  assert.equal(k2r.nextByVariant?.A, "krok-2m");
});

check("K11: params i paramsAfter w krok-3-poz, krok-3-lek i krok-4; avpu.trend: down w krok-3-poz i krok-3-lek", () => {
  const d = CARDS.get("11").data;
  for (const nid of ["krok-3-poz", "krok-3-lek", "krok-4"]) {
    const n = d.nodes[nid];
    assert.ok(n.params && Object.keys(n.params).length > 0, "brak params w " + nid);
    const hasAfter = (n.options || []).some((o) => o.paramsAfter) || listOf(n).some((i) => i.paramsAfter);
    assert.ok(hasAfter, "brak paramsAfter w " + nid);
  }
  assert.equal(d.nodes["krok-3-poz"].params?.avpu?.trend, "down");
  assert.equal(d.nodes["krok-3-lek"].params?.avpu?.trend, "down");
});

check("K12: usunięto criticalOutcome: nzk z krok-t01 i krok-2 b; AVPU wymagane w krok-1; sampleReportNote nie wycieka do UI", () => {
  const d = CARDS.get("12").data;
  const t01 = d.nodes["krok-t01"];
  assert.equal(t01.criticalOutcome, undefined);
  assert.ok(!(t01.options || []).some((o) => o.criticalOutcome === "nzk"));
  assert.notEqual(d.nodes["krok-2"].options.find((o) => o.id === "b").criticalOutcome, "nzk");
  const avpu = d.nodes["krok-1"].groups.find((g) => g.id === "przytomnosc");
  assert.ok(avpu && avpu.required === true);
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

// 3. Test grafu każdej karty i każdego wariantu
for (const [cid, { data }] of CARDS) {
  const variants = data.variants && Object.keys(data.variants).length ? Object.keys(data.variants) : ["A"];
  check("Graf K" + cid + " (warianty: " + variants.join(",") + ")", () => {
    const allNodes = new Set(Object.keys(data.nodes));
    const reachedUnion = new Set();
    for (const v of variants) {
      const start = data.startNodeByVariant?.[v] || data.startNodeId;
      assert.ok(allNodes.has(start), "K" + cid + " v=" + v + ": brak startNodeId " + start);
      const adj = new Map();
      const visited = new Set([start]);
      const q = [start];
      const targetsOf = (nid) => {
        const n = data.nodes[nid];
        const out = new Set();
        const add = (t, label) => {
          if (!t) return;
          assert.ok(allNodes.has(t), "K" + cid + " v=" + v + " " + nid + " " + label + " -> martwy cel: " + t);
          out.add(t);
        };
        if (n.type === "end") return out;
        if (n.nextByVariant) {
          for (const [vk, tv] of Object.entries(n.nextByVariant)) {
            assert.ok(allNodes.has(tv), "K" + cid + " " + nid + ".nextByVariant." + vk + " -> martwy cel: " + tv);
          }
          if (n.nextByVariant[v]) add(n.nextByVariant[v], "nextByVariant." + v);
          else if (n.next) add(n.next, "next");
        } else if (n.next) add(n.next, "next");
        if (n.timeoutNext) add(n.timeoutNext, "timeoutNext");
        if (n.criticalOutcome === "nzk" && allNodes.has("koniec-nzk")) add("koniec-nzk", "criticalOutcome:nzk");
        if (n.arrestNode) add(n.arrestNode, "arrestNode");
        for (const o of n.options || []) {
          if (o.nextByVariant?.[v]) add(o.nextByVariant[v], "opt." + o.id + ".nextByVariant." + v);
          else if (o.next) add(o.next, "opt." + o.id + ".next");
          if (o.criticalOutcome === "nzk" && allNodes.has("koniec-nzk")) add("koniec-nzk", "opt." + o.id + ".nzk");
        }
        for (const it of listOf(n)) {
          if (it.criticalOutcome === "nzk" && allNodes.has("koniec-nzk")) add("koniec-nzk", "item." + it.id + ".nzk");
          for (const dop of it.doseStep?.options || []) {
            if (dop.criticalOutcome === "nzk" && allNodes.has("koniec-nzk")) add("koniec-nzk", "dose." + dop.id + ".nzk");
          }
        }
        return out;
      };
      while (q.length) {
        const cur = q.shift();
        const t = targetsOf(cur);
        adj.set(cur, t);
        if (data.nodes[cur].type !== "end") assert.ok(t.size > 0, "K" + cid + " v=" + v + ": węzeł bez wyjścia: " + cur);
        for (const nxt of t) if (!visited.has(nxt)) { visited.add(nxt); q.push(nxt); }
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
  assert.equal(g09.done, false);
  assert.equal(g09.wrongDose, true);
  assert.ok(r09.errors.some((e) => e.kind === "group" && e.id === "przeciwzapalne"));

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
  assert.equal(dup04.explanation, "");
});

console.log("=== test-zmiany-93 ===");
console.log("PASS:", pass, "FAIL:", fail);
if (fail > 0) process.exit(1);
