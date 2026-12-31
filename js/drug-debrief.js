/** Build 86: wyjaśnienia wybranych leków i dawek w omówieniu. Tylko pola przeznaczone dla ucznia. */
import { dedupeSourceList, splitSourceSentences, extractSourceFormulas } from "./sources.js";

const INTERNAL = /\s*\[[^\]]*(?:PROPOZYCJA|propozycja|DO POTWIERDZENIA|P09|P\d{2}-\d+|liczby|wynik:|przejście|reviewNote)[^\]]*\]/g;
export function studentExplanation(value) {
  if (typeof value !== "string") return "";
  return value.replace(INTERNAL, "").trim();
}
const first = (...values) => values.map(studentExplanation).find(Boolean) || "";
const tokens = (value) => [...String(value ?? "").matchAll(/[\p{L}\p{N}]+/gu)];
export const explanationKey = (value) => tokens(value).map((m) => m[0]).join(" ");
const contains = (container, part) => {
  const p = explanationKey(part);
  return Boolean(p) && (" " + explanationKey(container) + " ").includes(" " + p + " ");
};
const endSentence = (s) => {
  const t = String(s || "").trim().replace(/[\s;·]+$/u, "");
  if (!t) return "";
  return /[.!?…][”"»’)]*$/u.test(t) ? t : t + ".";
};
function join(parts) {
  const list = parts.filter(Boolean);
  return list.map((p, i) => i === list.length - 1 ? p : endSentence(p)).join(" ").trim();
}

export function splitExplanationSource(value) {
  const text = studentExplanation(value);
  const m = text.match(/(?:^|[\s])(?:Źródło|Źródła):\s*/u);
  let body = text;
  const sources = [];
  if (m) {
    body = text.slice(0, m.index).trim();
    sources.push(text.slice(m.index + m[0].length).trim());
  }
  for (const f of [...extractSourceFormulas(body)].reverse()) {
    sources.unshift(f.text);
    const after = body.slice(f.end).replace(/^[.!?]+/u, "");
    body = (body.slice(0, f.start).replace(/[\s;·]+$/u, "") + " " + after.trim()).trim();
  }
  return { parts: splitSourceSentences(body), body, sources };
}

/** Usuwa z późniejszego wyjaśnienia fragment już pokazany, ignorując spacje i interpunkcję. */
function removeContained(text, previous) {
  const p = tokens(previous).map((m) => m[0]);
  if (!p.length) return text;
  let out = text;
  for (;;) {
    const ts = tokens(out);
    let at = -1;
    for (let i = 0; i + p.length <= ts.length && at < 0; i++) {
      if (p.every((w, j) => ts[i + j][0] === w)) at = i;
    }
    if (at < 0) break;
    let start = ts[at].index;
    let end = ts[at + p.length - 1].index + ts[at + p.length - 1][0].length;
    while (end < out.length && /[.!?;:,…]/u.test(out[end])) end++;
    const before = out.slice(0, start).trim();
    const after = out.slice(end).trim();
    if (!before) out = after;
    else if (!after) out = before.replace(/[\s;,:]+$/u, "");
    else out = before + " " + after;
  }
  return out.trim();
}

function splitClauses(value) {
  return String(value ?? "").split(/;\s+/u).flatMap((x) => splitSourceSentences(x)).map((x) => x.trim()).filter(Boolean);
}

export function consideredExplanation(g, node) {
  const it = node?.type === "drugSelection" ? (node.items || []).find((x) => x.id === g.id) : null;
  return first(g.explanation, it?.explanation, it?.feedback, it?.debrief);
}

export function drugDebrief(s, node) {
  if (s?.nodeType !== "drugSelection" || node?.type !== "drugSelection") return null;
  const groups = [];
  const sources = [];
  const shown = [];
  const seenSentences = new Set();
  const shownClauses = new Set();

  const take = (value, isStep = false) => {
    const split = splitExplanationSource(value);
    sources.push(...split.sources);
    const body = split.body;
    if (!explanationKey(body)) return "";
    if (shown.some((x) => contains(x, body)) || contains(shown.join(" "), body)) return "";

    let out = body;
    for (const previous of [...shown]) {
      if (tokens(previous).length >= 2 && contains(out, previous)) out = removeContained(out, previous);
    }
    // Całość późniejszego wyjaśnienia nie zawsze pokrywa się z granicami wcześniejszych pól.
    const parts = splitSourceSentences(out);
    const kept = [];
    for (const p of parts) {
      const k = explanationKey(p);
      if (!k) continue;
      if (seenSentences.has(k)) continue;
      if (tokens(p).length >= 3 && shown.some((x) => contains(x, p))) continue;
      // Powtórzona część zdania po średniku.
      let part = p;
      for (const clause of splitClauses(part)) {
        if (tokens(clause).length < 3) continue;
        const previous = shown.some((x) => splitClauses(x).some((y) => explanationKey(y) === explanationKey(clause)))
          || [...shownClauses].includes(explanationKey(clause));
        if (previous && explanationKey(part) !== explanationKey(clause)) {
          const remaining = removeContained(part, clause);
          if (explanationKey(remaining)) part = endSentence(remaining);
        }
      }
      seenSentences.add(k);
      for (const clause of splitClauses(part)) shownClauses.add(explanationKey(clause));
      kept.push(part);
    }
    out = kept.length === parts.length && kept.every((p, i) => p === parts[i]) ? out : join(kept);
    if (explanationKey(out)) shown.push(out);
    return out;
  };

  const given = s.details?.given || [];
  for (const g of given) {
    const it = (node.items || []).find((x) => x.id === g.id);
    if (!it) continue;
    const dose = g.dose
      ? (it.doseStep?.options || []).find((o) => g.doseId ? o.id === g.doseId : o.label === g.dose)
      : null;
    const doseText = first(dose?.explanation);
    const itemText = first(it.explanation, it.feedback, it.debrief);
    for (const src of [dose?.source, it.source]) {
      if (typeof src === "string" && src.trim()) sources.push(src);
    }
    const d = take(doseText);
    const general = take(itemText);
    groups.push({ id: it.id, doseId: dose?.id || null, label: it.label || it.name || "", dose: d, general });
  }

  let step = take(first(s.explanation));

  if (!groups.some((g) => g.dose || g.general) && !step) {
    const fallback = [];
    for (const e of s.errors || []) {
      const text = first(e.explanation);
      if (text) fallback.push(text);
      if (typeof e.source === "string" && e.source.trim()) sources.push(e.source);
    }
    if (!fallback.length) {
      for (const g of s.consideredDrugs || []) {
        const text = consideredExplanation(g, node);
        if (text) fallback.push(text);
      }
    }
    const values = fallback.map(take).filter(Boolean);
    step = values.length ? join(values) : "";
  }

  const existing = typeof s.source === "string" && s.source.trim() ? [s.source] : [];
  const combined = dedupeSourceList([...existing, ...sources]);
  const segments = groups.filter((g) => g.dose || g.general);
  const text = [
    ...segments.map((g) => (given.length > 1 ? g.label + ": " : "") + [g.dose, g.general].filter(Boolean).map(endSentence).join(" ")),
    step,
  ].filter(Boolean).join(" ");

  return { groups: segments, step, text, sources: combined.text ? [...combined.sources, ...combined.formulas] : existing };
}

const MULTI_TYPES = ["checklist", "handover", "assessment"];

/** Pozycje kroku wielokrotnego wyboru, niezależnie od nazwy listy w karcie. */
function multiItems(node) {
  if (node?.type === "assessment") return node.actions || [];
  if (node?.type === "handover") return node.elements || [];
  return node?.items || [];
}

/**
 * Build 87: wyjaśnienia pozycji wybranych błędnie i pominiętych w krokach wielokrotnego wyboru.
 * Zwraca null, gdy krok nie jest taki albo żadna pozycja nie ma wyjaśnienia (wtedy zostaje dotychczasowy widok).
 */
export function multiDebrief(s, node) {
  if (!s || !MULTI_TYPES.includes(s.nodeType) || !MULTI_TYPES.includes(node?.type)) return null;
  const items = multiItems(node);
  if (!items.some((it) => first(it.explanation, it.feedback, it.debrief))) return null;

  const selected = new Set(Array.isArray(s.selectedIds) ? s.selectedIds : []);
  if (!Array.isArray(s.selectedIds)) {
    // Starszy zapis wyniku: odtworzenie wyboru z danych omówienia.
    if (node.type === "checklist") {
      for (const a of s.details?.answers || []) {
        const it = items.find((x) => x.label === a.label);
        if (it) selected.add(it.id);
      }
    } else if (node.type === "assessment") {
      const labels = new Set([...(s.details?.results || []).map((x) => x.label), ...(s.details?.lost || [])]);
      for (const it of items) if (labels.has(it.label)) selected.add(it.id);
    }
  }
  const required = new Set(node.requiredItemIds || items.filter((it) => it.required).map((it) => it.id));
  const missingIds = new Set((s.errors || []).filter((e) => ["missing", "group"].includes(e.kind) && e.id).map((e) => e.id));
  const wrongIds = new Set((s.errors || []).filter((e) => ["distractor", "wrong"].includes(e.kind) && e.id).map((e) => e.id));

  const picked = [];
  for (const it of items) {
    const isWrong = wrongIds.has(it.id) || (selected.has(it.id) && (it.distractor === true || it.correct === false) && !required.has(it.id));
    const groupDone = (s.groups || []).some((g) => g.done && (g.id === it.id || (node.type === "assessment" && g.id === (it.group || it.id))));
    const isMissing = !isWrong && (missingIds.has(it.id) || (required.has(it.id) && !selected.has(it.id) && !groupDone));
    if (!isWrong && !isMissing) continue;
    picked.push({ it, kind: isWrong ? "wrong" : "missing" });
  }

  const sources = [];
  const shown = [];
  const seenSentences = new Set();
  const shownClauses = new Set();
  const stepText = first(s.explanation);
  const stepBody = splitExplanationSource(stepText).body;

  const take = (value, isStep = false) => {
    const split = splitExplanationSource(value);
    sources.push(...split.sources);
    const body = split.body;
    if (!explanationKey(body)) return "";
    if (!isStep && contains(stepBody, body)) return "";
    if (shown.some((x) => contains(x, body)) || contains(shown.join(" "), body)) return "";
    let out = body;
    for (const previous of [...shown]) {
      if (tokens(previous).length >= 2 && contains(out, previous)) out = removeContained(out, previous);
    }
    const parts = splitSourceSentences(out);
    const kept = [];
    for (const p of parts) {
      const k = explanationKey(p);
      if (!k) continue;
      if (seenSentences.has(k)) continue;
      if (tokens(p).length >= 3 && (contains(stepBody, p) || shown.some((x) => contains(x, p)))) continue;
      let part = p;
      for (const clause of splitClauses(part)) {
        if (tokens(clause).length < 3) continue;
        const previous = contains(stepBody, clause)
          || shown.some((x) => splitClauses(x).some((y) => explanationKey(y) === explanationKey(clause)))
          || [...shownClauses].includes(explanationKey(clause));
        if (previous && explanationKey(part) !== explanationKey(clause)) {
          const remaining = removeContained(part, clause);
          if (explanationKey(remaining)) part = endSentence(remaining);
        }
      }
      seenSentences.add(k);
      for (const clause of splitClauses(part)) shownClauses.add(explanationKey(clause));
      kept.push(part);
    }
    out = kept.length === parts.length && kept.every((p, i) => p === parts[i]) ? out : join(kept);
    if (explanationKey(out)) shown.push(out);
    return out;
  };

  const groups = [];
  for (const { it, kind } of picked) {
    const text = first(it.explanation, it.feedback, it.debrief);
    if (typeof it.source === "string" && it.source.trim()) sources.push(it.source);
    const general = take(text);
    if (general) groups.push({ id: it.id, doseId: null, label: it.label || it.name || "", dose: "", general, kind });
  }
  const step = take(stepText, true) || (groups.length ? "" : stepBody);
  // take pomija tekst kroku, jeśli jest zawarty w sobie; stepBody zostaje, gdy nic nie pokazano wcześniej.
  const stepOut = step || (contains(shown.join(" "), stepBody) ? "" : stepBody);

  const existing = typeof s.source === "string" && s.source.trim() ? [s.source] : [];
  const combined = dedupeSourceList([...existing, ...sources]);
  const text = [
    ...groups.map((g) => (g.label ? g.label + ": " : "") + endSentence(g.general)),
    stepOut,
  ].filter(Boolean).join(" ");
  return { groups, step: stepOut, text, sources: combined.text ? [...combined.sources, ...combined.formulas] : existing, multi: true };
}

/** Wspólne wejście omówienia: leki albo kroki wielokrotnego wyboru. */
export function stepDebrief(s, node) {
  return drugDebrief(s, node) || multiDebrief(s, node);
}
