/** Build 87: skrócone źródła — ucięcia, pełna formuła ERC/PRC i jeden wariant formuły w omówieniu. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
const oldRoot = path.resolve(process.env.OLD_ROOT || path.join(root, "..", "pwa-build-testowy-86"));
const { extractSourceFormulas } = await import(path.join(root, "js/sources.js"));
let pass = 0, fail = 0;
const suspicious = [];
const check = (name, ok, detail = "") => { if (ok) pass++; else fail++; if (!ok || process.env.VERBOSE) console.log((ok ? "PASS: " : "FAIL: ") + name + (ok ? "" : " -> " + detail)); };

const INTERNAL = new Set(["changeHistoryV23", "changeHistory", "reviewNote", "openPoints", "openPointsDetail", "changeLog", "proposal", "timeLimitOpenPoints", "categoryNote", "categoryProposal", "explanationOrigin", "reviewStatus", "legalOpinionRef", "status", "banner"]);
const SOURCE_KEYS = new Set(["source", "deviceSource", "sources", "guidelinesBasis", "guidelines", "sourceFormula", "doseOrigin"]);

function walk(o, p, card, out, node) {
  if (typeof o === "string") { out.push({ card, path: p, text: o, node }); return; }
  if (Array.isArray(o)) { o.forEach((v, i) => walk(v, p + "." + i, card, out, node)); return; }
  if (o && typeof o === "object") {
    for (const [k, v] of Object.entries(o)) {
      if (INTERNAL.has(k)) continue;
      const nextNode = p === "nodes" ? k : node;
      walk(v, p ? p + "." + k : k, card, out, nextNode);
    }
  }
}
const leaf = (p) => p.split(".").filter((x) => !/^\d+$/.test(x)).pop();
const isSourceField = (p) => SOURCE_KEYS.has(leaf(p)) || p.split(".").includes("sources") || p.startsWith("sourceFormula");

function balance(text, open, close) {
  let d = 0;
  for (const ch of text) { if (ch === open) d++; else if (ch === close) d--; if (d < 0) return d; }
  return d;
}
function issues(text) {
  const t = String(text).trim();
  const out = [];
  if (!t) return out;
  if (balance(t, "(", ")") !== 0) out.push("niedomknięty lub nadmiarowy nawias");
  if (balance(t, "[", "]") !== 0) out.push("niedomknięty nawias kwadratowy");
  const low = (t.match(/„/g) || []).length, high = (t.match(/”/g) || []).length;
  if (low !== high) out.push("niedomknięty cudzysłów „ ”");
  if (((t.match(/"/g) || []).length) % 2) out.push("niedomknięty cudzysłów prosty");
  if (/…\s*$|\.\.\.\s*$/.test(t)) out.push("końcówka z wielokropkiem");
  if (/[,;:–—-]\s*$/.test(t)) out.push("końcówka na przecinku, średniku lub myślniku");
  if (/(?<![\p{L}])(?:i|oraz|lub|albo|w|z|na|do|od|wg|pkt|rozdz|zał|s)\.?\s*$/iu.test(t)) out.push("końcówka na spójniku lub skrócie bez dalszej części");
  for (const m of t.matchAll(/Dz\.\s*U\./g)) {
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 40);
    if (!/^\s*(?:\d{4}\s*(?:r\.)?\s*)?(?:nr\s*\d+\s*)?poz\.\s*\d+/u.test(after) && !/^\s*\d{4}/.test(after)) out.push("„Dz.U.” bez pozycji");
  }
  // formuła zaczęta, ale niedokończona
  const begins = [...t.matchAll(/(?:Opracowanie własne|opracowanie własne|Oparte na|Ścieżka po nagłym zatrzymaniu krążenia jest oparta|Ścieżki dotyczące anafilaksji i zatrzymania krążenia są oparte)/gu)];
  if (begins.length) {
    const found = extractSourceFormulas(t);
    if (found.length < begins.length && /ERC|PRC|Resuscytacji/.test(t)) out.push("niepełna formuła ERC/PRC");
  }
  if (/nie zatwierdzi/u.test(t) && !/nie zatwierdzi(?:ł|ła|ły|li|ło) tego materiału/u.test(t)) out.push("niepełna formuła ERC/PRC");
  return [...new Set(out)];
}

const idx = JSON.parse(fs.readFileSync(path.join(root, "scenarios/index.json"))).scenarios;
const oldIdx = JSON.parse(fs.readFileSync(path.join(oldRoot, "scenarios/index.json"))).scenarios;
let fields = 0, sourceFields = 0, shortened = 0, lostDot = 0;
const byCard = {};
for (const m of idx) {
  const card = "K" + m.file.slice(0, 2);
  const sc = JSON.parse(fs.readFileSync(path.join(root, "scenarios", m.file)));
  const om = oldIdx.find((x) => x.file.startsWith(m.file.slice(0, 2)));
  const old = om ? JSON.parse(fs.readFileSync(path.join(oldRoot, "scenarios", om.file))) : null;
  const cur = [], prev = [];
  walk(sc, "", card, cur, "");
  if (old) walk(old, "", card, prev, "");
  const prevMap = new Map(prev.map((x) => [x.path, x.text]));
  for (const f of cur) {
    const src = isSourceField(f.path);
    const tail = !src && /Źródło:/u.test(f.text);
    if (!src && !tail) continue;
    fields++;
    if (src) sourceFields++;
    const before = prevMap.get(f.path);
    if (typeof before === "string" && before !== f.text && f.text.length < before.length) shortened++;
    const found = issues(f.text);
    if (typeof before === "string" && /[.!?][”")]?\s*$/u.test(before.trim()) && !/[.!?…][”")]?\s*$/u.test(f.text.trim())) { found.push("po skróceniu brak kropki na końcu"); lostDot++; }
    const ok = found.length === 0;
    check(card + " " + (f.node || "-") + " " + f.path, ok, found.join(", "));
    if (!ok) suspicious.push({ card, step: f.node || "(karta)", field: f.path, issues: found, before: before ?? null, text: f.text });
    byCard[card] = (byCard[card] || 0) + 1;
  }

  // Jedno omówienie = źródła jednego kroku razem z formułą karty.
  const formulaOf = (v) => typeof v === "string" ? v : v && typeof v === "object" ? [v.short, v.full, v.erc].filter((x) => typeof x === "string").join(" ") : "";
  const cardFormula = formulaOf(sc.sourceFormula);
  for (const [nid, n] of Object.entries(sc.nodes || {})) {
    const texts = [];
    const collect = (o, k) => {
      if (typeof o === "string") { if (SOURCE_KEYS.has(k) || k === "explanation" || k === "feedback" || k === "debrief") texts.push(o); return; }
      if (Array.isArray(o)) { o.forEach((v) => collect(v, k)); return; }
      if (o && typeof o === "object") for (const [kk, v] of Object.entries(o)) { if (!INTERNAL.has(kk)) collect(v, kk); }
    };
    collect(n, "");
    texts.push(cardFormula);
    const variants = new Set();
    // Ten sam zapis ERC/PRC co w teście wyjaśnień z builda 86: liczy się fragment od „ERC” do końca zastrzeżenia.
    const re = /(?:ERC|ESC|RCEM|NPIS|autorzy[^.;]{0,65}?)[^.;]{0,120}?PRC[^.;]{0,40}?nie zatwierdzi(?:ły|li|ł) tego materiału/giu;
    for (const t of texts) for (const m of String(t).replace(/\s+/gu, " ").matchAll(re)) {
      let s = m[0];
      const erc = s.toUpperCase().indexOf("ERC");
      if (erc >= 0) s = s.slice(erc);
      variants.add(s.replace(/nie zatwierdzi(?:ły|li|ł) tego materiału/iu, "nie zatwierdziły tego materiału"));
    }
    const ok = variants.size <= 1;
    check(card + " " + nid + ": jeden wariant formuły ERC/PRC", ok, [...variants].join(" || "));
    if (!ok) suspicious.push({ card, step: nid, field: "omówienie kroku", issues: ["więcej niż jeden wariant formuły ERC/PRC"], variants: [...variants] });
  }
}
const outDir = process.env.OUT_DIR;
if (outDir) fs.writeFileSync(path.join(outDir, "podejrzane-zrodla-87.json"), JSON.stringify({ fields, sourceFields, shortened, suspicious }, null, 1));
console.log("Pola sprawdzone: " + fields + " (pola źródeł: " + sourceFields + ", skrócone względem -86: " + shortened + ")");
console.log("Podejrzane: " + suspicious.length);
for (const s of suspicious) console.log("- " + s.card + " | " + s.step + " | " + s.field + " | " + s.issues.join(", ") + " | " + String(s.text || (s.variants || []).join(" || ")).slice(0, 260));
console.log("ZRODLA 87: PASS " + pass + " FAIL " + fail);
