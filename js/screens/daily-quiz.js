/**
 * Szybki quiz dnia — Moduł 1 (wg spec-quiz-przypomnienia-v1.md).
 * content/quiz-przypomnienia.json (mapowanie options[] + correctIndex przed tasowaniem Fisher–Yates).
 * Najpierw pytania niewidziane, mieszane między działami; potem najdawniej widziane. Seria dni Europe/Warsaw.
 */
import { h, icon } from "../ui.js";
import { subScreen, go, loadJSON, runtime, openFeedback, plural } from "../core.js";
import { displayOrder } from "../shuffle.js";
import { QUIZ_ENGINE_CONFIG } from "../quiz-config.js";
import { isActiveQuestion, inactiveDailyTexts, normalizeQuestionText, dedupeQuestions, loadSupplementaryNauka, readQuizHistory, recordQuizShown, recordQuizWrong, selectDailyQuestions, tagOf } from "../quiz-selection.js";
import { wenflAvatar, wenflReaction } from "../wenfloniusz.js";
import {
  getState,
  visibleReviews,
  isReviewVisible,
  updateState,
  addReview,
  warsawTodayKey,
  getDailyQuizStreak,
  getNightShiftMute,
  recordDailyQuizCompletion,
} from "../storage.js";

const REVIEW_LABEL = "Treść do weryfikacji";
const EDU_NOTE = "Materiał edukacyjny, nie do użytku przy pacjencie";
const ERC_FORMULA = "Oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału.";

const str = (v) => (typeof v === "string" ? v.trim() : "");
const dni = (n) => `${n} ${n === 1 ? "dzień" : "dni"}`;

const AREA_TO_CAT = {
  als: "als",
  bls: "bls",
  leki: "torba",
  kompetencje: "pulapki",
  "ekg-stany": "als",
  urazy: "urazy",
};

/** Normalizuje bank pytań dowolnej wielkości (options[] + correctIndex albo key -> opcje z oryginalnym idx). */
export function normalizeQuizPool(data) {
  const list = Array.isArray(data?.questions) ? data.questions : [];
  const declared = Array.isArray(data?.areas) ? data.areas : Array.isArray(data?.dzialy) ? data.dzialy : [];
  const labels = new Map(declared.filter((a) => a && a.id).map((a) => [String(a.id), str(a.label) || String(a.id)]));
  const pool = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object" || raw.active === false) continue;
    const id = typeof raw.id === "number" ? String(raw.id) : str(raw.id);
    const question = str(raw.question);
    const opts = Array.isArray(raw.options)
      ? raw.options.map((o, idx) => o && typeof o === "object"
        ? { idx, id: str(o.key ?? o.id) || ("o" + (idx + 1)), key: str(o.key ?? o.id) || ("o" + (idx + 1)), text: str(o.text ?? o.label) }
        : { idx, id: String(idx), key: String(idx), text: str(o) }).filter((o) => o.text)
      : [];
    let correct = null;
    if (typeof raw.correct === "string") correct = opts.find((o) => o.key === raw.correct);
    else if (Number.isInteger(raw.correctIndex)) correct = opts.find((o) => o.idx === raw.correctIndex);
    if (!id || !question || opts.length < 2 || !correct) continue;
    const area = str(raw.area) || tagOf(raw) || "bez-dzialu";
    pool.push({
      id,
      reviewId: "qp-" + id,
      area,
      tag: area,
      areaLabel: labels.get(area) || str(raw.areaLabel ?? raw.tagLabel ?? raw.dzialLabel) || area,
      needsVerification: /do weryfikacji|do-weryfikacji/i.test(str(raw.status) || str(data?.status) || REVIEW_LABEL) || str(data?.status) === REVIEW_LABEL,
      category: AREA_TO_CAT[area] || (["torba", "pulapki"].includes(area) ? area : "torba"),
      question,
      options: opts,
      correctIndex: correct.idx,
      correctKey: correct.key,
      explanation: str(raw.explanation),
      commonErrorNote: str(raw.commonErrorNote),
      source: str(raw.source),
    });
  }
  const meta = {
    reviewLabel: str(data?.status) || REVIEW_LABEL,
    disclaimer: str(data?.disclaimer) || EDU_NOTE,
    ercFormula: str(data?.ercFormula) || ERC_FORMULA,
    areas: declared,
  };
  return { meta, pool };
}

function areasForPool(declared, pool) {
  const areas = [];
  const known = new Map();
  pool = pool.filter(isActiveQuestion);
  for (const a of declared || []) {
    if (!a || !a.id) continue;
    const id = String(a.id);
    const mine = pool.filter((q) => q.area === id);
    const supplementary = mine.filter((q) => q.supplementary).length;
    const declaredCount = Number.isInteger(a.count) && a.count >= 0;
    if (known.has(id)) {
      // Dodatkowy bank może rozszerzać ten sam dział.
      if (declaredCount) known.get(id).count += a.count;
      continue;
    }
    const count = declaredCount ? a.count + supplementary : mine.length;
    const area = { ...a, id, label: str(a.label) || id, count };
    known.set(id, area);
    if (count > 0) areas.push(area);
  }
  for (const q of pool) {
    if (known.has(q.area)) continue;
    const area = { id: q.area, label: q.areaLabel || q.area, count: pool.filter((x) => x.area === q.area).length };
    known.set(q.area, area);
    areas.push(area);
  }
  return areas;
}

/**
 * Dobiera count pytań (3 lub 5):
 * 1) pytania jeszcze niewidziane, równomiernie między działami,
 * 2) po ich wyczerpaniu najdawniej widziane.
 * Błędy trafiają do osobnego trybu Powtórki.
 */
export function pickDailyQuestions(pool, reviews = [], answeredIds = [], count = 5, areaFilter = "all", rng = () => Math.random(), history = null) {
  return selectDailyQuestions(pool, { reviews, answeredIds, count, areaFilter, rng: rng || (() => Math.random()), history });
}

/** Zawsze widoczne etykiety bezpieczeństwa i ERC 2025 (nigdy za ?recenzja=1). */
export function dailyQuizLabels(meta = {}, question = null) {
  return h("div", { class: "lesson-labels", "data-testid": "dq-labels" },
    h("p", { class: "lesson-review", role: "note", "data-testid": "dq-review-label" },
      icon("warn"), h("span", {}, h("b", {}, question?.needsVerification && !/do weryfikacji/i.test(meta.reviewLabel || "") ? REVIEW_LABEL : meta.reviewLabel || REVIEW_LABEL))),
    h("p", { class: "lesson-legal", role: "note", "data-testid": "dq-edu-label" },
      `${meta.disclaimer || EDU_NOTE}. ${meta.ercFormula || ERC_FORMULA}`));
}

/**
 * Kafel QuizDniaCard (wg spec-quiz-przypomnienia-v1.md) na ekranie Start i na górze zakładki Nauka.
 * Stany: przed quizem (hero) / po ukończeniu (surfaceContainer z ✓ w poprawna.container #00522f w ciemnym).
 */
export function dailyQuizEntryCard(testid = "card-daily-quiz") {
  const s = getState();
  const streak = getDailyQuizStreak();
  const mute = getNightShiftMute();
  const reviewsCount = visibleReviews().length;
  const morningTime = s.reminders?.times?.morning || "07:30";

  const muteNote = mute
    ? h("p", { class: "xs muted dq-mute-line", "data-testid": `${testid}-mute` },
        icon("moon"), " ",
        `Przypomnienia wyciszone do ${mute.untilLabel}`,
        " · ",
        h("a", { href: "#/przypomnienia", class: "dq-inline-link" }, "Zmień"))
    : null;

  if (streak.completedToday) {
    const sc = streak.lastScore;
    const scoreMeta = sc
      ? `${sc.score} z ${sc.total} poprawnie · seria: ${dni(streak.current)}`
      : `seria: ${dni(streak.current)}`;

    return h("div", { class: "stack", style: { gap: "6px" } },
      h("section", { class: "card dq-done-card", "data-testid": testid, "aria-label": "Dzisiejszy quiz zaliczony" },
        h("div", { class: "row", style: { alignItems: "center", gap: "12px" } },
          h("span", { class: "dq-done-check", "aria-hidden": "true", "data-testid": `${testid}-check` }, icon("check")),
          h("div", { class: "grow" },
            h("h2", { class: "h3", style: { margin: 0 } }, "Dzisiejszy quiz zaliczony"),
            h("p", { class: "small muted tnum", style: { margin: "2px 0 0" } }, scoreMeta))),
        h("p", { class: "small muted row", style: { gap: "6px" } },
          icon("bell"), h("span", {}, `Następny quiz jutro o ${morningTime}`)),
        h("p", { class: "dq-entry-disclaimer", role: "note" }, `${REVIEW_LABEL} · ${EDU_NOTE}`),
        h("div", { class: "stack", style: { gap: "8px" } },
          h("a", { class: "btn btn-outlined btn-block dq-entry-btn", href: "#/szybki-quiz?podglad=1", "data-testid": `${testid}-review-btn` },
            "Przejrzyj odpowiedzi"),
          h("a", { class: "btn btn-text btn-block", href: "#/szybki-quiz", "data-testid": `${testid}-btn` },
            "Zagraj kolejną serię"))),
      muteNote);
  }

  const streakBadgeText = streak.current > 0 ? `Seria: ${dni(streak.current)}` : "Zacznij serię";
  const reviewLine = reviewsCount > 0
    ? "Błędy do utrwalenia w Powtórkach: " + reviewsCount
    : "Same nowe pytania. Brak błędów do powtórki";

  return h("div", { class: "stack", style: { gap: "6px" } },
    h("section", { class: "card hero dq-hero-card", "data-testid": testid, "aria-label": "Szybki quiz dnia" },
      h("div", { class: "row", style: { alignItems: "center", gap: "12px" } },
        h("span", { class: "dq-hero-ico", "aria-hidden": "true" }, icon("help")),
        h("div", { class: "grow" },
          h("h2", { class: "dq-hero-title" }, "Szybki quiz dnia"),
          h("p", { class: "dq-hero-meta" }, "5 pytań · ok. 2 min"))),
      h("div", { class: "row" },
        h("span", { class: "dq-streak-pill", "data-testid": `${testid}-streak` },
          icon("flame"), streakBadgeText)),
      h("p", { class: "dq-hero-rev" }, icon("refresh"), h("span", {}, reviewLine)),
      h("p", { class: "dq-hero-disclaimer", role: "note" }, `${REVIEW_LABEL} · ${EDU_NOTE}`),
      h("a", { class: "btn dq-hero-cta btn-block", href: "#/szybki-quiz", "data-testid": `${testid}-btn` },
        "Rozpocznij quiz")),
    muteNote);
}

/* ---------------- Ekran Szybkiego quizu dnia ---------------- */
export async function dailyQuizScreen(_, query) {
  const data = await loadJSON("./content/quiz-przypomnienia.json");
  const base = normalizeQuizPool(data);
  const meta = { ...base.meta };
  const declared = [...meta.areas];
  const collected = [...base.pool];
  const inactiveTexts = new Set(inactiveDailyTexts(data));
  for (const file of QUIZ_ENGINE_CONFIG.additionalBanks || []) {
    try {
      const extraData = await loadJSON(file);
      const extra = normalizeQuizPool(extraData);
      for (const text of inactiveDailyTexts(extraData)) inactiveTexts.add(text);
      collected.push(...extra.pool);
      declared.push(...extra.meta.areas);
    } catch (error) {
      if (error?.code === "UPDATE_REQUIRED") throw error;
      console.warn("Nie udało się wczytać dodatkowego banku quizu.", file);
    }
  }
  const labels = {};
  for (const a of declared) if (a && a.id && !labels[a.id] && str(a.label)) labels[a.id] = str(a.label);
  collected.push(...await loadSupplementaryNauka(loadJSON, QUIZ_ENGINE_CONFIG, labels));
  const excludedDaily = new Set((QUIZ_ENGINE_CONFIG.excludeDailyIds || []).map(String));
  const excludedTexts = new Set(inactiveTexts);
  for (const q of collected) {
    if (excludedDaily.has(String(q.id))) excludedTexts.add(normalizeQuestionText(q.question));
  }
  const pool = dedupeQuestions(collected.filter((q) =>
    isActiveQuestion(q) && !excludedDaily.has(String(q.id)) && !excludedTexts.has(normalizeQuestionText(q.question))
  ));
  meta.areas = areasForPool(declared, pool);
  const body = h("div", { class: "stack lesson-rich", "data-testid": "dq-body" });

  let sessionLength = Number(query?.get("n")) === 3 ? 3 : 5;
  let areaFilter = "all";
  let qs = [];
  let idx = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let sessionLog = [];

  const drawReviewLast = () => {
    runtime.inSession = false;
    const streak = getDailyQuizStreak();
    const items = (streak.lastSession || []).filter((it) => it && isActiveQuestion(it)
      && !inactiveTexts.has(normalizeQuestionText(it.question))
      && !(QUIZ_ENGINE_CONFIG.excludeDailyIds || []).map(String).includes(String(it.id)));
    body.replaceChildren(
      dailyQuizLabels(meta),
      h("section", { class: "card stack", "data-testid": "dq-review-last" },
        h("h2", { class: "h2" }, "Przegląd ostatnich odpowiedzi"),
        items.length === 0
          ? h("p", { class: "small muted" }, "Brak zapisanych odpowiedzi z dzisiejszej sesji.")
          : h("div", { class: "stack", style: { gap: "10px" } },
              ...items.map((it, n) =>
                h("div", { class: "card stack", style: { background: "var(--surface-container-high)", gap: "6px" } },
                  h("div", { class: "row" },
                    h("b", { class: "small grow" }, `Pytanie ${n + 1}`),
                    h("span", { class: it.ok ? "tag dq-tag-done" : "tag", style: it.ok ? {} : { background: "var(--krytycznie-container)", color: "var(--krytycznie-on-container)" } },
                      it.ok ? "Poprawnie" : "Błąd")),
                  h("p", { class: "small" }, h("b", {}, it.question)),
                  h("p", { class: "small" }, `Poprawna: ${it.correctText}`),
                  !it.ok ? h("p", { class: "small muted" }, `Twoja odpowiedź: ${it.chosenText}`) : null,
                  it.explanation ? h("p", { class: "xs muted" }, it.explanation) : null,
                  it.source ? h("p", { class: "xs muted" }, `Źródło: ${it.source}`) : null))),
        h("button", { type: "button", class: "btn btn-filled btn-big btn-block", onclick: () => drawSetup() }, "Nowa szybka seria"),
        h("button", { type: "button", class: "btn btn-outlined btn-big btn-block", onclick: () => go("#/start") }, "Wróć na Start")));
    window.scrollTo(0, 0);
  };

  const drawSetup = () => {
    runtime.inSession = false;
    const s = getState();
    const streak = getDailyQuizStreak();
    const reviewIds = new Set((s.reviews || []).filter(isReviewVisible).map((r) => r.id));
    const scopedPool = areaFilter === "all" ? pool : pool.filter((q) => q.area === areaFilter);
    const dueCount = scopedPool.filter((q) => reviewIds.has(q.reviewId) || reviewIds.has(q.id)).length;

    const btn3 = h("button", {
      type: "button",
      class: "dq-len-btn",
      "aria-pressed": String(sessionLength === 3),
      "data-testid": "dq-len-3",
      onclick: () => { sessionLength = 3; drawSetup(); },
    }, h("b", {}, "3 pytania"), h("span", { class: "xs muted" }, "ok. 1 min"));

    const btn5 = h("button", {
      type: "button",
      class: "dq-len-btn",
      "aria-pressed": String(sessionLength === 5),
      "data-testid": "dq-len-5",
      onclick: () => { sessionLength = 5; drawSetup(); },
    }, h("b", {}, "5 pytań"), h("span", { class: "xs muted" }, "ok. 2 min"));

    const areaChips = [
      { id: "all", label: `Wszystkie (${pool.length})` },
      ...meta.areas.map((a) => ({ id: a.id, label: `${a.label} (${a.count})` })),
    ];

    body.replaceChildren(
      dailyQuizLabels(meta),
      h("section", { class: "card stack", "data-testid": "dq-setup" },
        h("div", { class: "row" },
          h("span", { class: "overline grow" }, "Trening dzienny"),
          h("span", { class: "small muted tnum", "data-testid": "dq-pool-count" }, `Pula: ${pool.length} pytań`)),
        h("p", { class: "small" },
            "Najpierw losujemy pytania jeszcze niewidziane, z różnych działów. Po wyczerpaniu puli wracają najdawniej widziane. Błędne odpowiedzi trafiają do Powtórek."),
        h("div", { class: "dq-stats-row", "data-testid": "dq-setup-streak" },
          h("div", { class: "dq-stat-box" },
            h("span", { class: "xs muted" }, "Aktualna seria"),
            h("b", { class: "tnum", "data-testid": "dq-setup-streak-current" }, dni(streak.current))),
          h("div", { class: "dq-stat-box" },
            h("span", { class: "xs muted" }, "Rekord"),
            h("b", { class: "tnum", "data-testid": "dq-setup-streak-best" }, dni(streak.best))),
          h("div", { class: "dq-stat-box" },
            h("span", { class: "xs muted" }, "Dziś"),
            h("b", { "data-testid": "dq-setup-today" }, streak.completedToday ? "Zaliczony" : "Do zrobienia"))),
        h("div", { class: "stack", style: { gap: "6px" } },
          h("span", { class: "overline" }, "Liczba pytań"),
          h("div", { class: "dq-len-group", role: "group", "aria-label": "Liczba pytań w quizie" }, btn3, btn5)),
        h("div", { class: "stack", style: { gap: "6px" } },
          h("span", { class: "overline" }, "Obszar pytań"),
          h("div", { class: "dq-area-chips", role: "group", "aria-label": "Filtr obszaru pytań" },
            ...areaChips.map((a) =>
              h("button", {
                type: "button",
                class: "dq-area-chip",
                "aria-pressed": String(areaFilter === a.id),
                "data-testid": `dq-area-${a.id}`,
                onclick: () => { areaFilter = a.id; drawSetup(); },
              }, a.label)))),
        h("button", {
          type: "button",
          class: "btn dq-hero-cta btn-block",
          "data-testid": "dq-start",
          onclick: () => startSession(),
        }, "Rozpocznij quiz"),
        h("a", {
          href: "#/przypomnienia",
          class: "btn btn-outlined btn-block dq-entry-btn",
          "data-testid": "dq-open-reminders",
        }, icon("bell"), "Ustawienia przypomnień i tryb po dyżurze")),
    );
    window.scrollTo(0, 0);
  };

  const startSession = () => {
    const s = getState();
    qs = pickDailyQuestions(pool, s.reviews || [], s.dailyQuiz?.answeredIds || [], sessionLength, areaFilter, undefined, readQuizHistory());
    idx = 0;
    if (!qs.length) {
      runtime.inSession = false;
      body.replaceChildren(
        dailyQuizLabels(meta),
        h("p", { class: "muted", "data-testid": "dq-empty" }, "Brak dostępnych pytań w tym wyborze na dziś. Błędne pytania możesz przećwiczyć w Powtórkach."),
        h("button", { type: "button", class: "btn btn-outline btn-block", onclick: () => drawSetup() }, "Wróć do ustawień quizu"),
      );
      return;
    }
    correctCount = 0;
    wrongCount = 0;
    sessionLog = [];
    runtime.inSession = true;
    drawQuestion();
  };

  const drawQuestion = () => {
    if (idx >= qs.length) return drawSummary();
    const q = qs[idx];
    recordQuizShown(q);
    const order = displayOrder(q.options, q); // Fisher–Yates przy każdym wyświetleniu; ocena po oryginalnym idx!
    const fb = h("div", { class: "stack", "aria-live": "polite" });

    const opts = order.map((o, pos) =>
      h("button", {
        type: "button",
        class: "qopt",
        "data-opt-idx": String(o.idx),
        "data-testid": `dq-opt-${o.idx}`,
        onclick: (e) => handleAnswer(o, e.currentTarget),
      },
        h("span", { class: "key" }, "ABCD"[pos] || String(pos + 1)),
        h("span", { class: "grow" }, o.text)));

    let answered = false;
    let advanced = false;
    const handleAnswer = (chosen, btn) => {
      if (answered) return;
      answered = true;
      const ok = q.correctKey != null ? chosen.key === q.correctKey : chosen.idx === q.correctIndex;
      const correctOpt = q.options.find((x) => q.correctKey != null ? x.key === q.correctKey : x.idx === q.correctIndex);
      opts.forEach((b) => {
        b.disabled = true;
        if (Number(b.dataset.optIdx) === q.correctIndex) b.classList.add("correct");
      });
      if (ok) {
        correctCount += 1;
      } else {
        wrongCount += 1;
        btn.classList.add("wrong");
        recordQuizWrong(q);
        addReview({
          id: q.reviewId,
          kind: "fiszka",
          category: q.category,
          title: q.areaLabel,
          question: q.question,
          answer: correctOpt?.text || "",
          source: q.source || "Materiał edukacyjny ZRM Trener",
          reason: "Błąd w szybkim quizie dnia",
        });
      }
      sessionLog.push({
        id: q.id,
        question: q.question,
        chosenText: chosen.text,
        correctText: correctOpt?.text || "",
        ok,
        explanation: q.explanation,
        source: q.source,
      });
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
              h("div", { class: "wenfl-note", "data-testid": "wenfl-quiz-hint" }, wenflAvatar("wskazowka", 52), h("div", { class: "wenfl-note__text" }, h("p", { class: "overline" }, "Wyjaśnienie"), h("p", {}, q.explanation))),
              q.commonErrorNote ? h("div", { class: "wenfl-note", style: { marginTop: "8px" }, "data-testid": "wenfl-quiz-warning" }, wenflAvatar("uwaga", 52), h("p", { class: "small muted wenfl-note__text", style: { marginTop: "6px" } }, h("b", {}, "Częsta pułapka: "), q.commonErrorNote)) : null)
          : null,
        q.source
          ? h("p", { class: "small lesson-source", "data-testid": "dq-source" }, h("b", {}, "Źródło: "), q.source)
          : null,
        q.pathSourcesLabel && q.pathSourcesLabel !== q.source
          ? h("p", { class: "small lesson-source", "data-testid": "dq-path-source" }, h("b", {}, "Źródła ścieżki: "), q.pathSourcesLabel)
          : null,
        q.contentStatus && q.contentStatus !== meta.reviewLabel
          ? h("p", { class: "lesson-review", role: "note" }, q.contentStatus)
          : null,
        h("button", {
          type: "button",
          class: "btn btn-filled btn-big btn-block",
          "data-testid": "dq-next",
          onclick: () => { if (advanced) return; advanced = true; idx += 1; drawQuestion(); },
        }, isLast ? "Zobacz podsumowanie" : `Następne pytanie (${idx + 2} z ${qs.length})`),
      );
      
    };

    body.replaceChildren(
      dailyQuizLabels(meta, q),
      h("div", { class: "row", style: { flexWrap: "wrap", justifyContent: "space-between", gap: "6px" } },
        h("b", { class: "tnum", style: { flex: "none", whiteSpace: "nowrap" }, "data-testid": "dq-counter" }, `Pytanie ${idx + 1} z ${qs.length}`),
        q.fromReview
          ? h("span", { class: "tag tag-info", style: { whiteSpace: "normal", maxWidth: "100%" }, "data-testid": "dq-from-review" }, icon("refresh"), q.areaLabel + " · z powtórek")
          : h("span", { class: "tag", style: { background: "var(--surface-container-highest)", whiteSpace: "normal", maxWidth: "100%" }, "data-testid": "dq-area-label" }, q.areaLabel)),
      h("div", { class: "progress-line" }, h("i", { style: { width: `${(idx / qs.length) * 100}%` } })),
      h("p", { class: "question", "data-testid": "dq-question" }, q.question),
      ...opts,
      fb,
    );
    window.scrollTo(0, 0);
  };

  const drawSummary = () => {
    runtime.inSession = false;
    const streak = recordDailyQuizCompletion({
      score: correctCount,
      total: qs.length,
      sessionLog,
      answeredIds: qs.map((q) => q.id),
    });
    const pct = qs.length ? Math.round((correctCount / qs.length) * 100) : 0;

    body.replaceChildren(
      dailyQuizLabels(meta),
      h("section", { class: "card stack", "data-testid": "dq-summary" },
        pct >= 50 ? wenflReaction("sukces", [h("b", { class: "wenfl__title" }, "Dobra robota, quiz zaliczony!")], { variant: "card", testid: "wenfl-quiz-success", className: "wenfl--debrief" }) : null,
        h("div", { class: "row", style: { alignItems: "center", gap: "10px" } },
          h("span", { class: "dq-done-check", "aria-hidden": "true" }, icon("check")),
          h("div", { class: "grow" },
            h("p", { class: "overline", style: { margin: 0 } }, "Dzisiejszy quiz zaliczony"),
            h("b", { class: "h1 tnum", "data-testid": "dq-score" }, `${correctCount} z ${qs.length}`)),
          h("span", { class: "tag dq-tag-done" }, `${pct}% poprawnych`)),
        h("div", { class: "dq-stats-row" },
          h("div", { class: "dq-stat-box" },
            h("span", { class: "xs muted" }, "Aktualna seria"),
            h("b", { class: "tnum", "data-testid": "dq-streak-current" }, dni(streak.current))),
          h("div", { class: "dq-stat-box" },
            h("span", { class: "xs muted" }, "Rekord serii"),
            h("b", { class: "tnum", "data-testid": "dq-streak-best" }, dni(streak.best))),
          h("div", { class: "dq-stat-box" },
            h("span", { class: "xs muted" }, "Dziś (PL)"),
            h("b", { "data-testid": "dq-streak-today" }, "Zaliczony"))),
        wrongCount > 0
          ? h("p", { class: "small muted", "data-testid": "dq-errors-saved" },
              `Błędne odpowiedzi (${wrongCount}) zostały zapisane w Powtórkach. Dziś nie wrócą w Szybkim quizie dnia.`)
          : h("p", { class: "small muted" }, "Bez błędów w tej serii. Świetna robota!"),
        h("div", { class: "stack", style: { gap: "8px", marginTop: "4px" } },
          h("button", {
            type: "button",
            class: "btn dq-hero-cta btn-block",
            "data-testid": "dq-again",
            onclick: () => startSession(),
          }, "Kolejna szybka seria"),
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

  if (query?.get("podglad") === "1") drawReviewLast();
  else drawSetup();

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
