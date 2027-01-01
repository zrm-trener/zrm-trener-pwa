/**
 * Paski EKG (SVG) dla Wiedza → EKG v1, build 0.8.5-68.
 * Rysunki schematyczne, dydaktyczne, generowane w aplikacji według pola stripSpec każdej karty
 * z content/ekg-wiedza-v1.1.json (recordingType, lead, rateBpm, keyVisualFeatures, highlightsToAnnotate).
 * Skala papieru EKG: przesuw 25 mm/s (1 mm = 0,04 s), cecha 10 mm/mV, siatka 1 mm + 5 mm,
 * znacznik cechy 1 mV (10 mm) na początku zapisu. Bez danych pacjenta, bez energii defibrylacji.
 * Podpisy adnotacji pochodzą z highlightsToAnnotate (teksty w „cudzysłowach”).
 */
const NS = "http://www.w3.org/2000/svg";
const U = 4; // jednostki SVG na 1 mm
const W = 400; // szerokość viewBox paska rytmu (100 mm)
const mm = (v) => v * U;
const r1 = (v) => Math.round(v * 10) / 10;

function s(tag, attrs = {}, parent = null) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, String(v));
  if (parent) parent.append(e);
  return e;
}
const g = (x, mu, sg, a) => a * Math.exp(-(((x - mu) / sg) ** 2) / 2);

/* ---------- kształty pojedynczych załamków (czas w s od początku, amplituda w mV) ---------- */
function pWave(t, { amp = 0.18, inv = false, w = 1 } = {}) {
  if (t < 0 || t > 0.1 * w) return 0;
  return (inv ? -1 : 1) * amp * Math.sin((Math.PI * t) / (0.1 * w));
}
function tWave(t, { amp = 0.28, inv = false, w = 1 } = {}) {
  const d = 0.17 * w;
  if (t < 0 || t > d) return 0;
  return (inv ? -1 : 1) * amp * Math.sin((Math.PI * t) / d) ** 1.3;
}
/** Wąski zespół QRS (~0,08 s): q, R, s. */
function narrowQRS(t, o = {}) {
  const { r = 1.15, q = 0.08, sd = 0.18, wide = 1 } = o;
  if (t < 0 || t > 0.09 * wide) return 0;
  const x = t / wide;
  return -g(x, 0.012, 0.006, q) + g(x, 0.034, 0.0095, r) - g(x, 0.058, 0.008, sd);
}
/** Szeroki zespół komorowy (≥ 0,12 s). dir = 1 dodatni, -1 ujemny. */
function wideQRS(t, o = {}) {
  const { dur = 0.15, amp = 1.1, dir = 1, notch = false } = o;
  if (t < 0 || t > dur) return 0;
  const x = t / dur;
  let v = dir * amp * Math.sin(Math.PI * x) ** 1.2;
  v -= dir * 0.35 * amp * Math.exp(-(((x - 0.92) / 0.08) ** 2));
  if (notch) v -= dir * 0.25 * amp * g(x, 0.45, 0.05, 1);
  return v;
}

/* ---------- siatka ---------- */
let uid = 0;
function gridDefs(svg, id) {
  const defs = s("defs", {}, svg);
  const p1 = s("pattern", { id: id + "-s", width: U, height: U, patternUnits: "userSpaceOnUse" }, defs);
  s("path", { d: "M " + U + " 0 L 0 0 0 " + U, class: "ekg-grid-1", fill: "none" }, p1);
  const p5 = s("pattern", { id: id + "-b", width: 5 * U, height: 5 * U, patternUnits: "userSpaceOnUse" }, defs);
  s("rect", { width: 5 * U, height: 5 * U, fill: "url(#" + id + "-s)" }, p5);
  s("path", { d: "M " + 5 * U + " 0 L 0 0 0 " + 5 * U, class: "ekg-grid-5", fill: "none" }, p5);
  const m = s("marker", { id: id + "-arr", viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: "auto-start-reverse" }, defs);
  s("path", { d: "M 0 0 L 10 5 L 0 10 z", class: "ekg-arrowhead" }, m);
  return { fill: "url(#" + id + "-b)", marker: "url(#" + id + "-arr)" };
}

function paper(svg, x, y, w, h, grid) {
  s("rect", { x, y, width: w, height: h, class: "ekg-paper" }, svg);
  s("rect", { x, y, width: w, height: h, fill: grid.fill }, svg);
}

/** Znacznik cechy 1 mV: prostokąt 10 mm wysokości. */
function calibration(svg, x0, baseY) {
  const w = mm(4);
  s("path", { d: "M" + r1(x0) + " " + r1(baseY) + " h" + mm(1.5) + " v" + -mm(10) + " h" + w + " v" + mm(10) + " h" + mm(1.5), class: "ekg-trace ekg-cal", fill: "none" }, svg);
}

/* ---------- tekst ---------- */
function text(parent, x, y, str, cls = "ekg-lbl", anchor = "middle") {
  const t = s("text", { x: r1(x), y: r1(y), class: cls, "text-anchor": anchor }, parent);
  t.textContent = str;
  return t;
}
/** Podpis z tłem (halo), żeby był czytelny na siatce. */
function label(parent, x, y, str, { anchor = "middle", cls = "ekg-lbl" } = {}) {
  const grp = s("g", { class: "ekg-label" }, parent);
  const t = text(grp, x, y, str, cls, anchor);
  const bg = s("rect", { class: "ekg-lbl-bg", rx: 3 }, grp);
  grp.insertBefore(bg, t);
  // przybliżona szerokość (tekst mierzony po wstawieniu do DOM — patrz fitLabels)
  const wEst = str.length * 7.2 + 8;
  const x0 = anchor === "middle" ? x - wEst / 2 : anchor === "end" ? x - wEst + 4 : x - 4;
  bg.setAttribute("x", r1(x0)); bg.setAttribute("y", r1(y - 12)); bg.setAttribute("width", r1(wEst)); bg.setAttribute("height", 16);
  grp.dataset.anchor = anchor;
  return grp;
}
/** Po wstawieniu do DOM dopasowuje tła podpisów do rzeczywistej szerokości tekstu i pilnuje, by nie wyszły poza viewBox. */
export function fitLabels(svg) {
  for (const grp of svg.querySelectorAll(".ekg-label")) {
    const t = grp.querySelector("text");
    const bg = grp.querySelector("rect");
    let bb;
    try { bb = t.getBBox(); } catch { continue; }
    if (!bb || !bb.width) continue;
    bg.setAttribute("x", r1(bb.x - 4)); bg.setAttribute("y", r1(bb.y - 2)); bg.setAttribute("width", r1(bb.width + 8)); bg.setAttribute("height", r1(bb.height + 4));
  }
}

function bracket(parent, x1, x2, y, { up = false } = {}) {
  const k = up ? -6 : 6;
  s("path", { d: "M" + r1(x1) + " " + r1(y + k) + " V" + r1(y) + " H" + r1(x2) + " V" + r1(y + k), class: "ekg-ann", fill: "none" }, parent);
}
function arrow(parent, x1, y1, x2, y2, marker) {
  s("line", { x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2), class: "ekg-ann", "marker-end": marker }, parent);
}

/* ---------- rysowanie krzywej z funkcji v(t) ---------- */
function tracePath(svg, fn, { t0 = 0, t1, x0, baseY, cls = "ekg-trace", dt = 0.002 }) {
  let d = "";
  for (let t = t0, i = 0; t <= t1 + 1e-9; t += dt, i++) {
    const x = x0 + t * 25 * U;
    const y = baseY - fn(t) * 10 * U;
    d += (i ? "L" : "M") + r1(x) + " " + r1(y);
  }
  return s("path", { d, class: cls, fill: "none" }, svg);
}
const tx = (x0, t) => x0 + t * 25 * U;

/* ---------- nieograniczony sygnał tylko dla trybu ruchomego ----------
 * Pobudzenia są wyznaczane na bieżąco z numeru pobudzenia i czasu. Nie ma sklejania odcinków:
 * kolejne pobudzenie następuje po tym samym odstępie co w zapisie statycznym.
 * Bufor jest osobny dla każdej listy; listy VT i AV III nie iterują same siebie zagnieżdżenie.
 * Widok statyczny nie włącza tego trybu i zachowuje swoje skończone listy. */
class MotionBeats extends Array {
  constructor(start, step, map = null) {
    super();
    this.start = start;
    this.step = step;
    this.first = 0;
    this.make = map;
  }
  atTime(t) {
    // Załamki trwają krócej niż 1 s; zapas 1,5 s obejmuje także pomijalny ogon gaussowski SVT.
    const lo = Math.max(0, Math.floor((t - this.start - 1.5) / this.step));
    const hi = Math.floor((t - this.start + 1.5) / this.step);
    if (lo === this.first && this.length === Math.max(0, hi - lo + 1) && this.ready) return this;
    this.length = 0;
    this.first = lo;
    for (let k = lo; k <= hi; k++) {
      const tk = this.start + k * this.step;
      this.push(this.make ? this.make(tk, k) : tk);
    }
    this.ready = true;
    return this;
  }
  forEach(cb) { for (let i = 0; i < this.length; i++) cb(this[i], this.first + i, this); }
  some(cb) { for (let i = 0; i < this.length; i++) if (cb(this[i], this.first + i, this)) return true; return false; }
}

/* ---------- rytmy ---------- */
/** Rytm zatokowy: P przed każdym QRS. */
function sinusSignal({ bpm = 75, pr = 0.16, qrs = "narrow", pInv = false, st = 0, tAmp = 0.28, pOnT = false, qrsOpt = {}, start = 0.12, endless = false }) {
  const rr = 60 / bpm;
  const beats = [];
  for (let tq = start + pr; tq < 30; tq += rr) beats.push(tq);
  const live = endless ? new MotionBeats(start + pr, rr) : null;
  const fn = (t) => {
    let v = 0;
    for (const tq of (live ? live.atTime(t) : beats)) {
      const tp = tq - pr;
      v += pWave(t - tp, { inv: pInv, amp: pOnT ? 0.16 : 0.18 });
      if (qrs === "narrow") v += narrowQRS(t - tq, qrsOpt);
      else v += wideQRS(t - tq, qrsOpt);
      const qEnd = tq + (qrs === "narrow" ? 0.075 : 0.15);
      if (st && t >= qEnd && t < qEnd + 0.1) v += st;
      v += tWave(t - (qEnd + 0.06), { amp: tAmp });
    }
    return v;
  };
  return { fn, beats, rr, pr };
}

function flutterWave(t, period = 0.2) {
  // zęby piły: powolne opadanie i strome narastanie, bez linii izoelektrycznej
  const ph = ((t % period) + period) % period / period;
  return ph < 0.75 ? 0.12 - 0.3 * (ph / 0.75) : -0.18 + 0.3 * ((ph - 0.75) / 0.25);
}

function afBaseline(t) {
  return 0.035 * Math.sin(2 * Math.PI * 7.3 * t) + 0.025 * Math.sin(2 * Math.PI * 11.1 * t + 1.3) + 0.02 * Math.sin(2 * Math.PI * 5.2 * t + 0.4);
}

function vfSignal(t, fine = false) {
  const a = fine ? 0.12 : 0.75;
  const env = fine ? 1 : 0.65 + 0.35 * Math.sin(2 * Math.PI * 0.45 * t + 0.8);
  return a * env * (Math.sin(2 * Math.PI * 5.3 * t + 0.6 * Math.sin(2 * Math.PI * 0.9 * t)) + 0.55 * Math.sin(2 * Math.PI * 8.1 * t + 1.7) + 0.3 * Math.sin(2 * Math.PI * 12.7 * t + 0.2));
}

/* ---------- kontener SVG ---------- */
function newSvg(card, hgt, title) {
  const id = "ekgs-" + card.id.replace(/[^\w-]/g, "") + "-" + (++uid);
  const svg = s("svg", { viewBox: "0 0 " + W + " " + r1(hgt), class: "ekg-svg", role: "img", focusable: "false", preserveAspectRatio: "xMidYMid meet", "data-card": card.id });
  const ti = s("title", {}, svg);
  ti.textContent = title;
  const grid = gridDefs(svg, id);
  return { svg, grid, id };
}

function leadLabel(svg, str, x = 8, y = 18) {
  text(svg, x, y, str, "ekg-lead", "start");
}
function calibNote(svg, x, y) {
  text(svg, x, y, "25 mm/s · 10 mm/mV", "ekg-calib-note", "end");
}

/* ---------- pasek rytmu: wspólny szkielet ---------- */
function rhythmFrame(card, hgt, lead = "EKG · odprowadzenie II") {
  const f = newSvg(card, hgt, card.name + " — " + lead + ", przesuw 25 mm/s, cecha 10 mm/mV");
  paper(f.svg, 0, 0, W, hgt, f.grid);
  leadLabel(f.svg, lead);
  calibNote(f.svg, W - 8, 18);
  return f;
}

const X0 = mm(9); // początek zapisu za znacznikiem cechy
const T_END = (W - mm(2) - X0) / (25 * U); // czas końca zapisu

function buildRhythm(card, hgt, draw, lead) {
  const f = rhythmFrame(card, hgt, lead);
  draw(f);
  return f.svg;
}

/* ---------- krzywe głównego paska jako funkcje czasu ----------
 * EKG statyczne i ruchome: każda funkcja poniżej jest przeniesiona 1:1 z buildera paska statycznego
 * (te same wzory, parametry i kolejność dodawania). Builder statyczny i widok ruchomy korzystają z tej samej funkcji,
 * więc kształt krzywej jest identyczny. Czas t w sekundach od początku zapisu, wynik w mV. */

/** AF: lista pobudzeń z stripAF. Odstępy są skończone (pasek statyczny ~3,6 s); widok ruchomy przedłuża je cyklicznie (afSignalLoop). */
const AF_GAPS = [0.46, 0.62, 0.38, 0.55, 0.42, 0.68, 0.5, 0.36, 0.6];
function afBeats(until = 0) {
  const beats = [0.25];
  for (let i = 0; i < AF_GAPS.length || beats[beats.length - 1] < until; i++) beats.push(beats[beats.length - 1] + AF_GAPS[i % AF_GAPS.length]);
  return beats;
}
function afFromBeats(beats) {
  return (t) => {
    let v = afBaseline(t);
    for (const tq of beats) { v += narrowQRS(t - tq, { r: 1.05 }); v += tWave(t - (tq + 0.14), { amp: 0.18 }); }
    return v;
  };
}
function afSignal() {
  const beats = [0.25];
  for (const gp of AF_GAPS) beats.push(beats[beats.length - 1] + gp);
  return { fn: afFromBeats(beats), beats };
}
/** AF dla animacji: te same odstępy, powtarzane cyklicznie poza zakresem listy statycznej (jak w prototypie v1.1). */
function afSignalLoop() {
  return afFromBeats(afBeats(3600));
}

function svtSignal(endless = false) {
  const rr = 60 / 180;
  const beats = [];
  for (let tq = 0.2; tq < 10; tq += rr) beats.push(tq);
  const live = endless ? { q: new MotionBeats(0.2, rr) } : null;
  const fn = (t) => {
    let v = 0;
    for (const tq of (live ? live.q.atTime(t) : beats)) {
      v += narrowQRS(t - tq, { r: 1.05 });
      v -= g(t, tq + 0.1, 0.014, 0.09); // wsteczne P tuż za QRS (ujemne w II)
      v += tWave(t - (tq + 0.15), { amp: 0.12 });
    }
    return v;
  };
  return { fn, beats };
}

function vtSignal({ pvt = false, endless = false } = {}) {
  const rr = 60 / (pvt ? 180 : 170);
  const beats = [];
  for (let tq = 0.15; tq < 10; tq += rr) beats.push(tq);
  const captureIdx = pvt ? -1 : 4;
  const pPeriod = 60 / 80;
  const pTimes = [];
  for (let tp = 0.05; tp < 10; tp += pPeriod) pTimes.push(tp);
  const live = endless ? { q: new MotionBeats(0.15, rr), p: new MotionBeats(0.05, pPeriod) } : null;
  const fn = (t) => {
    let v = 0;
    (live ? live.q.atTime(t) : beats).forEach((tq, i) => {
      if (i === captureIdx) {
        v += narrowQRS(t - tq, { r: 0.9 });
        v += tWave(t - (tq + 0.15), { amp: 0.2 });
      } else {
        v += wideQRS(t - tq, { dur: 0.16, amp: 1.15, dir: 1 });
        v += tWave(t - (tq + 0.17), { amp: -0.3, inv: false });
      }
    });
    if (!pvt) for (const tp of (live ? live.p.atTime(t) : pTimes)) {
      // niezależne P — pomijamy te ukryte w QRS
      const hidden = (live ? live.q.atTime(t) : beats).some((tq, i) => tq - 0.03 < tp + 0.05 && tp < tq + (i === captureIdx ? 0.09 : 0.17));
      if (!hidden) v += pWave(t - tp, { amp: 0.14 });
    }
    return v;
  };
  return { fn, beats, captureIdx, pTimes };
}

/** TdP: fragment „przed napadem” (ramka porównawcza nad paskiem napadu). */
function tdpPreSignal() {
  const S = sinusSignal({ bpm: 60, pr: 0.16, start: 0.1 });
  const pre = (t) => {
    let v = 0;
    for (const tq of S.beats) {
      v += pWave(t - (tq - S.pr));
      v += narrowQRS(t - tq);
      v += tWave(t - (tq + 0.36), { amp: 0.26, w: 1.5 });
    }
    return v;
  };
  return { S, pre };
}

/** TdP: napad. */
function tdpSignal(endless = false) {
  const rr = 0.27;
  const beats = [];
  for (let tq = 0.08; tq < 10; tq += rr) beats.push(tq);
  const envPeriod = 2.4;
  const live = endless ? { q: new MotionBeats(0.08, rr) } : null;
  const fn = (t) => {
    let v = 0;
    for (const tq of (live ? live.q.atTime(t) : beats)) {
      const e = Math.sin((2 * Math.PI * (tq + 0.07)) / envPeriod);
      const a = 1.25 * e;
      if (t >= tq && t <= tq + 0.19) {
        const x = (t - tq) / 0.19;
        // Błąd zaokrąglenia na końcu zespołu może dać sin < 0; w ruchu zwracamy wtedy 0 zamiast NaN.
        const sn = Math.sin(Math.PI * x);
        v += a * (live ? Math.max(0, sn) : sn) ** 1.1;
      }
    }
    return v;
  };
  return { fn, beats, envPeriod };
}

function aflSignal(endless = false) {
  const rr = 0.4;
  const beats = [];
  for (let tq = 0.3; tq < 10; tq += rr) beats.push(tq);
  const live = endless ? { q: new MotionBeats(0.3, rr) } : null;
  const fn = (t) => {
    let v = flutterWave(t);
    for (const tq of (live ? live.q.atTime(t) : beats)) v += narrowQRS(t - tq, { r: 1.0 });
    return v;
  };
  return fn;
}

function mobitz1Signal(endless = false) {
  const pp = 0.8;
  const pTimes = [];
  for (let tp = 0.1; tp < 10; tp += pp) pTimes.push(tp);
  const prs = [0.16, 0.26, 0.34, null];
  const cond = pTimes.map((tp, i) => ({ tp, pr: prs[i % 4] }));
  const live = endless ? { p: new MotionBeats(0.1, pp, (tp, i) => ({ tp, pr: prs[i % 4] })) } : null;
  const fn = (t) => {
    let v = 0;
    for (const { tp, pr } of (live ? live.p.atTime(t) : cond)) {
      v += pWave(t - tp);
      if (pr != null) { v += narrowQRS(t - (tp + pr)); v += tWave(t - (tp + pr + 0.14), { amp: 0.25 }); }
    }
    return v;
  };
  return { fn, cond, pp };
}

function mobitz2Signal(endless = false) {
  const pp = 0.75;
  const pTimes = [];
  for (let tp = 0.1; tp < 10; tp += pp) pTimes.push(tp);
  const pr = 0.18;
  const droppedIdx = new Set([2, 5]);
  // Pasek statyczny 10 s i tryb ruchomy powtarzają wzorzec z dotychczasowego paska statycznego:
  // dwa przewodzone P, potem wypadnięcie. Odstęp między pierwszymi wypadnięciami wyznacza długość cyklu.
  const dropCycle = [...droppedIdx][1] - [...droppedIdx][0];
  const dropPhase = new Set([...droppedIdx].map((i) => i % dropCycle));
  const isDropped = (i) => dropPhase.has(i % dropCycle);
  const live = endless ? { p: new MotionBeats(0.1, pp) } : null;
  const fn = (t) => {
    let v = 0;
    (live ? live.p.atTime(t) : pTimes).forEach((tp, i) => {
      v += pWave(t - tp);
      if (!isDropped(i)) { v += wideQRS(t - (tp + pr), { dur: 0.14, amp: 1.0, notch: true }); v += tWave(t - (tp + pr + 0.16), { amp: -0.22 }); }
    });
    return v;
  };
  return { fn, pTimes, pr, droppedIdx };
}

function av3Signal(endless = false) {
  const pp = 60 / 90, rr = 60 / 35;
  const pTimes = [], qTimes = [];
  for (let tp = 0.08; tp < 10; tp += pp) pTimes.push(tp);
  for (let tq = 0.45; tq < 10; tq += rr) qTimes.push(tq);
  const live = endless ? { p: new MotionBeats(0.08, pp), q: new MotionBeats(0.45, rr) } : null;
  const fn = (t) => {
    let v = 0;
    for (const tp of (live ? live.p.atTime(t) : pTimes)) {
      const hidden = (live ? live.q.atTime(t) : qTimes).some((tq) => tq - 0.02 < tp + 0.05 && tp < tq + 0.16);
      if (!hidden) v += pWave(t - tp, { amp: 0.17 });
    }
    for (const tq of (live ? live.q.atTime(t) : qTimes)) { v += wideQRS(t - tq, { dur: 0.16, amp: 1.0, dir: 1 }); v += tWave(t - (tq + 0.18), { amp: -0.25 }); }
    return v;
  };
  return { fn, pTimes, qTimes };
}

const vfMainSignal = (t) => vfSignal(t);

function pvtSignal(endless = false) {
  const rr = 60 / 180;
  const beats = [];
  for (let tq = 0.15; tq < 10; tq += rr) beats.push(tq);
  const live = endless ? { q: new MotionBeats(0.15, rr) } : null;
  const fn = (t) => { let v = 0; for (const tq of (live ? live.q.atTime(t) : beats)) { v += wideQRS(t - tq, { dur: 0.16, amp: 1.15 }); v += tWave(t - (tq + 0.17), { amp: -0.3 }); } return v; };
  return fn;
}

function asystoleSignal() {
  const pTimes = [1.3, 3.1];
  const fn = (t) => { let v = 0.01 * Math.sin(2 * Math.PI * 2.2 * t); for (const tp of pTimes) v += pWave(t - tp, { amp: 0.12 }); return v; };
  return { fn, pTimes };
}

/**
 * Opis krzywej głównego paska dla widoku ruchomego (sweep). Wymiary w mm papieru, jak w builderze statycznym:
 * mainH — wysokość górnej części zapisu statycznego (bez ramek porównawczych), baseY — izolinia od góry tej części.
 * inset — ramki porównawcze: "below" (pod paskiem) albo "above" (TdP: fragment „przed napadem” nad paskiem napadu).
 * Zapisy 12-odprowadzeniowe (STEMI) nie mają wpisu — pozostają wyłącznie statyczne.
 */
export const EKG_MOTION = {
  "ekg-rytm-zatokowy": { fn: () => sinusSignal({ bpm: 75, pr: 0.16, endless: true }).fn, period: 60 / 75, mainH: 52, baseY: 30 },
  "ekg-bradykardia-zatokowa": { fn: () => sinusSignal({ bpm: 45, pr: 0.16, start: 0.2, endless: true }).fn, period: 60 / 45, mainH: 44, baseY: 27, inset: "below" },
  "ekg-tachykardia-zatokowa": { fn: () => sinusSignal({ bpm: 125, pr: 0.14, start: 0.1, endless: true }).fn, period: 60 / 125, mainH: 40, baseY: 27, inset: "below" },
  "ekg-svt": { fn: () => svtSignal(true).fn, period: 60 / 180, mainH: 44, baseY: 29 },
  "ekg-vt": { fn: () => vtSignal({ endless: true }).fn, period: 6, mainH: 50, baseY: 30 },
  "ekg-tdp": { fn: () => tdpSignal(true).fn, period: 21.6, mainH: 46, baseY: 24, inset: "above", mainTop: 46 },
  "ekg-af": { fn: () => afSignalLoop(), mainH: 46, baseY: 28, inset: "below" },
  "ekg-afl": { fn: () => aflSignal(true), period: 0.4, mainH: 46, baseY: 29 },
  "ekg-blok-av-1": { fn: () => sinusSignal({ bpm: 70, pr: 0.3, start: 0.1, endless: true }).fn, period: 60 / 70, mainH: 44, baseY: 29 },
  "ekg-blok-av-2-mobitz1": { fn: () => mobitz1Signal(true).fn, period: 3.2, mainH: 48, baseY: 30 },
  "ekg-blok-av-2-mobitz2": { fn: () => mobitz2Signal(true).fn, period: 2.25, mainH: 48, baseY: 30 },
  "ekg-blok-av-3": { fn: () => av3Signal(true).fn, period: 12, mainH: 48, baseY: 30 },
  "ekg-vf": { fn: () => vfMainSignal, mainH: 38, baseY: 27, inset: "below" },
  "ekg-pvt": { fn: () => pvtSignal(true), period: 60 / 180, mainH: 40, baseY: 26, inset: "below" },
  "ekg-pea": { fn: () => sinusSignal({ bpm: 48, pr: 0.16, start: 0.2, qrsOpt: { r: 1.0 }, endless: true }).fn, period: 60 / 48, mainH: 46, baseY: 28 },
  "ekg-asystolia": { fn: () => asystoleSignal().fn, mainH: 40, baseY: 26, inset: "below" },
};

/** true, gdy karta ma pasek rytmu, który można pokazać w ruchu. */
export function ekgCanMove(id) {
  return Object.prototype.hasOwnProperty.call(EKG_MOTION, id);
}

/* ==================== 20 pasków ==================== */

function stripSinus(card) {
  const baseY = mm(30);
  return buildRhythm(card, mm(52), ({ svg, grid }) => {
    calibration(svg, mm(1.5), baseY);
    const S = sinusSignal({ bpm: 75, pr: 0.16 });
    tracePath(svg, S.fn, { t1: T_END, x0: X0, baseY });
    const [q1, q2] = S.beats;
    const pOn = q1 - S.pr;
    // P
    label(svg, tx(X0, pOn + 0.05), baseY - mm(5.5), "P");
    // PR klamra nad zapisem
    const yPR = mm(15.5);
    bracket(svg, tx(X0, pOn), tx(X0, q1), yPR, { up: true });
    label(svg, (tx(X0, pOn) + tx(X0, q1)) / 2 + mm(6), yPR - 9, "PR 0,12–0,20 s");
    // QRS klamra pod zapisem
    const yQ = baseY + mm(6);
    bracket(svg, tx(X0, q2) - mm(0.4), tx(X0, q2 + 0.08) + mm(0.4), yQ);
    label(svg, tx(X0, q2) + mm(1), yQ + 20, "QRS < 0,12 s");
    // R-R
    const yRR = baseY + mm(12.5);
    bracket(svg, tx(X0, q1 + 0.035), tx(X0, q2 + 0.035), yRR);
    label(svg, (tx(X0, q1) + tx(X0, q2)) / 2, yRR + 20, "R–R");
  });
}

function insetBox(svg, grid, x, y, w, h, title) {
  s("rect", { x, y, width: w, height: h, class: "ekg-inset", rx: 4 }, svg);
  s("rect", { x: x + 1, y: y + 1, width: w - 2, height: h - 2, fill: grid.fill, opacity: 0.8 }, svg);
  if (title) text(svg, x + 6, y + 15, title, "ekg-inset-title", "start");
}

function stripBrady(card) {
  const baseY = mm(27);
  const insetTop = mm(44);
  return buildRhythm(card, insetTop + mm(30), ({ svg, grid }) => {
    calibration(svg, mm(1.5), baseY);
    const S = sinusSignal({ bpm: 45, pr: 0.16, start: 0.2 });
    tracePath(svg, S.fn, { t1: T_END, x0: X0, baseY });
    const [q1, q2] = S.beats;
    for (const q of S.beats) if (q - S.pr + 0.05 < T_END - 0.05) label(svg, tx(X0, q - S.pr + 0.05), baseY - mm(5), "P");
    const yRR = baseY + mm(7);
    bracket(svg, tx(X0, q1 + 0.035), tx(X0, q2 + 0.035), yRR);
    label(svg, (tx(X0, q1) + tx(X0, q2)) / 2, yRR + 20, "ok. 45/min");
    // ramka porównawcza: blok AV — załamki P bez QRS
    const iy = insetTop;
    insetBox(svg, grid, mm(2), iy, W - mm(4), mm(28), "dla porównania: blok AV");
    const ib = iy + mm(19);
    const pp = 60 / 80;
    const fn = (t) => {
      let v = 0;
      for (let tp = 0.1; tp < 10; tp += pp) {
        v += pWave(t - tp);
        const idx = Math.round((tp - 0.1) / pp);
        if (idx % 2 === 0) v += narrowQRS(t - (tp + 0.18));
      }
      return v;
    };
    const ix0 = mm(4);
    const iEnd = (W - mm(5) - ix0) / (25 * U);
    tracePath(svg, fn, { t1: iEnd, x0: ix0, baseY: ib, cls: "ekg-trace ekg-trace-inset" });
    // oznacz P bez QRS
    for (let tp = 0.1, idx = 0; tp < iEnd; tp += pp, idx++) if (idx % 2 === 1) label(svg, tx(ix0, tp + 0.05), ib - mm(4), "P", { cls: "ekg-lbl ekg-lbl-sm" });
  });
}

function stripSinusTachy(card) {
  const baseY = mm(27);
  const insetTop = mm(40);
  return buildRhythm(card, insetTop + mm(30), ({ svg, grid }) => {
    calibration(svg, mm(1.5), baseY);
    const S = sinusSignal({ bpm: 125, pr: 0.14, start: 0.1 });
    tracePath(svg, S.fn, { t1: T_END, x0: X0, baseY });
    S.beats.forEach((q, i) => { if (i < 4) label(svg, tx(X0, q - S.pr + 0.05), baseY - mm(5.5), "P"); });
    label(svg, W - mm(4), baseY + mm(10), "ok. 125/min", { anchor: "end" });
    const iy = insetTop;
    insetBox(svg, grid, mm(2), iy, W - mm(4), mm(28), "dla porównania: trzepotanie 2:1");
    const ib = iy + mm(19);
    const ix0 = mm(4);
    const iEnd = (W - mm(5) - ix0) / (25 * U);
    const rr = 0.4; // 150/min, 2 fale F na QRS
    const qrs = [];
    for (let tq = 0.3; tq < 10; tq += rr) qrs.push(tq);
    const fn = (t) => {
      let v = flutterWave(t);
      for (const tq of qrs) { v += narrowQRS(t - tq, { r: 1.0 }); v += tWave(t - (tq + 0.14), { amp: 0.0 }); }
      return v;
    };
    tracePath(svg, fn, { t1: iEnd, x0: ix0, baseY: ib, cls: "ekg-trace ekg-trace-inset" });
    for (let tf = 0.1; tf < 0.5; tf += 0.2) arrow(svg, tx(ix0, tf), ib + mm(6), tx(ix0, tf), ib + mm(2.6), grid.marker);
    label(svg, tx(ix0, 0.3), ib + mm(8.6), "F", { cls: "ekg-lbl ekg-lbl-sm" });
  });
}

function stripSVT(card) {
  const baseY = mm(29);
  return buildRhythm(card, mm(44), ({ svg, grid }) => {
    calibration(svg, mm(1.5), baseY);
    const { fn, beats } = svtSignal();
    tracePath(svg, fn, { t1: T_END, x0: X0, baseY });
    const q = beats[3];
    // wsteczne P — strzałka z dołu
    arrow(svg, tx(X0, q + 0.1) + mm(3), baseY + mm(8.5), tx(X0, q + 0.1) + mm(0.6), baseY + mm(2.2), grid.marker);
    label(svg, tx(X0, q + 0.1) + mm(4), baseY + mm(11.5), "wsteczne P", { anchor: "start" });
    // szerokość QRS
    const q2 = beats[1];
    bracket(svg, tx(X0, q2) - mm(0.3), tx(X0, q2 + 0.08) + mm(0.3), mm(17), { up: true });
    label(svg, tx(X0, q2) + mm(1), mm(14.5), "QRS");
    label(svg, W - mm(4), mm(14.5), "ok. 180/min", { anchor: "end" });
  });
}

function stripVT(card, { pvt = false } = {}) {
  const baseY = mm(30);
  const hgt = pvt ? mm(40) : mm(50);
  return buildRhythm(card, hgt, ({ svg, grid }) => {
    calibration(svg, mm(1.5), baseY);
    const { fn, beats, captureIdx, pTimes } = vtSignal({ pvt });
    tracePath(svg, fn, { t1: T_END, x0: X0, baseY });
    if (pvt) return;
    // szerokość QRS
    const q1 = beats[1];
    bracket(svg, tx(X0, q1), tx(X0, q1 + 0.16), mm(16.5), { up: true });
    label(svg, tx(X0, q1 + 0.08), mm(14), "QRS ≥ 0,12 s");
    // niezależne P — strzałki z góry
    const visP = pTimes.filter((tp) => !beats.some((tq, i) => tq - 0.03 < tp + 0.05 && tp < tq + (i === captureIdx ? 0.09 : 0.17)));
    for (const tp of visP.filter((x) => x + 0.05 < T_END - 0.05).slice(0, 3)) {
      arrow(svg, tx(X0, tp + 0.05), mm(21), tx(X0, tp + 0.05), baseY - mm(2.6), grid.marker);
      label(svg, tx(X0, tp + 0.05), mm(20), "P", { cls: "ekg-lbl ekg-lbl-sm" });
    }
    // pobudzenie przechwycone
    const qc = beats[captureIdx];
    arrow(svg, tx(X0, qc + 0.03), baseY + mm(12.5), tx(X0, qc + 0.03), baseY + mm(1), grid.marker);
    label(svg, tx(X0, qc + 0.03), baseY + mm(17.5), "pobudzenie przechwycone");
    label(svg, W - mm(3), mm(15), "zawsze sprawdź tętno", { anchor: "end" });
  });
}

function stripTdP(card) {
  const top1 = mm(8);
  const preBase = mm(27);
  const mainTop = mm(46);
  const baseY = mm(70);
  const hgt = mm(92);
  const f = newSvg(card, hgt, card.name + " — EKG · odprowadzenie II, przesuw 25 mm/s, cecha 10 mm/mV");
  const { svg, grid } = f;
  paper(svg, 0, 0, W, hgt, grid);
  // fragment przed napadem: rytm zatokowy z wydłużonym QT
  s("rect", { x: mm(2), y: top1, width: W - mm(4), height: mm(36), class: "ekg-inset", rx: 4 }, svg);
  leadLabel(svg, "EKG · odprowadzenie II — przed napadem", mm(4), top1 + 15);
  const { S, pre } = tdpPreSignal();
  const px0 = mm(4);
  tracePath(svg, pre, { t1: (W - mm(5) - px0) / (25 * U), x0: px0, baseY: preBase, cls: "ekg-trace ekg-trace-inset" });
  const q = S.beats[1];
  const qtEnd = q + 0.36 + 0.17 * 1.5;
  bracket(svg, tx(px0, q), tx(px0, qtEnd), preBase + mm(7.5));
  s("line", { x1: r1(tx(px0, q)), y1: r1(preBase + mm(3)), x2: r1(tx(px0, q)), y2: r1(preBase + mm(7.5)), class: "ekg-ann" }, svg);
  s("line", { x1: r1(tx(px0, qtEnd)), y1: r1(preBase + mm(3)), x2: r1(tx(px0, qtEnd)), y2: r1(preBase + mm(7.5)), class: "ekg-ann" }, svg);
  label(svg, (tx(px0, q) + tx(px0, qtEnd)) / 2, preBase + mm(7.5) + 19, "wydłużony QT");

  // napad
  paper(svg, 0, mainTop, W, hgt - mainTop, grid);
  leadLabel(svg, "EKG · odprowadzenie II — napad", 8, mainTop + 18);
  calibNote(svg, W - 8, mainTop + 18);
  calibration(svg, mm(1.5), baseY);
  const { fn, beats, envPeriod } = tdpSignal();
  // linia izoelektryczna
  s("line", { x1: X0, y1: baseY, x2: W - mm(2), y2: baseY, class: "ekg-iso" }, svg);
  tracePath(svg, fn, { t1: T_END, x0: X0, baseY });
  // strzałka pokazująca zmianę kierunku: od dodatniego szczytu do ujemnego
  const vis = beats.filter((tq) => tq + 0.2 < T_END);
  const env = (tq) => Math.sin((2 * Math.PI * (tq + 0.07)) / envPeriod);
  const pos = vis.reduce((m, tq) => (env(tq) > env(m) ? tq : m), vis[0]);
  const after = vis.filter((tq) => tq > pos);
  const neg = after.reduce((m, tq) => (env(tq) < env(m) ? tq : m), after[0]);
  // łuk od szczytu dodatniego zespołu do szczytu ujemnego zespołu (zmiana kierunku)
  const xa = tx(X0, pos + 0.095), xb = tx(X0, neg + 0.095);
  const ya = baseY - 1.25 * env(pos) * 10 * U - mm(2);
  const yb = baseY - 1.25 * env(neg) * 10 * U + mm(2);
  const yTopA = mainTop + mm(6.5);
  s("path", { d: "M" + r1(xa) + " " + r1(ya) + " C " + r1(xa + mm(3)) + " " + r1(yTopA) + " " + r1(xb - mm(3)) + " " + r1(yTopA) + " " + r1(xb) + " " + r1(yb), class: "ekg-ann", fill: "none", "marker-end": grid.marker }, svg);
  return svg;
}

function stripAF(card) {
  const baseY = mm(28);
  const insetTop = mm(46);
  return buildRhythm(card, insetTop + mm(30), ({ svg, grid }) => {
    calibration(svg, mm(1.5), baseY);
    const { fn, beats } = afSignal();
    tracePath(svg, fn, { t1: T_END, x0: X0, baseY });
    label(svg, W / 2 + mm(4), mm(15), "brak załamków P");
    const yB = baseY + mm(7);
    for (let i = 1; i <= 3; i++) bracket(svg, tx(X0, beats[i] + 0.035), tx(X0, beats[i + 1] + 0.035), yB + (i === 2 ? mm(0) : 0));
    label(svg, (tx(X0, beats[1]) + tx(X0, beats[4])) / 2, yB + 20, "niemiarowość zupełna");
    // ramka: AF z preekscytacją
    const iy = insetTop;
    insetBox(svg, grid, mm(2), iy, W - mm(4), mm(28), "pułapka: AF z preekscytacją");
    const ib = iy + mm(19);
    const ix0 = mm(4);
    const bg = [0.24, 0.3, 0.22, 0.34, 0.26, 0.2, 0.32, 0.24, 0.28, 0.22, 0.3, 0.25, 0.21];
    const bb = [0.2];
    for (const gp of bg) bb.push(bb[bb.length - 1] + gp);
    const fn2 = (t) => {
      let v = afBaseline(t) * 0.6;
      for (const tq of bb) v += wideQRS(t - tq, { dur: 0.14, amp: 1.0, dir: Math.sin(tq * 9) > -0.3 ? 1 : -0.8 });
      return v;
    };
    tracePath(svg, fn2, { t1: (W - mm(5) - ix0) / (25 * U), x0: ix0, baseY: ib, cls: "ekg-trace ekg-trace-inset" });
  });
}

function stripAFl(card) {
  const baseY = mm(29);
  return buildRhythm(card, mm(46), ({ svg, grid }) => {
    calibration(svg, mm(1.5), baseY);
    const fn = aflSignal();
    tracePath(svg, fn, { t1: T_END, x0: X0, baseY });
    // fale F — strzałki z dołu do dna zębów piły
    const fTimes = [0.15, 0.35, 0.55].map((x) => x + 0.0);
    for (const tf of fTimes) arrow(svg, tx(X0, tf), baseY + mm(8), tx(X0, tf), baseY + mm(2.6), grid.marker);
    label(svg, tx(X0, 0.35), baseY + mm(8) + 18, "fale F");
    label(svg, tx(X0, 1.9), mm(15), "przewodzenie 2:1");
    label(svg, W - mm(3), baseY + mm(8) + 18, "ok. 150/min", { anchor: "end" });
  });
}

/* ---------- bloki AV: ciągły zapis 10 s w dwóch wierszach po 5 s (spec przewodzenia v1.1, sekcja 6) ----------
 * Jeden sygnał 0–10 s z tej samej funkcji co dotychczasowy pasek. Górny wiersz [0 s, 5 s), dolny [5 s, 10 s].
 * Dolny wiersz jest kontynuacją górnego: czas generatora nie jest zerowany, morfologia nie zaczyna się od nowa.
 * Szerokość sygnału w każdym wierszu: 5 s × 25 mm/s = 125 mm; kolumna cechy 8 mm po lewej. */
const AV_W = mm(135);
const AV_X0 = mm(8);
const AV_ROW_H = mm(40);
const AV_TOP = [mm(7), mm(53)];
const AV_CAPTION_H = mm(9);

function avX(t) { return AV_X0 + (t >= 5 ? t - 5 : t) * 25 * U; }
function avRow(t) { return t >= 5 ? 1 : 0; }

/** Rysuje jeden sygnał w dwóch wierszach. Próbka w 5 s jest wspólna dla końca górnego i początku dolnego wiersza. */
function avTraceRows(svg, fn, baseYs) {
  const dt = 0.002;
  for (const row of [0, 1]) {
    const t0 = row * 5, t1 = row * 5 + 5;
    let d = "", i = 0;
    for (let t = t0; t < t1 - 1e-9; t += dt, i++) {
      d += (i ? "L" : "M") + r1(AV_X0 + (t - t0) * 25 * U) + " " + r1(baseYs[row] - fn(t) * 10 * U);
    }
    d += "L" + r1(AV_X0 + 125 * U) + " " + r1(baseYs[row] - fn(t1) * 10 * U);
    s("path", { d, class: "ekg-trace", fill: "none", "data-row": String(row), "data-from": String(t0), "data-to": String(t1) }, svg);
  }
}

function avFrame(card) {
  const hgt = AV_TOP[1] + AV_ROW_H + AV_CAPTION_H;
  const id = "ekgs-" + card.id.replace(/[^\w-]/g, "") + "-" + (++uid);
  const svg = s("svg", {
    viewBox: "0 0 " + AV_W + " " + r1(hgt), class: "ekg-svg ekg-av10", role: "img", focusable: "false",
    preserveAspectRatio: "xMidYMid meet", "data-card": card.id, "data-seconds": "10",
    "aria-label": "Odprowadzenie II, ciągły zapis 10 sekund. Górny wiersz 0–5 sekund, dolny wiersz 5–10 sekund.",
  });
  const ti = s("title", {}, svg);
  ti.textContent = card.name + " — EKG · odprowadzenie II, ciągły zapis 10 s, przesuw 25 mm/s, cecha 10 mm/mV";
  const grid = gridDefs(svg, id);
  paper(svg, 0, 0, AV_W, hgt, grid);
  ["0–5 s", "5–10 s"].forEach((lab, row) => {
    text(svg, mm(1.5), AV_TOP[row] - mm(1.6), lab, "ekg-lead", "start").setAttribute("data-row-label", String(row));
    if (row === 0) calibNote(svg, AV_W - 8, AV_TOP[row] - mm(1.6));
  });
  text(svg, AV_W / 2, hgt - mm(2.6), "ciągły zapis 10 s", "ekg-lbl").setAttribute("data-testid", "ekg-av-podpis");
  return { svg, grid, hgt };
}

/** Klamra od ta do tb; jeśli przecina granicę 5 s, dzielona na dwie części w tym samym punkcie czasu. */
function avBracket(svg, ta, tb, baseYs, dy, opts = {}) {
  const parts = ta < 5 && tb > 5 ? [[ta, 5], [5, tb]] : [[ta, tb]];
  for (const [a, b] of parts) {
    const y = baseYs[avRow(a === 5 && b > 5 ? 5 : a)] + mm(dy);
    bracket(svg, avX(a), avX(b), y, opts);
  }
}
function avLabel(svg, t, baseYs, dy, str, o = {}) {
  return label(svg, avX(t), baseYs[avRow(t)] + mm(dy), str, o);
}
function avArrow(svg, grid, t, baseYs, fromDy, toDy) {
  const b = baseYs[avRow(t)];
  arrow(svg, avX(t), b + mm(fromDy), avX(t), b + mm(toDy), grid.marker);
}

function stripAV1(card) {
  const { svg } = avFrame(card);
  const baseYs = AV_TOP.map((top) => top + mm(24));
  baseYs.forEach((b) => calibration(svg, mm(1.5), b));
  const S = sinusSignal({ bpm: 70, pr: 0.3, start: 0.1 });
  avTraceRows(svg, S.fn, baseYs);
  S.beats.forEach((q) => { if (q < 9.9) avLabel(svg, q - S.pr + 0.05, baseYs, -5, "P", { cls: "ekg-lbl ekg-lbl-sm" }); });
  // klamra PR przy każdym pobudzeniu, podpis przy drugim w każdym wierszu
  const shown = { 0: 0, 1: 0 };
  S.beats.forEach((q) => {
    if (q > 9.95) return;
    avBracket(svg, q - S.pr, q, baseYs, 6.5);
    const row = avRow(q);
    shown[row]++;
    if (shown[row] === 2) avLabel(svg, q - S.pr / 2, baseYs, 6.5 + 5, "PR > 0,20 s");
  });
  return svg;
}

function stripMobitz1(card) {
  const { svg, grid } = avFrame(card);
  const baseYs = AV_TOP.map((top) => top + mm(25));
  baseYs.forEach((b) => calibration(svg, mm(1.5), b));
  const { fn, cond, pp } = mobitz1Signal();
  avTraceRows(svg, fn, baseYs);
  const prTxt = (pr) => "PR " + pr.toFixed(2).replace(".", ",") + " s";
  cond.forEach(({ tp, pr }) => {
    if (tp > 9.9) return;
    if (pr != null) {
      avBracket(svg, tp, tp + pr, baseYs, -13.5, { up: true });
      avLabel(svg, tp + pr / 2, baseYs, -16.5, prTxt(pr), { cls: "ekg-lbl ekg-lbl-sm" });
    } else {
      avArrow(svg, grid, tp + 0.05, baseYs, -9, -3);
      avLabel(svg, tp + 0.05, baseYs, -9.8, "P bez QRS", { cls: "ekg-lbl ekg-lbl-sm" });
    }
  });
  // klamra cyklu periodyki: od pierwszego P cyklu do P przed kolejnym cyklem (obejmuje wypadnięcie)
  for (let i = 0; i + 4 < cond.length + 1; i += 4) {
    const a = cond[i].tp;
    const b = cond[i + 4] ? cond[i + 4].tp : cond[i + 3].tp + pp;
    if (a > 9.9) break;
    avBracket(svg, a, Math.min(b, 10), baseYs, 8);
    const mid = (a + Math.min(b, 10)) / 2;
    if (!(a < 5 && b > 5)) avLabel(svg, mid, baseYs, 13, "cykl periodyki", { cls: "ekg-lbl ekg-lbl-sm" });
  }
  return svg;
}

function stripMobitz2(card) {
  const { svg, grid } = avFrame(card);
  const baseYs = AV_TOP.map((top) => top + mm(25));
  baseYs.forEach((b) => calibration(svg, mm(1.5), b));
  const { fn, pTimes, pr } = mobitz2Signal();
  avTraceRows(svg, fn, baseYs);
  const cycle = 3;
  const dropped = (i) => i % cycle === 2;
  let labelledPR = { 0: false, 1: false }, labelledDrop = { 0: false, 1: false }, labelledQ = false;
  pTimes.forEach((tp, i) => {
    if (tp > 9.9) return;
    if (!dropped(i)) {
      avBracket(svg, tp, tp + pr, baseYs, -13.5, { up: true });
      const row = avRow(tp + pr);
      if (!labelledPR[row] && !(tp < 5 && tp + pr >= 5)) {
        labelledPR[row] = true;
        avLabel(svg, tp + pr / 2, baseYs, -16.5, "PR stały", { cls: "ekg-lbl ekg-lbl-sm" });
      }
      if (!labelledQ && i === 3) {
        labelledQ = true;
        const tq = tp + pr;
        avBracket(svg, tq, tq + 0.14, baseYs, 7);
        avLabel(svg, tq + 0.07, baseYs, 12, "QRS ≥ 0,12 s", { cls: "ekg-lbl ekg-lbl-sm" });
      }
    } else {
      avArrow(svg, grid, tp + 0.05, baseYs, -9, -3);
      const row = avRow(tp);
      if (!labelledDrop[row]) {
        labelledDrop[row] = true;
        avLabel(svg, tp + 0.05, baseYs, -9.8, "wypadnięcie QRS", { cls: "ekg-lbl ekg-lbl-sm" });
      }
    }
  });
  return svg;
}

function stripAV3(card) {
  const { svg, grid } = avFrame(card);
  const baseYs = AV_TOP.map((top) => top + mm(24));
  baseYs.forEach((b) => calibration(svg, mm(1.5), b));
  const { fn, pTimes, qTimes } = av3Signal();
  avTraceRows(svg, fn, baseYs);
  for (const tp of pTimes) {
    const hidden = qTimes.some((tq) => tq - 0.02 < tp + 0.05 && tp < tq + 0.16);
    if (hidden || tp > 9.9) continue;
    avArrow(svg, grid, tp + 0.05, baseYs, -12, -3);
    avLabel(svg, tp + 0.05, baseYs, -13.5, "P", { cls: "ekg-lbl ekg-lbl-sm" });
  }
  qTimes.forEach((q, i) => { if (i % 2 === 0 && q < 9.8) avLabel(svg, q + 0.08, baseYs, 12, "rytm zastępczy", { cls: "ekg-lbl ekg-lbl-sm" }); });
  label(svg, AV_W - mm(3), AV_TOP[1] + AV_ROW_H - mm(2), "brak stałej relacji P–QRS", { anchor: "end" });
  return svg;
}

function stripVF(card) {
  const baseY = mm(27);
  const insetTop = mm(38);
  return buildRhythm(card, insetTop + mm(32), ({ svg, grid }) => {
    calibration(svg, mm(1.5), baseY);
    tracePath(svg, vfMainSignal, { t1: T_END, x0: X0, baseY });
    label(svg, W / 2, baseY + mm(9.5), "rytm do defibrylacji");
    const iy = insetTop;
    const half = (W - mm(6)) / 2;
    insetBox(svg, grid, mm(2), iy, half, mm(30), "drobne VF");
    insetBox(svg, grid, mm(4) + half, iy, half, mm(30), "asystolia");
    const ib = iy + mm(19);
    const a0 = mm(4), a1 = mm(2) + half - mm(2);
    tracePath(svg, (t) => vfSignal(t + 0.3, true), { t1: (a1 - a0) / (25 * U), x0: a0, baseY: ib, cls: "ekg-trace ekg-trace-inset" });
    const b0 = mm(6) + half, b1 = W - mm(4);
    tracePath(svg, (t) => 0.012 * Math.sin(2 * Math.PI * 3 * t), { t1: (b1 - b0) / (25 * U), x0: b0, baseY: ib, cls: "ekg-trace ekg-trace-inset" });
    label(svg, W / 2, iy + mm(30) - 5, "drobne VF czy asystolia?", { cls: "ekg-lbl ekg-lbl-sm" });
  });
}

function stripPVT(card) {
  const baseY = mm(26);
  const insetTop = mm(40);
  return buildRhythm(card, insetTop + mm(30), ({ svg, grid }) => {
    calibration(svg, mm(1.5), baseY);
    const fn = pvtSignal();
    tracePath(svg, fn, { t1: T_END, x0: X0, baseY });
    label(svg, mm(3), baseY + mm(10.5), "rytm do defibrylacji", { anchor: "start" });
    label(svg, W - mm(3), baseY + mm(10.5), "oceniaj pacjenta, nie sam monitor", { anchor: "end" });
    const iy = insetTop;
    const half = (W - mm(6)) / 2;
    insetBox(svg, grid, mm(2), iy, half, mm(28), "z tętnem: VT");
    insetBox(svg, grid, mm(4) + half, iy, half, mm(28), "bez tętna: pVT");
    const ib = iy + mm(19);
    const a0 = mm(4), a1 = mm(2) + half - mm(2);
    tracePath(svg, fn, { t1: (a1 - a0) / (25 * U), x0: a0, baseY: ib, cls: "ekg-trace ekg-trace-inset" });
    const b0 = mm(6) + half;
    tracePath(svg, fn, { t1: (a1 - a0) / (25 * U), x0: b0, baseY: ib, cls: "ekg-trace ekg-trace-inset" });
  });
}

function stripPEA(card) {
  const baseY = mm(28);
  return buildRhythm(card, mm(46), ({ svg }) => {
    calibration(svg, mm(1.5), baseY);
    const S = sinusSignal({ bpm: 48, pr: 0.16, start: 0.2, qrsOpt: { r: 1.0 } });
    tracePath(svg, S.fn, { t1: T_END, x0: X0, baseY });
    label(svg, mm(3), mm(15), "rytm nie do defibrylacji", { anchor: "start" });
    label(svg, W - mm(3), mm(15), "brak oznak życia i tętna", { anchor: "end" });
    label(svg, W / 2, baseY + mm(13), "szukaj przyczyn 4H i 4T");
  });
}

function stripAsystole(card) {
  const baseY = mm(26);
  const insetTop = mm(40);
  return buildRhythm(card, insetTop + mm(30), ({ svg, grid }) => {
    calibration(svg, mm(1.5), baseY);
    const { fn, pTimes } = asystoleSignal();
    tracePath(svg, fn, { t1: T_END, x0: X0, baseY });
    arrow(svg, tx(X0, pTimes[0] + 0.05), baseY - mm(9), tx(X0, pTimes[0] + 0.05), baseY - mm(2.4), grid.marker);
    label(svg, tx(X0, pTimes[0] + 0.05), baseY - mm(9.5), "P bez QRS");
    label(svg, mm(3), baseY + mm(9), "rytm nie do defibrylacji", { anchor: "start" });
    label(svg, W - mm(3), baseY + mm(9), "sprawdź elektrody i przewody", { anchor: "end" });
    const iy = insetTop;
    insetBox(svg, grid, mm(2), iy, W - mm(4), mm(28), "wyklucz drobne VF");
    const ib = iy + mm(19);
    const ix0 = mm(4);
    tracePath(svg, (t) => vfSignal(t + 0.2, true) * 1.6, { t1: (W - mm(5) - ix0) / (25 * U), x0: ix0, baseY: ib, cls: "ekg-trace ekg-trace-inset" });
  });
}

/* ==================== 12 odprowadzeń ==================== */
// Morfologia zespołu w danym odprowadzeniu: [r, s, q] w mV dla wąskiego QRS, kierunek T.
const LEAD_SHAPE = {
  I: { r: 0.8, s: 0.1, q: 0.05, t: 0.2 },
  II: { r: 1.2, s: 0.15, q: 0.08, t: 0.3 },
  III: { r: 0.7, s: 0.1, q: 0.05, t: 0.15 },
  aVR: { r: 0.1, s: 0.9, q: 0.0, t: -0.2, neg: true },
  aVL: { r: 0.5, s: 0.1, q: 0.04, t: 0.12 },
  aVF: { r: 0.9, s: 0.12, q: 0.06, t: 0.22 },
  V1: { r: 0.2, s: 1.0, q: 0, t: 0.1 },
  V2: { r: 0.45, s: 1.3, q: 0, t: 0.35 },
  V3: { r: 0.8, s: 0.8, q: 0, t: 0.4 },
  V4: { r: 1.4, s: 0.35, q: 0.02, t: 0.4 },
  V5: { r: 1.5, s: 0.15, q: 0.06, t: 0.35 },
  V6: { r: 1.2, s: 0.1, q: 0.07, t: 0.3 },
  V3R: { r: 0.15, s: 0.7, q: 0, t: 0.08 },
  V4R: { r: 0.15, s: 0.6, q: 0, t: 0.06 },
  V7: { r: 0.7, s: 0.08, q: 0.04, t: 0.18 },
  V8: { r: 0.6, s: 0.06, q: 0.04, t: 0.16 },
  V9: { r: 0.5, s: 0.05, q: 0.03, t: 0.14 },
};

function leadBeat(t, tq, lead, o = {}) {
  const sh = { ...LEAD_SHAPE[lead], ...(o.shape || {}) };
  const pr = o.pr ?? 0.16;
  let v = 0;
  const pInv = lead === "aVR";
  v += pWave(t - (tq - pr), { amp: pInv ? 0.1 : 0.14, inv: pInv });
  const x = t - tq;
  if (x >= 0 && x <= 0.09) {
    if (sh.neg) v += -g(x, 0.012, 0.006, 0.05) - g(x, 0.036, 0.011, sh.s) + g(x, 0.06, 0.008, sh.r);
    else v += -g(x, 0.012, 0.006, sh.q) + g(x, 0.034, 0.0095, sh.r) - g(x, 0.058, 0.008, sh.s);
  }
  const jT = tq + 0.075; // punkt J
  const st = o.st || 0; // mV: + uniesienie, − obniżenie
  const tStart = jT + 0.07;
  if (t >= jT && t < tStart + 0.02) {
    const k = Math.min(1, (t - jT) / 0.015);
    v += st * k;
  }
  const tAmp = (o.tAmp ?? sh.t) + (st > 0 ? st * 0.6 : 0);
  if (st < 0 && t >= tStart) v += 0; 
  v += tWave(t - tStart, { amp: o.tInv ? -Math.abs(tAmp) : tAmp, inv: false });
  if (st < 0 && t >= tStart && t < tStart + 0.17) v += st * 0.5 * Math.sin(Math.PI * (t - tStart) / 0.17);
  return v;
}

function leadSignal(lead, { bpm = 75, start = 0.1, ...o } = {}) {
  const rr = 60 / bpm;
  const beats = [];
  for (let tq = start + (o.pr ?? 0.16); tq < 20; tq += rr) beats.push(tq);
  return { beats, fn: (t) => beats.reduce((v, tq) => v + leadBeat(t, tq, lead, o), 0) };
}

/**
 * Panel 12 odprowadzeń. rows: tablica wierszy, każdy wiersz to lista odprowadzeń.
 * marks: { lead: { kind: "st"|"mirror"|"post", tag } }
 */
function twelveLead(card, { bpm, leads, extraRows = [], marks = {}, title, schematic = null, notes = [] }) {
  const cols = 2;
  const panelW = W / cols;
  const panelH = mm(27);
  const headH = mm(7);
  const rowsMain = [];
  for (let i = 0; i < leads.length; i += cols) rowsMain.push(leads.slice(i, i + cols));
  const rows = [...rowsMain, ...extraRows];
  const schemH = schematic ? mm(40) : 0;
  const notesH = notes.length ? notes.length * 18 + 8 : 0;
  const hgt = headH + rows.length * panelH + schemH + notesH + mm(2);
  const f = newSvg(card, hgt, title);
  const { svg, grid } = f;
  paper(svg, 0, 0, W, hgt, grid);
  leadLabel(svg, "EKG · 12 odprowadzeń", 8, 18);
  calibNote(svg, W - 8, 18);
  const info = {};
  rows.forEach((row, ri) => {
    row.forEach((lead, ci) => {
      const px = ci * panelW, py = headH + ri * panelH;
      const baseY = py + mm(17);
      const m = marks[lead];
      if (m) s("rect", { x: px + 2, y: py + 2, width: panelW - 4, height: panelH - 4, class: "ekg-frame ekg-frame-" + m.kind, rx: 3 }, svg);
      s("rect", { x: px, y: py, width: panelW, height: panelH, class: "ekg-panel-border", fill: "none" }, svg);
      if (ri === 0 && ci === 0) calibration(svg, px + mm(1), baseY);
      const x0 = px + mm(ri === 0 && ci === 0 ? 8 : 3);
      const t1 = (px + panelW - mm(2) - x0) / (25 * U);
      const o = (card._leadOpts && card._leadOpts[lead]) || {};
      const L = leadSignal(lead, { bpm, ...o });
      tracePath(svg, L.fn, { t1, x0, baseY });
      text(svg, px + mm(ri === 0 && ci === 0 ? 8 : 3), py + 15, lead, "ekg-lead-name", "start");
      if (m && m.tag) label(svg, px + panelW - 6, py + 15, m.tag, { anchor: "end", cls: "ekg-lbl ekg-lbl-sm ekg-tag-" + m.kind });
      info[lead] = { px, py, baseY, x0, beats: L.beats, t1 };
    });
  });
  return { svg, grid, info, rowsEnd: headH + rows.length * panelH, hgt, schemH };
}

const STD_ORDER = ["I", "aVR", "V1", "V4", "II", "aVL", "V2", "V5", "III", "aVF", "V3", "V6"];
// 2 kolumny na telefonie: kolumny standardowego układu łączymy w pary wierszy — kończynowe | przedsercowe
const ORDER_2COL = ["I", "V1", "II", "V2", "III", "V3", "aVR", "V4", "aVL", "V5", "aVF", "V6"];

function markJ(svg, grid, p, lead, stMM, opts = {}) {
  const tq = p.beats[0];
  const jT = tq + 0.075;
  const xj = tx(p.x0, jT);
  const yj = p.baseY - stMM * U * 0.1 * 10; // stMM w mm → mV = mm/10
  s("circle", { cx: r1(xj), cy: r1(p.baseY - stMM * U), r: 3.2, class: "ekg-jdot" }, svg);
  label(svg, xj + 4, p.baseY - stMM * U - mm(4.5), "punkt J", { anchor: "start", cls: "ekg-lbl ekg-lbl-sm" });
  // pomiar wysokości uniesienia od linii izoelektrycznej
  const xm = tx(p.x0, jT + 0.05);
  s("line", { x1: r1(tx(p.x0, tq - 0.14)), y1: r1(p.baseY), x2: r1(tx(p.x0, tq - 0.02)), y2: r1(p.baseY), class: "ekg-iso-strong" }, svg);
  s("line", { x1: r1(xm), y1: r1(p.baseY), x2: r1(xm), y2: r1(p.baseY - stMM * U), class: "ekg-measure" }, svg);
  label(svg, xm + 5, p.baseY + mm(5.5), String(stMM).replace(".", ",") + " mm", { anchor: "start", cls: "ekg-lbl ekg-lbl-sm" });
}

function stripStemiKryteria(card) {
  // Przykład dydaktyczny: uniesienie ST w II, III, aVF z obniżeniem lustrzanym w I i aVL.
  const ST = 0.3;
  card._leadOpts = {
    II: { st: ST }, III: { st: ST + 0.05 }, aVF: { st: ST },
    I: { st: -0.15 }, aVL: { st: -0.2 },
  };
  const marks = {
    II: { kind: "st", tag: "uniesienie ST" }, III: { kind: "st", tag: "uniesienie ST" }, aVF: { kind: "st", tag: "uniesienie ST" },
    I: { kind: "mirror", tag: "obniżenie lustrzane" }, aVL: { kind: "mirror", tag: "obniżenie lustrzane" },
  };
  const r = twelveLead(card, { bpm: 75, leads: ORDER_2COL, marks, title: card.name + " — zapis 12-odprowadzeniowy, 25 mm/s, 10 mm/mV" });
  markJ(r.svg, r.grid, r.info.III, "III", 3.5);
  return r.svg;
}

function stripStemiDolny(card) {
  const ST = 0.3;
  card._leadOpts = {
    II: { st: ST }, III: { st: ST + 0.05 }, aVF: { st: ST },
    I: { st: -0.15 }, aVL: { st: -0.2 },
    V4R: { st: 0.2 }, V3R: { st: 0.12 },
  };
  const marks = {
    II: { kind: "st", tag: "uniesienie ST" }, III: { kind: "st", tag: "uniesienie ST" }, aVF: { kind: "st", tag: "uniesienie ST" },
    I: { kind: "mirror", tag: "obniżenie lustrzane" }, aVL: { kind: "mirror", tag: "obniżenie lustrzane" },
    V4R: { kind: "rv", tag: "prawa komora" },
  };
  const r = twelveLead(card, { bpm: 55, leads: ORDER_2COL, extraRows: [["V3R", "V4R"]], marks, schematic: "v4r", title: card.name + " — zapis 12-odprowadzeniowy z V3R i V4R, 25 mm/s, 10 mm/mV" });
  drawChestSchematic(r.svg, r.rowsEnd, "v4r");
  return r.svg;
}

function stripStemiPrzedni(card) {
  // Postać przednio-przegrodowa: uniesienia ST w V1–V4, obniżenia lustrzane w odprowadzeniach dolnych.
  card._leadOpts = {
    V1: { st: 0.2 }, V2: { st: 0.35 }, V3: { st: 0.35 }, V4: { st: 0.25 },
    II: { st: -0.12 }, III: { st: -0.15 }, aVF: { st: -0.12 },
  };
  const marks = {
    V1: { kind: "st", tag: "uniesienie ST" }, V2: { kind: "st", tag: "uniesienie ST" }, V3: { kind: "st", tag: "uniesienie ST" }, V4: { kind: "st", tag: "uniesienie ST" },
    II: { kind: "mirror", tag: "obniżenie lustrzane" }, III: { kind: "mirror", tag: "obniżenie lustrzane" }, aVF: { kind: "mirror", tag: "obniżenie lustrzane" },
  };
  const r = twelveLead(card, { bpm: 100, leads: ORDER_2COL, marks, title: card.name + " — zapis 12-odprowadzeniowy, 25 mm/s, 10 mm/mV" });
  // podpis lokalizacji w nagłówku
  label(r.svg, W / 2, 18, "przednio-przegrodowy", { cls: "ekg-lbl ekg-lbl-sm" });
  return r.svg;
}

function stripStemiTylny(card) {
  card._leadOpts = {
    V1: { st: -0.2, tAmp: 0.35, shape: { r: 0.9, s: 0.25 } },
    V2: { st: -0.25, tAmp: 0.5, shape: { r: 1.2, s: 0.3 } },
    V3: { st: -0.2, tAmp: 0.45, shape: { r: 1.1, s: 0.4 } },
    V7: { st: 0.15 }, V8: { st: 0.18 }, V9: { st: 0.15 },
  };
  const marks = {
    V1: { kind: "post", tag: "obraz lustrzany" }, V2: { kind: "post", tag: "obraz lustrzany" }, V3: { kind: "post", tag: "obraz lustrzany" },
    V7: { kind: "st", tag: "uniesienie ST" }, V8: { kind: "st", tag: "uniesienie ST" }, V9: { kind: "st", tag: "uniesienie ST" },
  };
  const r = twelveLead(card, { bpm: 75, leads: ORDER_2COL, extraRows: [["V7", "V8"], ["V9"]], marks, schematic: "v7v9", title: card.name + " — zapis 12-odprowadzeniowy z V7–V9, 25 mm/s, 10 mm/mV" });
  const p = r.info.V1;
  const tq = p.beats[0];
  arrow(r.svg, tx(p.x0, tq + 0.034) + mm(4.5), p.baseY + mm(6.5), tx(p.x0, tq + 0.034) + mm(0.6), p.baseY - mm(7.5), r.grid.marker);
  label(r.svg, tx(p.x0, tq + 0.034) + mm(5), p.baseY + mm(8), "wysoki R", { anchor: "start", cls: "ekg-lbl ekg-lbl-sm" });
  drawChestSchematic(r.svg, r.rowsEnd, "v7v9");
  return r.svg;
}

/** Prosty schemat położenia elektrod: przód klatki (V4R po prawej stronie pacjenta) albo plecy (V7–V9). */
function drawChestSchematic(svg, top, kind) {
  const grp = s("g", { class: "ekg-schem" }, svg);
  const cx = mm(24), cy = top + mm(21);
  // obrys tułowia
  s("path", { d: "M" + (cx - mm(13)) + " " + (cy - mm(12)) + " Q " + cx + " " + (cy - mm(17)) + " " + (cx + mm(13)) + " " + (cy - mm(12)) + " L " + (cx + mm(12)) + " " + (cy + mm(14)) + " L " + (cx - mm(12)) + " " + (cy + mm(14)) + " Z", class: "ekg-schem-body" }, grp);
  s("line", { x1: cx, y1: cy - mm(14), x2: cx, y2: cy + mm(14), class: "ekg-schem-mid" }, grp);
  const dot = (x, y, lab, on, dy = -8) => {
    s("circle", { cx: x, cy: y, r: on ? 5 : 3.5, class: "ekg-schem-dot" + (on ? " on" : "") }, grp);
    text(grp, x, y + dy, lab, "ekg-schem-lbl", "middle");
  };
  if (kind === "v4r") {
    // widok od przodu: prawa strona pacjenta po lewej stronie rysunku
    text(grp, cx, top + mm(4), "klatka piersiowa od przodu", "ekg-inset-title", "middle");
    dot(cx - mm(8), cy + mm(3), "V4R", true, 17);
    dot(cx - mm(3.2), cy + mm(3.5), "V3R", false, -9);
    dot(cx + mm(3.2), cy + mm(3.5), "V3", false, 17);
    dot(cx + mm(8), cy + mm(3), "V4", false, 17);
    text(grp, cx - mm(8), cy - mm(8), "strona prawa", "ekg-schem-lbl", "middle");
    label(svg, mm(46), cy - mm(2), "V4R: prawa strona", { anchor: "start", cls: "ekg-lbl ekg-lbl-sm" });
    label(svg, mm(46), cy + mm(4), "klatki piersiowej", { anchor: "start", cls: "ekg-lbl ekg-lbl-sm" });
  } else {
    text(grp, cx, top + mm(4), "plecy", "ekg-inset-title", "middle");
    dot(cx + mm(4.5), cy + mm(2), "V7", true, 17);
    dot(cx + mm(8), cy + mm(2), "V8", true, -9);
    dot(cx + mm(11.2), cy + mm(2), "V9", true, 17);
    label(svg, mm(46), cy - mm(2), "V7–V9: plecy,", { anchor: "start", cls: "ekg-lbl ekg-lbl-sm" });
    label(svg, mm(46), cy + mm(4), "za linią pachową tylną", { anchor: "start", cls: "ekg-lbl ekg-lbl-sm" });
  }
}

const BUILDERS = {
  "ekg-rytm-zatokowy": stripSinus,
  "ekg-bradykardia-zatokowa": stripBrady,
  "ekg-tachykardia-zatokowa": stripSinusTachy,
  "ekg-svt": stripSVT,
  "ekg-vt": (c) => stripVT(c),
  "ekg-tdp": stripTdP,
  "ekg-stemi-kryteria": stripStemiKryteria,
  "ekg-stemi-dolny": stripStemiDolny,
  "ekg-stemi-przedni-boczny": stripStemiPrzedni,
  "ekg-stemi-tylny": stripStemiTylny,
  "ekg-af": stripAF,
  "ekg-afl": stripAFl,
  "ekg-blok-av-1": stripAV1,
  "ekg-blok-av-2-mobitz1": stripMobitz1,
  "ekg-blok-av-2-mobitz2": stripMobitz2,
  "ekg-blok-av-3": stripAV3,
  "ekg-vf": stripVF,
  "ekg-pvt": stripPVT,
  "ekg-pea": stripPEA,
  "ekg-asystolia": stripAsystole,
};

export const STRIP_IDS = Object.keys(BUILDERS);

/** Zwraca element <svg> paska dla karty albo null. */
export function ekgStrip(card) {
  const b = BUILDERS[card.id];
  if (!b) return null;
  const svg = b({ ...card });
  svg.setAttribute("data-strip", card.id);
  svg.setAttribute("width", "100%");
  return svg;
}
