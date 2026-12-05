/**
 * Silnik regułowy ZRM Trener — deterministyczny graf stanów.
 * Bez DOM, bez sieci. Schemat: ../scenarios/SCHEMA.md
 */

import { PASS_RULE } from "./config.js";
import { verdict, countDecisionSteps } from "./scoring.js";

/** Krok bez licznika: `timeLimitSec: null` razem z `timeLimitMissing: true` (limit ustali recenzent). */
export function isUnlimited(node) {
  return node?.type === "decision" && (node.timeLimitSec == null) && node.timeLimitMissing === true;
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
export function validateScenario(scenario) {
  if (!scenario || typeof scenario !== "object") {
    throw new ScenarioError("Plik scenariusza jest pusty albo nie jest obiektem JSON.");
  }
  for (const key of ["id", "version", "title", "status", "startNodeId", "dispatch", "paramSchema", "nodes"]) {
    if (scenario[key] == null) {
      throw new ScenarioError(`Brak wymaganego pola „${key}”.`);
    }
  }
  if (!scenario.dispatch?.title || !scenario.dispatch?.text) {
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
    paramIds.add(p.id);
  }
  const nodes = scenario.nodes;
  if (typeof nodes !== "object" || Array.isArray(nodes)) {
    throw new ScenarioError("„nodes” musi być obiektem-mapą.");
  }
  if (!nodes[scenario.startNodeId]) {
    throw new ScenarioError(`Brak węzła startowego „${scenario.startNodeId}”.`);
  }
  if (nodes[scenario.startNodeId].type !== "decision") {
    throw new ScenarioError("Węzeł startowy musi mieć type „decision”.");
  }

  const ids = Object.keys(nodes);
  for (const key of ids) {
    const node = nodes[key];
    if (!node || node.id !== key) {
      throw new ScenarioError(`Węzeł „${key}” musi mieć id identyczne z kluczem.`);
    }
    if (node.type !== "decision" && node.type !== "end") {
      throw new ScenarioError(`Węzeł „${key}”: nieznany type „${node.type}”.`);
    }
    if (!node.description) {
      throw new ScenarioError(`Węzeł „${key}” wymaga pola description.`);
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
    }
  }
  return true;
}

/**
 * @param {object} scenario już zwalidowany albo nie (walidacja w konstruktorze)
 * @param {{ now?: () => number }} [options]
 */
export function createEngine(scenario, options = {}) {
  validateScenario(scenario);
  const nowFn = options.now || (() => Date.now());

  let phase = "briefing"; // briefing | decision | debrief
  let nodeId = scenario.startNodeId;
  let enteredAt = 0;
  let startedAt = null;
  let finishedAt = null;
  let history = [];
  let hadCritical = false;
  let aborted = false;
  let lastParams = collectParams(scenario.nodes[scenario.startNodeId], {});
  let pausedAt = null; // znacznik czasu pauzy (zegar stoi)
  let pauses = []; // { nodeId, remainingMs, reason, durationMs }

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

  function remainingMs(at = nowFn()) {
    if (phase !== "decision") return 0;
    if (pausedAt != null) at = pausedAt;
    const node = currentNode();
    if (!node || node.type !== "decision") return 0;
    if (isUnlimited(node)) return Infinity; // krok bez limitu: licznik nie biegnie, timeout nie występuje
    const limitMs = node.timeLimitSec * 1000;
    return Math.max(0, limitMs - (at - enteredAt));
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
    const critical = Boolean(option.critical);
    return {
      nodeId: node.id,
      nodeDescription: node.description,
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
      params: { ...lastParams },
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
    const step = buildStep({ option, timedOut, at });
    history = [...history, step];
    if (step.critical) hadCritical = true;
    let nextId = timedOut ? currentNode().timeoutNext : option.next;
    // criticalEndsScenario: false → opcja krytyczna nie przerywa scenariusza (przeskok do węzła końcowego zamieniamy na następny krok)
    if (!timedOut && option.critical && PASS_RULE.criticalEndsScenario === false
      && scenario.nodes[nextId]?.type === "end" && scenario.nodes[currentNode().timeoutNext]?.type === "decision") {
      nextId = currentNode().timeoutNext;
    }
    goTo(nextId, at);
  }

  function timeoutOption() {
    const node = currentNode();
    const t = node.timeout || {};
    return {
      id: "timeout",
      label: "Brak decyzji (upłynął limit czasu)",
      next: node.timeoutNext,
      correct: false,
      critical: Boolean(t.critical),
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
    applyChoice(timeoutOption(), { timedOut: true, at });
    return true;
  }

  function scoreTotals() {
    const score = history.reduce((sum, s) => sum + (s.points || 0), 0);
    const maxScore = history.reduce((sum, s) => sum + (s.maxPoints || 0), 0);
    return { score, maxScore };
  }

  function snapshot(at = nowFn()) {
    maybeTimeout(at);
    const node = currentNode();
    const rem = remainingMs(at);
    const { score, maxScore } = scoreTotals();
    const finished = phase === "debrief";
    // Jedno źródło prawdy: ta sama reguła co w scoring.js (PASS_RULE): bez krytycznego, ≤1 niekrytyczny, brak decyzji = niezaliczony
    const passed = finished && !aborted && verdict({ steps: history, totalSteps: countDecisionSteps(scenario) }, PASS_RULE).passed;
    return {
      phase,
      scenario,
      node,
      nodeId,
      params: lastParams,
      remainingMs: rem,
      timeLimitSec: node?.type === "decision" ? (node.timeLimitSec ?? null) : 0,
      unlimited: isUnlimited(node),
      timerPhase:
        phase === "decision" && node?.type === "decision" && !isUnlimited(node)
          ? timerPhase(rem / 1000, node.timeLimitSec)
          : "spokojnie",
      history,
      hadCritical,
      aborted,
      finished,
      passed,
      score,
      maxScore,
      startedAt,
      finishedAt,
      paused: pausedAt != null,
      pauses,
      stepIndex: history.length + (phase === "decision" ? 1 : 0),
    };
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
    lastParams = r.lastParams || lastParams;
    pauses = Array.isArray(r.pauses) ? r.pauses : [];
    enteredAt = at - (Number(r.elapsedInNodeMs) || 0);
    if (phase === "decision") {
      // Wznowiona sesja startuje zatrzymana — użytkownik sam wznawia zegar.
      pausedAt = at;
      pauses = [...pauses, { nodeId, remainingMs: finiteOrNull(remainingMs(at)), reason: "interrupted", durationMs: 0 }];
    }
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
      return snapshot(at);
    },

    choose(optionId) {
      maybeTimeout();
      if (phase !== "decision" || pausedAt != null) return snapshot();
      const node = currentNode();
      const option = (node.options || []).find((o) => o.id === optionId);
      if (!option) {
        throw new ScenarioError(`Nieznana opcja „${optionId}” w węźle „${node.id}”.`);
      }
      const at = nowFn();
      applyChoice(option, { timedOut: false, at });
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
      applyChoice(timeoutOption(), { timedOut: true, at });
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
        lastParams,
        pauses,
      };
    },

    getSnapshot() {
      return snapshot();
    },
  };
}
