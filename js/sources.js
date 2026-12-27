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

export function sourceInfo(sc) {
  const rawSf = sc?.sourceFormula;
  // Karty 02, 03, 05, 07 i 08 v2.0 zapisują formułę źródeł jako obiekt { erc, legalNote } (bez short/full).
  // Bez tego karta wiarygodności pokazywała komunikat techniczny „brak … (pole sourceFormula.full)”.
  // Traktujemy erc jak formułę tekstową, a legalNote dopisujemy do pełnej formuły. Pliki kart się nie zmieniają.
  const sf = typeof rawSf === "string" ? { short: rawSf, full: rawSf }
    : rawSf && typeof rawSf === "object" && !rawSf.short && !rawSf.full && typeof rawSf.erc === "string"
      ? { short: rawSf.erc, full: [rawSf.erc, rawSf.legalNote].filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().replace(/\.?$/, ".")).join(" ") }
      : (rawSf || {});
  const short = String(sf.short || sc?.credibility?.guidelines || sc?.credibility?.ercFormula || sc?.guidelinesBasis || "").trim();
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
