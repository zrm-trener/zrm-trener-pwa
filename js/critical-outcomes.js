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
  // Pusta od kart 01–08 v2.1, 09 v5.9, 10 v2.4, 11 v1.1, 12 v1.1: criticalOutcome jest w JSON kart.
  // Mechanizm zostaje dla ewentualnych wyjątków spoza JSON.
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
  // Kilka przyczyn w jednym kroku — pierwszeństwo z tabeli v3: NZK → DALEJ → KONIEC.
  // „nzk”, gdy choć jedna przyczyna prowadzi do NZK; „end” tylko gdy każda przyczyna kończy; w pozostałych przypadkach „continue”.
  if (resolved.some((x) => x === "nzk")) return "nzk";
  if (resolved.every((x) => x === "end")) return "end";
  return "continue";
}
