/**
 * Błąd krytyczny — wersja mieszana, ustalenie ostateczne Pawła (29.12.2026 20:36):
 * „Niech z błędem krytycznym scenariusz w miarę możliwości jedzie dalej”.
 *
 * criticalOutcome:
 *  - "continue" (DOMYŚLNY): po błędzie krytycznym scenariusz idzie dalej dotychczasową ścieżką z JSON;
 *    wynik końcowy „Nie zaliczono”.
 *  - "nzk": scenariusz idzie dalej ścieżką NZK/RKO z danych; wynik „Nie zaliczono”.
 *  - "end": natychmiastowy koniec z wyjaśnieniem i omówieniem „Nie zaliczono”.
 *
 * Kolejność rozstrzygania:
 *  1. pole `criticalOutcome` w JSON opcji / dawki / pozycji / pasma / timeoutu / noSelection / podkroku,
 *  2. lista wyjątków poniżej (poza JSON-ami),
 *  3. domyślnie "continue".
 *
 * Klucz listy: "<id scenariusza>|<id kroku>|<id opcji>" (id z index.json albo id z pliku karty).
 * Identyfikatory w krokach interaktywnych:
 *  - drugSelection: id pozycji, "<id pozycji>:<id dawki>", "noSelection", "brak-grupy:<id grupy>",
 *  - oxygenTherapy: "dev:<id sposobu>", "flow:<id sposobu>:<min>-<max>",
 *  - checklist: id pozycji, "<id pozycji>/<id opcji podkroku choiceStep>",
 *  - koniec czasu: "timeout".
 */

export const CRITICAL_OUTCOMES = Object.freeze({
  // Karta 02 (anafilaksja), krok-3 (pierwsza dawka adrenaliny): zatwierdzenie bez podania żadnego leku — „brak adrenaliny”.
  "anafilaksja-01|krok-3|noSelection": "nzk",
  "02-anafilaksja|krok-3|noSelection": "nzk",
});

const norm = (v) => (v === "nzk" || v === "end" || v === "continue" ? v : null);

/** Krytyczność zapisana jako `critical: true` albo jako grade „błąd krytyczny” (po trim i małych literach). */
export function isCriticalGrade(grade) {
  const t = String(grade ?? "").trim().toLowerCase();
  if (!t || t.includes("niekrytyczn")) return false;
  return t.includes("krytyczn");
}
export function timeoutIsCritical(t) {
  return Boolean(t) && (t.critical === true || isCriticalGrade(t.grade));
}

/**
 * @returns {"continue"|"nzk"|"end"}
 */
export function criticalOutcomeFor(scenarioId, cardId, nodeId, causes) {
  const list = Array.isArray(causes) && causes.length ? causes : [{ key: "", obj: null }];
  const ids = [scenarioId, cardId].filter((x) => typeof x === "string" && x);
  const resolved = list.map(({ key, obj }) => {
    const fromJson = norm(obj?.criticalOutcome);
    if (fromJson) return fromJson;
    for (const id of ids) {
      const fromList = norm(CRITICAL_OUTCOMES[`${id}|${nodeId}|${key}`]);
      if (fromList) return fromList;
    }
    return "continue";
  });
  // Kilka przyczyn w jednym kroku: „end” tylko gdy każda przyczyna kończy; „nzk”, gdy któraś prowadzi do NZK i żadna nie jest zwykłym „continue”.
  if (resolved.every((x) => x === "end")) return "end";
  if (resolved.some((x) => x === "nzk") && !resolved.some((x) => x === "continue")) return "nzk";
  if (resolved.some((x) => x === "nzk") && resolved.every((x) => x === "nzk" || x === "end")) return "nzk";
  return "continue";
}
