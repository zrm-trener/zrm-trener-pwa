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
