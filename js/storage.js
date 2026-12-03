/**
 * Lokalny zapis wyników (localStorage). Bez kont, bez wysyłania danych.
 */

const KEY = "zrm-trener-results-v1";

function readAll() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeAll(items) {
  localStorage.setItem(KEY, JSON.stringify(items));
}

export function loadResults() {
  return readAll();
}

export function saveResult(result) {
  const items = readAll();
  items.unshift(result);
  writeAll(items.slice(0, 50));
  return result;
}

export function lastResultFor(scenarioId) {
  return readAll().find((r) => r.scenarioId === scenarioId) || null;
}

export function resultFromSnapshot(snap) {
  return {
    id:
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `r-${Date.now()}`,
    scenarioId: snap.scenario.id,
    scenarioVersion: snap.scenario.version,
    scenarioTitle: snap.scenario.title,
    startedAt: snap.startedAt ? new Date(snap.startedAt).toISOString() : null,
    finishedAt: snap.finishedAt ? new Date(snap.finishedAt).toISOString() : null,
    passed: snap.passed,
    aborted: snap.aborted,
    hadCritical: snap.hadCritical,
    score: snap.score,
    maxScore: snap.maxScore,
    steps: snap.history,
  };
}
