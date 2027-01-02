/**
 * Silnik regułowy ZRM Trener — deterministyczny graf stanów.
 * Bez DOM, bez sieci. Schemat: ../scenarios/SCHEMA.md
 */

import { PASS_RULE, assertScenarioCompatibility } from "./config.js";
import { criticalOutcomeFor, timeoutIsCritical, isCriticalGrade } from "./critical-outcomes.js";
import { hitPoint } from "./anatomy.js";
import { verdict, countDecisionSteps } from "./scoring.js";
import {
  PLAYABLE_TYPES, isPlayable, isInteractive, isExtended, hasHiddenMonitor, transitionsOf, deltaFor, sev, nextOf,
  longestPath, overlay, applyDrift, assessmentState, evaluateInteractive, validateInteractive, validateAfterMaps, flowValues, bandFor, needsDose, pendingDrugItems,
  DRIFT_TICKS_PER_STAGE, stateSchema, afterFor, hasVariantAfter,
} from "./interactive.js";

/** Krok bez licznika: `timeLimitSec: null` razem z `timeLimitMissing: true` (limit ustali recenzent). Dotyczy każdego typu kroku. */
export function isUnlimited(node) {
  return isPlayable(node) && (node.timeLimitSec == null) && node.timeLimitMissing === true;
}

export class ScenarioError extends Error {
  constructor(message) {
    super(message);
    this.name = "ScenarioError";
  }
}

/**
 * @param {number} remainingSec
 * @param {number} timeLimitSec
 * @returns {"spokojnie"|"uwaga"|"krytycznie"}
 */
export function timerPhase(remainingSec, timeLimitSec) {
  if (remainingSec <= 5) return "krytycznie";
  if (timeLimitSec >= 20 && remainingSec <= 10) return "uwaga";
  return "spokojnie";
}

/** @param {number} ms */
export function formatMmSs(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * @param {{ points?: number, timeBonusMax?: number, correct?: boolean }} option
 * @param {{ remainingMs: number, timeLimitSec: number, timedOut?: boolean }} ctx
 */
export function scoreDecision(option, { remainingMs, timeLimitSec, timedOut }) {
  if (timedOut) {
    return { points: Number(option?.points) || 0, timeBonus: 0 };
  }
  if (!option?.correct) {
    return { points: 0, timeBonus: 0 };
  }
  const base = Number(option.points) || 0;
  const cap = Number(option.timeBonusMax) || 0;
  const limitMs = Math.max(1, (Number(timeLimitSec) || 0) * 1000);
  const frac = Math.max(0, Math.min(1, remainingMs / limitMs));
  const timeBonus = Math.round(cap * frac);
  return { points: base + timeBonus, timeBonus };
}

const finiteOrNull = (n) => (Number.isFinite(n) ? n : null);

function nodeMaxScore(node) {
  if (!node || node.type !== "decision") return 0;
  const correct = (node.options || []).filter((o) => o.correct);
  if (!correct.length) return 0;
  return Math.max(
    ...correct.map((o) => (Number(o.points) || 0) + (Number(o.timeBonusMax) || 0))
  );
}

function normalizeParam(raw) {
  if (raw == null) return { value: "—", example: false, trend: "none" };
  if (typeof raw !== "object") {
    return { value: String(raw), example: false, trend: "none" };
  }
  const trend = raw.trend === "up" || raw.trend === "down" ? raw.trend : "none";
  const value = raw.value == null || raw.value === "" ? "—" : String(raw.value);
  return { value, example: Boolean(raw.example), trend };
}

/**
 * Waliduje scenariusz i rzuca ScenarioError przy błędach uniemożliwiających start.
 * @param {object} scenario
 */
/** Wezwanie: obiekt {title, text} (karta 09+) albo sam tekst (wtedy tytuł „Wezwanie”). */
export function dispatchOf(sc) {
  const d = sc?.dispatch;
  return typeof d === "string" ? { title: "Wezwanie", text: d } : { title: d?.title || "Wezwanie", text: d?.text || "" };
}

/**
 * Reguły kart, których karta nie zapisuje jeszcze w polach maszynowych (tylko w tekście reguły). Do czasu dopisania pola
 * w JSON przez Doktora House'a silnik bierze je stąd. Karta 10: „W wariancie A pogorszenie zatrzymuje się na etapie 1”
 * (deteriorationLadder.rule, P10-26) → maxStageByVariant { A: 1 }; „Etap 3 – NZK (tylko gałąź ANA) → nzk-1” (etap bez pola node) → arrestStage { id: 3, node: "nzk-1" }.
 */
export const CARD_RULES = {
  "kolka-01": { maxStageByVariant: { A: 1 }, arrestStage: { id: 3, node: "nzk-1" } },
  "psychiatria-przymus-01": { maxStageByBranch: { default: 1, "uduszenie-pozycyjne": 3 }, arrestStage: { id: 3, node: "nzk-1" } },
};
export const isAlsNode = (node) => Boolean(node && (node.branch === "nzk" || node.branch === "als" || node.alsPart === true));
/** Najwyższy etap drabiny dla wariantu/gałęzi: deteriorationLadder.maxStageByVariant → stages[].onlyVariant → CARD_RULES → bez limitu. */
export function maxStageFor(scenario, variant, node = null) {
  const L = scenario?.deteriorationLadder;
  if (!L) return null;
  const m = L.maxStageByVariant?.[variant];
  if (Number.isFinite(m)) return m;
  const st = L.stages || [];
  if (st.some((s) => s.onlyVariant)) { let top = 0; for (const s of st) if (!s.onlyVariant || s.onlyVariant === variant) top = Math.max(top, Number(s.id) || 0); else break; return top; }
  const cr = CARD_RULES[scenario.id];
  if (cr?.maxStageByBranch) {
    const br = node?.branch && Object.prototype.hasOwnProperty.call(cr.maxStageByBranch, node.branch) ? cr.maxStageByBranch[node.branch] : cr.maxStageByBranch.default;
    if (Number.isFinite(br)) return br;
  }
  const r = cr?.maxStageByVariant?.[variant];
  return Number.isFinite(r) ? r : null;
}

export function validateScenario(scenario) {
  if (!scenario || typeof scenario !== "object") {
    throw new ScenarioError("Plik scenariusza jest pusty albo nie jest obiektem JSON.");
  }
  for (const key of ["id", "version", "title", "status", "startNodeId", "dispatch", "paramSchema", "nodes"]) {
    if (scenario[key] == null) {
      throw new ScenarioError(`Brak wymaganego pola „${key}”.`);
    }
  }
  if (!(typeof scenario.dispatch === "string" && scenario.dispatch.trim()) && (!scenario.dispatch?.title || !scenario.dispatch?.text)) {
    throw new ScenarioError("Pole „dispatch” musi mieć title i text.");
  }
  if (!Array.isArray(scenario.paramSchema) || scenario.paramSchema.length === 0) {
    throw new ScenarioError("„paramSchema” musi być niepustą tablicą.");
  }
  const paramIds = new Set();
  for (const p of scenario.paramSchema) {
    if (!p?.id || !p?.label) {
      throw new ScenarioError("Każde pole paramSchema wymaga id i label.");
    }
    if (paramIds.has(p.id)) {
      throw new ScenarioError(`Zduplikowane id parametru: ${p.id}.`);
    }
    if (p.favorable != null) {
      const fav = p.favorable;
      const tv = (fav && typeof fav === "object") ? fav.toward : fav;
      const range = Array.isArray(tv) && tv.length === 2 && Number.isFinite(Number(tv[0])) && Number.isFinite(Number(tv[1]));
      if (!(tv === "up" || tv === "down" || range)) throw new ScenarioError(`paramSchema „${p.id}”: favorable musi być { toward: [min, max] } albo { toward: "up"|"down" } (dopuszczalny skrót "up"/"down").`);
      const comp = (fav && typeof fav === "object" && fav.component) || p.component;
      if (comp != null && comp !== "systolic" && comp !== "diastolic") throw new ScenarioError(`paramSchema „${p.id}”: favorable.component „${comp}” — dozwolone: systolic, diastolic.`);
    }
    paramIds.add(p.id);
  }
  if (scenario.assessmentSchema != null) {
    if (!Array.isArray(scenario.assessmentSchema)) throw new ScenarioError("„assessmentSchema” musi być tablicą (wyniki oceny spoza monitora, np. AVPU).");
    for (const a of scenario.assessmentSchema) {
      if (!a?.id || !a?.label) throw new ScenarioError("Każde pole assessmentSchema wymaga id i label.");
      if (paramIds.has(a.id)) throw new ScenarioError(`assessmentSchema: id „${a.id}” jest już w paramSchema (parametr monitora).`);
      paramIds.add(a.id);
    }
  }
  const mode = scenario.courseVariants?.assignmentMode;
  if (mode != null && !["randomAtStart", "fixed"].includes(mode)) throw new ScenarioError(`courseVariants.assignmentMode „${mode}” — dozwolone: randomAtStart, fixed.`);
  const md = scenario.engineRules?.monitorDelayAfterOxygenSec;
  if (md != null && !(Number.isFinite(md.value) && md.value >= 0)) throw new ScenarioError("engineRules.monitorDelayAfterOxygenSec.value musi być liczbą ≥ 0 (sekundy).");
  // karta 09 v0.3.0 (2026-12-13): flaga jest logiczna; zdanie opisujące regułę jest osobno w partialMissingInKrok1And1bRule (tylko opis)
  const pmf = scenario.engineRules?.stepOmission?.partialMissingInKrok1And1b;
  if (pmf != null && typeof pmf !== "boolean") throw new ScenarioError("engineRules.stepOmission.partialMissingInKrok1And1b musi być wartością logiczną (true = jeden błąd na każdą brakującą grupę wymaganą, false = jeden błąd za krok).");
  const pam = scenario.engineRules?.paramsAfterMerge;
  if (pam?.mode != null && !["closestToFavorable", "bestFavorableTrend"].includes(pam.mode)) {
    throw new ScenarioError(`engineRules.paramsAfterMerge.mode „${pam.mode}” — dozwolone: closestToFavorable, bestFavorableTrend.`);
  }
  if (pam?.tieBreak != null && !["laterDrug", "earlierDrug", "laterAction", "earlierAction"].includes(pam.tieBreak)) {
    throw new ScenarioError(`engineRules.paramsAfterMerge.tieBreak „${pam.tieBreak}” — dozwolone: laterDrug, earlierDrug, laterAction, earlierAction.`);
  }
  const nodes = scenario.nodes;
  if (typeof nodes !== "object" || Array.isArray(nodes)) {
    throw new ScenarioError("„nodes” musi być obiektem-mapą.");
  }
  if (!nodes[scenario.startNodeId]) {
    throw new ScenarioError(`Brak węzła startowego „${scenario.startNodeId}”.`);
  }
  if (!isPlayable(nodes[scenario.startNodeId])) {
    throw new ScenarioError(`Węzeł startowy musi być krokiem (${PLAYABLE_TYPES.join(", ")}), a ma type „${nodes[scenario.startNodeId].type}”.`);
  }

  const ids = Object.keys(nodes);
  for (const key of ids) {
    const node = nodes[key];
    if (!node || node.id !== key) {
      throw new ScenarioError(`Węzeł „${key}” musi mieć id identyczne z kluczem.`);
    }
    if (!isPlayable(node) && node.type !== "end") {
      throw new ScenarioError(`Węzeł „${key}”: nieznany type „${node.type}” (dozwolone: ${PLAYABLE_TYPES.join(", ")}, end).`);
    }
    // od karty 09: decyzja może mieć zamiast description parę situation + question
    if (!node.description && !node.question) {
      throw new ScenarioError(`Węzeł „${key}” wymaga pola description (albo question).`);
    }
    if (node.type === "end") continue;

    if (node.timeLimitSec == null) {
      // krok bez licznika dozwolony tylko jawnie (limit czasu do ustalenia przez recenzenta) — limitu nie wymyślamy
      if (node.timeLimitMissing !== true) {
        throw new ScenarioError(`Węzeł „${key}” wymaga timeLimitSec > 0 albo timeLimitSec: null z timeLimitMissing: true.`);
      }
    } else {
      const limit = Number(node.timeLimitSec);
      if (!Number.isFinite(limit) || limit <= 0) {
        throw new ScenarioError(`Węzeł „${key}” wymaga timeLimitSec > 0 (albo null z timeLimitMissing: true).`);
      }
    }
    if (!node.timeoutNext || !nodes[node.timeoutNext]) {
      throw new ScenarioError(`Węzeł „${key}”: timeoutNext wskazuje nieistniejący węzeł.`);
    }
    if (isInteractive(node)) {
      const errs = validateInteractive(node, scenario);
      if (errs.length) throw new ScenarioError(errs.length > 1 ? `${errs[0]} (i ${errs.length - 1} innych błędów)` : errs[0]);
      continue;
    }
    {
      const am = validateAfterMaps(node);
      if (am.length) throw new ScenarioError(am[0]);
    }
    if (!Array.isArray(node.options) || node.options.length < 1) {
      throw new ScenarioError(`Węzeł „${key}” musi mieć co najmniej jedną opcję.`);
    }
    if (node.options.length > 4) {
      throw new ScenarioError(`Węzeł „${key}” ma więcej niż 4 opcje (maks. 4 na ekranie).`);
    }
    const optIds = new Set();
    for (const opt of node.options) {
      if (!opt?.id || !opt?.label || !opt?.next) {
        throw new ScenarioError(`Węzeł „${key}”: opcja wymaga id, label i next.`);
      }
      if (optIds.has(opt.id)) {
        throw new ScenarioError(`Węzeł „${key}”: zduplikowane id opcji „${opt.id}”.`);
      }
      optIds.add(opt.id);
      if (!nodes[opt.next]) {
        throw new ScenarioError(`Węzeł „${key}”, opcja „${opt.id}”: next „${opt.next}” nie istnieje.`);
      }
      if (typeof opt.correct !== "boolean" || typeof opt.critical !== "boolean") {
        throw new ScenarioError(`Węzeł „${key}”, opcja „${opt.id}”: correct i critical muszą być boolean.`);
      }
      if (typeof opt.explanation !== "string" || typeof opt.source !== "string") {
        throw new ScenarioError(`Węzeł „${key}”, opcja „${opt.id}”: explanation i source są wymagane.`);
      }
      if (opt.critical && opt.correct) {
        throw new ScenarioError(`Węzeł „${key}”, opcja „${opt.id}”: opcja nie może być jednocześnie poprawna i krytyczna.`);
      }
      for (const [v, g] of Object.entries(opt.gradeByVariant || {})) {
        if (!sev(g?.grade)) throw new ScenarioError(`Węzeł „${key}”, opcja „${opt.id}”: gradeByVariant.${v} ma nieznaną ocenę „${g?.grade}”.`);
      }
    }
  }
  for (const [key, node] of Object.entries(nodes)) {
    if (node?.variantParamsOverStage == null) continue;
    const v = node.variantParamsOverStage;
    if (!Array.isArray(v) || !v.length || !v.every((k) => typeof k === "string" && k)) throw new ScenarioError("Węzeł „" + key + "”: variantParamsOverStage musi być niepustą listą nazw parametrów.");
    if (!node.paramsByVariant || typeof node.paramsByVariant !== "object") throw new ScenarioError("Węzeł „" + key + "”: variantParamsOverStage wymaga pola paramsByVariant.");
  }
  const lad = scenario.deteriorationLadder;
  if (lad != null) {
    if (!Array.isArray(lad.stages) || !lad.stages.length) throw new ScenarioError("deteriorationLadder.stages musi być niepustą tablicą.");
    for (const st of lad.stages) {
      if (st.node != null && !nodes[st.node]) throw new ScenarioError(`deteriorationLadder: etap ${st.id} wskazuje nieistniejący węzeł „${st.node}”.`);
    }
    for (const [k2, v] of Object.entries(lad.transitions || {})) {
      if (!Number.isFinite(v) || v > 0) throw new ScenarioError(`deteriorationLadder.transitions.${k2} musi być liczbą ≤ 0.`);
    }
  }
  return true;
}

/** Ostatni etap drabiny z węzłem (NZK). */
function arrestStage(scenario) {
  const st = scenario.deteriorationLadder?.stages || [];
  const f = [...st].reverse().find((x) => x.node);
  if (f) return f;
  const r = CARD_RULES[scenario?.id]?.arrestStage;
  return r && st.some((x) => Number(x.id) === r.id) && scenario.nodes?.[r.node] ? { ...st.find((x) => Number(x.id) === r.id), node: r.node } : null;
}

/**
 * @param {object} scenario już zwalidowany albo nie (walidacja w konstruktorze)
 * @param {{ now?: () => number, variant?: "A"|"B", restore?: object }} [options]
 *   variant — wariant przebiegu (karta 09: courseVariants A/B); deterministyczny, podawany z zewnątrz.
 */
export function createEngine(scenario, options = {}) {
  assertScenarioCompatibility(scenario);
  validateScenario(scenario);
  const nowFn = options.now || (() => Date.now());
  const EXT = isExtended(scenario); // format rozszerzony (karta 09+); karty 01–08 idą starą ścieżką bez zmian
  const HIDDEN = hasHiddenMonitor(scenario);
  const ladder = scenario.deteriorationLadder || null;
  const transitions = transitionsOf(scenario);
  const schema = stateSchema(scenario); // parametry monitora + wyniki oceny spoza monitora (AVPU)
  const monitorDelaySec = (() => { const v = scenario.engineRules?.monitorDelayAfterOxygenSec?.value; return options.monitorDelay === false ? 0 : Number.isFinite(v) && v > 0 ? v : 0; })();

  let phase = "briefing"; // briefing | decision | debrief
  let nodeId = scenario.startNodeId;
  let enteredAt = 0;
  let startedAt = null;
  let finishedAt = null;
  let history = [];
  let hadCritical = false;
  let aborted = false;
  let criticalEnded = false; // scenariusz zakończony od razu po błędzie krytycznym (wersja mieszana)
  let lastParams = collectParams(scenario.nodes[scenario.startNodeId], {});
  let pausedAt = null; // znacznik czasu pauzy (zegar stoi)
  let pauses = []; // { nodeId, remainingMs, reason, durationMs }
  // --- format rozszerzony ---
  // wariant przebiegu: wymuszony (opcja/URL ?wariant=) → losowany raz na start podejścia (courseVariants.assignmentMode = randomAtStart) → A
  const forcedVariant = options.variant === "A" || options.variant === "B" ? options.variant : null;
  const randomVariant = !forcedVariant && scenario.courseVariants?.assignmentMode === "randomAtStart";
  let variantMode = forcedVariant ? "forced" : randomVariant ? "random" : "fixed";
  let variant = forcedVariant || (randomVariant ? ((options.random || Math.random)() < 0.5 ? "A" : "B") : "A");
  let hold = null; // opóźnienie monitora po zatwierdzeniu tlenu: { ms, params } — wartości sprzed ustawienia do upływu czasu w kroku
  let stage = 0; // etap drabiny pogorszenia (0 = wyjściowy)
  let arrested = false; // NZK (ostatni etap drabiny)
  let patient = {}; // stan rzeczywisty pacjentki (także parametry jeszcze niezmierzone)
  let revealed = new Set(); // parametry odsłonięte pomiarem — widoczne do końca scenariusza
  let frozen = {}; // ponowna ocena: ostatni pomiar widoczny, nowy stan ukryty do ponownego pomiaru
  let work = emptyWork(); // interakcje w bieżącym kroku
  let pendingLater = null; // { params, due } — efekt opóźniony (paramsLater)
  let carry = null; // v5.2: { stage, values: { pole: {value, trend} } } — wartości z paramsAfterCombos[].carryForward utrzymywane w kolejnych węzłach (zapisywane w ext)

  function emptyWork() {
    return { started: {}, clicked: [], taps: [], checked: [], choices: {}, schema: null, device: null, flow: null, drugs: [], firstActiveMs: null };
  }

  function collectParams(node, previous) {
    const next = { ...previous };
    if (!node?.params) return next;
    for (const field of scenario.paramSchema) {
      if (Object.prototype.hasOwnProperty.call(node.params, field.id)) {
        next[field.id] = normalizeParam(node.params[field.id]);
      } else if (!next[field.id]) {
        next[field.id] = { value: "—", example: false, trend: "none" };
      }
    }
    return next;
  }

  function currentNode() {
    return scenario.nodes[nodeId];
  }
  function elapsed(at = nowFn()) {
    if (phase !== "decision") return 0;
    return Math.max(0, (pausedAt ?? at) - enteredAt);
  }

  function remainingMs(at = nowFn()) {
    if (phase !== "decision") return 0;
    if (pausedAt != null) at = pausedAt;
    const node = currentNode();
    if (!isPlayable(node)) return 0;
    if (isUnlimited(node)) return Infinity; // krok bez limitu: licznik nie biegnie, timeout nie występuje
    const limitMs = node.timeLimitSec * 1000;
    return Math.max(0, limitMs - (at - enteredAt));
  }

  /* ---------- format rozszerzony: stan pacjentki ---------- */
  function ladderStage(n) {
    return (ladder?.stages || []).find((x) => Number(x.id) === n) || null;
  }
  function driftTicks(node, el) {
    const det = node?.deterioration;
    if (!det?.everySec) return 0;
    const idleEnd = work.firstActiveMs ?? Infinity;
    return Math.floor(Math.min(el, idleEnd) / (det.everySec * 1000));
  }
  /** backgroundDrift: po startsAfterSec bez rozpoczętego pomiaru z grupy „missingCritical” ukryte parametry się pogarszają. */
  function backgroundTriggered(node, el) {
    const bg = node?.backgroundDrift;
    if (!bg || el < (Number(bg.startsAfterSec) || 0) * 1000) return false;
    const watch = new Set((node.groups || []).filter((g) => g.missingCritical).map((g) => g.id));
    const limit = (Number(bg.startsAfterSec) || 0) * 1000;
    return !(node.actions || []).some((a) => watch.has(a.group) && work.started[a.id] != null && work.started[a.id] < limit);
  }
  function livePatient(at = nowFn()) {
    const node = currentNode();
    if (phase !== "decision" || !node) return patient;
    const el = elapsed(at);
    let p = patient;
    if (backgroundTriggered(node, el)) p = overlay(p, node.backgroundDrift.paramsAfter, schema);
    return applyDrift(p, node.deterioration, driftTicks(node, el));
  }
  function displayParams(at = nowFn()) {
    if (!EXT) return lastParams;
    const elHold = elapsed(at);
    const heldLive = hold && phase === "decision" && elHold < hold.ms;
    const baseLive = livePatient(at);
    const live = heldLive ? hold.params : (hold?.after && phase === "decision" ? overlay(baseLive, hold.after, schema) : baseLive);
    const node = currentNode();
    const now = new Set(revealed);
    const fresh = new Set();
    if (phase === "decision" && node?.type === "assessment") {
      assessmentState(node, work, elapsed(at)).revealedKeys.forEach((k) => { now.add(k); fresh.add(k); });
    }
    const out = {};
    for (const f of schema) {
      if (HIDDEN && !now.has(f.id)) out[f.id] = { value: "nie zmierzono", trend: "none", measured: false };
      else if (frozen[f.id] && !fresh.has(f.id)) out[f.id] = { ...frozen[f.id], measured: true, stale: true };
      else out[f.id] = { ...(live[f.id] || { value: "—", trend: "none" }), measured: true };
    }
    return out;
  }

  /** v5.2: nakłada utrzymywane wartości (carry) na stan wchodzący do węzła. Zdarzenie kliniczne = paramsAfter poprzedniego kroku, FAKTYCZNIE nałożone na ten węzeł, ma dla pola wartość INNĄ niż baza
   *  węzła, z którego wychodzimy (paramsByVariant[wariant] ?? params) — wtedy pole wypada z carry i obowiązuje wartość zdarzenia. Gdy carry nie zostaje żadnego pola, carry = null. */
  function applyCarry(p, pa, src) {
    if (!carry) return p;
    const baseP = src ? (src.paramsByVariant?.[variant] ?? src.params) : null;
    let out = p;
    for (const f of Object.keys(carry.values)) {
      const ev = pa && pa[f] && String(normalizeParam(pa[f]).value) !== String(baseP?.[f] ? normalizeParam(baseP[f]).value : "");
      if (ev) delete carry.values[f]; else out = overlay(out, { [f]: carry.values[f] }, schema);
    }
    if (!Object.keys(carry.values).length) carry = null;
    return out;
  }

  function enterNode(nextId, at, { paramsAfter = null, viaArrest = false, prevDisplay = null, genericAfter = false, monitorDelay = 0, holdParams = null, carryCheck = false } = {}) {
    const srcNode = currentNode(); // węzeł, z którego wychodzimy (baza do wykrycia zdarzenia w applyCarry)
    nodeId = nextId;
    work = emptyWork();
    frozen = {};
    hold = null;
    const prevPatient = patient; // stan z końca poprzedniego kroku (to widział gracz na monitorze)
    const node = currentNode();
    if (!node || node.type === "end") {
      if (paramsAfter) patient = overlay(patient, paramsAfter, schema);
      phase = "debrief";
      finishedAt = at;
      enteredAt = 0;
      return;
    }
    if (viaArrest) {
      patient = overlay(overlay(patient, ladderStage(arrestStage(scenario)?.id)?.params, schema), node.params, schema);
    } else {
      patient = overlay(patient, node.paramsByVariant?.[variant] ?? node.params, schema);
      const st = ladderStage(stage);
      if (stage >= 1 && !arrested && !isAlsNode(node) && st && typeof st.params === "object") patient = overlay(patient, st.params, schema);
      // Ogólny mechanizm (sterowany JSON): pole kroku variantParamsOverStage: ["bol", ...] — po nałożeniu parametrów etapu drabiny
      // wymienione parametry wracają do wartości paramsByVariant[wariant] tego kroku (tylko gdy krok ma je dla tego wariantu). Bez tego pola zachowanie bez zmian.
      const vp = node.paramsByVariant?.[variant];
      const overStage = Array.isArray(node.variantParamsOverStage) && stage >= 1 && !arrested && !isAlsNode(node) && vp;
      if (overStage) { const pick = {}; for (const k of node.variantParamsOverStage) if (vp[k] != null) pick[k] = vp[k]; if (Object.keys(pick).length) patient = overlay(patient, pick, schema); }
      // TODO(po scaleniu JSON karty 10 z "variantParamsOverStage": ["bol"] w krok-2r): usunąć poniższy tymczasowy wyjątek.
      // TYMCZASOWY fallback — decyzja Pawła (pytanie 3, 15.12): karta 10, wariant B, krok-2r — NRS z paramsByVariant.B.bol (6), a nie z etapu 2 (9). Tylko bol; AVPU otwarte.
      // Działa tylko, dopóki krok nie ma pola variantParamsOverStage (wtedy decyduje wyłącznie pole).
      if (!Array.isArray(node.variantParamsOverStage) && scenario.id === "kolka-01" && variant === "B" && node.id === "krok-2r" && stage >= 1 && node.paramsByVariant?.B?.bol) patient = overlay(patient, { bol: node.paramsByVariant.B.bol }, schema);
      // wariant B: parametry poprawnej opcji bez wersji dla B (paramsAfterVariantB / gradeByVariant) nie nadpisują paramsByVariant.B węzła
      const afterApplied = !(genericAfter && node.paramsByVariant?.[variant]);
      if (afterApplied) patient = overlay(patient, paramsAfter, schema);
      // P09-26 (engineRules.monitorDelayAfterOxygenSec): efekt ustawienia tlenu widać na monitorze dopiero po opóźnieniu
      if (monitorDelay > 0 && paramsAfter) hold = { ms: monitorDelay * 1000, params: holdParams || prevPatient, after: paramsAfter, totalSec: monitorDelay };
      if (carryCheck) patient = applyCarry(patient, afterApplied ? paramsAfter : null, srcNode); // v5.2: po paramsAfter, PRZED paramsLater (efekt opóźniony jest zdarzeniem i wygrywa)
      if (pendingLater && history.length >= pendingLater.due) { patient = overlay(patient, pendingLater.params, schema); pendingLater = null; }
    }
    if (HIDDEN && node.monitorHidden && prevDisplay) {
      // Build 95: pole zmienione przez paramsAfter poprzedniego kroku nie zostaje jako poprzedni pomiar.
      // Monitor pokazuje nowa wartosc od razu. Opoznienie monitorDelayAfterOxygenSec dotyczy tylko tlenu.
      const changedByAfter = new Set(paramsAfter && typeof paramsAfter === "object" ? Object.keys(paramsAfter) : []);
      for (const a of node.actions || []) for (const k of a.reveals || []) if (revealed.has(k) && prevDisplay[k]?.measured && !changedByAfter.has(k)) frozen[k] = { value: prevDisplay[k].value, trend: "none" };
    }
    phase = "decision";
    enteredAt = at;
  }


  /**
   * Przyczyny błędu krytycznego w kroku interaktywnym — do rozstrzygnięcia criticalOutcome i do tekstu wyjaśnienia.
   * Zwraca [{ key, obj, error }].
   */
  function interactiveCriticalCauses(node, step, timedOut) {
    const out = [];
    if (timedOut) out.push({ key: "timeout", obj: node.timeout || null, error: null });
    for (const e of step.errors || []) {
      if (e.severity !== "krytyczny") continue;
      let key = "pominiecie", obj = null;
      if (node.type === "drugSelection") {
        if (e.kind === "skip") { key = "noSelection"; obj = node.noSelection || null; }
        else if (e.kind === "drug") { key = e.id; obj = (node.items || []).find((x) => x.id === e.id) || null; }
        else if (e.kind === "dose") {
          key = e.id; const [iid, did] = String(e.id).split(":");
          const it = (node.items || []).find((x) => x.id === iid);
          obj = it?.doseStep?.options?.find((o) => o.id === did) || null;
        } else if (e.kind === "group") { key = "brak-grupy:" + e.id; obj = (node.groups || []).find((g) => g.id === e.id) || null; }
      } else if (node.type === "oxygenTherapy") {
        const dev = (node.devices || []).find((d) => d.id === work.device) || null;
        const band = dev ? bandForSafe(dev, work.flow) : null;
        if (band && (band.severity === "krytyczny")) { key = `flow:${dev.id}:${band.min}-${band.max}`; obj = band; }
        else if (dev) { key = "dev:" + dev.id; obj = dev; }
      } else if (e.kind === "choice") {
        key = e.id; const [iid, oid] = String(e.id).split("/");
        const it = (node.items || []).find((x) => x.id === iid);
        obj = it?.choiceStep?.options?.find((o) => o.id === oid) || null;
      } else if (e.kind === "missing" || e.kind === "distractor") {
        key = e.id; const list = node.type === "handover" ? node.elements : node.items;
        obj = (list || []).find((x) => x.id === e.id) || null;
      } else if (e.kind === "schema") {
        obj = (node.schemaOptions || []).find((x) => x.id === work.schema) || null; key = "schema:" + (work.schema || "");
      } else if (e.kind === "group") { key = "brak-grupy:" + e.id; obj = (node.groups || []).find((g) => g.id === e.id) || null; }
      if (e.kind === "skip") {
        // Pominięcie całego kroku: criticalOutcome z node.scoring, a gdy go nie ma — z pominiętych grup (node.scoring.criticalOutcome, karty od 29.12).
        if (node.scoring?.criticalOutcome) obj = node.scoring;
        else {
          const miss = (node.groups || []).filter((g) => (e.missing || []).includes(g.id) && g.criticalOutcome);
          if (miss.length) {
            for (const g of miss) out.push({ key: "brak-grupy:" + g.id, obj: g, error: e });
            continue;
          }
        }
      }
      out.push({ key, obj, error: e });
    }
    return out;
  }
  function bandForSafe(dev, flow) {
    const f = Number(flow);
    return (dev.flowBands || []).find((b) => (Array.isArray(b.values) ? b.values.includes(f) : f >= b.min && f <= b.max)) || null;
  }

  /** Teksty wyjaśnienia błędu krytycznego — wyłącznie z pól JSON (explanation / feedback / debrief / source). */
  function criticalTexts(step, causes) {
    const texts = [];
    const sources = [];
    const addT = (t) => { if (typeof t === "string" && t.trim() && !texts.includes(t.trim())) texts.push(t.trim()); };
    const addS = (t) => {
      if (typeof t === "string" && t.trim() && !sources.includes(t.trim())) sources.push(t.trim());
      else if (Array.isArray(t)) t.forEach(addS);
    };
    for (const c of causes) {
      const o = c.obj || {};
      const e = c.error || {};
      const before = texts.length;
      addT(o.debrief); addT(o.feedback); addT(e.explanation); addT(o.explanation); addT(o.deviceExplanation);
      if (texts.length === before && typeof e.label === "string") addT(e.label);
      addS(o.source); addS(o.sources); addS(e.source); addS(o.deviceSource);
    }
    if (!texts.length) addT(step.explanation);
    if (!sources.length) addS(step.source);
    return { explanations: texts, sources };
  }

  /** Po zapisie kroku: domyślnie "continue" (scenariusz idzie dalej, wynik „Nie zaliczono”); "end" kończy od razu. */
  function applyCriticalOutcome(step, causes, at) {
    if (!step.critical) return false;
    const outcome = criticalOutcomeFor(scenario.id, scenario.cardId, step.nodeId, causes.map(({ key, obj }) => ({ key, obj })));
    const t = criticalTexts(step, causes);
    Object.assign(step, { criticalOutcome: outcome, criticalExplain: t.explanations, criticalSources: t.sources });
    if (outcome !== "end") return false;
    criticalEnded = true;
    phase = "debrief";
    finishedAt = at;
    enteredAt = 0;
    return true;
  }

  /** Zapis kroku w formacie rozszerzonym + drabina + przejście dalej. */
  function completeExtended(step, res, at, flags = {}) {
    const node = currentNode();
    const el = elapsed(at);
    const prevDisplay = displayParams(at);
    if (work.firstActiveMs == null) work.firstActiveMs = el;
    // Timeout: jedna kara. Zwłoka i pogorszenie w tle nie dodają się ani do stageDelta, ani do stanu pacjentki.
    const timedOut = Boolean(step.timedOut);
    const ticks = timedOut ? 0 : driftTicks(node, el);
    if (!timedOut) patient = livePatient(at); // zwłoka i pogorszenie w tle zostają w stanie pacjentki
    if (node.type === "assessment") assessmentState(node, work, el).revealedKeys.forEach((k) => revealed.add(k));
    const driftDelta = Math.floor(ticks / DRIFT_TICKS_PER_STAGE) * (Number(transitions.bezczynnoscCoEverySec) || 0);
    let delta = (Number(res.stageDelta) || 0) + driftDelta;
    if (timedOut) {
      const omittedCritical = (step.errors || []).some((e) => e.severity === "krytyczny" && ["skip", "group", "missing"].includes(e.kind));
      if (omittedCritical && delta < -2) delta = -2;
      step.timeBonus = 0;
      // Ujemne punkty nie sumują się: zachowujemy jedną wartość, nie gorszą niż -2 przy krytycznym pominięciu.
      if (omittedCritical && Number(step.points) < -2) step.points = -2;
      if (step.nodeType) step.nonCriticalErrors = step.critical ? 0 : Math.min(1, Number(step.nonCriticalErrors) || 0);
    }
    if (!ladder || arrested || isAlsNode(node)) delta = 0;
    const stageBefore = stage;
    if (delta < 0) stage = Math.min(arrestStage(scenario)?.id ?? 3, stage - delta);
    const cap = maxStageFor(scenario, variant, node); // karta 10/11: limit etapu drabiny dla wariantu lub gałęzi
    if (cap != null && stage > cap) stage = Math.max(stageBefore, cap);
    // Clamp (29.12): drabina pogorszenia nie wprowadza do NZK przez sumowanie stageDelta.
    // Etap zatrzymuje się na etapie przed NZK; do nzk-1 prowadzi tylko criticalOutcome "nzk" albo jawne przejście w danych.
    const arrC = arrestStage(scenario);
    if (ladder && arrC && !arrested && !isAlsNode(node) && stage >= arrC.id) {
      const clamped = Math.max(stageBefore, arrC.id - 1);
      if (clamped < stage) { step.stageClampedFrom = stage; stage = clamped; }
    }
    // K12 nie ma węzła NZK, ale jej etap 3 także oznacza zatrzymanie krążenia.
    // Suma błędów DALEJ zatrzymuje się na etapie 2 również w tej karcie.
    if (ladder && !arrC && ladder.stages.some((x) => Number(x.id) >= 3) &&
        !arrested && !isAlsNode(node) && stage > 2) {
      step.stageClampedFrom = stage;
      stage = Math.max(stageBefore, 2);
    }
    Object.assign(step, { als: isAlsNode(node), stageBefore, stageAfter: stage, stageDelta: delta, driftTicks: ticks, variant, ...(flags.arrestMidStep ? { arrestMidStep: true } : {}) });
    history = [...history, step];
    if (step.critical) hadCritical = true;
    if (step.critical && applyCriticalOutcome(step, step.__causes || [], at)) { delete step.__causes; return; }
    delete step.__causes;
    if (res.paramsLater) pendingLater = { params: res.paramsLater, due: history.length + 1 };
    let nextId = res.next;
    let viaArrest = false;
    const arr = arrestStage(scenario);
    // criticalOutcome "nzk": po zakończeniu kroku przejście do nzk-1 tej karty (jeśli karta ma taki węzeł i nie jest już w gałęzi NZK).
    const nzkNode = scenario.nodes?.["nzk-1"];
    if (step.critical && step.criticalOutcome === "nzk" && nzkNode && !arrested && !isAlsNode(node)) {
      arrested = true; viaArrest = true;
      if (arr) stage = arr.id;
      nextId = "nzk-1";
      step.nzkRedirect = true;
    }
    if (ladder && arr && !arrested && (stage >= arr.id || nextId === arr.node)) { arrested = true; viaArrest = true; stage = arr.id; nextId = arr.node; }
    // v5.2 carryForward: nowy carry tworzy tylko krok z pasującą kombinacją (res.carryForward = null przy timeout/błędzie/braku decyzji) i bez NZK;
    // wzrost etapu drabiny albo NZK kasuje istniejący carry; w pozostałych przypadkach węzeł sprawdza zdarzenie (carryCheck)
    let carryCheck = false;
    // P09-61 (odpowiedź House'a, 15.12): carry powstaje tylko, gdy w chwili rozliczenia kroku etap pogorszenia = 0; przy etapie >= 1 pacjentka dostaje zwykłe wartości etapu
    if (res.carryForward && !viaArrest && !arrested && stage === 0) carry = { stage, values: { ...res.carryForward } };
    else if (res.carryForward && stage !== 0) carry = null;
    else if (carry) { if (viaArrest || arrested || stage > carry.stage) carry = null; else carryCheck = true; }
    let delaySec = 0, holdParams = null;
    const spill = scenario.engineRules?.monitorDelayAfterOxygenSec?.spillToNextStepIfClosedEarly !== false;
    if (node.type === "oxygenTherapy" && !res.incomplete && monitorDelaySec && !viaArrest && spill) {
      if (hold && el < hold.ms) { delaySec = (hold.ms - el) / 1000; holdParams = hold.params; }
    }
    enterNode(nextId, at, { carryCheck, paramsAfter: viaArrest ? null : res.paramsAfter, viaArrest, prevDisplay, genericAfter: variant === "B" && step.correct && !res.variantSpecific, monitorDelay: delaySec, holdParams });
  }

  function gradeVariant(opt) {
    const g = opt.gradeByVariant?.[variant];
    if (!g) return opt;
    const s = sev(g.grade);
    return { ...opt, correct: s === "poprawna", critical: s === "krytyczny", grade: g.grade, stageDelta: g.stageDelta ?? opt.stageDelta, paramsAfter: g.paramsAfter ?? afterFor(opt, variant) };
  }

  function buildStep({ option, timedOut, at }) {
    const node = currentNode();
    const rem = timedOut ? 0 : remainingMs(at);
    const decisionMs = timedOut ? (Number(node.timeLimitSec) || 0) * 1000 : Math.max(0, at - enteredAt);
    const scored = scoreDecision(option, {
      remainingMs: rem,
      timeLimitSec: node.timeLimitSec ?? 0,
      timedOut,
    });
    const critical = Boolean(option.critical) || isCriticalGrade(option.grade);
    return {
      nodeId: node.id,
      nodeDescription: node.description || node.question,
      optionId: timedOut ? "timeout" : option.id,
      optionLabel: timedOut ? "Brak decyzji (upłynął limit czasu)" : option.label,
      timedOut: Boolean(timedOut),
      correct: Boolean(option.correct) && !timedOut,
      critical,
      decisionMs,
      points: critical ? 0 : scored.points,
      timeBonus: critical ? 0 : scored.timeBonus,
      explanation: option.explanation || "",
      source: option.source || "",
      params: EXT ? displayParams(at) : { ...lastParams },
      maxPoints: nodeMaxScore(node),
    };
  }

  function goTo(nextId, at) {
    nodeId = nextId;
    const node = currentNode();
    lastParams = collectParams(node, lastParams);
    if (!node || node.type === "end") {
      phase = "debrief";
      finishedAt = at;
      enteredAt = 0;
      return;
    }
    phase = "decision";
    enteredAt = at;
  }

  function applyChoice(option, { timedOut, at }) {
    if (phase !== "decision") return;
    const node = currentNode();
    if (EXT) {
      const o = timedOut ? option : gradeVariant(option);
      const step = buildStep({ option: o, timedOut, at });
      step.nonCriticalErrors = !step.correct && !step.critical && !timedOut ? 1 : 0;
      let nextId = timedOut ? nextOf(node, variant, true) : o.next;
      if (!timedOut && o.critical && PASS_RULE.criticalEndsScenario === false
        && scenario.nodes[nextId]?.type === "end" && isPlayable(scenario.nodes[node.timeoutNext])) nextId = node.timeoutNext;
      const severity = timedOut ? null : o.critical ? "krytyczny" : !o.correct ? "niekrytyczny" : null;
      const stageDelta = timedOut ? (Number.isFinite(node.timeout?.stageDelta) ? node.timeout.stageDelta : transitions.timeout)
        : Number.isFinite(o.stageDelta) ? o.stageDelta : deltaFor(severity, transitions);
      const paramsAfter = timedOut ? afterFor(node.timeout, variant) : afterFor(o, variant);
      const variantSpecific = Boolean(option.gradeByVariant?.[variant] || hasVariantAfter(option, variant));
      step.__causes = [{ key: timedOut ? "timeout" : o.id, obj: timedOut ? (node.timeout || null) : o, error: null }];
      completeExtended(step, { next: nextId, stageDelta, paramsAfter, paramsLater: timedOut ? null : o.paramsLater || null, variantSpecific }, at);
      return;
    }
    const step = buildStep({ option, timedOut, at });
    history = [...history, step];
    if (step.critical) hadCritical = true;
    if (step.critical && applyCriticalOutcome(step, [{ key: timedOut ? "timeout" : option.id, obj: timedOut ? (node.timeout || null) : option, error: null }], at)) return;
    let nextId = timedOut ? currentNode().timeoutNext : option.next;
    // criticalEndsScenario: false → opcja krytyczna nie przerywa scenariusza (przeskok do węzła końcowego zamieniamy na następny krok)
    if (!timedOut && option.critical && PASS_RULE.criticalEndsScenario === false
      && scenario.nodes[nextId]?.type === "end" && scenario.nodes[currentNode().timeoutNext]?.type === "decision") {
      nextId = currentNode().timeoutNext;
    }
    goTo(nextId, at);
  }

  /** drugSelection: podana pozycja z setsVariant (karta 10: lp-30 metamizol → B) ustawia wariant przebiegu PRZED wyznaczeniem następnego węzła. */
  function applyVariantChoice(node) {
    if (node?.type !== "drugSelection") return null;
    for (const d of work.drugs || []) {
      const it = (node.items || []).find((i) => i.id === d.itemId);
      if (!it || !(it.setsVariant === "A" || it.setsVariant === "B")) continue;
      if (needsDose(it) && !d.doseId) continue;
      variant = it.setsVariant; variantMode = "choice";
      return it;
    }
    return null;
  }

  /**
   * Krok leków bez `source` na węźle (np. Karta 04 v2.0 krok-5 i krok-7): źródło do omówienia bierzemy z podanych ampułek
   * (źródło wybranej dawki, a gdy go nie ma — źródło ampułki). Bez tego omówienie pokazywało zastępczy znacznik „[źródło]”.
   */
  function drugSourcesOf(node, res) {
    if (node?.type !== "drugSelection" || !Array.isArray(node.items)) return "";
    const out = [];
    for (const g of res?.details?.given || []) {
      const it = node.items.find((x) => x.id === g.id);
      if (!it) continue;
      const dose = g.dose ? it.doseStep?.options?.find((o) => o.label === g.dose) : null;
      const src = dose?.source || it.source;
      if (typeof src === "string" && src.trim() && !out.includes(src)) out.push(src);
    }
    return out.join(" · ");
  }

  /** Wpisy informacyjne do omówienia, oddzielone od błędów i punktacji. */
  function consideredDrugs(node, current, timedOut) {
    const out = [];
    const items = node.items || [];
    const selected = current.drugs || [];
    const add = (it, kind) => {
      if (!it || it.correct || it.neutral) return;
      const entry = {
        id: it.id,
        label: it.label || it.name || "",
        kind,
        status: kind === "timeout" ? "wybrany, nie podany przed upływem czasu" : "rozważany, wycofany",
      };
      const explanation = [it.explanation, it.feedback, it.debrief].find((v) => typeof v === "string" && v.trim());
      if (explanation) entry.explanation = explanation;
      out.push(entry);
    };
    const seen = new Set();
    if (timedOut) {
      for (const d of selected) {
        const it = items.find((x) => x.id === d.itemId);
        if (it && needsDose(it) && !d.doseId && !seen.has(it.id)) {
          add(it, "timeout");
          seen.add(it.id);
        }
      }
    }
    // Wycofane przed zatwierdzeniem wybory nie trafiają do omówienia (także ze starszych zapisanych sesji).
    return out;
  }

  /** Zakończenie kroku interaktywnego (przycisk „Zakończ …” albo koniec czasu). */
  function finishInteractive(at, timedOut, flags = {}) {
    const node = currentNode();
    const chosen = applyVariantChoice(node);
    const el = timedOut ? (Number(node.timeLimitSec) || 0) * 1000 : elapsed(at);
    const res = evaluateInteractive(node, work, { variant, el, transitions, timedOut, schema, engineRules: scenario.engineRules, scenarioId: scenario.id, nodeId });
    const t = node.timeout || {};
    const step = {
      nodeId: node.id,
      nodeType: node.type,
      nodeDescription: node.question || node.description,
      optionId: timedOut ? "timeout" : "zakoncz",
      optionLabel: timedOut ? `Brak decyzji (upłynął limit czasu) · ${res.summary}` : res.summary,
      timedOut: Boolean(timedOut),
      correct: res.correct && !timedOut,
      critical: res.critical || Boolean(timedOut && timeoutIsCritical(t)),
      nonCriticalErrors: res.nonCriticalErrors,
      errors: res.errors,
      groups: res.groups,
      details: res.details,
      decisionMs: timedOut ? el : Math.max(0, at - enteredAt),
      points: 0,
      timeBonus: 0,
      explanation: (timedOut && t.explanation) || node.explanation || "",
      source: (timedOut && t.source) || node.source || drugSourcesOf(node, res) || "",
      params: displayParams(at),
      maxPoints: 0,
      ...(chosen ? { variantSetBy: chosen.id, variantSet: variant } : {}),
      ...(res.message && !timedOut ? { statusText: res.message } : {}),
    };
    let paramsAfter = res.paramsAfter;
    let stageDelta = res.stageDelta;
    if (timedOut) {
      const timeoutDelta = Number.isFinite(t.stageDelta) ? t.stageDelta : transitions.timeout;
      const actionDelta = Number(stageDelta) || 0;
      if (!(node.type === "oxygenTherapy" && !res.incomplete)) {
        const timeoutParams = afterFor(t, variant);
        // Przy gorszej karze za pominięcie stosuje się jej jawne parametry, jeśli karta je podaje.
        const omitted = (res.errors || []).some((e) => ["skip", "group", "missing"].includes(e.kind));
        const variantParams = node.paramsAfterByVariant?.[variant];
        const missingParams = variantParams ?? node.paramsAfterIfMissingRequired ??
          (node.type === "drugSelection" && (res.errors || []).some((e) => e.kind === "skip") ? afterFor(node.noSelection, variant) : null);
        paramsAfter = actionDelta < (Number(timeoutDelta) || 0) && omitted && missingParams
          ? missingParams : (timeoutParams ?? paramsAfter);
      }
      stageDelta = Math.min(actionDelta, Number(timeoutDelta) || 0);
      const omittedCritical = (res.errors || []).some((e) => e.severity === "krytyczny" && ["skip", "group", "missing"].includes(e.kind));
      if (omittedCritical && stageDelta < -2) stageDelta = -2;
    }
    // Build 87: zapis wybranych pozycji kroków wielokrotnego wyboru, tylko do omówienia (bez wpływu na ocenę).
    if (["checklist", "handover"].includes(node.type)) step.selectedIds = [...(work.checked || [])];
    else if (node.type === "assessment") step.selectedIds = assessmentState(node, work, el).actions.filter((x) => x.done).map((x) => x.id);
    if (node.type === "drugSelection") {
      const considered = consideredDrugs(node, work, timedOut);
      if (considered.length) step.consideredDrugs = considered;
    }
    step.__causes = interactiveCriticalCauses(node, step, timedOut);
    completeExtended(step, { next: nextOf(node, variant, timedOut), stageDelta, paramsAfter, paramsLater: res.paramsLater || null, variantSpecific: true, incomplete: res.incomplete, carryForward: timedOut || res.incomplete ? null : res.carryForward || null }, at, flags);
  }

  /**
   * NZK w trakcie kroku (P09-21): po błędzie KRYTYCZNYM, który już został popełniony (nie pominięcie, które jeszcze
   * można uzupełnić), gdy etap drabiny osiąga NZK. Działa w każdym typie kroku. Ustawienie tlenu do zatwierdzenia
   * nie jest ostateczne — oceniane przy zamknięciu kroku. Zwłoka i błędy niekrytyczne nigdy nie przerywają kroku.
   */
  function midStepArrestCheck() {
    const node = currentNode();
    const arr = arrestStage(scenario);
    const lad = scenario.engineRules?.deteriorationLadder || {};
    if (!ladder || !arr || arrested || !node || isAlsNode(node) || node.type === "oxygenTherapy") return;
    if (lad.nzkMidStepInEveryStep === false && node.type !== "drugSelection") return;
    // Przed zatwierdzeniem wybór leku można zmienić; ocena i konsekwencje następują przy zatwierdzeniu.
    if (node.type === "drugSelection") return;
    const res = evaluateInteractive(node, work, { variant, el: elapsed(nowFn()), transitions, timedOut: false, schema, engineRules: scenario.engineRules, scenarioId: scenario.id, nodeId });
    const onlyCrit = lad.nzkMidStepOnlyOnCritical !== false;
    const committed = res.errors.filter((e) => !["skip", "group", "missing", "overLimit"].includes(e.kind) && (onlyCrit ? e.severity === "krytyczny" : (e.severity === "krytyczny" || e.severity === "niekrytyczny")));
    const worstCritical = Math.min(0, ...committed.map((e) => Number(e.stageDelta) || 0));
    const capM = maxStageFor(scenario, variant);
    if (capM != null && capM < arr.id) return; // wariant bez NZK (karta 10, A)
    // Clamp: błąd krytyczny w trakcie kroku nie przerywa kroku przejściem do NZK; ocena i ewentualne przekierowanie "nzk" następują po zatwierdzeniu kroku.
    if (worstCritical < 0 && stage - worstCritical >= arr.id && lad.nzkMidStepAllowed === true) finishInteractive(nowFn(), false, { arrestMidStep: true });
  }

  function timeoutOption() {
    const node = currentNode();
    const t = node.timeout || {};
    return {
      id: "timeout",
      label: "Brak decyzji (upłynął limit czasu)",
      next: node.timeoutNext,
      correct: false,
      critical: timeoutIsCritical(t),
      points: Number(t.points) || 0,
      timeBonusMax: 0,
      explanation: t.explanation || "Upłynął limit czasu na decyzję.",
      source: t.source || "",
    };
  }

  function maybeTimeout(at = nowFn()) {
    if (phase !== "decision") return false;
    if (pausedAt != null) return false;
    if (remainingMs(at) > 0) return false;
    const node = currentNode();
    const tAt = enteredAt + node.timeLimitSec * 1000;
    if (isInteractive(node)) finishInteractive(tAt, true);
    else applyChoice(timeoutOption(), { timedOut: true, at: EXT ? tAt : at });
    return true;
  }

  function scoreTotals() {
    const score = history.reduce((sum, s) => sum + (s.points || 0), 0);
    const maxScore = history.reduce((sum, s) => sum + (s.maxPoints || 0), 0);
    return { score, maxScore };
  }

  /** N w „X z N”: karty 01–08 — wszystkie decyzje; format rozszerzony — rozegrane kroki + najdłuższa pozostała droga (bez nieosiągniętych gałęzi i ALS). */
  function totalSteps() {
    if (!EXT) return countDecisionSteps(scenario);
    const node = currentNode();
    const open = isPlayable(node) && (phase === "decision" || (aborted && phase === "debrief"));
    return history.length + (open ? longestPath(scenario, nodeId) : 0);
  }

  function interactiveView(at) {
    const node = currentNode();
    if (phase !== "decision" || !isInteractive(node)) return null;
    const el = elapsed(at);
    const v = { type: node.type, work: structuredClone(work), elapsedMs: el };
    if (node.type === "assessment") {
      const st = assessmentState(node, work, el);
      v.actions = st.actions.map(({ id, started, done, progress, remainingMs: r }) => ({ id, started, done, progress, remainingMs: r }));
      v.inProgress = st.actions.filter((a) => a.started && !a.done).length;
    }
    return v;
  }

  function snapshot(at = nowFn()) {
    maybeTimeout(at);
    const node = currentNode();
    const rem = remainingMs(at);
    const { score, maxScore } = scoreTotals();
    const finished = phase === "debrief";
    const total = totalSteps();
    // Jedno źródło prawdy: ta sama reguła co w scoring.js (PASS_RULE): bez krytycznego, ≤1 niekrytyczny, brak decyzji = niezaliczony
    const passed = finished && !aborted && verdict({ steps: history, totalSteps: total, arrested }, PASS_RULE).passed;
    return {
      phase,
      scenario,
      node,
      nodeId,
      params: EXT ? displayParams(at) : lastParams,
      remainingMs: rem,
      timeLimitSec: isPlayable(node) ? (node.timeLimitSec ?? null) : 0,
      unlimited: isUnlimited(node),
      timerPhase:
        phase === "decision" && isPlayable(node) && !isUnlimited(node)
          ? timerPhase(rem / 1000, node.timeLimitSec)
          : "spokojnie",
      history,
      hadCritical,
      aborted,
      criticalEnded,
      finished,
      passed,
      score,
      maxScore,
      startedAt,
      finishedAt,
      paused: pausedAt != null,
      pauses,
      stepIndex: history.length + (phase === "decision" ? 1 : 0),
      totalSteps: total,
      extended: EXT,
      variant,
      variantMode,
      monitorDelay: hold && phase === "decision" && elapsed(at) < hold.ms ? { remainingMs: hold.ms - elapsed(at), totalSec: hold.totalSec ?? monitorDelaySec } : null,
      stage,
      carryForward: carry ? Object.fromEntries(Object.entries(carry.values).map(([k, v]) => [k, v.value])) : null,
      arrested,
      interactive: interactiveView(at),
      driftTicks: phase === "decision" && EXT ? driftTicks(node, elapsed(at)) : 0,
    };
  }

  function startExtended(at) {
    patient = overlay({}, scenario.nodes[nodeId].paramsByVariant?.[variant] ?? scenario.nodes[nodeId].params, schema);
    revealed = new Set();
    frozen = {};
    work = emptyWork();
    stage = 0;
    arrested = false;
    pendingLater = null;
    carry = null; // v5.2: restart kasuje utrzymywane wartości
    enteredAt = at;
  }

  if (options.restore && options.restore.scenarioId === scenario.id && scenario.nodes[options.restore.nodeId]) {
    const r = options.restore;
    const at = nowFn();
    phase = r.phase === "decision" ? "decision" : r.phase;
    nodeId = r.nodeId;
    startedAt = r.startedAt ?? at;
    history = Array.isArray(r.history) ? r.history : [];
    hadCritical = Boolean(r.hadCritical);
    aborted = Boolean(r.aborted);
    criticalEnded = Boolean(r.criticalEnded);
    lastParams = r.lastParams || lastParams;
    pauses = Array.isArray(r.pauses) ? r.pauses : [];
    enteredAt = at - (Number(r.elapsedInNodeMs) || 0);
    if (r.ext) {
      variant = r.ext.variant === "B" ? "B" : "A";
      variantMode = r.ext.variantMode || variantMode;
      hold = r.ext.hold || null;
      stage = Number(r.ext.stage) || 0;
      arrested = Boolean(r.ext.arrested);
      patient = r.ext.patient || {};
      revealed = new Set(r.ext.revealed || []);
      frozen = r.ext.frozen || {};
      work = { ...emptyWork(), ...(r.ext.work || {}) };
      if (phase === "decision") delete work.withdrawnDrugs;
      pendingLater = r.ext.pendingLater || null;
      carry = r.ext.carry && typeof r.ext.carry === "object" && r.ext.carry.values ? { stage: Number(r.ext.carry.stage) || 0, values: { ...r.ext.carry.values } } : null;
    }
    if (phase === "decision") {
      // Wznowiona sesja startuje zatrzymana — użytkownik sam wznawia zegar.
      pausedAt = at;
      pauses = [...pauses, { nodeId, remainingMs: finiteOrNull(remainingMs(at)), reason: "interrupted", durationMs: 0 }];
    }
  }

  /** Wspólny strażnik akcji w krokach interaktywnych. */
  function act(type, fn) {
    maybeTimeout();
    const node = currentNode();
    if (phase !== "decision" || pausedAt != null || node?.type !== type) return snapshot();
    fn(node, elapsed(nowFn()));
    if (node.type === "oxygenTherapy") startOxygenHold(node);
    midStepArrestCheck();
    return snapshot();
  }

  /** Opóźnienie monitora po zmianie tlenu (P09-26): już w kroku 2; reszta przenosi się do następnego, jeśli krok zamknięto wcześniej. */
  function startOxygenHold(node) {
    hold = null;
    if (!work.device || work.flow == null) return;
    const d = (node.devices || []).find((x) => x.id === work.device);
    const after = afterFor(bandFor(d, work.flow), variant);
    if (!after) return;
    const el = elapsed(nowFn());
    // Punktem wyjścia jest stan bez wcześniejszych, niezatwierdzonych ustawień tlenu.
    hold = { ms: el + monitorDelaySec * 1000, params: livePatient(nowFn()), after, totalSec: monitorDelaySec };
  }

  return {
    start() {
      if (phase !== "briefing") return snapshot();
      const at = nowFn();
      startedAt = at;
      phase = "decision";
      nodeId = scenario.startNodeId;
      enteredAt = at;
      lastParams = collectParams(scenario.nodes[nodeId], {});
      if (EXT) startExtended(at);
      return snapshot(at);
    },

    choose(optionId) {
      maybeTimeout();
      if (phase !== "decision" || pausedAt != null) return snapshot();
      const node = currentNode();
      if (node.type !== "decision") throw new ScenarioError(`Węzeł „${node.id}” (${node.type}) nie ma opcji do wyboru — użyj akcji kroku i finishStep().`);
      const option = (node.options || []).find((o) => o.id === optionId);
      if (!option) {
        throw new ScenarioError(`Nieznana opcja „${optionId}” w węźle „${node.id}”.`);
      }
      const at = nowFn();
      applyChoice(option, { timedOut: false, at });
      return snapshot(at);
    },

    /** assessment: rozpoczęcie pomiaru (równolegle z innymi; zegar kroku biegnie). Powtórne rozpoczęcie — bez skutku. */
    startAction(actionId) {
      return act("assessment", (node, el) => {
        const a = (node.actions || []).find((x) => x.id === actionId);
        if (!a) throw new ScenarioError(`Nieznana akcja „${actionId}” w węźle „${node.id}”.`);
        if (work.started[actionId] != null) return;
        work.started[actionId] = el;
        if (a.required && work.firstActiveMs == null) work.firstActiveMs = el;
      });
    },
    /** auscultation: przyłożenie stetoskopu w punkcie (powtórzenia bez konsekwencji). */
    clickPoint(pointId) {
      return act("auscultation", (node) => {
        if (!(node.points || []).some((p) => p.id === pointId)) throw new ScenarioError(`Nieznany punkt „${pointId}” w węźle „${node.id}”.`);
        if (!work.clicked.includes(pointId)) work.clicked.push(pointId);
      });
    },
    /**
     * auscultation: przyłożenie stetoskopu w dowolnym miejscu rysunku (współrzędne rysunku, viewBox 200×200).
     * Trafienie w niewidoczną strefę punktu `ausk-<id>` (najbliższy środek) oznacza punkt jako osłuchany;
     * poza strefami to zbędne przyłożenie bez konsekwencji punktowych (zapisane do mapy w omówieniu).
     */
    tapAt(view, x, y) {
      return act("auscultation", (node) => {
        const fx = Number(x), fy = Number(y);
        if (!Number.isFinite(fx) || !Number.isFinite(fy)) throw new ScenarioError("Współrzędne przyłożenia muszą być liczbami.");
        if (!(node.views || ["front", "back"]).includes(view)) throw new ScenarioError(`Nieznany widok „${view}” w węźle „${node.id}”.`);
        const p = hitPoint(node.points, view, fx, fy);
        if (work.taps.length < 300) work.taps.push({ view, x: Math.round(fx * 10) / 10, y: Math.round(fy * 10) / 10, id: p ? p.id : null });
        if (p && !work.clicked.includes(p.id)) work.clicked.push(p.id);
      });
    },
    /**
     * auscultation w 4 polach (29.12.2026): dotknięcie pola „szczyt-p|szczyt-l|podstawa-p|podstawa-l” oznacza jako osłuchane
     * wszystkie dotychczasowe punkty tego pola (mapowanie w js/osluchiwanie-4-pola.js), więc ocena grup i punktacja działają jak dotąd.
     * fieldId = null: dotknięcie poza polami (bez konsekwencji, zapisane do mapy w omówieniu).
     */
    tapField(fieldId, pointIds = []) {
      return act("auscultation", (node) => {
        if (node.subtype === "palpation") return;
        const ids = fieldId == null ? [] : (Array.isArray(pointIds) ? pointIds : []).filter((id) => (node.points || []).some((p) => p.id === id));
        if (fieldId != null && !ids.length) return;
        if (work.taps.length < 300) work.taps.push({ view: "front", field: fieldId ?? null, id: ids[0] ?? null, ids });
        for (const id of ids) if (!work.clicked.includes(id)) work.clicked.push(id);
      });
    },
    /**
     * auscultation z subtype "palpation" (karta 10, wariant S1): dotknięcie (x, y) trafia w okolicę (najbliższy środek),
     * a gracz wybiera w menu „Jak badasz?” próbę pointId (sama okolica = palpacja, albo próba ob-* z karty).
     * Próba bez trafionej okolicy nie jest zapisywana.
     */
    examine(view, x, y, pointId) {
      return act("auscultation", (node) => {
        const fx = Number(x), fy = Number(y);
        if (!Number.isFinite(fx) || !Number.isFinite(fy)) throw new ScenarioError("Współrzędne dotknięcia muszą być liczbami.");
        const region = hitPoint(node.points, view, fx, fy);
        const p = (node.points || []).find((q) => q.id === pointId);
        if (!p) throw new ScenarioError("Nieznany punkt „" + pointId + "” w węźle „" + node.id + "”.");
        if (!region || p.view !== view) return;
        if (work.taps.length < 300) work.taps.push({ view, x: Math.round(fx * 10) / 10, y: Math.round(fy * 10) / 10, id: p.id, at: region.id });
        if (!work.clicked.includes(p.id)) work.clicked.push(p.id);
      });
    },
    /** checklist / handover: zaznacz albo odznacz pozycję (do zakończenia kroku). */
    toggleItem(itemId) {
      maybeTimeout();
      const node = currentNode();
      if (phase !== "decision" || pausedAt != null || !["checklist", "handover"].includes(node?.type)) return snapshot();
      const list = node.type === "checklist" ? node.items : node.elements;
      if (!(list || []).some((i) => i.id === itemId)) throw new ScenarioError(`Nieznana pozycja „${itemId}” w węźle „${node.id}”.`);
      work.checked = work.checked.includes(itemId) ? work.checked.filter((x) => x !== itemId) : [...work.checked, itemId];
      midStepArrestCheck();
      return snapshot();
    },
    /** checklist: opcja podkroku `choiceStep` pozycji (karta 10, krok-z / z-leki). Zaznaczenie opcji zaznacza też pozycję. */
    toggleChoice(itemId, optionId) {
      maybeTimeout();
      const node = currentNode();
      if (phase !== "decision" || pausedAt != null || node?.type !== "checklist") return snapshot();
      const it = (node.items || []).find((i) => i.id === itemId);
      const opts = it?.choiceStep?.options || [];
      if (!opts.some((o) => o.id === optionId)) throw new ScenarioError(`Nieznana opcja podkroku „${itemId}/${optionId}” w węźle „${node.id}”.`);
      const cur = (work.choices && work.choices[itemId]) || [];
      const on = cur.includes(optionId);
      const next = on ? cur.filter((x) => x !== optionId) : it.choiceStep.multi === false ? [optionId] : [...cur, optionId];
      work.choices = { ...(work.choices || {}), [itemId]: next };
      if (!on && !work.checked.includes(itemId)) work.checked = [...work.checked, itemId];
      midStepArrestCheck();
      return snapshot();
    },
    setSchema(schemaId) {
      return act("handover", (node) => {
        if (schemaId == null) { work.schema = null; return; }
        if (!(node.schemaOptions || []).some((x) => x.id === schemaId)) throw new ScenarioError(`Nieznany schemat „${schemaId}”.`);
        work.schema = schemaId;
      });
    },
    /** oxygenTherapy: sposób podania i przepływ można odznaczać i zmieniać do zatwierdzenia. */
    setDevice(deviceId) {
      return act("oxygenTherapy", (node) => {
        if (deviceId == null) {
          work.device = null;
          work.flow = null;
          return;
        }
        const d = (node.devices || []).find((x) => x.id === deviceId);
        if (!d) throw new ScenarioError(`Nieznany sposób podania „${deviceId}”.`);
        work.device = deviceId;
        if (work.flow != null && !flowValues(node, d).includes(work.flow)) work.flow = null;
      });
    },
    setFlow(value) {
      return act("oxygenTherapy", (node) => {
        if (value == null) { work.flow = null; return; }
        const d = (node.devices || []).find((x) => x.id === work.device) || null;
        const v = Number(value);
        if (!flowValues(node, d).includes(v)) throw new ScenarioError(`Przepływ ${value} nie jest dostępny na pokrętle.`);
        work.flow = v;
      });
    },
    /** drugSelection: lek lub płyn przed zatwierdzeniem. Kroki wielokrotne pozwalają dodawać pozycje do limitu; po osiągnięciu limitu nowa pozycja zamienia ostatnią. */
    pickDrug(itemId) {
      act("drugSelection", (node) => {
        const it = (node.items || []).find((x) => x.id === itemId);
        if (!it) throw new ScenarioError(`Nieznana ampułka „${itemId}”.`);
        if (work.drugs.some((d) => d.itemId === itemId)) return;
        const max = node.selection?.enforceOnScreen === false ? null : node.selection?.maxItems;
        const countedItems = work.drugs.filter((d) => !(node.items.find((x) => x.id === d.itemId)?.neutral));
        if (!it.neutral && max && countedItems.length >= max) {
          const last = countedItems[countedItems.length - 1];
          work.drugs = work.drugs.map((d) => d === last ? { itemId, doseId: null } : d);
          return;
        }
        work.drugs.push({ itemId, doseId: null });
      });
      // pozycja ustawiająca wariant (karta 10: metamizol) = natychmiastowe przejście do gałęzi, bez dalszego wyboru leków (krok-2.scoring)
      const node = currentNode();
      const it = node?.type === "drugSelection" ? (node.items || []).find((x) => x.id === itemId) : null;
      if (phase === "decision" && pausedAt == null && it && (it.setsVariant === "A" || it.setsVariant === "B") && !needsDose(it) && work.drugs.some((d) => d.itemId === itemId)) {
        const at = nowFn();
        finishInteractive(at, false);
        return snapshot(at);
      }
      return snapshot();
    },
    pickDose(itemId, doseId) {
      return act("drugSelection", (node) => {
        const it = (node.items || []).find((x) => x.id === itemId);
        const d = work.drugs.find((x) => x.itemId === itemId);
        if (!it || !d || !needsDose(it)) throw new ScenarioError(`Ampułka „${itemId}” nie ma podkroku dawki albo nie została wybrana.`);
        if (doseId == null) { d.doseId = null; return; }
        if (!it.doseStep.options.some((o) => o.id === doseId)) throw new ScenarioError(`Nieznana opcja dawki „${doseId}”.`);
        d.doseId = doseId;
      });
    },
    /** Cofnięcie wyboru leku lub płynu (także z dawką i drogą) przed zatwierdzeniem, bez wpływu na ocenę i omówienie. */
    removeDrug(itemId) {
      return act("drugSelection", (node) => {
        const d = work.drugs.find((x) => x.itemId === itemId);
        const it = (node.items || []).find((x) => x.id === itemId);
        if (!d || !it) return;
        work.drugs = work.drugs.filter((x) => x.itemId !== itemId);
      });
    },
    /** Zakończenie kroku interaktywnego (finish / confirm). */
    finishStep() {
      maybeTimeout();
      const node = currentNode();
      if (phase !== "decision" || pausedAt != null || !isInteractive(node)) return snapshot();
      if (node.type === "drugSelection" && pendingDrugItems(node, work.drugs).length) return snapshot();
      if (node.type === "oxygenTherapy" && (!work.device || work.flow == null)) throw new ScenarioError("Wybierz sposób podania i przepływ przed zatwierdzeniem.");
      const at = nowFn();
      finishInteractive(at, false);
      return snapshot(at);
    },

    tick() {
      return snapshot();
    },

    abort() {
      if (phase === "debrief") return snapshot();
      const at = nowFn();
      aborted = true;
      phase = "debrief";
      finishedAt = at;
      enteredAt = 0;
      return snapshot(at);
    },

    /** Hak testowy: wymusza natychmiastowy timeout bieżącego kroku. */
    expireTimer() {
      if (phase !== "decision" || isUnlimited(currentNode())) return snapshot();
      if (pausedAt != null) this.resume();
      const at = enteredAt + currentNode().timeLimitSec * 1000;
      if (isInteractive(currentNode())) finishInteractive(at, true);
      else applyChoice(timeoutOption(), { timedOut: true, at });
      return snapshot(at);
    },

    /**
     * Pauza: zegar stoi, ale pauza jest odnotowana w omówieniu
     * (nie przyznaje dodatkowego czasu ani premii).
     * @param {"user"|"timeout-screen"|"interrupted"} reason
     */
    pause(reason = "user") {
      maybeTimeout();
      if (phase !== "decision" || pausedAt != null) return snapshot();
      const at = nowFn();
      pausedAt = at;
      pauses = [...pauses, { nodeId, remainingMs: finiteOrNull(remainingMs(at)), reason, durationMs: 0 }];
      return snapshot(at);
    },

    resume() {
      if (pausedAt == null) return snapshot();
      const at = nowFn();
      const dur = at - pausedAt;
      enteredAt += dur;
      const last = pauses[pauses.length - 1];
      if (last) last.durationMs += dur;
      pausedAt = null;
      return snapshot(at);
    },

    /** Stan do zapisu (wznawianie przerwanej sesji). */
    serialize() {
      const at = pausedAt ?? nowFn();
      return {
        v: 1,
        scenarioId: scenario.id,
        scenarioVersion: scenario.version,
        phase,
        nodeId,
        elapsedInNodeMs: phase === "decision" ? Math.max(0, at - enteredAt) : 0,
        startedAt,
        history,
        hadCritical,
        aborted,
        criticalEnded,
        lastParams,
        pauses,
        ...(EXT ? { ext: { variant, variantMode, stage, arrested, patient, revealed: [...revealed], frozen, work, pendingLater, hold, carry } } : {}),
      };
    },

    getSnapshot() {
      return snapshot();
    },
  };
}
