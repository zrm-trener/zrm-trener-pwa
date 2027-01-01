/** Losowanie bez powtórzeń i trwała historia Szybkiego quizu dnia. */
import { shuffle } from "./shuffle.js";
import { getState, warsawTodayKey } from "./storage.js";
import { QUIZ_ENGINE_CONFIG } from "./quiz-config.js";
import { ADDITIONAL_LESSONS } from "./nauka-loader.js";

/** Brak pola active zachowuje zgodność ze starszymi bankami. */
export const isActiveQuestion = (q) => Boolean(q) && q.active !== false && !(q.item && q.item.active === false);

export const QUIZ_HISTORY_KEY = "zrm-trener-quiz-history-v1";

const str = (v) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/** Zachowuje polskie znaki oraz zapis liczb, żeby nie połączyć różnych dawek. */
export function normalizeQuestionText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase("pl-PL")
    .replace(/(\d)[.,](\d)/g, "$1\uE000$2")
    .replace(/(^|[^\p{L}\p{N}])([-−+])(?=\d)/gu, (_, before, sign) => before + (sign === "+" ? "\uE001" : "\uE002"))
    .replace(/[^\p{L}\p{N}\uE000\uE001\uE002]+/gu, " ")
    .trim();
}

export function dedupeQuestions(list, getId = (q) => q.id, getText = (q) => q.question ?? q.text ?? q.prompt) {
  const ids = new Set(), texts = new Set(), out = [];
  for (const q of Array.from(list || [])) {
    if (!q) continue;
    const rawId = getId(q);
    const id = rawId == null ? null : String(rawId);
    const text = normalizeQuestionText(getText(q));
    if ((id !== null && ids.has(id)) || (text && texts.has(text))) continue;
    if (id !== null) ids.add(id);
    if (text) texts.add(text);
    out.push(q);
  }
  return out;
}

/** Fisher–Yates po deduplikacji; pobiera kolejne, różne elementy. */
export function drawQuestions(list, count = Infinity, rng = () => Math.random(), getId, getText) {
  const n = count === Infinity ? Infinity : Math.max(0, Math.floor(Number(count) || 0));
  return shuffle(dedupeQuestions((Array.isArray(list) ? list : []).filter(isActiveQuestion), getId, getText), rng).slice(0, n);
}

/** Liczba poprzednich dni bez powtórzeń przy jednej serii dziennie. */
export function dailyAvoidanceDays(poolSize, sessionSize = 5) {
  return Math.max(0, Math.floor(Math.max(0, poolSize) / Math.max(1, sessionSize)) - 1);
}

const emptyHistory = () => ({ version: 1, seq: 0, entries: [], tags: {} });
let memory = null;
let memoryOnly = false;

function sanitize(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.entries)) return null;
  const entries = data.entries.filter((e) => e && typeof e === "object" && typeof e.id === "string");
  const max = entries.reduce((m, e) => Math.max(m, Number(e.seq) || 0), 0);
  return {
    version: 1,
    seq: Math.max(Number(data.seq) || 0, max),
    entries,
    tags: data.tags && typeof data.tags === "object" && !Array.isArray(data.tags) ? { ...data.tags } : {},
  };
}

function save(h) {
  memory = h;
  try {
    localStorage.setItem(QUIZ_HISTORY_KEY, JSON.stringify(h));
    memoryOnly = false;
  } catch {
    memoryOnly = true;
  }
}

/** Przenosi historię z wersji -96, jeśli osobnej historii jeszcze nie ma. */
function migrate() {
  const h = emptyHistory();
  const dq = getState().dailyQuiz || {};
  const add = (id, text = "", day = null, wrong = false) => {
    if (!id) return;
    id = String(id);
    let e = h.entries.find((x) => x.id === id);
    if (!e) {
      e = { id, text: "", tag: "", day: null, seq: 0, count: 1, wrongDay: null };
      h.entries.push(e);
    }
    e.seq = ++h.seq;
    if (text) e.text = normalizeQuestionText(text);
    if (day) e.day = day;
    if (wrong && day) e.wrongDay = day;
  };
  for (const id of dq.answeredIds || []) add(id);
  for (const x of dq.lastSession || []) if (x) add(x.id, x.question || "", dq.lastCompletedDay || null, x.ok === false);
  return h;
}

export function readQuizHistory() {
  if (memoryOnly && memory) return memory;
  try {
    const raw = localStorage.getItem(QUIZ_HISTORY_KEY);
    if (raw) {
      try {
        const h = sanitize(JSON.parse(raw));
        if (h) { memory = h; return h; }
      } catch { /* uszkodzony zapis: odtwórz ze starszego stanu */ }
    }
    memory = migrate();
    return memory;
  } catch {
    if (!memory) memory = emptyHistory();
    return memory;
  }
}

function indexHistory(h) {
  const ids = new Map(), texts = new Map(), reviews = new Map();
  const put = (m, k, e) => { if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(e); };
  for (const e of h.entries) {
    put(ids, String(e.id), e);
    put(texts, e.text, e);
    put(reviews, e.reviewId, e);
  }
  return (q) => {
    const out = new Set(ids.get(String(q.id)) || []);
    for (const a of q.aliases || []) for (const e of ids.get(a) || []) out.add(e);
    for (const e of texts.get(normalizeQuestionText(q.question ?? q.text ?? q.prompt ?? "")) || []) out.add(e);
    if (q.reviewId) for (const e of reviews.get(q.reviewId) || []) out.add(e);
    return [...out];
  };
}

/** Zapisuje pytanie w chwili jego wyświetlenia, także gdy użytkownik przerwie sesję. */
export function recordQuizShown(q, day = warsawTodayKey()) {
  const h = readQuizHistory();
  let e = h.entries.find((x) => x.id === String(q.id));
  if (!e) {
    e = { id: String(q.id), count: 0 };
    h.entries.push(e);
  }
  const tag = q.tag || q.area || "";
  Object.assign(e, {
    reviewId: q.reviewId || e.reviewId,
    text: normalizeQuestionText(q.question),
    tag,
    day,
    seq: ++h.seq,
    count: (Number(e.count) || 0) + 1,
    lessonOnly: false,
  });
  // Liczniki działów odtwarzamy z wpisów, aby uwzględnić też historię z -96.
  e.displayCount = (Number(e.displayCount) || 0) + 1;
  save(h);
}

/** Błędna odpowiedź blokuje pytanie w quizie dnia na bieżący dzień Europe/Warsaw. */
export function recordQuizWrong(q, day = warsawTodayKey(), { lesson = false } = {}) {
  const h = readQuizHistory();
  let e = h.entries.find((x) => x.id === String(q.id));
  if (!e) {
    e = { id: String(q.id), count: 0, seq: 0, lessonOnly: lesson };
    h.entries.push(e);
  }
  e.reviewId = q.reviewId || e.reviewId;
  e.text = normalizeQuestionText(q.question ?? q.text ?? q.prompt);
  e.wrongDay = day;
  if (!lesson) e.day = day;
  save(h);
}

const PATH_TAGS = { torba: "leki", pulapki: "kompetencje" };

function sourceString(src) {
  if (!src) return "";
  if (typeof src === "string") return src.trim();
  if (Array.isArray(src)) return src.map(sourceString).filter(Boolean).join("; ");
  if (typeof src === "object") return [src.chapter, src.section, src.pages, src.text].map(str).filter(Boolean).join(", ");
  return "";
}

/** Odczytuje listę wykluczeń. Nieznany format blokuje dolosowanie. */
export function parseNaukaExclusions(data) {
  const asIds = (list) => {
    if (!Array.isArray(list)) throw new Error("Nieprawidłowa lista wykluczeń Nauki");
    return list.map((x) => {
      if (x && typeof x === "object" && "quizIndex" in x) {
        const pathId = str(x.pathId), lessonId = str(x.lessonId);
        if (!pathId || !lessonId || !Number.isInteger(x.quizIndex) || x.quizIndex < 0) throw new Error("Nieprawidłowy klucz wykluczenia Nauki");
        return "nauka:" + JSON.stringify([pathId, lessonId, x.quizIndex]);
      }
      const id = typeof x === "string" ? x.trim() : x && typeof x === "object" ? str(x.id ?? x.questionId ?? x.reviewId) : "";
      if (!id) throw new Error("Wykluczenie bez identyfikatora");
      return id;
    });
  };
  if (Array.isArray(data)) return asIds(data);
  if (data && typeof data === "object") {
    if (data.indexBase != null && data.indexBase !== 0) throw new Error("Nieobsługiwana numeracja wykluczeń Nauki");
    const keys = ["excludeNaukaIds", "excludedIds", "excludeIds", "excluded", "exclusions", "exclude", "wykluczenia", "wykluczone", "wyklucz", "ids", "questions", "pytania"];
    const found = keys.filter((k) => Array.isArray(data[k]));
    if (found.length) return [...new Set(found.flatMap((k) => asIds(data[k])))];
  }
  throw new Error("Nieznany format listy wykluczeń Nauki");
}

export function tagOf(raw) {
  if (!raw || typeof raw !== "object") return "";
  const first = (v) => Array.isArray(v) ? first(v[0]) : str(v);
  return first(raw.tag) || first(raw.dzial) || first(raw.tags) || first(raw.area);
}

/** Kanoniczne źródło Nauki. Alias quiz nie jest doliczany, jeśli istnieją quizzes[]. */
export function naukaQuizQuestions(data, exclusions = [], areaLabels = {}, { dedupe = true } = {}) {
  if (!data || typeof data !== "object") return [];
  const excluded = new Set((exclusions || []).map(String));
  const paths = [];
  if (data.highlight) paths.push({ ...data.highlight, category: data.highlight.category || "torba" });
  for (const p of Array.isArray(data.paths) ? data.paths : []) if (p && !paths.some((x) => x.id === p.id)) paths.push(p);
  const out = [];
  for (const p of paths) {
    for (const l of Array.isArray(p.lessons) ? p.lessons : []) {
      if (!l) continue;
      const array = Array.isArray(l.quizzes) ? l.quizzes : Array.isArray(l.questions) ? l.questions : null;
      const multi = array && array.length ? array : null;
      const list = multi || [l.question ?? l.checkQuestion ?? l.quiz].filter(Boolean);
      list.forEach((raw, i) => {
        if (!raw || typeof raw !== "object" || raw.active === false) return;
        if (raw.audioClips?.length || raw.questionType === "wskaz_punkt" || Array.isArray(raw.correct) || Array.isArray(raw.correctIds)) return;
        const canonical = "nauka:" + JSON.stringify([String(p.id), String(l.id), i]);
        const shortKey = p.id + "/" + l.id + "/" + i;
        const suffix = multi ? "-p" + (i + 1) : "";
        const reviewId = "lekcja-" + p.id + "-" + l.id + suffix;
        const id = "nauka-" + p.id + "-" + l.id + "-" + i;
        const aliases = [...new Set([
          canonical, shortKey,
          ...(str(raw.id) ? [str(raw.id)] : []),
          reviewId,
          p.id + "-" + l.id + suffix,
          p.id + "-" + l.id + "-p" + (i + 1),
          "lekcja-" + p.id + "-" + l.id + "-p" + (i + 1),
        ])];
        if ([id, ...aliases].some((x) => excluded.has(x))) return;
        const question = str(raw.text ?? raw.question ?? raw.prompt);
        const rawOptions = Array.isArray(raw.options) ? raw.options : Array.isArray(raw.answers) ? raw.answers : Array.isArray(raw.choices) ? raw.choices : [];
        const options = rawOptions
          .map((o, idx) => typeof o === "string"
            ? { idx, id: "o" + (idx + 1), key: "o" + (idx + 1), text: o.trim(), correct: false }
            : o && typeof o === "object"
              ? { idx, id: str(o.key ?? o.id) || "o" + (idx + 1), key: str(o.key ?? o.id) || "o" + (idx + 1), text: str(o.text ?? o.label), correct: o.correct === true }
              : null)
          .filter((o) => o && o.text);
        let correctKey = str(raw.correctId ?? raw.correctOptionId ?? raw.answerId);
        if (!correctKey && typeof raw.correct === "string") correctKey = raw.correct;
        if (!correctKey && Number.isInteger(raw.correctIndex) && rawOptions[raw.correctIndex]) {
          const o = rawOptions[raw.correctIndex];
          correctKey = typeof o === "object" ? str(o.key ?? o.id) || "o" + (raw.correctIndex + 1) : "o" + (raw.correctIndex + 1);
        }
        if (!correctKey) correctKey = options.find((o) => o.correct)?.key || "";
        const correct = options.find((o) => o.key === correctKey);
        if (!question || options.length < 2 || !correct) return;
        const explicit = tagOf(raw) || tagOf(l);
        const tag = explicit || PATH_TAGS[p.id] || str(p.id) || str(l.id);
        out.push({
          id, reviewId, aliases,
          area: tag, tag,
          areaLabel: areaLabels[tag] || str(raw.tagLabel ?? raw.dzialLabel) || (tag === p.id || tag === PATH_TAGS[p.id] ? str(p.title) : "") || tag,
          supplementary: true,
          needsVerification: true,
          category: str(p.category) || "torba",
          question, options,
          correctIndex: correct.idx,
          correctKey,
          explanation: str(raw.explanation ?? raw.feedback),
          commonErrorNote: str(raw.commonErrorNote),
          source: sourceString(raw.source ?? raw.sources ?? l.source ?? p.sourcesLabel),
          pathSourcesLabel: str(p.sourcesLabel),
          contentStatus: str(l.status ?? p.status) || "Treść do weryfikacji",
        });
      });
    }
  }
  return dedupe ? dedupeQuestions(out) : out;
}

/**
 * 1) niewidziane, równomiernie między działami,
 * 2) po ich wyczerpaniu najdawniej widziane.
 * Błędy z dzisiejszego dnia są zawsze pomijane.
 */
export function selectDailyQuestions(pool, { reviews = [], answeredIds = [], count = 5, areaFilter = "all", rng = () => Math.random(), history = null, today = warsawTodayKey() } = {}) {
  const scoped = dedupeQuestions((Array.isArray(pool) ? pool : []).filter((q) => isActiveQuestion(q) && (!areaFilter || areaFilter === "all" || (q.tag || q.area) === areaFilter)));
  const h = history || emptyHistory();
  const lookup = indexHistory(h);
  const legacy = new Map((answeredIds || []).map((id, i) => [String(id), i + 1]));
  const todayWrong = (reviews || []).filter((r) => r && r.addedAt && warsawTodayKey(new Date(r.addedAt)) === today);
  const wrongIds = new Set(todayWrong.map((r) => r.id));
  const wrongTexts = new Set(todayWrong.map((r) => normalizeQuestionText(r.question)).filter(Boolean));

  const unseen = [], seen = [];
  const counts = new Map();
  for (const q of shuffle(scoped, rng)) {
    const entries = lookup(q);
    const text = normalizeQuestionText(q.question);
    const tag = q.tag || q.area || "bez-dzialu";
    const shown = entries.filter((e) => !e.lessonOnly);
    const isLegacy = legacy.has(String(q.id));
    if (shown.length || isLegacy) {
      const n = shown.length ? shown.reduce((sum, e) => sum + Math.max(1, Number(e.count) || 0), 0) : 1;
      counts.set(tag, (counts.get(tag) || 0) + n);
    }
    if (entries.some((e) => e.wrongDay === today) || wrongIds.has(q.reviewId) || wrongIds.has(q.id) || (text && wrongTexts.has(text))) continue;
    if (!shown.length && !isLegacy) unseen.push(q);
    else {
      const recency = shown.length ? Math.max(...shown.map((e) => Number(e.seq) || 0)) : -1000000 + (legacy.get(String(q.id)) || 0);
      seen.push({ q, recency });
    }
  }
  seen.sort((a, b) => a.recency - b.recency);

  const groups = [];
  for (const q of Array.isArray(pool) ? pool : []) {
    if (q?.sessionGroups) {
      for (const g of q.sessionGroups) if (!groups.includes(g)) groups.push(g);
    }
  }
  const keys = (q) => new Set([q.id, q.reviewId, ...(q.aliases || [])].filter(Boolean).map(String));
  const limit = Math.min(scoped.length, Math.max(0, Math.floor(Number(count) || 0)));
  const picked = [];
  const inSession = new Map();
  const reviewIds = new Set((reviews || []).map((r) => r.id));
  const tag = (q) => q.tag || q.area || "bez-dzialu";
  const add = (q) => {
    const t = tag(q);
    picked.push({ ...q, fromReview: reviewIds.has(q.reviewId) || reviewIds.has(q.id) });
    inSession.set(t, (inSession.get(t) || 0) + 1);
    counts.set(t, (counts.get(t) || 0) + 1);
    if (groups.length) {
      const k = keys(q);
      const forbidden = new Set();
      for (const g of groups) if (g.some((x) => k.has(String(x)))) for (const x of g) forbidden.add(String(x));
      const allowed = (candidate) => ![...keys(candidate)].some((x) => forbidden.has(x));
      for (let i = unseen.length - 1; i >= 0; i--) if (!allowed(unseen[i])) unseen.splice(i, 1);
      for (let i = seen.length - 1; i >= 0; i--) if (!allowed(seen[i].q)) seen.splice(i, 1);
    }
  };

  // Rozłóż podobne niewidziane pytania na różne sesje przed wyczerpaniem puli.
  const sessionSize = Math.max(1, Math.floor(Number(count)) || 1);
  const sessionsLeft = Math.ceil(unseen.length / sessionSize);
  const unseenKeys = groups.length ? new Map(unseen.map((q) => [q, keys(q)])) : new Map();
  const rotationGroups = groups.length ? groups.map((g) => {
    const groupKeys = new Set(g.map(String));
    return new Set(unseen.filter((q) => [...unseenKeys.get(q)].some((k) => groupKeys.has(k))));
  }).filter((g) => g.size >= 2) : [];
  const rotationIds = rotationGroups.map((g) => new Set([...g].map((q) => String(q.id))));

  while (picked.length < limit && unseen.length) {
    let candidates = unseen.map((_, i) => i);
    let urgentCount = 0;
    for (let j = 0; j < rotationGroups.length; j++) {
      if (picked.some((q) => rotationIds[j].has(String(q.id)))) continue;
      const available = [];
      for (let i = 0; i < unseen.length; i++) if (rotationGroups[j].has(unseen[i])) available.push(i);
      if (available.length && available.length >= sessionsLeft && available.length > urgentCount) {
        urgentCount = available.length;
        candidates = available;
      }
    }
    let best = candidates[0];
    for (const i of candidates.slice(1)) {
      const a = tag(unseen[i]), b = tag(unseen[best]);
      const sa = inSession.get(a) || 0, sb = inSession.get(b) || 0;
      if (sa < sb || (sa === sb && (counts.get(a) || 0) < (counts.get(b) || 0))) best = i;
    }
    add(unseen.splice(best, 1)[0]);
  }

  // Po wyczerpaniu niewidzianych wracają dokładnie najdawniej wyświetlone pytania.
  while (picked.length < limit && seen.length) add(seen.shift().q);
  return shuffle(picked, rng);
}

export async function loadSupplementaryNauka(loadJSON, config = QUIZ_ENGINE_CONFIG, areaLabels = {}) {
  if (!config.includeNauka) return [];
  try {
    const [data, file] = await Promise.all([
      loadJSON("./content/nauka-urazy-v3.json"),
      loadJSON(config.naukaExclusionsFile),
    ]);
    const exclusions = [...parseNaukaExclusions(file), ...(config.excludeNaukaIds || [])];
    const questions = naukaQuizQuestions(data, exclusions, areaLabels);
    const groups = Array.isArray(file?.avoidTogetherInSameSession)
      ? file.avoidTogetherInSameSession.map((g) => Array.isArray(g) ? g : g?.ids).filter(Array.isArray)
      : [];
    for (const entry of ADDITIONAL_LESSONS) {
      if (!entry.includeInDailyQuiz) continue;
      try {
        const lesson = await loadJSON(entry.file);
        if (lesson && lesson.id === entry.lessonId) {
          questions.push(...naukaQuizQuestions(
            { paths: [{ id: entry.pathId, lessons: [lesson] }] },
            config.excludeNaukaIds || [],
            areaLabels,
          ));
        }
      } catch (error) {
        if (error?.code === "UPDATE_REQUIRED") throw error;
        console.warn("Dodatkowa lekcja niedostępna w quizie dnia.", entry.file);
      }
    }
    return questions.map((q) => ({ ...q, sessionGroups: groups }));
  } catch (error) {
    if (error?.code === "UPDATE_REQUIRED") throw error;
    console.warn("Dolosowanie z Nauki wyłączone: brak danych lub poprawnej listy wykluczeń.", error?.message || error);
    return [];
  }
}

/** Teksty pytań wyłączonych z losowania quizu dnia, także przed dołączeniem duplikatów. */
export function inactiveDailyTexts(data) {
  const excluded = new Set((QUIZ_ENGINE_CONFIG.excludeDailyIds || []).map(String));
  return new Set((Array.isArray(data?.questions) ? data.questions : [])
    .filter((q) => q && (q.active === false || excluded.has(String(q.id))))
    .map((q) => normalizeQuestionText(q.question))
    .filter(Boolean));
}
