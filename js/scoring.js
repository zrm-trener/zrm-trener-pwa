/**
 * Wynik scenariusza liczony z zapisanych kroków i reguły PASS_RULE (config.js).
 * Brak decyzji = krok błędny; kroki niewykonane (przerwanie) też są brakiem decyzji.
 */
import { PASS_RULE } from "./config.js";

/** Liczba kroków decyzyjnych scenariusza. */
export function countDecisionSteps(scenario) {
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
  const nonCritical = steps.filter((s) => !s.correct && !s.critical && !s.timedOut).length;
  const noDecision = timeouts + (missing - unreached); // brak decyzji: koniec czasu albo przerwanie przez użytkownika
  const passed = total > 0
    && !(rule.noCritical && hasCritical)
    && nonCritical <= rule.maxNonCriticalErrors
    && !(rule.timeoutFails && noDecision > 0);
  return { passed, correct, total, critIdx, hasCritical, timeouts, missing, unreached, noDecision, nonCritical, note: rule.note || "" };
}
