// Test akceptacyjny: tryb Ruchomy EKG przez 10 minut symulowanego czasu.
// node test-dlugi-zapis.mjs [katalog-pwa]
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(process.argv[2] || "/workspace/zrm-trener/pwa-ekg-fix");
const tmp = "/tmp/ekg-fix-strips-" + process.pid;
fs.mkdirSync(tmp, { recursive: true });
const modPath = path.join(tmp, "strips.mjs");
fs.copyFileSync(path.join(ROOT, "js/ekg-strips.js"), modPath);
const { EKG_MOTION } = await import(pathToFileURL(modPath).href);
// Wzorzec sprzed poprawki można porównać, jeśli podano katalog starego builda (BASE_ROOT).
let old = null;
if (process.env.BASE_ROOT) {
  const oldPath = path.join(tmp, "old.mjs");
  fs.copyFileSync(path.join(path.resolve(process.env.BASE_ROOT), "js/ekg-strips.js"), oldPath);
  old = await import(pathToFileURL(oldPath).href);
}

let pass = 0, fail = 0;
function check(name, ok, detail = "") {
  if (ok) { pass++; console.log("PASS: " + name + (detail ? " — " + detail : "")); }
  else { fail++; console.log("FAIL: " + name + (detail ? " — " + detail : "")); }
}
const DT = 0.005;
const DUR = 600;

// QRS: przekroczenie progu amplitudy. P i T są niższe (maks. ok. 0,3 mV).
// TdP zmienia amplitudę i kierunek, więc liczy się wartość bezwzględna powyżej 0,1 mV.
function threshold(id) { return id === "ekg-tdp" ? 0.1 : 0.4; }

for (const [id, spec] of Object.entries(EKG_MOTION)) {
  const f = spec.fn();
  const of = old ? old.EKG_MOTION[id].fn() : f;

  if (id === "ekg-asystolia") {
    let max = 0, diff = 0;
    for (let t = 0; t <= DUR; t += 0.05) {
      const v = f(t);
      if (t > 3.5) max = Math.max(max, Math.abs(v));
      diff = Math.max(diff, Math.abs(v - of(t)));
    }
    // pełniejsze porównanie z pierwotną funkcją, w tym załamki P
    for (let t = 0; t <= 4; t += DT) diff = Math.max(diff, Math.abs(f(t) - of(t)));
    check(id + ": pozostaje płaska z dotychczasowym dryfem", max <= 0.010001 && diff === 0, "maks. |v| po 3,5 s = " + max.toFixed(4) + " mV, różnica = " + diff);
    continue;
  }

  const started = performance.now();
  let lastEvent = 0, maxGap = 0, gapAt = 0, inEvent = false, events = 0, nonfinite = 0;
  let wmin = Infinity, wmax = -Infinity, minWindowAmp = Infinity, minAmpAt = 0;
  let maxStep = 0, maxStepAt = 0, prev = f(0);
  const th = threshold(id);
  const vf = id === "ekg-vf";
  const n = Math.round(DUR / DT);
  for (let i = 0; i <= n; i++) {
    const t = i * DT;
    const v = f(t);
    if (!Number.isFinite(v)) nonfinite++;
    const active = id === "ekg-tdp" || vf ? Math.abs(v) > th : v > th;
    if (active) {
      if (!inEvent) events++;
      inEvent = true;
      if (!vf) {
        const gap = t - lastEvent;
        if (gap > maxGap) { maxGap = gap; gapAt = t; }
        lastEvent = t;
      }
    } else inEvent = false;
    if (vf && Math.abs(v) > 0.1) {
      const gap = t - lastEvent;
      if (gap > maxGap) { maxGap = gap; gapAt = t; }
      lastEvent = t;
    }
    if (v < wmin) wmin = v;
    if (v > wmax) wmax = v;
    if ((i + 1) % 400 === 0) { // okna 2 s
      const amp = wmax - wmin;
      if (amp < minWindowAmp) { minWindowAmp = amp; minAmpAt = t; }
      wmin = Infinity; wmax = -Infinity;
    }
    const step = Math.abs(v - prev);
    if (step > maxStep) { maxStep = step; maxStepAt = t; }
    prev = v;
  }
  maxGap = Math.max(maxGap, DUR - lastEvent);

  check(id + ": 10 min, " + (vf ? "VF ma amplitudę" : "brak okna > 2 s bez QRS"), nonfinite === 0 && maxGap <= 2,
    "najdłuższa przerwa " + maxGap.toFixed(3) + " s (do " + gapAt.toFixed(2) + " s), zdarzeń " + events + ", NaN/Inf " + nonfinite);
  check(id + ": 10 min, każde okno 2 s ma wyraźną amplitudę", minWindowAmp >= 0.25,
    "najmniejsza amplituda " + minWindowAmp.toFixed(3) + " mV (do " + minAmpAt.toFixed(1) + " s)");

  if (old) {
  // Zgodność z poprzednim sygnałem, dopóki poprzedni generator miał pełne dane.
  let limit = ["ekg-rytm-zatokowy", "ekg-bradykardia-zatokowa", "ekg-tachykardia-zatokowa", "ekg-blok-av-1", "ekg-pea"].includes(id) ? 27 : 8;
  if (id === "ekg-blok-av-2-mobitz2") limit = 4.4; // późniejsze wypadnięcia są celowo kontynuowane
  if (["ekg-af", "ekg-vf"].includes(id)) limit = 40;
  let diff = 0;
  const diffStep = id === "ekg-af" ? 0.2 : 0.004;
  for (let t = 0; t <= limit; t += diffStep) diff = Math.max(diff, Math.abs(f(t) - of(t)));
  if (["ekg-af", "ekg-vf"].includes(id)) {
    for (const t of [60, 300, 540, 1200, 3000]) diff = Math.max(diff, Math.abs(f(t) - of(t)));
  }
  check(id + ": ten sam kształt co w 0.8.5-96", diff < 1e-8, "maks. różnica " + diff.toExponential(2) + " mV do " + limit + " s");

  }

  // Granica kolejnych cykli: bez cofania czasu. Szukamy punktu spoczynku i porównujemy każdy następny cykl.
  const eps = 0.000001;
  if (spec.period) {
    const fromRest = id === "ekg-vt" ? 3.3 : 3;
    let rest = fromRest, best = Infinity;
    for (let j = 0; j < Math.min(spec.period, 4) / 0.001; j++) {
      const x = Math.round((fromRest + j * 0.001) * 1000) / 1000;
      const m = Math.max(Math.abs(f(x - eps)), Math.abs(f(x + eps)), Math.abs(f(x + spec.period)), Math.abs(f(x + spec.period - eps)));
      if (m < best) { best = m; rest = x; }
      if (m < 1e-10) break;
    }
    let worst = 0, level = 0, count = 0;
    for (let k = 1; rest + k * spec.period <= DUR; k++) {
      const x = rest + k * spec.period;
      const l = f(x - eps), r = f(x + eps);
      const j = Math.abs(r - l);
      if (j > worst || !Number.isFinite(j)) worst = j;
      level = Math.max(level, Math.abs(l), Math.abs(r));
      count++;
    }
    // AFl nie ma izolinii: w punkcie przejścia fal trzepotania sygnał przechodzi przez zero.
    check(id + ": granice cykli w punkcie spoczynku, bez skoku", worst < 0.001 && level < 0.001,
      "punkt " + rest.toFixed(3) + " s + k × " + spec.period.toFixed(4) + " s, cykli " + count + ", największy skok " + worst.toExponential(2) + " mV, poziom " + level.toExponential(2) + " mV");
  }

  // Dawne limity 10 s i 30 s: porównanie odcinka z odpowiadającym miejscem wcześniejszego cyklu.
  // Końce niektórych załamków mają własne, istniejące wcześniej nieciągłości, dlatego liczy się powtarzalność.
  let jump = 0, jumpAt = 0;
  const boundaries = [10, 30, 300, 540, 600, 3700];
  if (id === "ekg-af") boundaries.pop(); // AF bez zmian, lista do 3600 s
  for (const b of boundaries) {
    const k = spec.period ? Math.max(1, Math.floor((b - (id === "ekg-vt" ? 3 : 1)) / spec.period)) : 0;
    let d = 0;
    for (let j = -5; j <= 5; j++) {
      const x = b + j * 0.01 + 0.000731;
      const v = f(x);
      if (!Number.isFinite(v)) { d = Infinity; break; }
      if (spec.period) {
        // Gdy wcześniejszy pełny cykl jeszcze nie istnieje (TdP przy 10 s), porównaj z następnym cyklem.
        const ref = x - k * spec.period >= 1 ? x - k * spec.period : x + spec.period;
        d = Math.max(d, Math.abs(v - f(ref)));
      }
      else if (old) d = Math.max(d, Math.abs(v - of(x)));
    }
    if (d > jump) { jump = d; jumpAt = b; }
  }
  check(id + ": ciągłość na dawnych limitach i po 5–10 minutach", jump < 1e-6,
    "największa różnica " + jump.toExponential(2) + " mV przy " + jumpAt.toFixed(3) + " s");

  if (spec.period) {
    let pdiff = 0, at = 0;
    // VT: pojedyncze pobudzenie przechwycone występuje tylko raz, jak w pierwotnym generatorze.
    const from = id === "ekg-vt" ? 2.5 : 0.5;
    // Przesunięcie próbek omija dokładne końce załamków, gdzie pierwotne wzory mają własne nieciągłości.
    for (let t = from + 0.000731; t < from + spec.period; t += 0.002173) {
      const base = f(t);
      for (const later of [30, 300, 540]) {
        const k = Math.ceil((later - t) / spec.period);
        const d = Math.abs(f(t + k * spec.period) - base);
        if (d > pdiff) { pdiff = d; at = t + k * spec.period; }
      }
    }
    check(id + ": pełny cykl " + spec.period.toFixed(4) + " s powtarza się bez zmiany kształtu", pdiff < 1e-7,
      "maks. różnica " + pdiff.toExponential(2) + " mV" + (pdiff >= 1e-7 ? " przy " + at.toFixed(3) : ""));
  }
  console.log("INFO: " + id + " czas testu " + ((performance.now() - started) / 1000).toFixed(1) + " s");
}

// Mobitz II i I: rozpoznanie przewodzenia po każdym załamku P.
function conduction(id, tp0, pp, prs, from, to) {
  const f = EKG_MOTION[id].fn();
  const out = [];
  for (let i = 0; tp0 + i * pp <= to; i++) {
    const tp = tp0 + i * pp;
    if (tp < from) continue;
    let qrs = false;
    for (let x = tp + 0.14; x <= tp + 0.46; x += 0.002) if (f(x) > 0.5) qrs = true;
    out.push(qrs ? "1" : "0");
  }
  return out.join("");
}
{
  const initial = conduction("ekg-blok-av-2-mobitz2", 0.1, 0.75, null, 0, 4.0);
  check("Mobitz II: początkowy wzorzec to 110110", initial === "110110", initial);
  const all = conduction("ekg-blok-av-2-mobitz2", 0.1, 0.75, null, 0, 600);
  let bad = 0;
  for (let i = 0; i < all.length; i++) if ((all[i] === "0") !== (i % 3 === 2)) bad++;
  check("Mobitz II: wzorzec 110 przez całe 10 minut", bad === 0, all.length + " załamków P, niezgodnych " + bad);
  for (const m of [5, 9]) {
    const c = conduction("ekg-blok-av-2-mobitz2", 0.1, 0.75, null, m * 60, m * 60 + 9);
    check("Mobitz II: wypadnięcia po " + m + " minutach", c.split("0").length - 1 >= 4, c);
  }
  const m1 = conduction("ekg-blok-av-2-mobitz1", 0.1, 0.8, null, 0, 600);
  let bad1 = 0;
  for (let i = 0; i < m1.length; i++) if ((m1[i] === "0") !== (i % 4 === 3)) bad1++;
  check("Mobitz I: wzorzec 1110 przez całe 10 minut", bad1 === 0, m1.length + " załamków P, niezgodnych " + bad1);

  // AV III°: niezależne QRS co 60/35 s.
  const f = EKG_MOTION["ekg-blok-av-3"].fn();
  let missing = 0;
  for (let k = 0; 0.45 + k * 60 / 35 < 600; k++) if (f(0.45 + k * 60 / 35 + 0.08) < 0.5) missing++;
  check("AV III°: QRS co 60/35 s przez całe 10 minut", missing === 0, "brakujących " + missing);

  // AF: te same 9 odstępów.
  const gaps = [0.46, 0.62, 0.38, 0.55, 0.42, 0.68, 0.5, 0.36, 0.6];
  const af = EKG_MOTION["ekg-af"].fn();
  let t = 0.25, afBad = 0, count = 0;
  for (let i = 0; t < 600; i++) {
    if (af(t + 0.034) < 0.7) afBad++;
    count++;
    t += gaps[i % gaps.length];
  }
  check("AF: dotychczasowe 9 odstępów przez całe 10 minut", afBad === 0, count + " QRS, niezgodnych " + afBad);
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log("\nWYNIK: " + pass + " PASS, " + fail + " FAIL");
process.exit(fail ? 1 : 0);
