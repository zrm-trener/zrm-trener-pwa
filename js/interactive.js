import { isLungAuscultation, heardFields } from "./osluchiwanie-4-pola.js";
import { DOSE_OPTIONS } from "./dose-options.js";
/**
 * Kroki interaktywne silnika ZRM Trener (od karty 09): assessment, auscultation,
 * oxygenTherapy, drugSelection, checklist, handover. Czyste funkcje: bez DOM, bez sieci, bez zegara.
 * Treści (oceny, parametry, opisy) zawsze z pliku scenariusza — tu jest tylko mechanika.
 * Schemat: ../scenarios/SCHEMA.md (sekcja 7).
 */

export const INTERACTIVE_TYPES = ["assessment", "auscultation", "oxygenTherapy", "drugSelection", "checklist", "handover"];
export const PLAYABLE_TYPES = ["decision", ...INTERACTIVE_TYPES];
export const isPlayable = (node) => Boolean(node) && PLAYABLE_TYPES.includes(node.type);
export const isInteractive = (node) => Boolean(node) && INTERACTIVE_TYPES.includes(node.type);

/** Drabina: domyślne przejścia, gdy węzeł/opcja nie podaje własnego stageDelta (karta 09: deteriorationLadder.transitions). */
export const DEFAULT_TRANSITIONS = { bladKrytyczny: -2, bladNiekrytyczny: -1, timeout: -1, bezczynnoscCoEverySec: -1 };
/** Karta 09, deterioration.note: „propozycja: 3 kolejne kroki zwłoki w jednym węźle = 1 etap w dół” (P09-21). */
export const DRIFT_TICKS_PER_STAGE = 3;

/** Normalizacja ocen z karty: „błąd krytyczny” / „krytyczny” / „błąd niekrytyczny” / „niekrytyczny” / „poprawna” / „bez oceny”. */
export function sev(s) {
  const t = String(s ?? "").toLowerCase();
  if (!t) return null;
  if (t.includes("bez oceny")) return "bez oceny";
  if (t.includes("niekrytyczn")) return "niekrytyczny";
  if (t.includes("krytyczn")) return "krytyczny";
  if (t.includes("poprawn")) return "poprawna";
  return null;
}
const RANK = { poprawna: 0, "bez oceny": -1, niekrytyczny: 1, krytyczny: 2 };
export const worse = (a, b) => ((RANK[b] ?? -1) > (RANK[a] ?? -1) ? b : a);

export function transitionsOf(scenario) {
  return { ...DEFAULT_TRANSITIONS, ...(scenario?.deteriorationLadder?.transitions || {}) };
}
export function deltaFor(severity, transitions) {
  if (severity === "krytyczny") return transitions.bladKrytyczny;
  if (severity === "niekrytyczny") return transitions.bladNiekrytyczny;
  return 0;
}

/** Następny węzeł zależny od wariantu przebiegu (nextByVariant w węźle albo w finish). */
export function nextOf(node, variant, timedOut = false) {
  if (timedOut) return node.timeoutNextByVariant?.[variant] ?? node.timeoutNext;
  // finish.nextByVariant (trasa przycisku "Zakończ") ma pierwszeństwo przed nextByVariant węzła: karta 10 v2.3, krok-2r ma
  // nextByVariant.A = krok-3, a finish.nextByVariant.A / finish.next / next = krok-2m (nowe kroki krok-2m, krok-2c). Dla zgodnych pól bez zmian.
  return node.finish?.nextByVariant?.[variant] ?? node.nextByVariant?.[variant] ?? node.finish?.next ?? node.confirm?.next ?? node.next;
}

/** Wszystkie krawędzie węzła (bez drabiny pogorszenia). */
export function edgesOf(node) {
  if (!node || node.type === "end") return [];
  const out = [];
  const add = (x) => { if (x) out.push(x); };
  (node.options || []).forEach((o) => add(o.next));
  add(node.next); add(node.finish?.next); add(node.confirm?.next); add(node.timeoutNext);
  for (const m of [node.nextByVariant, node.finish?.nextByVariant, node.timeoutNextByVariant]) Object.values(m || {}).forEach(add);
  return [...new Set(out)];
}

/** Węzły osiągalne ze startu zwykłymi krawędziami (bez drabiny). Węzły ALS (tylko przez drabinę) tu nie wchodzą. */
export function reachableFromStart(scenario) {
  const seen = new Set();
  const stack = [scenario.startNodeId];
  while (stack.length) {
    const id = stack.pop();
    if (seen.has(id) || !scenario.nodes[id]) continue;
    seen.add(id);
    edgesOf(scenario.nodes[id]).forEach((n) => stack.push(n));
  }
  return seen;
}

/** Najdłuższa liczba kroków do węzła końcowego, licząc węzeł `fromId` (graf acykliczny; pętle przerywane). */
export function longestPath(scenario, fromId, allowed = null, memo = new Map(), stack = new Set()) {
  const node = scenario.nodes[fromId];
  if (!isPlayable(node)) return 0;
  if (allowed && !allowed.has(fromId)) return 0;
  if (memo.has(fromId)) return memo.get(fromId);
  if (stack.has(fromId)) return 0;
  stack.add(fromId);
  let best = 0;
  for (const n of edgesOf(node)) best = Math.max(best, longestPath(scenario, n, allowed, memo, stack));
  stack.delete(fromId);
  memo.set(fromId, best + 1);
  return best + 1;
}

/** Scenariusz w formacie rozszerzonym (karta 09+): nowe typy kroków albo drabina pogorszenia. */
export function isExtended(scenario) {
  return Object.values(scenario?.nodes || {}).some((n) => isInteractive(n)) || Boolean(scenario?.deteriorationLadder);
}
/** Monitor z ukrytymi parametrami: scenariusz ma krok `assessment` → na starcie nic nie jest zmierzone. */
export function hasHiddenMonitor(scenario) {
  return Object.values(scenario?.nodes || {}).some((n) => n.type === "assessment");
}

/* ---------------- parametry ---------------- */
/** Schemat stanu pacjentki: parametry monitora (`paramSchema`) + wyniki oceny spoza monitora (`assessmentSchema`, np. AVPU). */
export const stateSchema = (sc) => [...(sc?.paramSchema || []), ...(sc?.assessmentSchema || []).map((a) => ({ ...a, assess: true }))];
/** `paramsAfter` danego obiektu dla wariantu: `paramsAfterByVariant[A|B]` → `paramsAfterVariantB` (tylko B) → `paramsAfter`. Działa dla opcji, pasm, ampułek, dawek, timeoutu i węzłów. */
export function afterFor(x, variant) {
  if (!x || typeof x !== "object") return null;
  const byV = x.paramsAfterByVariant?.[variant];
  if (byV) return byV;
  if (variant === "B" && x.paramsAfterVariantB) return x.paramsAfterVariantB;
  return x.paramsAfter || null;
}
export const hasVariantAfter = (x, variant) => Boolean(x?.paramsAfterByVariant?.[variant] || (variant === "B" && x?.paramsAfterVariantB));
const firstNum = (v) => { const m = String(v ?? "").replace(",", ".").match(/-?\d+(?:\.\d+)?/); return m ? Number(m[0]) : NaN; };
/** Liczba z wartości parametru: `favorable.component` / `parse` (ciśnienie: skurczowe = pierwsza liczba przed `/`). */
export function paramNum(field, value) {
  const fav = field?.favorable;
  const component = (fav && typeof fav === "object" && fav.component) || field?.component || "";
  const parse = String((fav && typeof fav === "object" && fav.parse) || field?.parse || "");
  const s = String(value ?? "").replace(",", ".");
  if (component === "diastolic" || /po znaku\s*\//i.test(parse)) {
    const m = s.match(/\/\s*(-?\d+(?:\.\d+)?)/);
    return m ? Number(m[1]) : firstNum(s);
  }
  return firstNum(s);
}
/** Odczyt pola `paramSchema[].favorable`: `{ toward: [min, max] }`, `{ toward: "up"|"down" }` albo skrót `"up"|"down"`. */
export function favorableOf(field) {
  const v = field?.favorable;
  if (v == null) return null;
  const t = (v && typeof v === "object") ? v.toward : v;
  if (t === "up" || t === "down") return { dir: t };
  if (Array.isArray(t) && t.length === 2) {
    const a = Number(t[0]), b = Number(t[1]);
    if (Number.isFinite(a) && Number.isFinite(b)) return { lo: Math.min(a, b), hi: Math.max(a, b) };
  }
  return null;
}
const distToRange = (field, value, lo, hi) => {
  const n = paramNum(field, value);
  if (!Number.isFinite(n)) return Infinity;
  if (n < lo) return lo - n;
  if (n > hi) return n - hi;
  return 0;
};
const pickByNum = (moving, field, better, laterWins) => moving.reduce((best, c) => {
  const a = paramNum(field, c.value), b = paramNum(field, best.value);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return laterWins ? c : best;
  if (a === b) return laterWins ? c : best;
  return better(a, b) ? c : best;
});
/**
 * Łączenie parametrów po kilku poprawnych lekach (P09-43).
 * Reguły z `engineRules.paramsAfterMerge` / `node.paramsAfterMerge`:
 * `mode: "closestToFavorable"` (alias `"bestFavorableTrend"`): gdy jest `favorable.toward = [min, max]`,
 * wygrywa wartość bliższa celowi (w przedziale odległość 0). `tieBreak: "laterDrug"` (domyślnie) —
 * przy remisie późniejszy lek; `"earlierDrug"` — wcześniejszy. `favorable: "up"|"down"` (lub `{ toward: "up"|"down" }`)
 * wybiera skrajną wartość w tym kierunku. Trend `none` niczego nie nadpisuje.
 * Bez pola `favorable` zostaje reguła awaryjna: skrajna wartość w kierunku trendu, przy sprzecznych kierunkach — późniejszy lek.
 */
export function mergeFavorable(list, schema, rules = {}) {
  const laterWins = rules.tieBreak !== "earlierDrug" && rules.tieBreak !== "earlierAction";
  const out = {};
  for (const f of schema) {
    const cands = list.map((m) => m?.[f.id]).filter(Boolean).map(normParam);
    if (!cands.length) continue;
    const moving = cands.filter((c) => c.trend !== "none");
    if (!moving.length) { out[f.id] = cands[cands.length - 1]; continue; }
    const fav = favorableOf(f);
    if (fav && fav.lo != null) {
      out[f.id] = moving.reduce((best, c) => {
        const dc = distToRange(f, c.value, fav.lo, fav.hi);
        const db = distToRange(f, best.value, fav.lo, fav.hi);
        if (dc === db) return laterWins ? c : best;
        return dc < db ? c : best;
      });
      continue;
    }
    if (fav?.dir === "up" || fav?.dir === "down") {
      const up = fav.dir === "up";
      out[f.id] = pickByNum(moving, f, (a, b) => (up ? a > b : a < b), laterWins);
      continue;
    }
    const dirs = new Set(moving.map((c) => c.trend));
    if (dirs.size > 1) { out[f.id] = laterWins ? moving[moving.length - 1] : moving[0]; continue; }
    const up = moving[0].trend === "up";
    out[f.id] = pickByNum(moving, f, (a, b) => (up ? a > b : a < b), laterWins);
  }
  return out;
}
export function normParam(raw) {
  if (raw == null) return { value: "—", trend: "none" };
  if (typeof raw !== "object") return { value: String(raw), trend: "none" };
  const trend = raw.trend === "up" || raw.trend === "down" ? raw.trend : "none";
  return { value: raw.value == null || raw.value === "" ? "—" : String(raw.value), trend, ...(raw.example ? { example: true } : {}) };
}
/** Nałożenie wartości bezwzględnych (paramsAfter itd.) na stan pacjenta; pola spoza paramSchema są pomijane. */
export function overlay(state, src, schema) {
  if (!src || typeof src !== "object") return state;
  const out = { ...state };
  for (const f of schema) if (Object.prototype.hasOwnProperty.call(src, f.id)) out[f.id] = normParam(src[f.id]);
  return out;
}
/** Zwlekanie: `ticks` okresów deterioration — przesunięcie wartości liczbowych o delta z ograniczeniem min/max. */
export function applyDrift(state, det, ticks) {
  if (!det?.stepParamsAfter || !ticks) return state;
  const out = { ...state };
  for (const [k, d] of Object.entries(det.stepParamsAfter)) {
    const cur = out[k];
    if (!cur) continue;
    const n = Number(String(cur.value).replace(",", "."));
    if (!Number.isFinite(n)) continue;
    let v = n + (Number(d.delta) || 0) * ticks;
    if (Number.isFinite(d.min)) v = Math.max(d.min, v);
    if (Number.isFinite(d.max)) v = Math.min(d.max, v);
    out[k] = { value: String(Math.round(v)), trend: d.trend === "up" || d.trend === "down" ? d.trend : cur.trend };
  }
  return out;
}

/** Wynik akcji assessment: `resultByVariant`[wariant] (propozycja House'a, karta 10 r-skora) albo wspólny `result`. Bez pola w karcie działa jak dotąd. */
// Karty 02 i 03 v2.0 zapisują wynik pomiaru w polu `resultText` (zamiast `result`) — bez tego zapasowego odczytu wynik (np. glikemia 31 mg/dl) nie pokazywał się pod przyciskiem pomiaru.
export const resultOf = (a, variant) => a?.resultByVariant?.[variant] ?? a?.result ?? a?.resultText ?? "";

/** Jednolity czas pomiaru EKG we wszystkich kartach (decyzja Pawła, 19.12.2026): 10 s, niezależnie od "delaySec" w JSON karty. */
export const EKG_MEASURE_DELAY_SEC = 10;
/** Akcja pomiaru EKG: id a-ekg / r-ekg / ...-ekg-... albo etykieta zaczynająca się od "EKG". */
export const isEkgAction = (a) => /(^|-)(ekg|ecg)(-|$)/i.test(String(a?.id || "")) || /^\s*(ponown\S*\s+)?(EKG|ECG)\b/i.test(String(a?.label || ""));
/** Jednolity czas pomiaru ciśnienia tętniczego (RR / NIBP) we wszystkich kartach (decyzja Pawła, 27.12.2026): 10 s, niezależnie od "delaySec" w JSON karty. */
export const NIBP_MEASURE_DELAY_SEC = 10;
/**
 * Akcja pomiaru ciśnienia tętniczego: id a-nibp / r-nibp / ...-rr-... / ...-cisnienie..., parametr "rr" / "nibp" / "bp" w reveals
 * albo etykieta z "NIBP", "ciśnieniomierz" lub "pomiar(em) ciśnienia" (np. karta 07: r-krazenie „Powtórz pomiar ciśnienia…”).
 * Ocena tętna / krążenia bez pomiaru ciśnienia (np. karta 06 a-tetno) nie jest tu łapana.
 */
export const isNibpAction = (a) => {
  const id = String(a?.id || "");
  const label = String(a?.label || "");
  const reveals = Array.isArray(a?.reveals) ? a.reveals.map((k) => String(k).toLowerCase()) : [];
  return /(^|-)(nibp|rr|bp|cisnienie|cisnieniomierz)(-|$)/i.test(id)
    || reveals.some((k) => k === "rr" || k === "nibp" || k === "bp" || k === "cisnienie")
    || /\bNIBP\b|ciśnieniomierz|cisnieniomierz|pomiar\S*\s+ci[śs]nienia/i.test(label);
};
/** Efektywny czas pomiaru (s): EKG zawsze EKG_MEASURE_DELAY_SEC, ciśnienie tętnicze zawsze NIBP_MEASURE_DELAY_SEC, pozostałe akcje - delaySec z karty. */
export const measureDelaySec = (a) => (isEkgAction(a) ? EKG_MEASURE_DELAY_SEC : isNibpAction(a) ? NIBP_MEASURE_DELAY_SEC : Math.max(0, Number(a?.delaySec) || 0));

/* ---------------- assessment ---------------- */
/** Stan pomiarów w chwili `el` (ms od wejścia w krok). Pomiar w toku w chwili końca kroku przepada. */
export function assessmentState(node, work, el) {
  const actions = (node.actions || []).map((a) => {
    const start = work.started?.[a.id];
    const durMs = measureDelaySec(a) * 1000;
    const started = start != null;
    const done = started && el >= start + durMs;
    const progress = !started ? 0 : durMs === 0 ? 1 : Math.max(0, Math.min(1, (el - start) / durMs));
    return { id: a.id, action: a, started, done, progress, start, doneAt: started ? start + durMs : null, remainingMs: started ? Math.max(0, start + durMs - el) : null };
  });
  // gdy dwie akcje odsłaniają ten sam parametr, wygrywa krótsze (wcześniejsze) zakończenie
  const revealAt = {};
  for (const s of actions) if (s.started) {
    const keys = [...(s.action.reveals || [])];
    // Build 95: glukometr w K03 ma puste reveals, a glikemia jest w paramSchema. Pomiar glukometrem odsłania kafelek glikemii.
    if ((s.action.group === "glikemia" || /(^|-)glikemia(-|$)/.test(String(s.action.id || ""))) && !keys.includes("glikemia")) keys.push("glikemia");
    for (const k of keys) revealAt[k] = Math.min(revealAt[k] ?? Infinity, s.doneAt);
  }
  const revealedKeys = Object.keys(revealAt).filter((k) => el >= revealAt[k]);
  return { actions, revealAt, revealedKeys };
}

function groupReport(groups, doneFn) {
  return (groups || []).map((g) => ({ id: g.id, label: g.label, required: Boolean(g.required), missingCritical: Boolean(g.missingCritical), done: doneFn(g) }));
}
function groupErrors(report, transitions, kindLabel) {
  return report.filter((g) => g.required && !g.done).map((g) => {
    const severity = g.missingCritical ? "krytyczny" : "niekrytyczny";
    return { kind: "group", id: g.id, severity, label: `${kindLabel}: ${g.label}`, stageDelta: deltaFor(severity, transitions) };
  });
}
/**
 * Pominięcie kroku = JEDEN błąd o wadze najsurowszego braku w kroku (P09-3), a nie błąd za każdą grupę.
 * Waga: najgorsza spośród pominiętych grup wymaganych (`missingCritical` → krytyczny) i opcjonalnego `floor`.
 */
function omissionError(report, transitions, label, floor = null) {
  const missing = report.filter((g) => g.required && !g.done);
  let s = sev(floor) || "niekrytyczny";
  if (missing.some((g) => g.missingCritical)) s = "krytyczny";
  return { kind: "skip", severity: s, label, missing: missing.map((g) => g.id), stageDelta: deltaFor(s, transitions) };
}

/**
 * engineRules.stepOmission.partialMissingInKrok1And1b (boolean w karcie 09 v0.3.0): częściowy brak w krokach pomiarów/osłuchiwania.
 * true albo brak pola = jeden błąd na każdą brakującą grupę wymaganą (dotychczasowe zachowanie); false = jeden błąd za cały krok.
 */
const partialPerGroup = (ctx) => ctx.engineRules?.stepOmission?.partialMissingInKrok1And1b !== false;

function assessmentGroups(node) {
  if (Array.isArray(node.groups) && node.groups.length) return node.groups;
  const map = new Map();
  for (const a of node.actions || []) {
    const gid = a.group || a.id;
    if (!map.has(gid)) map.set(gid, { id: gid, label: a.label, required: Boolean(a.required), missingCritical: Boolean(a.missingCritical) });
    else {
      const g = map.get(gid);
      if (a.required) g.required = true;
      if (a.missingCritical) g.missingCritical = true;
    }
  }
  return [...map.values()];
}

function evalAssessment(node, work, ctx) {
  const st = assessmentState(node, work, ctx.el);
  const doneIds = new Set(st.actions.filter((a) => a.done).map((a) => a.id));
  const groups = groupReport(assessmentGroups(node), (g) => (node.actions || []).some((a) => (a.group || a.id) === g.id && doneIds.has(a.id)));
  let errors;
  const anyMissing = groups.some((g) => g.required && !g.done);
  const oneErrPartial = node.scoring?.missingRequiredOneError === true || Boolean(node.scoring?.missingRequired);
  const oneErrSkip = ctx.engineRules?.stepOmission?.oneErrorPerOmittedStep !== false;
  if (anyMissing && doneIds.size === 0) errors = oneErrSkip
    ? [omissionError(groups, ctx.transitions, "Pominięty cały krok (żaden pomiar)", node.skipGrade)]
    : groupErrors(groups, ctx.transitions, "Pominięto");
  else if (anyMissing && oneErrPartial) errors = [omissionError(groups, ctx.transitions, "Brak wymaganych pomiarów (jeden błąd za krok)", node.scoring.missingRequired)];
  else if (anyMissing && !partialPerGroup(ctx)) errors = [omissionError(groups, ctx.transitions, "Brak wymaganych pomiarów (jeden błąd za krok)", node.skipGrade)];
  else errors = groupErrors(groups, ctx.transitions, "Pominięto");
  const missingRequired = groups.some((g) => g.required && !g.done);
  const lost = st.actions.filter((a) => a.started && !a.done).map((a) => a.action.label);
  const paramsAfter = node.paramsAfterByVariant?.[ctx.variant] ?? (missingRequired && node.paramsAfterIfMissingRequired) ?? node.paramsAfter ?? null;
  const done = st.actions.filter((a) => a.done).map((a) => a.action.label);
  return {
    errors, groups, paramsAfter,
    summary: done.length ? `Wykonane: ${done.join("; ")}` : "Nie wykonano żadnego pomiaru",
    details: {
      lost,
      results: st.actions.filter((a) => a.done && resultOf(a.action, ctx.variant)).map((a) => ({ label: a.action.label, result: resultOf(a.action, ctx.variant) })),
    },
    revealedKeys: st.revealedKeys,
  };
}

/* ---------------- auscultation ---------------- */
export const findingOf = (p, variant) => p.findingByVariant?.[variant] ?? p.finding ?? "";
function evalAuscultation(node, work, ctx) {
  const clicked = new Set(work.clicked || []);
  const pts = node.points || [];
  const groups = groupReport(node.groups, (g) => {
    const inG = pts.filter((p) => p.group === g.id);
    const req = inG.filter((p) => p.required);
    return req.length ? req.every((p) => clicked.has(p.id)) : inG.some((p) => clicked.has(p.id));
  });
  let errors;
  const anyMissing = groups.some((g) => g.required && !g.done);
  if (clicked.size === 0 && node.scoring?.allMissingCritical) {
    errors = [{ kind: "skip", severity: "krytyczny", label: "Brak jakiegokolwiek osłuchiwania", missing: groups.filter((g) => g.required).map((g) => g.id), stageDelta: deltaFor("krytyczny", ctx.transitions) }];
  } else if (clicked.size === 0 && anyMissing) {
    errors = [omissionError(groups, ctx.transitions, "Pominięte całe osłuchiwanie", node.skipGrade)];
  } else if (anyMissing && !partialPerGroup(ctx)) errors = [omissionError(groups, ctx.transitions, "Niepełne osłuchiwanie (jeden błąd za krok)", node.skipGrade)];
  else errors = groupErrors(groups, ctx.transitions, "Nie osłuchano");
  const order = work.clicked || [];
  return {
    errors, groups,
    paramsAfter: node.paramsAfterByVariant?.[ctx.variant] ?? (anyMissing && node.paramsAfterIfMissingRequired) ?? node.paramsAfter ?? null,
    summary: order.length ? (isLungAuscultation(node) ? `Osłuchane pola: ${heardFields(node, order).length}` : `Osłuchane miejsca: ${order.length}`) : "Nie osłuchano żadnego miejsca",
    details: { heardIds: order.slice(), taps: (work.taps || []).slice(), extraTaps: (work.taps || []).filter((t) => !t.id).length, findings: order.map((id) => pts.find((p) => p.id === id)).filter(Boolean).map((p) => ({ id: p.id, label: p.label, finding: findingOf(p, ctx.variant) })) },
  };
}

/* ---------------- oxygenTherapy ---------------- */
/** Dozwolone wartości przepływu: lista dyskretna (`values`) albo zakres min–max co `step` (zgodność wstecz). */
export function flowValues(node, device = null) {
  const r = device?.flowRange || node.flowSelection || {};
  if (Array.isArray(r.values) && r.values.length) {
    const vals = r.values.map(Number);
    // Build 94: skala pokrętła reduktora zawiera 8 l/min (między 7 a 9), także gdy lista w karcie go pomija.
    if (vals.includes(7) && vals.includes(9) && !vals.includes(8)) vals.splice(vals.indexOf(7) + 1, 0, 8);
    return vals;
  }
  const min = Number(r.min ?? 0), max = Number(r.max ?? 0), step = Number(r.step || 1);
  const out = [];
  for (let v = min; v <= max + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}
export function bandFor(device, flow) {
  const bands = device?.flowBands || [];
  const hit = bands.find((b) => (Array.isArray(b.values) ? b.values.map(Number).includes(Number(flow)) : flow >= b.min && flow <= b.max));
  if (hit) return hit;
  // Build 94: 8 l/min dopisane do skali pokrętła — gdy lista values pasma go nie wymienia, pasmo wyznacza zakres min–max z karty.
  if (Number(flow) === 8) return bands.find((b) => Array.isArray(b.values) && 8 >= b.min && 8 <= b.max) || null;
  return null;
}
function evalOxygen(node, work, ctx) {
  const device = (node.devices || []).find((d) => d.id === work.device) || null;
  if (!device || work.flow == null) {
    return { errors: [], groups: [], paramsAfter: null, summary: "Nie zatwierdzono ustawienia tlenoterapii", details: {}, incomplete: true };
  }
  const band = bandFor(device, work.flow);
  const dSev = sev(device.deviceGrade) || "poprawna";
  const bSev = band ? sev(band.severity) : null;
  const worst = worse(dSev, bSev === "bez oceny" ? null : bSev);
  const errors = [];
  if (worst !== "poprawna") {
    const fromBand = Boolean(bSev) && bSev !== "bez oceny" && RANK[bSev] >= RANK[dSev];
    const hasDelta = Number.isFinite(device.deviceStageDelta) || Number.isFinite(band?.stageDelta);
    errors.push({
      kind: "oxygen", severity: worst,
      label: `${device.label} · ${work.flow} ${node.flowSelection?.unit || "l/min"}`,
      explanation: fromBand ? band?.explanation : device.deviceExplanation,
      source: fromBand ? band?.source : device.deviceSource,
      stageDelta: hasDelta ? Math.min(Number(device.deviceStageDelta) || 0, Number(band?.stageDelta) || 0) : deltaFor(worst, ctx.transitions),
    });
  }
  const pa = afterFor(band, ctx.variant);
  return {
    errors, groups: [], paramsAfter: pa, paramsLater: band?.paramsLater || null,
    summary: `${device.label} · ${work.flow} ${node.flowSelection?.unit || "l/min"}`,
    details: { device: { label: device.label, grade: device.deviceGrade, explanation: device.deviceExplanation, source: device.deviceSource }, band: band ? { severity: band.severity, explanation: band.explanation, source: band.source, consequence: band.consequence, didacticChoice: band.didacticChoice } : null },
  };
}

/* ---------------- drugSelection ---------------- */
/**
 * painRule (karta 10, P10-14): ból = start + suma delt poprawnie podanych leków (każdy raz), nie mniej niż min — niezależnie od kolejności.
 * Pozostałe parametry: stan po poprawnej pozycji leżącej najdalej w kolejności kluczy painRule.deltas.
 */
export function painRuleAfter(rule, okItems, fallback) {
  const order = Object.keys(rule.deltas || {});
  const ids = [...new Set(okItems.map((o) => o.id))];
  const start = Number(rule.start);
  if (!Number.isFinite(start)) return fallback;
  const sum = ids.reduce((a, id) => a + (Number(rule.deltas?.[id]) || 0), 0);
  const val = Math.max(Number.isFinite(Number(rule.min)) ? Number(rule.min) : 0, start + sum);
  const ranked = okItems.filter((o) => order.includes(o.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const base = ranked.length ? ranked[ranked.length - 1].after : fallback;
  const key = rule.param || "bol";
  return { ...(base || fallback || {}), [key]: { value: String(val), trend: val < start ? "down" : val > start ? "up" : "none" } };
}
/** Podkrok dawki jest wymagany, gdy ampułka ma `doseStep` z opcjami. `doseStepPending` (np. budezonid, P09-10) = brak podkroku. */
export const needsDose = (item) => !item?.doseStepPending && Boolean(item?.doseStep?.options?.length);

/** Wybrane leki, dla których uczeń nie wybrał jeszcze dawki lub drogi. */
export function pendingDrugItems(node, drugs) {
  return (drugs || []).map((d) => {
    const it = (node?.items || []).find((x) => x.id === d.itemId);
    return it && needsDose(it) && !it.doseStep.options.some((o) => o.id === d.doseId) ? it : null;
  }).filter(Boolean);
}
/** Pierwsza pasująca kombinacja paramsAfterCombos (kolejność w tablicy = priorytet) albo null; wspólne dopasowanie dla parametrów i komunikatu (message). */
export function matchParamsCombo(node, okItems) {
  const combos = node?.paramsAfterCombos;
  if (!Array.isArray(combos) || !okItems?.length) return null;
  const okIds = new Set(okItems.map((o) => o.id));
  return combos.find((c) => Array.isArray(c?.allOf) && c.allOf.length && c.allOf.every((g) => (Array.isArray(g) ? g : [g]).some((id) => okIds.has(id)))) || null;
}
/** Reguła paramsAfterCombos: zwraca parametry po nałożeniu pierwszej pasującej kombinacji (albo wejściowe, gdy nic nie pasuje / brak pola). */
export function applyParamsAfterCombos(node, okItems, paramsAfter, variant) {
  const hit = matchParamsCombo(node, okItems);
  const ca = hit ? afterFor(hit, variant) : null;
  return ca ? { ...(paramsAfter || {}), ...ca } : paramsAfter;
}
/** v5.4: lista pól carry dla wariantu – carryForwardByVariant[wariant], a gdy go nie ma, carryForward (bez zmian względem v5.2). */
export function carryFieldsFor(combo, variant) {
  const byV = combo?.carryForwardByVariant;
  if (byV && typeof byV === "object" && !Array.isArray(byV) && Array.isArray(byV[variant])) return byV[variant];
  return combo?.carryForward;
}
/** Mapowanie punktu listy: pole doseOptions z JSON-a karty ma pierwszeństwo przed tabelą silnika. */
export function drugGroupMapping(node, group, scenarioId = null) {
  if (group.doseOptions !== undefined) return group.doseOptions;
  const key = [scenarioId ?? "", node.id, group.id].join("|");
  return Object.prototype.hasOwnProperty.call(DOSE_OPTIONS, key) ? DOSE_OPTIONS[key] : null;
}
/** Punkt bez mapowania: wyłącznie jedyna poprawna opcja podkroku; lek bez podkroku zalicza sam wybór. */
export function drugDoseCompletesGroup(item, doseId) {
  if (!needsDose(item)) return true;
  const options = item.doseStep.options;
  const good = options.filter((o) => typeof o.correct === "boolean" ? o.correct === true : sev(o.grade) === "poprawna");
  return good.length === 1 && good[0].id === doseId;
}

/** Ocena dawki i drogi podanego leku: „poprawna”, „niekrytyczny”, „krytyczny”… Lek bez podkroku dawki jest poprawny. */
export function drugDoseSeverity(d) {
  const it = d?.item;
  if (!it) return null;
  if (!needsDose(it)) return "poprawna";
  const dose = it.doseStep.options.find((o) => o.id === d.doseId);
  if (!dose) return null;
  return sev(dose.grade) || (dose.correct ? "poprawna" : dose.critical ? "krytyczny" : "niekrytyczny");
}

/** Czy podany lek należy do grupy (niezależnie od oceny dawki). */
function drugInGroup(node, group, d, ctx = {}) {
  const it = d?.item;
  if (!group || !it || !it.correct) return false;
  const mapping = drugGroupMapping(ctx.nodeId ? { ...node, id: ctx.nodeId } : node, group, ctx.scenarioId ?? null);
  if (mapping !== null) return Array.isArray(mapping) && mapping.some((pair) => pair && pair.item === it.id);
  return it.group === group.id;
}

/**
 * Build 94, reguła (a) wg decyzji House’a: grupa wymagana jest zaliczona, gdy podano lek z tej grupy,
 * a ocena dawki i drogi jest „poprawna” albo „niekrytyczna”. Krytyczna dawka/droga grupy nie zalicza.
 */
export function drugCreditsGroup(node, group, d, ctx = {}) {
  if (!drugInGroup(node, group, d, ctx)) return false;
  const g = drugDoseSeverity(d);
  return g === "poprawna" || g === "niekrytyczny";
}

/** Czy podany lek (z wybraną dawką i drogą) spełnia wymóg danej grupy — wyłącznie poprawna dawka i droga (lista kontrolna omówienia). */
export function drugCoversGroup(node, group, d, ctx = {}) {
  if (!group || !d?.item) return false;
  const mapping = drugGroupMapping(ctx.nodeId ? { ...node, id: ctx.nodeId } : node, group, ctx.scenarioId ?? null);
  if (mapping !== null) {
    return Array.isArray(mapping) && mapping.some((pair) =>
      pair && pair.item === d.item.id && (needsDose(d.item) ? pair.option === d.doseId : pair.option == null));
  }
  return Boolean(d.item.correct && d.item.group === group.id && drugDoseCompletesGroup(d.item, d.doseId));
}

/** Wyjaśnienie dla drugiego leku z tej samej grupy — wyłącznie dosłowne zdanie z tekstów karty; brak = pusty napis. */
export function duplicateGroupExplanation(node, group, item, dose) {
  for (const direct of [group?.duplicateExplanation, node?.duplicateGroupExplanation]) {
    if (typeof direct === "string" && direct.trim()) return direct.trim();
  }
  const pat = /(?:wybierz\s+jeden|wystarczy\s+jeden|nie\s+sumuje\s+efektu|drugi\s+lek\s+z\s+tej\s+samej\s+grupy)/iu;
  for (const src of [node?.description, group?.note, item?.explanation, dose?.explanation]) {
    if (typeof src !== "string" || !src.trim()) continue;
    const sentences = src.split(/(?<=[.!?])\s+/u).map((x) => x.trim()).filter(Boolean);
    const hit = sentences.find((x) => pat.test(x));
    if (hit) return hit;
  }
  return "";
}

function evalDrugs(node, work, ctx) {
  const items = node.items || [];
  const given = (work.drugs || []).map((d) => ({ ...d, item: items.find((i) => i.id === d.itemId) }))
    .filter((d) => d.item && (!needsDose(d.item) || d.doseId)); // ampułka bez wybranej dawki = niepodana
  const errors = [];
  const wrong = []; // elementy z błędem (ampułka albo dawka) w kolejności wyboru
  const okAfter = []; // paramsAfter poprawnych leków (ampułka, a przy podkroku — wybrana dawka)
  const okItems = []; // { id, after } — do painRule (karta 10)
  let later = null;
  let comboMessage = null; // paramsAfterCombos[].message (v5.1) → statusText zapisu kroku
  let carryForward = null; // paramsAfterCombos[].carryForward (v5.2) → wartości z końcowego paramsAfter utrzymywane w kolejnych węzłach
  const coveredGroups = new Set();
  for (const d of given) {
    const it = d.item;
    const dose = needsDose(it) ? it.doseStep.options.find((o) => o.id === d.doseId) : null;
    if (it.neutral) continue;
    if (!it.correct) {
      const s = sev(it.errorSeverity);
      if (s === "krytyczny" || s === "niekrytyczny") {
        errors.push({ kind: "drug", id: it.id, severity: s, label: it.label, explanation: it.explanation, source: it.source, stageDelta: Number.isFinite(it.stageDelta) ? it.stageDelta : deltaFor(s, ctx.transitions) });
        wrong.push(it);
      }
      continue;
    }
    if (dose) {
      const g = sev(dose.grade) || (dose.correct ? "poprawna" : dose.critical ? "krytyczny" : "niekrytyczny");
      if (dose.paramsLater) later = dose.paramsLater;
      if (g !== "poprawna") {
        errors.push({ kind: "dose", id: `${it.id}:${dose.id}`, severity: g, label: `${it.label}: ${dose.label}`, explanation: dose.explanation, source: dose.source, stageDelta: Number.isFinite(dose.stageDelta) ? dose.stageDelta : deltaFor(g, ctx.transitions) });
        wrong.push(dose);
        continue;
      }
      okAfter.push(afterFor(dose, ctx.variant) || afterFor(it, ctx.variant));
      okItems.push({ id: it.id, after: okAfter[okAfter.length - 1] });
    } else { okAfter.push(afterFor(it, ctx.variant)); okItems.push({ id: it.id, after: okAfter[okAfter.length - 1] }); }
    // Build 93 (3b): drugi lek z tej samej grupy (gdy grupa już jest pokryta) = błąd niekrytyczny.
    if (it.group) {
      const grp = (node.groups || []).find((x) => x.id === it.group);
      if (grp && coveredGroups.has(grp.id)) {
        errors.push({
          kind: "duplicateGroup",
          id: it.id,
          group: grp.id,
          severity: "niekrytyczny",
          label: it.label,
          explanation: duplicateGroupExplanation(node, grp, it, dose),
          stageDelta: deltaFor("niekrytyczny", ctx.transitions),
        });
      } else if (grp && drugCreditsGroup(node, grp, d, ctx)) {
        coveredGroups.add(grp.id);
      }
    }
  }
  const rawGroups = groupReport(node.groups, (g) => given.some((d) => d.item.correct && d.item.group === g.id));
  // Build 94, reguła (a): grupa zaliczona, gdy lek z grupy podano z dawką i drogą ocenioną jako poprawna albo niekrytyczna.
  const groups = groupReport(node.groups, (g) => given.some((d) => drugCreditsGroup(node, g, d, ctx)));
  groups.forEach((g, i) => {
    if (!g.done && rawGroups[i].done) g.wrongDose = true;
  });
  const debriefGroups = groups;
  const noneGiven = !given.some((d) => !d.item.neutral);
  let paramsAfter;
  if (noneGiven) {
    // brak jakiegokolwiek leku = JEDEN błąd o wadze z `noSelection.grade` / najsurowszego braku (P09-3), parametry z `noSelection` (P09-10)
    const ns = node.noSelection || {};
    const s = sev(ns.grade) || omissionError(groups, ctx.transitions, "").severity;
    errors.push({ kind: "skip", severity: s, label: "Nie podano żadnego leku", missing: groups.filter((g) => g.required).map((g) => g.id), explanation: ns.explanation, source: ns.source, stageDelta: Number.isFinite(ns.stageDelta) ? ns.stageDelta : deltaFor(s, ctx.transitions) });
    paramsAfter = afterFor(ns, ctx.variant);
  } else {
    errors.push(...groupErrors(groups, ctx.transitions, "Brak leku z grupy"));
    // błąd (ampułka/opcja) stosuje swój paramsAfter; bez błędów — merge wg engineRules.paramsAfterMerge (P09-43)
    const lastWrong = wrong[wrong.length - 1];
    const mergeRules = node.paramsAfterMerge || ctx.engineRules?.paramsAfterMerge || {};
    paramsAfter = lastWrong ? afterFor(lastWrong, ctx.variant) : okAfter.length ? mergeFavorable(okAfter, ctx.schema || [], mergeRules) : null;
    // paramsAfterCombos (karta 09 v5, P09-50 wariant B; spec-regula-paramsAfterCombos.md): po zwykłym łączeniu, tylko gdy w kroku nie ma błędnej ampułki ani dawki
    // i podano co najmniej jeden lek poprawnie. Kombinacja pasuje, gdy z KAŻDEJ listy allOf podano poprawnie co najmniej jedną pozycję (dowolna kolejność,
    // dwa leki z jednej listy = jak jeden). Wygrywa pierwsza pasująca. Wartości kombinacji dla wariantu nadpisują wynik pole po polu.
    if (!lastWrong && okItems.length) {
      paramsAfter = applyParamsAfterCombos(node, okItems, paramsAfter, ctx.variant);
      const mc = matchParamsCombo(node, okItems); // komunikat tylko bez błędnej ampułki/dawki; tekst z JSON bez zmian, niezależny od wariantu
      if (typeof mc?.message === "string" && mc.message.trim()) comboMessage = mc.message;
      const carryList = carryFieldsFor(mc, ctx.variant); // v5.4: carryForwardByVariant[wariant] ma pierwszeństwo przed carryForward
      if (Array.isArray(carryList) && carryList.length) { // wartość z KOŃCOWEGO paramsAfter (po kombinacji), trend "none" (po pierwszym pomiarze)
        const vals = {};
        for (const f of carryList) if (paramsAfter?.[f]) vals[f] = { value: String(paramsAfter[f].value), trend: "none" };
        if (Object.keys(vals).length) carryForward = vals;
      }
    }
    if (!lastWrong && node.painRule && okItems.length) paramsAfter = painRuleAfter(node.painRule, okItems, paramsAfter);
    const cap = node.selection?.scoringMaxItems;
    const counted = given.filter((d) => !d.item.neutral).length;
    if (Number.isInteger(cap) && cap >= 1 && counted > cap) {
      errors.push({ kind: "overLimit", severity: "niekrytyczny", label: `Przekroczono limit ampułek w ocenie (${cap})`, stageDelta: deltaFor("niekrytyczny", ctx.transitions) });
    }
  }
  return {
    errors, groups: debriefGroups,
    paramsAfter,
    message: comboMessage,
    carryForward,
    paramsLater: later,
    summary: given.length ? `Podane: ${given.map((d) => d.item.label + (d.doseId ? ` (${d.item.doseStep.options.find((o) => o.id === d.doseId)?.label})` : "")).join("; ")}` : "Nie podano żadnego leku",
    details: { given: given.map((d) => ({ id: d.item.id, label: d.item.label, dose: d.doseId ? d.item.doseStep.options.find((o) => o.id === d.doseId)?.label : null, doseNote: null, neutral: Boolean(d.item.neutral) })) },
  };
}

/* ---------------- checklist / handover ---------------- */
function itemsErrors(list, chosen, requiredIds, transitions) {
  const req = requiredIds ? new Set(requiredIds) : new Set(list.filter((i) => i.required).map((i) => i.id));
  const errors = [];
  for (const it of list) {
    if (req.has(it.id) && !chosen.has(it.id)) {
      const s = sev(it.missingGrade) || "niekrytyczny";
      errors.push({ kind: "missing", id: it.id, severity: s, label: `Pominięto: ${it.label}`, stageDelta: 0 });
    }
    // dystraktor z oceną błędu; `harmful: false` (krok-z) = bez kary
    if (!req.has(it.id) && chosen.has(it.id) && it.errorSeverity && it.harmful !== false) {
      const s = sev(it.errorSeverity);
      if (s === "krytyczny" || s === "niekrytyczny") errors.push({ kind: "distractor", id: it.id, severity: s, label: `Wybrano: ${it.label}`, stageDelta: Number.isFinite(it.stageDelta) ? it.stageDelta : 0 });
    }
  }
  const groups = list.filter((i) => req.has(i.id)).map((i) => ({ id: i.id, label: i.label, required: true, missingCritical: false, done: chosen.has(i.id) }));
  return { errors, groups };
}
function evalChecklist(node, work, ctx) {
  const chosen = new Set(work.checked || []);
  const { errors, groups } = itemsErrors(node.items || [], chosen, node.requiredItemIds, ctx.transitions);
  const picked = (node.items || []).filter((i) => chosen.has(i.id));
  // Podkrok `choiceStep` pozycji (karta 10, krok-z / z-leki): oceniane są zaznaczone opcje podkroku, gdy pozycja jest zaznaczona.
  const choices = [];
  for (const it of node.items || []) {
    const opts = it.choiceStep?.options;
    if (!Array.isArray(opts) || !chosen.has(it.id)) continue;
    const sel = new Set((work.choices && work.choices[it.id]) || []);
    for (const o of opts) {
      if (!sel.has(o.id)) continue;
      choices.push({ itemId: it.id, id: o.id, label: o.label });
      const g = sev(o.grade);
      const critical = o.critical === true || g === "krytyczny";
      if (critical || (o.correct === false && g !== "poprawna" && g !== "bez oceny")) {
        errors.push({ kind: "choice", id: `${it.id}/${o.id}`, severity: critical ? "krytyczny" : "niekrytyczny", label: `Podkrok „${it.label}”: ${o.label}`, explanation: o.explanation, source: o.source, stageDelta: Number.isFinite(o.stageDelta) ? o.stageDelta : 0 });
      }
    }
  }
  if ((node.groups || []).some((g) => g.doseOptions !== undefined)) {
    for (const g of node.groups.filter((x) => x.doseOptions !== undefined)) {
      const done = Array.isArray(g.doseOptions) && g.doseOptions.some((pair) => {
        if (!pair || !chosen.has(pair.item)) return false;
        const it = (node.items || []).find((x) => x.id === pair.item);
        if (!it) return false;
        if (!it.choiceStep?.options?.length) return pair.option == null;
        return ((work.choices && work.choices[it.id]) || []).includes(pair.option);
      });
      const entry = { id: g.id, label: g.label, required: Boolean(g.required), missingCritical: false, done };
      const at = groups.findIndex((x) => x.id === g.id);
      if (at >= 0) groups[at] = { ...groups[at], done }; else groups.push(entry);
    }
  }
  return {
    errors, groups, paramsAfter: node.paramsAfter ?? null,
    summary: (picked.length ? `Zaznaczone: ${picked.length} z ${(node.items || []).length}` : "Nic nie zaznaczono") + (choices.length ? ` · podkrok: ${choices.map((c) => c.label).join("; ")}` : ""),
    details: { answers: picked.filter((i) => i.answer).map((i) => ({ label: i.label, answer: i.answer })), ...(choices.length ? { choices } : {}) },
    ladderNeutral: true,
  };
}
function evalHandover(node, work, ctx) {
  const chosen = new Set(work.checked || []);
  const { errors, groups } = itemsErrors(node.elements || [], chosen, null, ctx.transitions);
  const schema = (node.schemaOptions || []).find((s) => s.id === work.schema) || null;
  if (!schema) errors.unshift({ kind: "schema", severity: "niekrytyczny", label: "Nie wybrano schematu raportu", stageDelta: 0 });
  else if (!schema.correct) {
    const s = sev(schema.grade) || "niekrytyczny";
    errors.unshift({ kind: "schema", severity: s, label: `Schemat: ${schema.label}`, explanation: schema.explanation, source: schema.source, stageDelta: 0 });
  }
  return {
    errors, groups, paramsAfter: node.paramsAfter ?? null,
    summary: `${schema ? `Schemat: ${schema.label}` : "Bez schematu"} · elementy: ${chosen.size}`,
    details: { schema: schema ? { label: schema.label, explanation: schema.explanation, didacticChoice: schema.didacticChoice } : null },
    ladderNeutral: true,
  };
}

const EVAL = { assessment: evalAssessment, auscultation: evalAuscultation, oxygenTherapy: evalOxygen, drugSelection: evalDrugs, checklist: evalChecklist, handover: evalHandover };

/**
 * Ocena kroku interaktywnego. Zbędne kliknięcia (opcjonalne punkty, powtórzenia) nie mają konsekwencji.
 * @returns {{errors: any[], groups: any[], paramsAfter: object|null, paramsLater?: object|null, summary: string, details: object, correct: boolean, critical: boolean, nonCriticalErrors: number, stageDelta: number}}
 */
export function evaluateInteractive(node, work, ctx) {
  const r = EVAL[node.type](node, work || {}, ctx);
  const critical = r.errors.some((e) => e.severity === "krytyczny");
  const nonCriticalErrors = r.errors.filter((e) => e.severity === "niekrytyczny").length;
  // Drabina: jeden krok = jedno zdarzenie, liczy się najgorsze przesunięcie w kroku (ustalenie tymczasowe, pytanie do recenzenta).
  // Wywiad, zalecenia i raport przekazania nie zmieniają stanu pacjentki (ladderNeutral).
  const ignoreLadder = node.ladderNeutral === false ? false : (node.ladderNeutral === true || r.ladderNeutral);
  const stageDelta = ignoreLadder ? 0 : Math.min(0, ...r.errors.map((e) => Number(e.stageDelta) || 0));
  return { ...r, correct: !r.errors.length && !r.incomplete, critical, nonCriticalErrors, stageDelta };
}

/* ---------------- walidacja ---------------- */
const isStr = (x) => typeof x === "string" && x.length > 0;
/** Walidacja pól specyficznych dla nowych typów. Zwraca listę komunikatów (pusta = poprawnie). */
export function validateInteractive(node, scenario) {
  const k = node.id;
  const errs = [];
  const paramIds = new Set(stateSchema(scenario).map((p) => p.id)); // monitor + wyniki oceny (assessmentSchema, np. AVPU)
  const exists = (id) => Boolean(scenario.nodes[id]);
  const next = nextOf(node, "A");
  if (!next || !exists(next)) errs.push(`Węzeł „${k}” (${node.type}): finish.next / next wskazuje nieistniejący węzeł („${next ?? "brak"}”).`);
  for (const [name, m] of [["nextByVariant", node.nextByVariant], ["finish.nextByVariant", node.finish?.nextByVariant], ["timeoutNextByVariant", node.timeoutNextByVariant]]) {
    for (const [v, id] of Object.entries(m || {})) if (!exists(id)) errs.push(`Węzeł „${k}”: ${name}.${v} wskazuje nieistniejący węzeł „${id}”.`);
  }
  const groupIds = new Set();
  if (node.groups != null) {
    if (!Array.isArray(node.groups)) errs.push(`Węzeł „${k}”: „groups” musi być tablicą.`);
    else for (const g of node.groups) {
      if (!isStr(g?.id) || !isStr(g?.label)) { errs.push(`Węzeł „${k}”: każda grupa wymaga id i label.`); continue; }
      if (groupIds.has(g.id)) errs.push(`Węzeł „${k}”: zduplikowane id grupy „${g.id}”.`);
      groupIds.add(g.id);
      if (g.required != null && typeof g.required !== "boolean") errs.push(`Węzeł „${k}”, grupa „${g.id}”: required musi być boolean.`);
    }
  }
  const uniq = (list, what) => {
    const s = new Set();
    for (const x of list) { if (!isStr(x?.id)) errs.push(`Węzeł „${k}”: ${what} wymaga id.`); else if (s.has(x.id)) errs.push(`Węzeł „${k}”: zduplikowane id ${what} „${x.id}”.`); s.add(x?.id); }
  };
  const groupRef = (x, what) => { if (x.group != null && !groupIds.has(x.group)) errs.push(`Węzeł „${k}”, ${what} „${x.id}”: grupa „${x.group}” nie istnieje w groups.`); };
  if (node.paramsAfterCombos != null) {
    if (node.type !== "drugSelection" || !Array.isArray(node.paramsAfterCombos)) errs.push(`Węzeł „${k}”: paramsAfterCombos jest dozwolone tylko jako tablica w węźle drugSelection.`);
    else for (const c of node.paramsAfterCombos) {
      if (!isStr(c?.id) || !Array.isArray(c.allOf) || c.allOf.length < 2) { errs.push(`Węzeł „${k}”: kombinacja w paramsAfterCombos wymaga id i allOf z co najmniej 2 listami.`); continue; }
      for (const g of c.allOf) {
        if (!(Array.isArray(g) ? g : [g]).length) errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: pusta lista w allOf.`);
        for (const id of (Array.isArray(g) ? g : [g])) {
          const it = (node.items || []).find((i) => i.id === id);
          if (!it) errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: pozycja „${id}” nie istnieje w items.`);
          else if (it.correct !== true) errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: pozycja „${id}” nie jest poprawna (correct: true).`);
        }
      }
      const maps = [c.paramsAfter, ...Object.values(c.paramsAfterByVariant || {}), c.paramsAfterVariantB].filter(Boolean);
      if (c.message != null && (typeof c.message !== "string" || !c.message.trim())) errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: message musi być niepustym tekstem.`);
      if (c.carryForward != null) { // v5.2: id parametrów z paramSchema (nie assessmentSchema), bez powtórzeń, obecne we WSZYSTKICH mapach paramsAfter kombinacji
        if (!Array.isArray(c.carryForward) || !c.carryForward.length || new Set(c.carryForward).size !== c.carryForward.length) errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: carryForward musi być niepustą tablicą bez powtórzeń (id parametrów z paramSchema).`);
        else for (const f of c.carryForward) {
          if (!(scenario?.paramSchema || []).some((p) => p.id === f)) errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: carryForward – parametr „${f}” nie istnieje w paramSchema.`);
          else if (!maps.length || !maps.every((m) => m && Object.prototype.hasOwnProperty.call(m, f))) errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: carryForward – parametr „${f}” musi być we wszystkich mapach paramsAfter kombinacji.`);
        }
      }
      if (c.carryForwardByVariant != null) { // v5.4: obiekt { A: [...], B: [...] }; każda lista jak carryForward; pola muszą być w mapie paramsAfter TEGO wariantu
        const bv = c.carryForwardByVariant;
        if (typeof bv !== "object" || Array.isArray(bv) || !bv) errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: carryForwardByVariant musi być obiektem { wariant: [id parametrów] }.`);
        else for (const [vk, lst] of Object.entries(bv)) {
          if (!Array.isArray(lst) || !lst.length || new Set(lst).size !== lst.length) { errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: carryForwardByVariant.${vk} musi być niepustą tablicą bez powtórzeń.`); continue; }
          const vm = afterFor(c, vk);
          for (const f of lst) {
            if (!(scenario?.paramSchema || []).some((p) => p.id === f)) errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: carryForwardByVariant.${vk} – parametr „${f}” nie istnieje w paramSchema.`);
            else if (!vm || !Object.prototype.hasOwnProperty.call(vm, f)) errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: carryForwardByVariant.${vk} – parametr „${f}” musi być w mapie paramsAfter wariantu ${vk}.`);
          }
        }
      }
      if (!maps.length) errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: brak paramsAfter / paramsAfterByVariant / paramsAfterVariantB.`);
      for (const m of maps) for (const key of Object.keys(m)) if (!paramIds.has(key)) errs.push(`Węzeł „${k}”, kombinacja „${c.id}”: parametr „${key}” nie istnieje w paramSchema ani assessmentSchema.`);
    }
  }
  if (node.type === "assessment") {
    if (!Array.isArray(node.actions) || !node.actions.length) errs.push(`Węzeł „${k}” (assessment) wymaga niepustej tablicy actions.`);
    else {
      uniq(node.actions, "akcji");
      for (const a of node.actions) {
        if (!isStr(a.label)) errs.push(`Węzeł „${k}”, akcja „${a.id}”: brak label.`);
        if (!Array.isArray(a.reveals)) errs.push(`Węzeł „${k}”, akcja „${a.id}”: reveals musi być tablicą (może być pusta).`);
        else for (const r of a.reveals) if (!paramIds.has(r)) errs.push(`Węzeł „${k}”, akcja „${a.id}”: parametr „${r}” nie istnieje w paramSchema ani assessmentSchema.`);
        if (!Number.isFinite(a.delaySec) || a.delaySec < 0) errs.push(`Węzeł „${k}”, akcja „${a.id}”: delaySec musi być liczbą ≥ 0.`);
        if (Array.isArray(node.groups)) groupRef(a, "akcja");
      }
    }
  }
  if (node.type === "auscultation") {
    const views = node.views || ["front", "back"];
    if (!Array.isArray(node.points) || !node.points.length) errs.push(`Węzeł „${k}” (auscultation) wymaga niepustej tablicy points.`);
    else {
      uniq(node.points, "punktu");
      for (const p of node.points) {
        if (!views.includes(p.view)) errs.push(`Węzeł „${k}”, punkt „${p.id}”: view „${p.view}” spoza ${views.join("/")}.`);
        if (!isStr(p.label)) errs.push(`Węzeł „${k}”, punkt „${p.id}”: brak label.`);
        if (!isStr(p.finding) && !p.findingByVariant) errs.push(`Węzeł „${k}”, punkt „${p.id}”: brak finding (opis tego, co słychać).`);
        if (p.audio != null && typeof p.audio !== "string") errs.push(`Węzeł „${k}”, punkt „${p.id}”: audio musi być tekstem (identyfikator nagrania) albo pominięte.`);
        groupRef(p, "punkt");
      }
    }
  }
  // wymagana grupa musi mieć czym ją wykonać (akcję albo punkt osłuchowy)
  if (Array.isArray(node.groups) && (node.type === "assessment" || node.type === "auscultation")) {
    const members = node.type === "assessment" ? node.actions || [] : node.points || [];
    for (const g of node.groups) if (g.required && !members.some((m) => m.group === g.id)) errs.push(`Węzeł „${k}”: wymagana grupa „${g.id}” nie ma ${node.type === "assessment" ? "żadnej akcji" : "żadnego punktu osłuchowego"} — nie da się jej wykonać.`);
  }
  if (node.type === "oxygenTherapy") {
    if (!Array.isArray(node.devices) || !node.devices.length) errs.push(`Węzeł „${k}” (oxygenTherapy) wymaga niepustej tablicy devices.`);
    else {
      uniq(node.devices, "sposobu podania");
      for (const d of node.devices) {
        const vals = flowValues(node, d);
        if (!vals.length || vals.some((v) => !Number.isFinite(v))) { errs.push(`Węzeł „${k}”, „${d.id}”: brak poprawnej listy przepływów (flowRange.values albo min/max).`); continue; }
        if (!Array.isArray(d.flowBands) || !d.flowBands.length) { errs.push(`Węzeł „${k}”, „${d.id}”: brak flowBands.`); continue; }
        for (const v of vals) {
          let hits = d.flowBands.filter((b) => (Array.isArray(b.values) ? b.values.map(Number).includes(v) : v >= b.min && v <= b.max));
          // Build 94: 8 l/min dopisane do skali — pasmo wg zakresu min–max, gdy listy values go nie wymieniają.
          if (!hits.length && Number(v) === 8) hits = d.flowBands.filter((b) => Array.isArray(b.values) && 8 >= b.min && 8 <= b.max);
          if (hits.length === 0) errs.push(`Węzeł „${k}”, „${d.id}”: przepływ ${v} nie należy do żadnego pasma flowBands.`);
          if (hits.length > 1) errs.push(`Węzeł „${k}”, „${d.id}”: przepływ ${v} należy do kilku pasm flowBands.`);
        }
        for (const b of d.flowBands) {
          if (!sev(b.severity)) errs.push(`Węzeł „${k}”, „${d.id}”: pasmo ${b.min}–${b.max} ma nieznaną ocenę „${b.severity}”.`);
          if (Array.isArray(b.values)) for (const v of b.values) if (!vals.includes(Number(v))) errs.push(`Węzeł „${k}”, „${d.id}”: pasmo zawiera wartość ${v}, której nie ma na pokrętle.`);
        }
        if (!sev(d.deviceGrade)) errs.push(`Węzeł „${k}”, „${d.id}”: nieznana ocena deviceGrade „${d.deviceGrade}”.`);
      }
    }
  }
  if (node.type === "drugSelection") {
    if (!Array.isArray(node.items) || !node.items.length) errs.push(`Węzeł „${k}” (drugSelection) wymaga niepustej tablicy items.`);
    else {
      uniq(node.items, "ampułki");
      for (const it of node.items) {
        if (!isStr(it.label)) errs.push(`Węzeł „${k}”, ampułka „${it.id}”: brak label.`);
        if (typeof it.correct !== "boolean") errs.push(`Węzeł „${k}”, ampułka „${it.id}”: correct musi być boolean.`);
        if (!it.correct && !it.neutral && it.errorSeverity != null && !["krytyczny", "niekrytyczny"].includes(sev(it.errorSeverity))) errs.push(`Węzeł „${k}”, ampułka „${it.id}”: nieznane errorSeverity „${it.errorSeverity}”.`);
        groupRef(it, "ampułka");
        if (it.doseStepPending && it.doseStep) errs.push(`Węzeł „${k}”, ampułka „${it.id}”: doseStepPending: true wyklucza doseStep (brak podkroku dawki).`);
        if (it.correct && !it.neutral && !it.doseStep && !it.doseStepPending) errs.push(`Węzeł „${k}”, ampułka „${it.id}”: poprawna ampułka bez doseStep wymaga doseStepPending: true (i doseStepMissingReason).`);
        if (it.doseStepPending && !isStr(it.doseStepMissingReason)) errs.push(`Węzeł „${k}”, ampułka „${it.id}”: doseStepPending wymaga doseStepMissingReason (uzasadnienie braku podkroku).`);
        if (it.doseStep) {
          if (!Array.isArray(it.doseStep.options) || !it.doseStep.options.length) errs.push(`Węzeł „${k}”, ampułka „${it.id}”: doseStep wymaga opcji.`);
          else { const s = new Set(); for (const o of it.doseStep.options) { if (!isStr(o.id) || !isStr(o.label)) errs.push(`Węzeł „${k}”, ampułka „${it.id}”: opcja dawki wymaga id i label.`); if (s.has(o.id)) errs.push(`Węzeł „${k}”, ampułka „${it.id}”: zduplikowana opcja dawki „${o.id}”.`); s.add(o.id); if (typeof o.correct !== "boolean") errs.push(`Węzeł „${k}”, ampułka „${it.id}”, dawka „${o.id}”: correct musi być boolean.`); if (o.next != null && o.next !== next) errs.push(`Węzeł „${k}”, ampułka „${it.id}”, dawka „${o.id}”: next „${o.next}” różni się od następnego kroku „${next}” (podkrok dawki i krok mają prowadzić w to samo miejsce).`); } }
        }
      }
    }
    if (node.noSelection != null) {
      const ns = node.noSelection;
      if (typeof ns !== "object" || Array.isArray(ns)) errs.push(`Węzeł „${k}”: noSelection musi być obiektem (paramsAfter, stageDelta, grade).`);
      else {
        if (ns.grade != null && !["krytyczny", "niekrytyczny"].includes(sev(ns.grade))) errs.push(`Węzeł „${k}”: noSelection.grade „${ns.grade}” — dozwolone: błąd krytyczny / błąd niekrytyczny.`);
        if (ns.stageDelta != null && !(Number.isFinite(ns.stageDelta) && ns.stageDelta <= 0)) errs.push(`Węzeł „${k}”: noSelection.stageDelta musi być liczbą ≤ 0.`);
      }
    }
    for (const it of node.items || []) {
      if (it.setsVariant == null) continue;
      const tgt = node.nextByVariant?.[it.setsVariant] || node.finish?.nextByVariant?.[it.setsVariant];
      if (!["A", "B"].includes(it.setsVariant)) errs.push("Węzeł „" + k + "”, ampułka „" + it.id + "”: setsVariant musi być „A” albo „B” (jest „" + it.setsVariant + "”).");
      else if (!tgt) errs.push("Węzeł „" + k + "”, ampułka „" + it.id + "”: setsVariant „" + it.setsVariant + "” wymaga klucza w nextByVariant albo finish.nextByVariant.");
      else if (!exists(tgt)) errs.push("Węzeł „" + k + "”, ampułka „" + it.id + "”: setsVariant prowadzi do nieistniejącego węzła „" + tgt + "”.");
      if (it.setsVariant != null && needsDose(it)) errs.push("Węzeł „" + k + "”, ampułka „" + it.id + "”: setsVariant przy ampułce z podkrokiem dawki nie jest obsługiwany (przejście natychmiastowe).");
    }
    if (node.painRule != null) {
      const pr = node.painRule;
      if (!Number.isFinite(Number(pr.start)) || typeof pr.deltas !== "object" || !pr.deltas) errs.push("Węzeł „" + k + "”: painRule wymaga start (liczba) i deltas (obiekt).");
      else for (const [id, d] of Object.entries(pr.deltas)) {
        if (!Number.isFinite(Number(d))) errs.push("Węzeł „" + k + "”: painRule.deltas." + id + " musi być liczbą.");
        if (!(node.items || []).some((i) => i.id === id && i.correct)) errs.push("Węzeł „" + k + "”: painRule.deltas." + id + " — brak poprawnej ampułki o tym id.");
      }
      if (!paramIds.has(pr.param || "bol")) errs.push("Węzeł „" + k + "”: painRule — parametr „" + (pr.param || "bol") + "” nie istnieje w paramSchema/assessmentSchema.");
    }
    const mx = node.selection?.maxItems;
    if (mx != null && (!Number.isInteger(mx) || mx < 1)) errs.push(`Węzeł „${k}”: selection.maxItems musi być liczbą całkowitą ≥ 1.`);
    const smx = node.selection?.scoringMaxItems;
    if (smx != null && (!Number.isInteger(smx) || smx < 1)) errs.push(`Węzeł „${k}”: selection.scoringMaxItems musi być liczbą całkowitą ≥ 1.`);
  }
  if (node.type === "checklist") {
    if (!Array.isArray(node.items) || !node.items.length) errs.push(`Węzeł „${k}” (checklist) wymaga niepustej tablicy items.`);
    else {
      uniq(node.items, "pozycji");
      const ids = new Set(node.items.map((i) => i.id));
      for (const r of node.requiredItemIds || []) if (!ids.has(r)) errs.push(`Węzeł „${k}”: requiredItemIds zawiera nieistniejącą pozycję „${r}”.`);
    }
  }
  if (node.type === "handover") {
    if (!Array.isArray(node.schemaOptions) || !node.schemaOptions.length) errs.push(`Węzeł „${k}” (handover) wymaga schemaOptions.`);
    else uniq(node.schemaOptions, "schematu");
    if (!Array.isArray(node.elements) || !node.elements.length) errs.push(`Węzeł „${k}” (handover) wymaga elements.`);
    else uniq(node.elements, "elementu");
  }
  errs.push(...validateAfterMaps(node));
  return errs;
}

/** paramsAfterByVariant: obiekt { A?, B? } z obiektami parametrów (dowolny krok, opcja, pasmo, ampułka, dawka, timeout). */
export function validateAfterMaps(node) {
  const k = node.id;
  const errs = [];
  const scan = (x, path, depth = 0) => {
    if (!x || typeof x !== "object" || depth > 6) return;
    if (Object.prototype.hasOwnProperty.call(x, "paramsAfterByVariant")) {
      const m = x.paramsAfterByVariant;
      if (!m || typeof m !== "object" || Array.isArray(m) || !Object.keys(m).length) errs.push(`Węzeł „${k}”, ${path}: paramsAfterByVariant musi być obiektem { A, B } z parametrami.`);
      else for (const [v, p] of Object.entries(m)) {
        if (v !== "A" && v !== "B") errs.push(`Węzeł „${k}”, ${path}: paramsAfterByVariant ma nieznany wariant „${v}” (dozwolone A, B).`);
        else if (!p || typeof p !== "object" || Array.isArray(p)) errs.push(`Węzeł „${k}”, ${path}: paramsAfterByVariant.${v} musi być obiektem parametrów.`);
      }
    }
    for (const [key, v] of Object.entries(x)) if (v && typeof v === "object" && key !== "paramsAfterByVariant" && key !== "params") scan(v, `${path}.${key}`, depth + 1);
  };
  scan(node, "krok");
  return errs;
}
