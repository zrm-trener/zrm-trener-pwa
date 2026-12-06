/**
 * Wynik scenariusza liczony z zapisanych kroków i reguły PASS_RULE (config.js).
 * Brak decyzji = krok błędny; kroki niewykonane (przerwanie) też są brakiem decyzji.
 */
import { PASS_RULE } from "./config.js";
import { isExtended, longestPath, reachableFromStart } from "./interactive.js";

/**
 * Liczba kroków scenariusza (N w „X z N”, gdy nie ma przebiegu).
 * Karty 01–08: wszystkie węzły decyzji. Format rozszerzony (karta 09+): najdłuższa ścieżka ze startu do końca
 * po węzłach osiągalnych zwykłymi przejściami — bez gałęzi równoległych (dom / transport) i bez węzłów ALS
 * osiągalnych tylko przez drabinę pogorszenia. N konkretnego przebiegu liczy silnik (snapshot.totalSteps).
 */
export function countDecisionSteps(scenario) {
  if (isExtended(scenario)) return longestPath(scenario, scenario.startNodeId, reachableFromStart(scenario));
  return Object.values(scenario?.nodes || {}).filter((n) => n.type === "decision").length;
}

/** Opis reguły po polsku (z config), do pokazania przy werdykcie. */
export function ruleText(rule = PASS_RULE) {
  const parts = [];
  if (rule.noCritical) parts.push("brak błędu krytycznego");
  const m = rule.maxNonCriticalErrors;
  parts.push(m === 0 ? "bez błędów niekrytycznych" : `najwyżej ${m} ${m === 1 ? "błąd niekrytyczny" : "błędy niekrytyczne"}`);
  if (rule.timeoutFails) parts.push("bez braku decyzji (koniec czasu)");
  return `Do zaliczenia: ${parts.join(", ")}.`;
}

/**
 * @param {{steps?: any[], stepCount?: number, totalSteps?: number, correctCount?: number}} r zapisany wynik
 */
export function verdict(r, rule = PASS_RULE) {
  const steps = r.steps || [];
  const total = Math.max(r.totalSteps || 0, r.stepCount || 0, steps.length) || 0;
  const correct = steps.length ? steps.filter((s) => s.correct).length : r.correctCount || 0;
  const critIdx = steps.findIndex((s) => s.critical);
  const hasCritical = critIdx >= 0;
  const timeouts = steps.filter((s) => s.timedOut).length;
  const missing = Math.max(0, total - steps.length); // kroki, które nie zostały rozegrane
  // scenariusz zakończony błędem krytycznym: pozostałe kroki są „nieosiągnięte”, a nie brakiem decyzji (i nie timeoutem)
  const endedByCritical = missing > 0 && !r.aborted && Boolean(steps[steps.length - 1]?.critical);
  const unreached = endedByCritical ? missing : 0;
  // krok interaktywny może mieć kilka błędów niekrytycznych (np. dwie pominięte grupy) — liczymy każdy
  const nonCritical = steps.reduce((n, s) => n + (Number.isFinite(s.nonCriticalErrors) ? s.nonCriticalErrors : (!s.correct && !s.critical && !s.timedOut ? 1 : 0)), 0);
  // po NZK (drabina pogorszenia → ścieżka ALS) scenariusz jest niezaliczony (karta 09: passRule.afterArrestFails)
  const arrested = Boolean(r.arrested) || steps.some((s) => s.als);
  const noDecision = timeouts + (missing - unreached); // brak decyzji: koniec czasu albo przerwanie przez użytkownika
  const passed = total > 0
    && !(rule.noCritical && hasCritical)
    && nonCritical <= rule.maxNonCriticalErrors
    && !(rule.timeoutFails && noDecision > 0)
    && !(rule.afterArrestFails !== false && arrested);
  return { passed, correct, total, critIdx, hasCritical, timeouts, missing, unreached, noDecision, nonCritical, arrested, note: rule.note || "" };
}
