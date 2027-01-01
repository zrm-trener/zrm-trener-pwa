/**
 * Lokalny stan aplikacji (localStorage). Tryb gościa, bez kont.
 * Niezbędny zapis do świadczenia usługi żądanej przez użytkownika
 * (postępy, ustawienia, zgody) — nie wymaga zgody T7.
 */

import { countDecisionSteps } from "./scoring.js";
import { QUIZ_ENGINE_CONFIG } from "./quiz-config.js";

const RESULTS_KEY = "zrm-trener-results-v1"; // zgodność z v0.1
const STATE_KEY = "zrm-trener-state-v2";
const SESSION_KEY = "zrm-trener-session-v1";

const DEFAULT_STATE = {
  onboarded: false,
  consents: null, // { textVersion, at, t3, t4, t5, t6, stats }
  profile: { name: "", role: "ratownik", dailyGoal: 3 },
  settings: {
    mode: "system", // system | light | dark
    accent: "karetka",
    textSize: "system", // system | large
    highContrast: false,
    humor: true,
    reduceMotion: false,
    sound: true,
    vibration: true,
    notifDaily: false,
    notifReviews: false,
  },
  purchased: false,
  reviews: [], // { id, kind, category, title, question, answer, source, reason, streak, addedAt, dueAt }
  quizStats: { answered: 0, correct: 0 },
  lessons: {}, // lessonId -> "done"
  streakDays: [], // "RRRR-MM-DD"
  dailyDone: {}, // "RRRR-MM-DD" -> liczba decyzji
  dailyQuiz: { days: [], protectedDays: [], bestStreak: 0, totalSessions: 0, lastCompletedDay: null, lastScore: null, lastSession: [], answeredIds: [] },
  reminders: {
    enabled: false,
    frequency: "1x",
    times: { morning: "07:30", noon: "12:30", evening: "19:00" },
    activeSlots: { morning: true, noon: false, evening: false },
    quietHours: { enabled: true, start: "22:00", end: "07:00" },
    iosHintDismissed: false,
  },
  prasowka: { readIssues: [] },
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* pełna pamięć — ignorujemy, aplikacja działa dalej */
  }
}

let state = null;

export function getState() {
  if (!state) {
    const saved = read(STATE_KEY, {});
    state = {
      ...structuredClone(DEFAULT_STATE),
      ...saved,
      profile: { ...DEFAULT_STATE.profile, ...(saved.profile || {}) },
      settings: { ...DEFAULT_STATE.settings, ...(saved.settings || {}) },
      dailyQuiz: {
        ...DEFAULT_STATE.dailyQuiz,
        ...(saved.dailyQuiz || {}),
        days: Array.isArray(saved.dailyQuiz?.days) ? saved.dailyQuiz.days : [],
        protectedDays: Array.isArray(saved.dailyQuiz?.protectedDays) ? saved.dailyQuiz.protectedDays : [],
        lastSession: Array.isArray(saved.dailyQuiz?.lastSession) ? saved.dailyQuiz.lastSession : [],
        answeredIds: Array.isArray(saved.dailyQuiz?.answeredIds) ? saved.dailyQuiz.answeredIds : [],
      },
      reminders: {
        ...DEFAULT_STATE.reminders,
        ...(saved.reminders || {}),
        times: { ...DEFAULT_STATE.reminders.times, ...(saved.reminders?.times || {}) },
        activeSlots: { ...DEFAULT_STATE.reminders.activeSlots, ...(saved.reminders?.activeSlots || {}) },
        quietHours: { ...DEFAULT_STATE.reminders.quietHours, ...(saved.reminders?.quietHours || {}) },
      },
      prasowka: {
        ...DEFAULT_STATE.prasowka,
        ...(saved.prasowka || {}),
        readIssues: Array.isArray(saved.prasowka?.readIssues) ? saved.prasowka.readIssues : [],
      },
    };
  }
  return state;
}

export function updateState(mutator) {
  const s = getState();
  mutator(s);
  write(STATE_KEY, s);
  return s;
}

export function todayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function markActiveToday() {
  updateState((s) => {
    const t = todayKey();
    if (!s.streakDays.includes(t)) s.streakDays = [...s.streakDays, t].slice(-60);
  });
}

export function currentStreak() {
  const days = new Set(getState().streakDays);
  let n = 0;
  const d = new Date();
  if (!days.has(todayKey(d))) d.setDate(d.getDate() - 1);
  while (days.has(todayKey(d))) {
    n += 1;
    d.setDate(d.getDate() - 1);
  }
  return n;
}


const WARSAW_DATE_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Warsaw",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Dzisiejsza data "RRRR-MM-DD" w strefie czasowej Europe/Warsaw. */
export function warsawTodayKey(d = new Date()) {
  return WARSAW_DATE_FMT.format(d);
}

function shiftDateKey(key, deltaDays) {
  const [y, m, day] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day + deltaDays));
  return dt.toISOString().slice(0, 10);
}

const NIGHT_SHIFT_MUTE_KEY = "zrm-trener-cisza-do";
const WARSAW_TIME_FMT = new Intl.DateTimeFormat("pl-PL", {
  timeZone: "Europe/Warsaw",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatWarsawTime(ms) {
  return WARSAW_TIME_FMT.format(new Date(ms));
}

/** Zwraca stan wyciszenia „Odsypiam po dyżurze nocnym” (zapis w localStorage: zrm-trener-cisza-do). */
export function getNightShiftMute(now = Date.now()) {
  try {
    const raw = localStorage.getItem(NIGHT_SHIFT_MUTE_KEY);
    if (!raw) return null;
    const until = Number(raw);
    if (!Number.isFinite(until) || until <= now) {
      localStorage.removeItem(NIGHT_SHIFT_MUTE_KEY);
      return null;
    }
    const diffMin = Math.max(1, Math.ceil((until - now) / 60000));
    return {
      until,
      untilLabel: formatWarsawTime(until),
      hoursLeft: Math.floor(diffMin / 60),
      minsLeft: diffMin % 60,
    };
  } catch {
    return null;
  }
}

/** Włącza tryb „Odsypiam po dyżurze nocnym” na 12 h i chroni serię przed przerwaniem. */
export function activateNightShiftMute(now = Date.now()) {
  const until = now + 12 * 3600 * 1000;
  try { localStorage.setItem(NIGHT_SHIFT_MUTE_KEY, String(until)); } catch {}
  const d1 = warsawTodayKey(new Date(now));
  const d2 = warsawTodayKey(new Date(until));
  updateState((s) => {
    const p = new Set(Array.isArray(s.dailyQuiz?.protectedDays) ? s.dailyQuiz.protectedDays : []);
    p.add(d1);
    p.add(d2);
    s.dailyQuiz.protectedDays = [...p].sort().slice(-365);
  });
  return getNightShiftMute(now);
}

/** Anuluje wyciszenie po dyżurze nocnym. */
export function cancelNightShiftMute() {
  try { localStorage.removeItem(NIGHT_SHIFT_MUTE_KEY); } catch {}
}

/** Liczy serię wstecz: dni z protectedDays (tryb po dyżurze) nie przerywają serii. */
function streakFromDays(daysSet, protectedSet, startKey) {
  let n = 0;
  let cur = startKey;
  let guard = 0;
  while (guard < 400) {
    guard += 1;
    if (daysSet.has(cur)) {
      n += 1;
      cur = shiftDateKey(cur, -1);
    } else if (protectedSet.has(cur)) {
      cur = shiftDateKey(cur, -1);
    } else {
      break;
    }
  }
  return n;
}

/** Statystyki serii „Szybkiego quizu dnia” (strefa Europe/Warsaw, z ochroną dnia po dyżurze). */
export function getDailyQuizStreak(today = warsawTodayKey()) {
  const dq = getState().dailyQuiz || DEFAULT_STATE.dailyQuiz;
  const daysSet = new Set(Array.isArray(dq.days) ? dq.days : []);
  const protectedSet = new Set(Array.isArray(dq.protectedDays) ? dq.protectedDays : []);
  const completedToday = daysSet.has(today);
  const startKey = completedToday ? today : shiftDateKey(today, -1);
  const current = streakFromDays(daysSet, protectedSet, startKey);
  const best = Math.max(dq.bestStreak || 0, current);
  return {
    current,
    best,
    completedToday,
    protectedToday: protectedSet.has(today),
    totalSessions: dq.totalSessions || 0,
    todayKey: today,
    lastScore: dq.lastScore || null,
    lastSession: Array.isArray(dq.lastSession) ? dq.lastSession : [],
  };
}

/** Zapisuje ukończenie sesji „Szybkiego quizu dnia” wg daty Europe/Warsaw. */
export function recordDailyQuizCompletion({ score, total, sessionLog = [], answeredIds = [], dateKey = warsawTodayKey() }) {
  updateState((s) => {
    const dq = s.dailyQuiz || { days: [], protectedDays: [], bestStreak: 0, totalSessions: 0, lastCompletedDay: null, lastScore: null, lastSession: [], answeredIds: [] };
    const days = Array.isArray(dq.days) ? [...dq.days] : [];
    if (!days.includes(dateKey)) {
      days.push(dateKey);
      days.sort();
    }
    const trimmed = days.slice(-365);
    const protectedSet = new Set(Array.isArray(dq.protectedDays) ? dq.protectedDays : []);
    const cur = streakFromDays(new Set(trimmed), protectedSet, dateKey);
    // Pełny zbiór unikalnych id; ponowiona odpowiedź trafia na koniec. Rozmiar ogranicza liczba pytań.
    const currentAnswered = [...new Set(answeredIds || [])];
    const currentSet = new Set(currentAnswered);
    const mergedAnswered = [
      ...new Set((Array.isArray(dq.answeredIds) ? dq.answeredIds : []).filter((id) => !currentSet.has(id))),
      ...currentAnswered,
    ];
    s.dailyQuiz = {
      ...dq,
      days: trimmed,
      bestStreak: Math.max(dq.bestStreak || 0, cur),
      totalSessions: (dq.totalSessions || 0) + 1,
      lastCompletedDay: dateKey,
      lastScore: { score, total },
      lastSession: sessionLog.slice(0, 10),
      answeredIds: mergedAnswered,
    };
    if (!s.streakDays.includes(dateKey)) s.streakDays = [...s.streakDays, dateKey].slice(-60);
  });
  return getDailyQuizStreak(dateKey);
}

/** Oznacza wydanie Ratowniczej prasówki jako przeczytane. */
export function markPrasowkaRead(issueId) {
  updateState((s) => {
    const cur = Array.isArray(s.prasowka?.readIssues) ? s.prasowka.readIssues : [];
    if (!cur.includes(issueId)) s.prasowka = { readIssues: [...cur, issueId] };
  });
}

/* ---------- wyniki scenariuszy ---------- */
/** Klucz tożsamości przebiegu: runId, a dla starszych wpisów (bez runId) scenariusz + start + koniec. */
const runKey = (r) => r.runId || `${r.scenarioId}|${r.startedAt}|${r.finishedAt}`;
export function loadResults() {
  const data = read(RESULTS_KEY, []);
  if (!Array.isArray(data)) return [];
  // dawny błąd: finish() zapisywało każdy przebieg dwa razy (inne id, ten sam start i koniec) — odczyt je scala
  const seen = new Set();
  const uniq = data.filter((r) => { const k = runKey(r); if (seen.has(k)) return false; seen.add(k); return true; });
  if (uniq.length !== data.length) write(RESULTS_KEY, uniq);
  return uniq;
}
export function saveResult(result) {
  const items = loadResults();
  const dup = items.find((r) => runKey(r) === runKey(result));
  if (dup) return dup; // idempotentne: ten sam przebieg nie zapisze się drugi raz
  items.unshift(result);
  write(RESULTS_KEY, items.slice(0, 100));
  return result;
}
export function lastResultFor(scenarioId) {
  return loadResults().find((r) => r.scenarioId === scenarioId) || null;
}

export function resultFromSnapshot(snap, runId = null) {
  const decisions = snap.history.filter((s) => !s.timedOut);
  const avgMs = snap.history.length
    ? Math.round(snap.history.reduce((a, s) => a + s.decisionMs, 0) / snap.history.length)
    : 0;
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `r-${Date.now()}`,
    runId: runId || undefined,
    scenarioId: snap.scenario.id,
    scenarioVersion: snap.scenario.version,
    scenarioTitle: snap.scenario.title,
    category: snap.scenario.category || "",
    startedAt: snap.startedAt ? new Date(snap.startedAt).toISOString() : null,
    finishedAt: snap.finishedAt ? new Date(snap.finishedAt).toISOString() : null,
    // werdykt liczy scoring.verdict() z kroków i PASS_RULE — nie zapisujemy go na sztywno
    totalSteps: snap.totalSteps ?? countDecisionSteps(snap.scenario),
    ...(snap.extended ? { arrested: Boolean(snap.arrested), variant: snap.variant, variantMode: snap.variantMode, stage: snap.stage } : {}),
    aborted: snap.aborted,
    hadCritical: snap.hadCritical,
    score: snap.score,
    maxScore: snap.maxScore,
    correctCount: snap.history.filter((s) => s.correct).length,
    stepCount: snap.history.length,
    decisionCount: decisions.length,
    avgDecisionMs: avgMs,
    pauses: snap.pauses || [],
    steps: snap.history,
  };
}

/* ---------- przerwana sesja scenariusza ---------- */
export function saveSession(data) {
  write(SESSION_KEY, { ...data, savedAt: Date.now() });
}
export function loadSession() {
  return read(SESSION_KEY, null);
}
export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

/* ---------- powtórki: wraca, aż 2 poprawne odpowiedzi z rzędu ---------- */
export const REVIEW_TARGET = 2;

// Rejestr wyłączonych pytań odczytywany z bieżącej treści. Stare fiszki pozostają zapisane,
// ale nie są pokazywane ani liczone; po ponownym włączeniu pytania wrócą.
const inactiveReviews = new Map();

function reviewInactiveIds(path, data) {
  const ids = new Set();
  if (!data || typeof data !== "object") return ids;
  const excluded = new Set((QUIZ_ENGINE_CONFIG.excludeDailyIds || []).map(String));
  if (path === "./content/quiz-przypomnienia.json" || (QUIZ_ENGINE_CONFIG.additionalBanks || []).includes(path)) {
    for (const q of Array.isArray(data.questions) ? data.questions : []) {
      if (q && q.id != null && (q.active === false || excluded.has(String(q.id)))) ids.add("qp-" + String(q.id));
    }
  } else if (path === "./content/nauka-urazy-v3.json") {
    const paths = [data.highlight, ...(Array.isArray(data.paths) ? data.paths : [])].filter(Boolean);
    for (const p of paths) {
      for (const l of Array.isArray(p.lessons) ? p.lessons : []) {
        if (!l) continue;
        const multi = Array.isArray(l.quizzes) ? l.quizzes : Array.isArray(l.questions) ? l.questions : null;
        if (multi && multi.length) {
          multi.forEach((q, i) => {
            if (q && q.active === false) {
              ids.add("lekcja-" + p.id + "-" + l.id + "-p" + (i + 1));
              if (multi.length === 1) ids.add("lekcja-" + p.id + "-" + l.id);
            }
          });
        } else {
          const q = l.question ?? l.checkQuestion ?? l.quiz;
          if (q && q.active === false) ids.add("lekcja-" + p.id + "-" + l.id);
        }
      }
    }
  } else if (path === "./content/quiz.json") {
    for (const q of Array.isArray(data.questions) ? data.questions : []) {
      if (q && q.id != null && q.active === false) ids.add("quiz-" + String(q.id));
    }
  }
  return ids;
}

export function registerQuizContent(path, data) {
  inactiveReviews.set(path, reviewInactiveIds(path, data));
}

export function registerAdditionalLesson(entry, lesson) {
  inactiveReviews.set(entry.file, reviewInactiveIds("./content/nauka-urazy-v3.json", {
    paths: [{ id: entry.pathId, lessons: [lesson] }],
  }));
}

export function isReviewVisible(item) {
  if (!item || item.active === false) return false;
  const id = String(item.id);
  if ((QUIZ_ENGINE_CONFIG.excludeDailyIds || []).some((x) => id === "qp-" + x)) return false;
  for (const ids of inactiveReviews.values()) if (ids.has(id)) return false;
  return true;
}

export function visibleReviews() {
  return (getState().reviews || []).filter(isReviewVisible);
}

export function addReview(item) {
  if (!isReviewVisible(item)) return;
  updateState((s) => {
    const existing = s.reviews.find((r) => r.id === item.id);
    if (existing) {
      existing.streak = 0;
      existing.reason = item.reason || existing.reason;
    } else {
      s.reviews = [...s.reviews, { streak: 0, addedAt: Date.now(), ...item }];
    }
  });
}

/** @returns {"mastered"|"again"|"progress"} */
export function answerReview(id, correct) {
  let outcome = "again";
  updateState((s) => {
    const r = s.reviews.find((x) => x.id === id);
    if (!r) return;
    if (correct) {
      r.streak += 1;
      outcome = "progress";
      if (r.streak >= REVIEW_TARGET) {
        s.reviews = s.reviews.filter((x) => x.id !== id);
        const day = todayKey();
        s.masteredToday = { day, n: (s.masteredToday?.day === day ? s.masteredToday.n : 0) + 1 };
        outcome = "mastered";
      }
    } else {
      r.streak = 0;
    }
  });
  return outcome;
}

/* ---------- eksport / usunięcie danych ---------- */
export function exportAll() {
  return {
    eksport: "ZRM Trener — dane lokalne",
    utworzono: new Date().toISOString(),
    stan: getState(),
    wyniki: loadResults(),
    przerwanaSesja: loadSession(),
  };
}

export function wipeAll() {
  const keys = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const k = localStorage.key(i);
    if (k && k.startsWith("zrm-trener")) keys.push(k);
  }
  keys.forEach((k) => localStorage.removeItem(k));
  state = null;
}
