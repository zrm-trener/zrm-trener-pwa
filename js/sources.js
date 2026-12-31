/**
 * Formuły o źródłach — per scenariusz, z POLA w pliku scenariusza (eksport v2 Doktora House'a), nie z jednego globalnego tekstu.
 * Pole na poziomie scenariusza:
 *   "sourceFormula": {
 *     "short":   krótka formuła na karcie,
 *     "full":    pełna formuła na ekranie „Źródła” (cytowanie, charakter źródła, zastrzeżenia),
 *     "variant": "ERC" | "6.1" | "6.2" | "6.3" | "A" | "B"   (wariant formuły wg opinii Prawnika, formuly-zrodel-scenariusze-v1.md §6),
 *     "doi":     tekst DOI albo null — wyświetlany WYŁĄCZNIE jako tekst, bez linku
 *   }
 * Aktywne linki (CC BY, karta 07) powstają tylko z adresów https:// wpisanych w `full`; DOI nigdy nie jest linkiem.
 * T17 (etykieta wersji treści) zależy od `variant` (§6.6): ERC → T.T17, reszta — własna etykieta bez nazwy ERC.
 * Gdy pola nie ma: krótka = credibility.guidelines; pełnej brak (ekran „Źródła” pokazuje lukę).
 * Dopisek przy werdykcie to ZAWSZE PASS_RULE.note z config.js (jedno źródło prawdy); passRule.note z JSON-a kart nie jest wyświetlany.
 */
import { T } from "./legal.js";
import { PASS_RULE } from "./config.js";

const ERC_SHORT = /^Oparte na wytycznych ERC 2025/;
const LEK = "Wykaz leków: Dz.U. 2025 poz. 576";
const T17_BY_VARIANT = {
  "6.1": "Wytyczne: ESC 2023 (OZW)",
  "6.2": "Źródło: badanie RAMPART (NEJM 2012)",
  "6.3": "Wytyczne: europejskie wytyczne urazowe, 6. wyd. (2023)",
  A: "Zalecenia: RCEM/NPIS 2024 (dorośli, SOR)",
  B: "Zalecenia: RCEM/NPIS 2024 (dorośli, SOR)",
};
const LINK_LABELS = [
  [/creativecommons\.org/, "Licencja CC BY 4.0"],
  [/link\.springer\.com/, "Artykuł źródłowy (Critical Care 2023;27:80)"],
];

/** Aktywne linki z pełnej formuły (tylko adresy https://, bez końcowej interpunkcji). DOI nie jest linkiem. */
function linksFrom(full) {
  const urls = [...String(full || "").matchAll(/https?:\/\/[^\s)]+/g)].map((m) => m[0].replace(/[.;,]+$/, ""));
  return [...new Set(urls)].map((url) => ({ url, label: (LINK_LABELS.find(([re]) => re.test(url)) || [null, url])[1] }));
}

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
/** Tekst do wyświetlenia uczniowi: tylko proste wartości, nigdy surowy obiekt. */
export function credibilityText(...values) {
  for (const v of values) {
    if (typeof v === "string" && v.trim()) return v;
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
  }
  return "";
}
const pick = (o, keys) => credibilityText(...keys.map((k) => o[k])).trim();

/** Publiczna lista tekstów (np. punkty niezweryfikowane); pomija obiekty i inne pola wewnętrzne. */
export function credibilityList(v) {
  const items = Array.isArray(v) ? v : typeof v === "string" || typeof v === "number" ? [v] : [];
  return items.map((x) => credibilityText(x)).filter(Boolean);
}

/**
 * Jedna lista recenzentów niezależnie od zapisu w scenariuszu:
 * tablica (teksty / obiekty), pojedynczy tekst (kilka osób rozdzielonych ; lub nową linią), pojedynczy obiekt, brak / null.
 * Z obiektu odczytujemy tylko pola dozwolone dla ucznia.
 */
export function normalizeReviewers(raw) {
  const out = [];
  const add = (rv, split) => {
    if (rv == null) return;
    if (typeof rv === "string") {
      const parts = split ? rv.split(/[;\r\n]+/) : [rv];
      for (const part of parts) {
        const text = part.trim();
        if (text) out.push({ name: text, role: "", details: [] });
      }
      return;
    }
    if (!isObj(rv)) return;
    const fullName = [pick(rv, ["firstName", "imie", "imię"]), pick(rv, ["lastName", "nazwisko"])].filter(Boolean).join(" ");
    const name = pick(rv, ["name", "fullName", "imieNazwisko", "imię i nazwisko"]) || fullName;
    const role = pick(rv, ["role", "rola", "profession", "zawod", "zawód", "specialty"]);
    const date = pick(rv, ["date", "reviewDate", "reviewedAt", "data", "dataRecenzji"]);
    const scopeRaw = rv.scope ?? rv.zakres ?? rv.reviewScope;
    const scope = Array.isArray(scopeRaw) ? credibilityList(scopeRaw).join(", ") : credibilityText(scopeRaw).trim();
    if (!name && !role) return; // sam zestaw pól wewnętrznych nie jest wpisem dla ucznia
    const details = [];
    if (date) details.push("Data: " + date);
    if (scope) details.push("Zakres: " + scope);
    out.push({ name: name || role, role: name ? role : "", details });
  };
  if (Array.isArray(raw)) raw.forEach((rv) => add(rv, false));
  else add(raw, true);
  return out;
}

/** Wspólna normalizacja formuły źródeł: tekst, obiekt {short, full, …}, obiekt {erc, legalNote} lub lista takich wpisów. */
export function normalizeSourceFormula(raw) {
  const one = (v) => {
    if (typeof v === "string") return { short: v, full: v };
    if (!isObj(v)) return {};
    const base = {
      short: credibilityText(v.short),
      full: credibilityText(v.full),
      variant: credibilityText(v.variant),
      doi: Array.isArray(v.doi) ? (credibilityList(v.doi).length ? credibilityList(v.doi) : null) : (credibilityText(v.doi) || null),
    };
    if (!base.short && !base.full && typeof v.erc === "string" && v.erc.trim()) {
      base.short = v.erc;
      // Traktujemy erc jak formułę tekstową, a legalNote dopisujemy do pełnej formuły. Pliki kart się nie zmieniają.
      base.full = [v.erc, v.legalNote].filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().replace(/\.?$/, ".")).join(" ");
    }
    return base;
  };
  if (!Array.isArray(raw)) return one(raw);
  const list = raw.map(one).filter((x) => x.short || x.full);
  if (!list.length) return {};
  return {
    short: [...new Set(list.map((x) => x.short || x.full).filter(Boolean))].join(" "),
    full: [...new Set(list.map((x) => x.full).filter(Boolean))].join(" "),
    variant: list[0].variant || "",
    doi: list[0].doi || null,
  };
}

export function sourceInfo(sc) {
  const rawSf = sc?.sourceFormula;
  // Karty 02, 03, 05, 07 i 08 v2.0 zapisują formułę źródeł jako obiekt { erc, legalNote } (bez short/full).
  const sf = normalizeSourceFormula(rawSf);
  const cred = isObj(sc?.credibility) ? sc.credibility : {};
  const short = credibilityText(sf.short, cred.guidelines, cred.ercFormula, sc?.guidelinesBasis).trim();
  const variant = sf.variant || (ERC_SHORT.test(short) ? "ERC" : null);
  const erc = variant === "ERC";
  return {
    short,
    full: sf.full || null,
    variant,
    doi: sf.doi || null,
    links: linksFrom(sf.full),
    erc,
    passNote: PASS_RULE.note || "",
    hasField: Boolean(sc?.sourceFormula),
    t17(date, version) {
      const d = date || "[RRRR-MM-DD]", v = version || "[x]";
      if (erc) return T.T17(d, v);
      const lead = T17_BY_VARIANT[variant];
      if (lead) return `${lead} · ${LEK} · Aktualizacja treści: ${d} · Wersja scenariusza: ${v}`;
      return `Źródła: patrz karta wiarygodności · ${LEK} · Aktualizacja treści: ${d} · Wersja scenariusza: ${v}`;
    },
  };
}
/** Krótka formuła z kropką na końcu. */
export const withDot = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);


/** Porównanie zdań w sekcji źródeł: bez różnic w białych znakach, końcowej kropce i wielkości liter. */
export const sourceSentenceKey = (value) => String(value ?? "")
  .replace(/\s+/g, " ")
  .trim()
  .replace(/\.+$/u, "")
  .trim()
  .toLocaleLowerCase("pl");

/** Drobne granice służą tylko do dopasowania wcześniej wyświetlonych, całych zdań. */
function sourceFragments(value) {
  const text = String(value ?? "");
  const parts = [];
  const re = /([.!?]+[”"»’')\]]*)(\s+)|(\r?\n\s*)/gu;
  let start = 0;
  for (const m of text.matchAll(re)) {
    const newline = m[3] !== undefined;
    const end = newline ? m.index : m.index + m[1].length;
    const next = m.index + m[0].length;
    parts.push({ text: text.slice(start, end), sep: text.slice(end, next), newline });
    start = next;
  }
  if (start < text.length) parts.push({ text: text.slice(start), sep: "", newline: false });
  return parts;
}

const ABBREVIATION = /(?:^|[\s(\[„"«])(?:dz\.u|poz|art|ust|pkt|lit|np|m\.in|tzw|tj|tzn|ok|str|red|wyd|rozdz|zob|por|prof|dr|lek|mgr|inj|zał|al|vol)\.$/iu;
const INITIALS = /(?:^|[\s(\[„"«])(?:\p{Lu}\.)+$/u;

/** Zwykłe granice zdań z pominięciem skrótów, inicjałów i nawiasów w cytowaniach. */
function isSentenceBoundary(part, prefix) {
  if (part.newline || part.next === undefined || part.next === "") return true;
  if (/^[\p{Ll}\p{N}(]/u.test(part.next)) return false;
  const end = prefix.trimEnd();
  if (ABBREVIATION.test(end) || INITIALS.test(end)) return false;
  const depth = [...prefix].reduce((n, ch) => ch === "(" ? n + 1 : ch === ")" ? Math.max(0, n - 1) : n, 0);
  return depth === 0;
}

function sentenceLength(parts, i) {
  let prefix = "";
  for (let j = i; j < parts.length; j++) {
    prefix += parts[j].text;
    const p = { ...parts[j], next: parts[j + 1]?.text.replace(/^[„"«“]/u, "") ?? "" };
    if (isSentenceBoundary(p, prefix)) return j - i + 1;
    prefix += parts[j].sep;
  }
  return parts.length - i;
}

const joinParts = (parts) => parts.map((p) => p.text + p.sep).join("");

export function splitSourceSentences(value) {
  const parts = sourceFragments(value);
  const out = [];
  for (let i = 0; i < parts.length;) {
    const n = sentenceLength(parts, i);
    out.push(joinParts(parts.slice(i, i + n)).trim());
    i += n;
  }
  return out.filter(Boolean);
}

/** Wspólna deduplikacja akapitów sekcji źródeł; zostaje pierwsze wystąpienie każdego zdania. */
export function createSourceDeduplicator() {
  const seen = new Set();
  return (value) => {
    const original = String(value ?? "");
    const parts = sourceFragments(original);
    let result = "";
    let removed = false;
    for (let i = 0; i < parts.length;) {
      let duplicateEnd = -1;
      if (seen.size) {
        let candidate = "";
        for (let j = i; j < parts.length; j++) {
          candidate += parts[j].text;
          const key = sourceSentenceKey(candidate);
          if (key && seen.has(key)) duplicateEnd = j;
          candidate += parts[j].sep;
        }
      }
      if (duplicateEnd >= 0) {
        removed = true;
        i = duplicateEnd + 1;
        continue;
      }
      // Zapisz bieżące zdanie, zatrzymując się także przed wcześniejszym zdaniem w środku akapitu.
      let n = sentenceLength(parts, i);
      for (let k = i + 1; k < i + n; k++) {
        let candidate = "";
        let found = false;
        for (let j = k; j < parts.length && !found; j++) {
          candidate += parts[j].text;
          const key = sourceSentenceKey(candidate);
          found = Boolean(key && seen.has(key));
          candidate += parts[j].sep;
        }
        if (found) {
          n = k - i;
          break;
        }
      }
      const sentence = joinParts(parts.slice(i, i + n));
      const key = sourceSentenceKey(sentence);
      if (key) seen.add(key);
      result += sentence;
      i += n;
    }
    return removed ? result.trim() : original;
  };
}

/** Build 85: całe zdania i formuły; ignorujemy tylko różnice w spacjach i końcowej interpunkcji. */
export const exactSourceKey = (value) => String(value ?? "")
  .replace(/\s+/gu, " ")
  .trim()
  .replace(/[\s.;,:!?·]+$/u, "")
  .trim();

const FORMULA_BEGIN = /(?:Opracowanie własne|opracowanie własne|Oparte na|Ścieżka po nagłym zatrzymaniu krążenia jest oparta|Ścieżki dotyczące anafilaksji i zatrzymania krążenia są oparte)/gu;
const FORMULA_END = /nie zatwierdzi(?:ł|ła|ły|li|ło) tego materiału/gu;

/** Wyodrębnia całe formuły, również te złożone z kilku zdań (K09, K10). */
export function extractSourceFormulas(value) {
  const text = String(value ?? "");
  const out = [];
  let cursor = 0;
  const endRe = new RegExp(FORMULA_END.source, "gu");
  let end;
  while ((end = endRe.exec(text))) {
    const before = text.slice(cursor, end.index);
    const starts = [...before.matchAll(new RegExp(FORMULA_BEGIN.source, "gu"))].map((m) => cursor + m.index);
    let start = -1;
    for (const s of starts) {
      if (s < cursor) continue;
      const prefix = text.slice(cursor, s);
      if (prefix.trim() === "" || /(?:[.;!?·:]|\n)\s*$/u.test(prefix)) {
        // Pierwszy początek po granicy; kolejny wewnątrz formuły byłby nietypowy.
        if (start < 0) start = s;
        else {
          // Nowy początek po zakończonym innym zdaniu: wybierz późniejszy, jeśli wcześniejszy nie jest formułą.
          const between = text.slice(start, s);
          if (!/to adaptacja dydaktyczna z uproszczeniami[.] \s*$/u.test(between) && /[.]\s+$/u.test(between)) {
            // formuły K09 i K10 kończą pierwszą część przed zdaniem o autorach
            start = s;
          }
        }
      }
    }
    const finish = end.index + end[0].length;
    if (start >= 0) {
      out.push({ start, end: finish, text: text.slice(start, finish) });
      cursor = finish;
    }
  }
  return out;
}

function sourceListParts(value) {
  const text = String(value ?? "");
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if ((ch === ";" || ch === "·") && depth === 0 && /\s/u.test(text[i + 1] || "")) {
      const part = text.slice(start, i);
      for (const s of splitSourceSentences(part)) out.push(s);
      start = i + 1;
    }
  }
  for (const s of splitSourceSentences(text.slice(start))) out.push(s);
  return out.filter(Boolean);
}

/**
 * Jedna lista tekstów -> pozostała treść oraz unikalne formuły do umieszczenia na końcu.
 * Różne formuły pozostają osobne i całe.
 */
export function collectSourceTexts(values) {
  const seen = new Set();
  const formulas = new Map();
  const parts = [];
  for (const value of values) {
    const text = String(value ?? "");
    const body = [];
    const addBody = (raw) => {
      const cleaned = raw.trim().replace(/^[;·]+\s*/u, "").replace(/[\s;·]+$/u, "").trim();
      if (!cleaned) return;
      for (const s of sourceListParts(cleaned)) {
        const key = exactSourceKey(s);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        body.push(s.trim());
      }
    };
    let cursor = 0;
    for (const f of extractSourceFormulas(text)) {
      let before = text.slice(cursor, f.start);
      let formula = f.text;
      // Etykieta wprowadzająca, np. K11 „Elementy resuscytacji:”.
      const label = before.match(/(?:^|[.;!?]\s*)([^.;!?]+?:)\s*$/u);
      let intro = "";
      if (label && /^(?:Elementy resuscytacji:|Źródło:|Źródła:)$/u.test(label[1].trim())) {
        if (label[1].trim() === "Elementy resuscytacji:") {
          intro = label[1].trim() + " ";
          before = before.slice(0, before.lastIndexOf(label[1]));
        }
      }
      addBody(before);
      cursor = f.end;
      const punct = text.slice(cursor).match(/^[.!?]+/u);
      if (punct) {
        formula += punct[0];
        cursor += punct[0].length;
      }
      const key = exactSourceKey(intro + formula);
      if (!formulas.has(key)) formulas.set(key, intro + formula);
    }
    addBody(text.slice(cursor));
    parts.push(body);
  }
  return { parts, formulas: [...formulas.values()] };
}

function joinSourceParts(parts) {
  let out = "";
  for (const p of parts) {
    if (!p) continue;
    if (!out) { out = p; continue; }
    if (/[.!?][”"»’)]*$/u.test(out)) out += " " + p;
    else out += "; " + p;
  }
  return out;
}

export function joinWithFormulas(body, formulas) {
  const first = String(body || "").trim();
  const fs = formulas.map((f) => /[.!?]$/u.test(f) ? f : f + ".");
  if (!fs.length) return first;
  if (!first) return fs.join(" ");
  const lead = /[.!?…:]$/u.test(first) ? first : first + ".";
  return lead + " " + fs.join(" ");
}

/** Tekst do wyświetlenia: unikalna treść, a formuły raz na końcu. Zapis kroku pozostaje bez zmian. */
export function dedupeExplanation(value) {
  if (typeof value !== "string" || !value.trim()) return value;
  const { parts, formulas } = collectSourceTexts([value]);
  const body = joinSourceParts(parts[0]);
  if (!formulas.length) {
    const count = sourceListParts(value).length;
    return parts[0].length === count ? value : body;
  }
  return joinWithFormulas(body, formulas);
}

/** Lista źródeł; formuły zostają wyodrębnione do wspólnego końca listy. */
export function dedupeSourceList(values) {
  const list = (values || []).filter((v) => typeof v === "string" && v.trim());
  if (!list.length) return { sources: [], formulas: [], text: "" };
  const { parts, formulas } = collectSourceTexts(list);
  const sources = parts.map((p) => joinSourceParts(p)).filter(Boolean);
  return { sources, formulas, text: joinWithFormulas(joinSourceParts(sources), formulas) };
}
