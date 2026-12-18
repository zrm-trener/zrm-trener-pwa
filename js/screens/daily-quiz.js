/**
 * Szybki quiz dnia — Etap 1 (PWA offline, bez backendu).
 * Pula 50 pytań budowana w locie z content/nauka.json (ERC 2025 + Torba ZRM).
 * Priorytet powtórek błędów z localStorage, tasowanie Fisher–Yates, ocena po key,
 * seria dni liczona w strefie czasowej Europe/Warsaw.
 */
import { h, icon, catChip } from "../ui.js";
import { subScreen, go, loadJSON, runtime, openFeedback, plural } from "../core.js";
import { shuffle, displayOrder } from "../shuffle.js";
import {
  getState,
  updateState,
  addReview,
  warsawTodayKey,
  getDailyQuizStreak,
  recordDailyQuizCompletion,
} from "../storage.js";

const REVIEW_LABEL = "Treść do weryfikacji";
const EDU_NOTE = "Materiał edukacyjny, nie do użytku przy pacjencie.";

const str = (v) => (typeof v === "string" ? v.trim() : "");
const dni = (n) => `${n} ${n === 1 ? "dzień" : "dni"}`;

function normalizeOption(o, i) {
  if (!o || typeof o !== "object") return null;
  const key = str(o.key ?? o.id) || `o${i + 1}`;
  const text = str(o.text ?? o.label);
  if (!text) return null;
  return { key, text };
}

function normalizeQuizItem(raw, meta) {
  if (!raw || typeof raw !== "object") return null;
  const question = str(raw.question ?? raw.text ?? raw.prompt);
  const options = Array.isArray(raw.options) ? raw.options.map(normalizeOption).filter(Boolean) : [];
  const correct = str(raw.correct ?? raw.correctId);
  if (!question || options.length < 2 || !options.some((o) => o.key === correct)) return null;
  return {
    id: meta.id,
    pathId: meta.pathId,
    pathTitle: meta.pathTitle,
    category: meta.category || "torba",
    lessonId: meta.lessonId,
    lessonTitle: meta.lessonTitle,
    question,
    options,
    correct,
    explanation: str(raw.explanation ?? raw.feedback),
    source: str(raw.source ?? meta.lessonSource),
    status: str(meta.status) || REVIEW_LABEL,
    educationalNote: str(meta.educationalNote) || EDU_NOTE,
  };
}

/**
 * Zbiera unikalną pulę pytań z content/nauka.json (ERC 2025 + Torba ZRM = 50 pytań).
 * Gdy lekcja posiada quizzes[], pomija pojedyncze pole quiz (alias dla quizzes[0]).
 */
export function collectDailyQuizPool(nauka) {
  if (!nauka || typeof nauka !== "object") return [];
  const paths = [];
  if (nauka.highlight && Array.isArray(nauka.highlight.lessons)) {
    paths.push({ ...nauka.highlight, category: nauka.highlight.category || "torba" });
  }
  if (Array.isArray(nauka.paths)) {
    for (const p of nauka.paths) {
      if (p && Array.isArray(p.lessons)) paths.push(p);
    }
  }
  const pool = [];
  const seenIds = new Set();
  for (const p of paths) {
    for (const l of p.lessons) {
      if (!l || typeof l !== "object") continue;
      const multi = Array.isArray(l.quizzes) && l.quizzes.length ? l.quizzes : null;
      const list = multi || (l.quiz && typeof l.quiz === "object" ? [l.quiz] : []);
      list.forEach((raw, qi) => {
        const id = multi ? `lekcja-${p.id}-${l.id}-p${qi + 1}` : `lekcja-${p.id}-${l.id}`;
        if (seenIds.has(id)) return;
        const item = normalizeQuizItem(raw, {
          id,
          pathId: p.id,
          pathTitle: str(p.title) || p.id,
          category: p.category || "torba",
          lessonId: l.id,
          lessonTitle: str(l.title) || l.id,
          lessonSource: l.source,
          status: l.status ?? p.status,
          educationalNote: p.educationalNote,
        });
        if (item) {
          seenIds.add(id);
          pool.push(item);
        }
      });
    }
  }
  return pool;
}

/**
 * Dobiera count pytań (3 lub 5): priorytetowo z kolejki powtórek błędów, resztę losowo bez powtórek.
 */
export function pickDailyQuestions(pool, reviews = [], count = 5, rng = () => Math.random()) {
  const reviewIds = new Set((reviews || []).map((r) => r.id));
  const due = shuffle(pool.filter((q) => reviewIds.has(q.id)), rng).map((q) => ({ ...q, fromReview: true }));
  const rest = shuffle(pool.filter((q) => !reviewIds.has(q.id)), rng).map((q) => ({ ...q, fromReview: false }));
  return [...due, ...rest].slice(0, Math.min(count, pool.length));
}

/** Zawsze widoczne etykiety weryfikacji (nigdy za ?recenzja=1; bez pól wewnętrznych). */
function dailyQuizLabels(status = REVIEW_LABEL, eduNote = EDU_NOTE) {
  return h("div", { class: "lesson-labels", "data-testid": "dq-labels" },
    h("p", { class: "lesson-review", role: "note", "data-testid": "dq-review-label" }, icon("warn"), h("span", {}, h("b", {}, status || REVIEW_LABEL))),
    h("p", { class: "lesson-legal", role: "note", "data-testid": "dq-edu-label" }, eduNote || EDU_NOTE));
}

/** Karta wejściowa „Szybki quiz dnia” na ekran Start i na górę zakładki Nauka. */
export function dailyQuizEntryCard(testid = "card-daily-quiz") {
  const streak = getDailyQuizStreak();
  const reviewsCount = (getState().reviews || []).length;
  const statusTag = streak.completedToday
    ? h("span", { class: "tag dq-tag-done", "data-testid": `${testid}-status` }, icon("check"), "Zrobiony dziś")
    : h("span", { class: "tag dq-tag-new", "data-testid": `${testid}-status` }, icon("bolt"), streak.current > 0 ? `Seria: ${dni(streak.current)}` : "1–2 min");

  const metaParts = ["3 lub 5 pytań", "pula 50 pytań"];
  if (reviewsCount > 0) metaParts.push(`priorytet powtórek (${reviewsCount})`);

  return h("section", { class: "card dq-entry-card", "data-testid": testid, "aria-label": "Szybki quiz dnia" },
    h("div", { class: "row" },
      statusTag,
      streak.best > 0 ? h("span", { class: "small muted tnum", style: { marginLeft: "auto" } }, `Rekord: ${dni(streak.best)}`) : null),
    h("h2", { class: "h2", style: { marginTop: "6px" } }, "Szybki quiz dnia"),
    h("p", { class: "small muted" }, metaParts.join(" · ")),
    h("p", { class: "dq-entry-disclaimer", role: "note" }, `${REVIEW_LABEL} · ${EDU_NOTE}`),
    h("a", { class: "btn btn-filled btn-block dq-entry-btn", href: "#/szybki-quiz", "data-testid": `${testid}-btn` },
      icon("play"), streak.completedToday ? "Zagraj kolejną serię" : "Rozpocznij szybki quiz"));
}

/* ---------------- Ekran Szybkiego quizu dnia ---------------- */
export async function dailyQuizScreen(_, query) {
  const nauka = await loadJSON("./content/nauka.json");
  const pool = collectDailyQuizPool(nauka);
  const body = h("div", { class: "stack lesson-rich", "data-testid": "dq-body" });

  let sessionLength = Number(query?.get("n")) === 3 ? 3 : 5;
  let qs = [];
  let idx = 0;
  let correctCount = 0;
  let wrongCount = 0;

  const drawSetup = () => {
    runtime.inSession = false;
    const streak = getDailyQuizStreak();
    const reviewIds = new Set((getState().reviews || []).map((r) => r.id));
    const dueCount = pool.filter((q) => reviewIds.has(q.id)).length;

    const btn3 = h("button", {
      type: "button",
      class: "dq-len-btn",
      "aria-pressed": String(sessionLength === 3),
      "data-testid": "dq-len-3",
      onclick: () => { sessionLength = 3; updateLenButtons(); },
    }, h("b", {}, "3 pytania"), h("span", { class: "xs muted" }, "ok. 1 min"));

    const btn5 = h("button", {
      type: "button",
      class: "dq-len-btn",
      "aria-pressed": String(sessionLength === 5),
      "data-testid": "dq-len-5",
      onclick: () => { sessionLength = 5; updateLenButtons(); },
    }, h("b", {}, "5 pytań"), h("span", { class: "xs muted" }, "ok. 2 min"));

    const updateLenButtons = () => {
      btn3.setAttribute("aria-pressed", String(sessionLength === 3));
      btn5.setAttribute("aria-pressed", String(sessionLength === 5));
    };

    body.replaceChildren(
      dailyQuizLabels(),
      h("section", { class: "card stack", "data-testid": "dq-setup" },
        h("div", { class: "row" },
          h("span", { class: "overline grow" }, "Trening dzienny"),
          h("span", { class: "small muted tnum", "data-testid": "dq-pool-count" }, `Pula: ${pool.length} pytań`)),
        h("p", { class: "small" },
          dueCount > 0
            ? `Na start dobierzemy ${Math.min(dueCount, sessionLength)} ${plural(Math.min(dueCount, sessionLength), "pytanie", "pytania", "pytań")} z Twoich powtórek błędów, a resztę dolosujemy z ERC 2025 i Torby ZRM.`
            : "Pytania losujemy z puli ERC 2025 i Torby ZRM. Błędne odpowiedzi trafiają automatycznie do Powtórek."),
        h("div", { class: "dq-stats-row", "data-testid": "dq-setup-streak" },
          h("div", { class: "dq-stat-box" },
            h("span", { class: "xs muted" }, "Aktualna seria"),
            h("b", { class: "tnum", "data-testid": "dq-setup-streak-current" }, dni(streak.current))),
          h("div", { class: "dq-stat-box" },
            h("span", { class: "xs muted" }, "Rekord"),
            h("b", { class: "tnum", "data-testid": "dq-setup-streak-best" }, dni(streak.best))),
          h("div", { class: "dq-stat-box" },
            h("span", { class: "xs muted" }, "Dziś"),
            h("b", { "data-testid": "dq-setup-today" }, streak.completedToday ? "Ukończony" : "Do zrobienia"))),
        h("div", { class: "stack", style: { gap: "6px" } },
          h("span", { class: "overline" }, "Liczba pytań"),
          h("div", { class: "dq-len-group", role: "group", "aria-label": "Liczba pytań w quizie" }, btn3, btn5)),
        h("button", {
          type: "button",
          class: "btn btn-filled btn-big btn-block",
          "data-testid": "dq-start",
          onclick: () => startSession(),
        }, icon("play"), "Rozpocznij szybki quiz")),
    );
    window.scrollTo(0, 0);
  };

  const startSession = () => {
    const reviews = getState().reviews || [];
    qs = pickDailyQuestions(pool, reviews, sessionLength);
    idx = 0;
    correctCount = 0;
    wrongCount = 0;
    runtime.inSession = true;
    drawQuestion();
  };

  const drawQuestion = () => {
    if (idx >= qs.length) return drawSummary();
    const q = qs[idx];
    const order = displayOrder(q.options, q); // Fisher–Yates przy każdym wyświetleniu; ocena po key
    const fb = h("div", { class: "stack", "aria-live": "polite" });

    const opts = order.map((o, pos) =>
      h("button", {
        type: "button",
        class: "qopt",
        "data-opt-key": o.key,
        "data-testid": `dq-opt-${o.key}`,
        onclick: (e) => handleAnswer(o, e.currentTarget),
      },
        h("span", { class: "key" }, "ABCD"[pos] || String(pos + 1)),
        h("span", { class: "grow" }, o.text)));

    const handleAnswer = (chosen, btn) => {
      const ok = chosen.key === q.correct;
      const correctOpt = q.options.find((x) => x.key === q.correct);
      opts.forEach((b) => {
        b.disabled = true;
        if (b.dataset.optKey === q.correct) b.classList.add("correct");
      });
      if (ok) {
        correctCount += 1;
      } else {
        wrongCount += 1;
        btn.classList.add("wrong");
        addReview({
          id: q.id,
          kind: "fiszka",
          category: q.category,
          title: q.lessonTitle,
          question: q.question,
          answer: correctOpt?.text || "",
          source: q.source || "Materiał edukacyjny ZRM Trener",
          reason: "Błąd w szybkim quizie dnia",
        });
      }
      updateState((s) => {
        s.quizStats.answered += 1;
        if (ok) s.quizStats.correct += 1;
        const day = warsawTodayKey();
        s.dailyDone[day] = (s.dailyDone[day] || 0) + 1;
      });

      const isLast = idx === qs.length - 1;
      fb.replaceChildren(
        h("p", { class: ok ? "ok-box" : "bad-box", role: "status", "data-testid": "dq-verdict" },
          h("b", {}, ok ? "Poprawna odpowiedź. " : "Niepoprawna odpowiedź. "),
          ok ? "" : `Poprawna: ${correctOpt?.text || ""}`),
        q.explanation
          ? h("div", { class: "card lesson-expl", "data-testid": "dq-explanation" },
              h("p", { class: "overline" }, "Wyjaśnienie"),
              h("p", {}, q.explanation))
          : null,
        q.source
          ? h("p", { class: "small lesson-source", "data-testid": "dq-source" }, h("b", {}, "Źródło: "), q.source)
          : null,
        h("button", {
          type: "button",
          class: "btn btn-filled btn-big btn-block",
          "data-testid": "dq-next",
          onclick: () => { idx += 1; drawQuestion(); },
        }, isLast ? "Zobacz podsumowanie" : `Następne pytanie (${idx + 2} z ${qs.length})`),
      );
      fb.querySelector("[data-testid=dq-verdict]")?.scrollIntoView?.({ block: "nearest" });
    };

    body.replaceChildren(
      dailyQuizLabels(q.status, q.educationalNote),
      h("div", { class: "row" },
        h("b", { class: "grow tnum", "data-testid": "dq-counter" }, `Pytanie ${idx + 1} z ${qs.length}`),
        q.fromReview
          ? h("span", { class: "tag tag-info", "data-testid": "dq-from-review" }, icon("refresh"), "Z powtórek")
          : catChip(q.category)),
      h("div", { class: "progress-line" }, h("i", { style: { width: `${(idx / qs.length) * 100}%` } })),
      h("p", { class: "xs muted" }, `${q.pathTitle} · ${q.lessonTitle}`),
      h("p", { class: "question", "data-testid": "dq-question" }, q.question),
      ...opts,
      fb,
    );
    window.scrollTo(0, 0);
  };

  const drawSummary = () => {
    runtime.inSession = false;
    const streak = recordDailyQuizCompletion({ score: correctCount, total: qs.length });
    const pct = qs.length ? Math.round((correctCount / qs.length) * 100) : 0;

    body.replaceChildren(
      dailyQuizLabels(),
      h("section", { class: "card stack", "data-testid": "dq-summary" },
        h("p", { class: "overline" }, "Podsumowanie sesji"),
        h("div", { class: "row" },
          h("b", { class: "h1 tnum", "data-testid": "dq-score" }, `${correctCount} z ${qs.length}`),
          h("span", { class: "tag dq-tag-done", style: { marginLeft: "auto" } }, `${pct}% poprawnych`)),
        h("div", { class: "dq-stats-row" },
          h("div", { class: "dq-stat-box" },
            h("span", { class: "xs muted" }, "Aktualna seria"),
            h("b", { class: "tnum", "data-testid": "dq-streak-current" }, dni(streak.current))),
          h("div", { class: "dq-stat-box" },
            h("span", { class: "xs muted" }, "Rekord serii"),
            h("b", { class: "tnum", "data-testid": "dq-streak-best" }, dni(streak.best))),
          h("div", { class: "dq-stat-box" },
            h("span", { class: "xs muted" }, "Dziś (PL)"),
            h("b", { "data-testid": "dq-streak-today" }, "Ukończony"))),
        wrongCount > 0
          ? h("p", { class: "small muted", "data-testid": "dq-errors-saved" },
              `Błędne odpowiedzi (${wrongCount}) zostały zapisane w Powtórkach i wrócą z priorytetem w kolejnym quizie.`)
          : h("p", { class: "small muted" }, "Bez błędów w tej serii. Świetna robota!"),
        h("div", { class: "stack", style: { gap: "8px", marginTop: "4px" } },
          h("button", {
            type: "button",
            class: "btn btn-filled btn-big btn-block",
            "data-testid": "dq-again",
            onclick: () => startSession(),
          }, icon("refresh"), "Kolejna szybka seria"),
          wrongCount > 0
            ? h("button", {
                type: "button",
                class: "btn btn-tonal btn-big btn-block",
                "data-testid": "dq-go-reviews",
                onclick: () => go("#/powtorki"),
              }, "Przejdź do Powtórek błędów")
            : null,
          h("button", {
            type: "button",
            class: "btn btn-outlined btn-big btn-block",
            "data-testid": "dq-home",
            onclick: () => go("#/start"),
          }, "Wróć na Start"))),
    );
    window.scrollTo(0, 0);
  };

  drawSetup();

  const el = subScreen("szybki-quiz", "Szybki quiz dnia", [
    body,
    h("button", {
      type: "button",
      class: "btn btn-text",
      onclick: () => openFeedback({ type: "watpliwosc", screen: "szybki-quiz", scenarioId: null }),
    }, icon("flag"), "Zgłoś wątpliwość"),
  ], { backTo: "#/start", closeIcon: true });
  el._onLeave = () => { runtime.inSession = false; };
  return el;
}
