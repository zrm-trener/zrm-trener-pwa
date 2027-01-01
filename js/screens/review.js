/** Szybki quiz (10) i powtórki (22–24): pytanie wraca, aż 2 poprawne odpowiedzi z rzędu. */
import { h, icon, catChip, CAT_LABEL } from "../ui.js";
import { subScreen, go, humor, loadJSON, ensureQuizActivityLoaded, runtime, mockFooter, openFeedback } from "../core.js";
import { dailyPick } from "./tabs.js";
import { shuffle } from "../shuffle.js";
import { QUIZ_ENGINE_CONFIG } from "../quiz-config.js";
import { ADDITIONAL_LESSONS, additionalLessonBanners } from "../nauka-loader.js";
const isExcludedDailyReview = (x) => !isReviewVisible(x);
import { dedupeQuestions, drawQuestions, normalizeQuestionText, recordQuizWrong, naukaQuizQuestions } from "../quiz-selection.js";
import { getState, visibleReviews, isReviewVisible, updateState, addReview, answerReview, REVIEW_TARGET, markActiveToday, todayKey } from "../storage.js";

/* ---------------- quiz ---------------- */
export async function quizScreen() {
  const quiz = await loadJSON("./content/quiz.json");
  const qs = drawQuestions(quiz.questions, 5, () => Math.random(), (q) => q.id, (q) => q.prompt);
  let i = 0;
  let correct = 0;
  runtime.inSession = true;
  const started = Date.now();
  const timeEl = h("span", { class: "tnum", style: { fontWeight: 800 } }, "0:00");
  const body = h("div", { class: "stack", style: { flex: 1 } });
  const tick = setInterval(() => {
    if (!document.contains(body)) return clearInterval(tick);
    const s = Math.floor((Date.now() - started) / 1000);
    timeEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }, 500);

  const draw = () => {
    if (i >= qs.length) return summary();
    const q = qs[i];
    const next = h("button", { class: "btn btn-filled btn-big btn-block", style: { display: "none" }, "data-testid": "quiz-next", onclick: () => { i += 1; draw(); } }, i + 1 < qs.length ? "Następne pytanie" : "Zobacz wynik");
    const fb = h("div", { "aria-live": "polite" });
    // Prawda/Fałsz zostaje w stałej kolejności; pytania z wyborem: losowa kolejność przy każdym wyświetleniu. Ocena po oryginalnym indeksie opcji (k), nie po pozycji na ekranie.
    const order = q.kind === "tf" ? q.options.map((_, k) => k) : shuffle(q.options.map((_, k) => k));
    const opts = order.map((k, pos) =>
      h("button", { class: "qopt", "data-qk": String(k), "data-testid": `qopt-${k}`, onclick: (e) => {
        const ok = k === q.correct;
        opts.forEach((b) => { b.disabled = true; if (Number(b.dataset.qk) === q.correct) b.classList.add("correct"); });
        if (!ok) e.currentTarget.classList.add("wrong");
        e.currentTarget.append(h("span", { class: "xs", style: { marginLeft: "auto" } }, "Twoja odpowiedź"));
        if (ok) correct += 1;
        else {
          recordQuizWrong({ id: "quiz-" + q.id, reviewId: "quiz-" + q.id, question: q.prompt }, undefined, { lesson: true });
          addReview({ id: `quiz-${q.id}`, kind: "quiz", category: q.category, title: `Pytanie ${q.id}`, question: q.prompt, answer: q.options[q.correct], source: q.source, reason: "Błąd w quizie" });
        }
        updateState((s) => { s.quizStats.answered += 1; if (ok) s.quizStats.correct += 1; s.dailyDone[todayKey()] = (s.dailyDone[todayKey()] || 0) + 1; });
        fb.replaceChildren(h("div", { class: "card stack" },
          h("div", { class: "row" }, h("span", { style: { color: ok ? "var(--poprawna-main)" : "var(--krytycznie-main)" } }, icon(ok ? "checkCircle" : "xSquare")), h("b", {}, ok ? "Poprawna odpowiedź" : "Niepoprawna odpowiedź")),
          h("p", { class: "small" }, ok ? humor("quizCorrect") : humor("quizWrong")),
          h("p", { class: "small" }, h("b", {}, "Dlaczego: "), q.explanation),
          (q.source && !(typeof q.source === "string" && !q.source.trim()) ? h("div", { class: "row" }, h("span", { class: "src-chip" }, icon("doc"), `ⓘ Źródło: ${q.source}`)) : null),
          h("button", { class: "btn btn-text", style: { alignSelf: "flex-start" }, onclick: () => openFeedback({ type: "watpliwosc", screen: "quiz" }) }, icon("flag"), "Zgłoś wątpliwość")));
        next.style.display = "";
      } }, h("span", { class: "key", style: { width: "32px", height: "32px", borderRadius: "8px", display: "grid", placeItems: "center", background: "var(--surface-container-highest)" } }, q.kind === "tf" ? "PF"[k] : "ABCD"[pos]), h("span", {}, q.options[k])));
    body.replaceChildren(
      h("div", { class: "row" }, h("b", { class: "grow" }, `Pytanie ${i + 1} z ${qs.length}`), catChip(q.category)),
      h("div", { class: "progress-line" }, h("i", { style: { width: `${(i / qs.length) * 100}%` } })),
      h("p", { class: "overline" }, q.kind === "tf" ? "Prawda czy fałsz?" : "Jedna odpowiedź"),
      h("p", { class: "question", style: { fontSize: "1.375rem" } }, q.prompt),
      h("div", { class: "stack" }, opts), fb, h("div", { class: "spacer" }), next);
    body.classList.remove("enter-fwd"); void body.offsetWidth; body.classList.add("enter-fwd");
  };
  const summary = () => {
    runtime.inSession = false;
    clearInterval(tick);
    markActiveToday();
    body.replaceChildren(
      h("div", { class: "big-circle" }, h("span", { class: "display tnum" }, `${correct}/${qs.length}`)),
      h("h2", { class: "h2", style: { textAlign: "center" }, "data-testid": "quiz-summary" }, correct === qs.length ? humor("quizPerfect", { n: qs.length }) : `${correct} z ${qs.length} poprawnie`),
      h("p", { class: "muted", style: { textAlign: "center" } }, correct < qs.length ? "Błędne pytania trafiły do powtórek." : "Wynik dotyczy tylko tego ćwiczenia."),
      h("div", { class: "spacer" }),
      h("a", { class: "btn btn-filled btn-big btn-block", href: "#/powtorki" }, "Powtórki"),
      h("a", { class: "btn btn-outline btn-block", href: "#/testy" }, "Wróć do testów"));
  };
  draw();
  const scr = subScreen("quiz", "Szybki quiz", [body, mockFooter()], { backTo: "#/testy", closeIcon: true, actions: [timeEl, h("span", { style: { width: "12px" } })] });
  scr._onLeave = () => { runtime.inSession = false; clearInterval(tick); };
  return scr;
}

/* ---------------- powtórki: lista ---------------- */
export async function reviewsScreen() {
  await ensureQuizActivityLoaded();
  const r = visibleReviews();
  if (!r.length) {
    const daily = await dailyPick();
    return subScreen("powtorki", "Powtórki", [
      h("div", { class: "big-circle" }, icon("check")),
      h("h2", { class: "h1", style: { textAlign: "center" }, "data-testid": "reviews-empty" }, humor(sessionStorage.getItem("zrm-reviews-done") ? "reviewsDone" : "reviewsEmpty")),
      h("p", { class: "muted", style: { textAlign: "center" } }, "Na dziś nie ma powtórek. Błędy ze scenariuszy, quizu i lekcji pojawią się tutaj."),
      h("div", { class: "spacer" }),
      h("a", { class: "btn btn-filled btn-big btn-block", href: `#/scenariusz/${daily.id}?dzienna=1`, "data-testid": "reviews-daily" }, `Jedna decyzja dziennie · ${daily.limit} s`),
      h("a", { class: "btn btn-outline btn-block", href: "#/szybki-quiz" }, "Szybki quiz"),
    ], { backTo: "#/testy" });
  }
  const md = getState().masteredToday;
  const mastered = md && md.day === todayKey() ? md.n : 0; // jednostka: pozycja (pytanie/krok), nie „odpowiedzi”
  const total = r.length + mastered;
  return subScreen("powtorki", "Powtórki", [
    h("section", { class: "card row" },
      h("div", { class: "donut", "data-testid": "rev-donut", role: "img", "aria-label": `Opanowane ${mastered} z ${total}`, style: { "--p": Math.round((mastered / total) * 100) } }, h("span", { class: "tnum" }, `${mastered}/${total}`)),
      h("div", {}, h("b", { class: "h2" }, `Na dziś: ${total}`), h("p", { class: "small muted" }, `Powtórki, zanim wiedza się zatrze. Ok. ${Math.max(1, Math.ceil(total * 0.7))} min.`), h("p", { class: "small muted", "data-testid": "rev-state" }, `Opanowane: ${mastered} z ${total}`))),
    h("p", { class: "small" }, "Pytanie wraca, aż odpowiesz dobrze ", h("b", {}, "2 razy z rzędu"), "."),
    h("div", { class: "list" }, r.map((x) => h("div", { class: "list-item", style: { cursor: "default" } },
      ["als", "bls", "urazy"].includes(x.category) ? catChip(x.category) : h("span", { class: "chip", style: { cursor: "default" } }, CAT_LABEL[x.category] || "Fiszka"),
      h("span", { class: "grow" }, h("span", { class: "s", style: { display: "block" } }, x.reason), h("b", { class: "small" }, x.title)),
      h("span", { class: "small tnum", role: "img", "aria-label": `opanowanie ${x.streak} z ${REVIEW_TARGET}` }, `${x.streak} z ${REVIEW_TARGET}`)))),
    h("div", { class: "spacer" }),
    h("a", { class: "btn btn-filled btn-big btn-block", href: "#/powtorki/sesja", "data-testid": "start-reviews" }, "Zacznij powtórki"),
    h("p", { class: "xs muted", style: { textAlign: "center" } }, "Pełne powtórki rozłożone w czasie: później (Faza 3). W MVP: powtórki błędów."),
  ], { backTo: "#/testy" });
}

/* ---------------- powtórka: fiszka ---------------- */
/** Aktualna treść fiszek według identyfikatora; zapisana kopia służy tylko jako fallback. */
async function currentReviewContent() {
  const current = new Map();
  const ids = (getState().reviews || []).map((r) => String(r?.id || ""));
  const files = ["./content/quiz-przypomnienia.json", ...(QUIZ_ENGINE_CONFIG.additionalBanks || [])];
  if (ids.some((id) => id.startsWith("lekcja-") || id.startsWith("nauka-"))) files.push("./content/nauka-urazy-v3.json");
  for (const entry of ADDITIONAL_LESSONS) {
    if (ids.some((id) => id.startsWith("lekcja-" + entry.pathId + "-" + entry.lessonId + "-p")
      || id === "lekcja-" + entry.pathId + "-" + entry.lessonId
      || id.startsWith("nauka-" + entry.pathId + "-" + entry.lessonId + "-"))) files.push(entry.file);
  }
  if (ids.some((id) => id.startsWith("quiz-"))) files.push("./content/quiz.json");
  let normalizeQuizPool;
  if (ids.some((id) => id.startsWith("qp-"))) ({ normalizeQuizPool } = await import("./daily-quiz.js"));
  const loaded = await Promise.allSettled(files.map((file) => loadJSON(file)));
  const add = (id, q) => {
    if (!current.has(id)) current.set(id, q);
  };
  loaded.forEach((result, index) => {
    if (result.status === "rejected") {
      if (result.reason?.code === "UPDATE_REQUIRED") throw result.reason;
      return;
    }
    const file = files[index], data = result.value;
    if (file === "./content/nauka-urazy-v3.json") {
      // Pytania wyłączone tylko z quizu dnia nadal należą do lekcji Nauki.
      for (const q of naukaQuizQuestions(data, [], {}, { dedupe: false })) {
        const item = {
          question: q.question,
          answer: q.options.find((o) => o.key === q.correctKey)?.text || "",
          source: q.source,
        };
        add(q.reviewId, item);
        add(q.id, item);
      }
    } else if (ADDITIONAL_LESSONS.some((e) => e.file === file)) {
      const entry = ADDITIONAL_LESSONS.find((e) => e.file === file);
      if (data && data.id === entry.lessonId) {
        const banners = additionalLessonBanners(data);
        for (const q of naukaQuizQuestions({ paths: [{ id: entry.pathId, lessons: [data] }] }, [], {}, { dedupe: false })) {
          const item = {
            question: q.question,
            answer: q.options.find((o) => o.key === q.correctKey)?.text || "",
            source: q.source,
            banners,
          };
          add(q.reviewId, item);
          add(q.id, item);
        }
      }
    } else if (file === "./content/quiz.json") {
      for (const q of Array.isArray(data?.questions) ? data.questions : []) {
        if (q && q.active !== false && q.id != null && typeof q.prompt === "string" && q.prompt
          && Array.isArray(q.options) && q.options[q.correct] != null) {
          add("quiz-" + q.id, { question: q.prompt, answer: q.options[q.correct], source: q.source });
        }
      }
    } else if (normalizeQuizPool) {
      const excluded = new Set((QUIZ_ENGINE_CONFIG.excludeDailyIds || []).map(String));
      for (const q of normalizeQuizPool(data).pool) {
        if (excluded.has(String(q.id))) continue;
        add(q.reviewId, {
          question: q.question,
          answer: q.options.find((o) => o.key === q.correctKey)?.text || "",
          source: q.source || "Materiał edukacyjny ZRM Trener",
        });
      }
    }
  });
  return current;
}

export async function reviewSessionScreen() {
  await ensureQuizActivityLoaded();
  const currentContent = await currentReviewContent();
  const refresh = (x) => {
    const now = currentContent.get(String(x.id));
    return now ? { ...x, question: now.question, answer: now.answer, source: now.source || x.source, ...(now.banners ? { currentBanners: now.banners } : {}) } : x;
  };
  runtime.inSession = true;
  // Powtórki celowo przywracają fiszkę, aż użytkownik odpowie dobrze 2 razy z rzędu.
  const reviews = getState().reviews.filter((x) => !isExcludedDailyReview(x)).map(refresh);
  const cardKey = (x) => {
    const question = normalizeQuestionText(x.question);
    return question ? question + " | " + normalizeQuestionText(x.answer) : "";
  };
  const unique = dedupeQuestions(reviews, (x) => x.id, cardKey);
  const groups = new Map();
  for (const x of unique) {
    const key = cardKey(x);
    groups.set(x.id, key
      ? [...new Set(reviews.filter((r) => r.id === x.id || cardKey(r) === key).map((r) => r.id))]
      : [x.id]);
  }
  const queue = shuffle(unique.map((x) => x.id));
  let pos = 0;
  const body = h("div", { class: "stack", style: { flex: 1 } });
  const titleEl = h("h1", {}, "Powtórka");
  const draw = () => {
    const items = getState().reviews;
    const id = queue[pos];
    let it = items.find((x) => x.id === id);
    if (!it && id != null && groups.has(id)) {
      const remaining = groups.get(id).find((candidate) => items.some((x) => x.id === candidate));
      if (remaining != null) {
        groups.set(remaining, groups.get(id));
        queue[pos] = remaining;
        it = items.find((x) => x.id === remaining);
      }
    }
    if (!it) {
      runtime.inSession = false;
      sessionStorage.setItem("zrm-reviews-done", "1");
      return go("#/powtorki");
    }
    it = refresh(it);
    titleEl.textContent = `Powtórka ${pos + 1} z ${queue.length}`;
    const answer = h("div", { style: { display: "none" }, class: "stack" },
      h("hr", { style: { border: 0, borderTop: "1px solid var(--outline-variant)", width: "100%" } }),
      h("p", { class: "overline" }, "Odpowiedź"),
      h("p", { style: { fontWeight: 800 } }, it.answer),
      (it.source && !(typeof it.source === "string" && ["", "[źródło]"].includes(it.source.trim())) ? h("span", { class: "src-chip" }, icon("doc"), it.source) : null));
    let rated = false;
    const rate = h("div", { style: { display: "none" }, class: "stack" },
      h("p", { class: "small muted", style: { textAlign: "center" } }, "Jak poszło?"),
      h("div", { class: "grid2" },
        h("button", { class: "btn btn-outline btn-big", "data-testid": "rev-no", onclick: () => {
          if (rated) return;
          rated = true;
          for (const id of groups.get(it.id) || [it.id]) answerReview(id, false);
          queue.push(it.id); pos += 1; draw();
        } }, "Jeszcze nie"),
        h("button", { class: "btn btn-filled btn-big", "data-testid": "rev-yes", onclick: () => {
          if (rated) return;
          rated = true;
          let out = "mastered";
          for (const id of groups.get(it.id) || [it.id]) {
            const result = answerReview(id, true);
            if (getState().reviews.some((r) => r.id === id)) out = result;
          }
          if (out !== "mastered") queue.push(it.id);
          pos += 1;
          draw();
        } }, icon("check"), "Umiem")));
    const show = h("button", { class: "btn btn-tonal btn-big btn-block", "data-testid": "rev-show", onclick: () => { answer.style.display = ""; rate.style.display = ""; show.remove(); } }, "Pokaż odpowiedź");
    body.replaceChildren(
      h("div", { class: "progress-line" }, h("i", { style: { width: `${(pos / queue.length) * 100}%` } })),
      /^(qp-|lekcja-|nauka-)/.test(String(it.id))
        ? h("p", { class: "lesson-review", role: "note", "data-testid": "rev-review-label" },
            icon("warn"), h("span", {}, h("b", {}, "Treść do weryfikacji")))
        : null,
      (it.currentBanners || []).filter((label) => label !== "Treść do weryfikacji").map((label) =>
        h("p", { class: "lesson-review", role: "note" }, icon("warn"), h("span", {}, h("b", {}, label)))),
      h("section", { class: "flash" },
        h("div", { class: "row" }, ["als", "bls", "urazy"].includes(it.category) ? catChip(it.category) : h("span", { class: "chip" }, CAT_LABEL[it.category] || "Fiszka"), h("span", { class: "grow" }), h("span", { class: "xs muted tnum", "data-testid": "rev-streak" }, `Opanowanie: ${it.streak} z ${REVIEW_TARGET}`)),
        h("p", { class: "question", style: { fontSize: "1.375rem" } }, it.question),
        answer),
      h("div", { class: "spacer" }), show, rate,
      h("button", { class: "btn btn-text", onclick: () => openFeedback({ type: "watpliwosc", screen: "powtorka" }) }, icon("flag"), "Zgłoś wątpliwość"),
      mockFooter());
  };
  draw();
  const scr = h("div", { class: "screen", "data-screen": "powtorka" },
    h("header", { class: "topbar back" }, h("button", { class: "icon-btn", "aria-label": "Zamknij", onclick: () => { runtime.inSession = false; go("#/powtorki"); } }, icon("close")), titleEl),
    h("main", { id: "main", class: "content", tabindex: "-1" }, body));
  scr._onLeave = () => { runtime.inSession = false; };
  return scr;
}
