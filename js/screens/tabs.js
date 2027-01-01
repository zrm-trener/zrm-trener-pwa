/** Zakładki: Start, Nauka, Testy, Wiedza, Postępy. */
import { h, icon, catChip, CAT_ICON, CAT_LABEL, openModal, snackbar } from "../ui.js";
import { tabScreen, subScreen, go, humor, loadIndex, loadJSON, loadScenario, listItem, mockFooter, t15Footer, runtime, openFeedback, plural, nDecyzji, nScenariuszy } from "../core.js";
import { verdict } from "../scoring.js";
import { getState, visibleReviews, updateState, loadResults, loadSession, currentStreak, todayKey, addReview, markActiveToday } from "../storage.js";
import { FREE_SCENARIOS } from "../config.js";
import { displayOrder } from "../shuffle.js";
import { drawQuestions, recordQuizWrong } from "../quiz-selection.js";
import { installEntry } from "./install.js";
import { lekiPanel, lekCardScreen, loadLeki } from "./wiedza.js";
import { algorytmyPanel, algorytmDetailScreen, loadAlgorytmy } from "./algorytmy.js";
import { objawyPanel } from "./objawy.js";
import { badaniaPanel } from "./badania.js";
import { lessonIllustration, hasLessonIllustration } from "../lesson-illustrations.js";
import { ADDITIONAL_LESSONS, LESSON_LINKS, loadNauka, additionalLessonBanners } from "../nauka-loader.js";
import { ekgPanel } from "./wiedza-ekg.js";
import { dailyQuizEntryCard } from "./daily-quiz.js";
import { prasowkaStartCard } from "./prasowka.js";
import { startWelcome, fitStartWelcome, wenflCompact, wenflAvatar } from "../wenfloniusz.js";

/* ---------------- Start ---------------- */
/** Odmiana „dzień / dni” — jedna funkcja dla Startu i Postępów. */
export function dniLabel(n) { return `${n} ${n === 1 ? "dzień" : "dni"}`; }

/** Scenariusz dnia (B9): obraca się co dzień wśród darmowych; limit i kategoria są prawdziwe. */
export async function dailyPick() {
  const idx = await loadIndex();
  const free = idx.scenarios.filter((x) => !x.hidden && x.free && !x.noDaily);
  const day = Math.floor(new Date(`${todayKey()}T00:00:00Z`).getTime() / 86400000);
  const meta = free[((day % free.length) + free.length) % free.length] || idx.scenarios[0];
  const sc = await loadScenario(meta.id);
  const first = sc.nodes[sc.startNodeId];
  return { id: meta.id, category: meta.category, title: meta.title, limit: first?.timeLimitSec ?? null };
}
export const dailyLabel = (d) => `${d.limit != null ? `${d.limit} s` : "bez limitu czasu"} · dziś: ${CAT_LABEL[d.category] || d.title}`;

export async function startScreen() {
  const s = getState();
  const idx = await loadIndex();
  const list = idx.scenarios.filter((x) => !x.hidden);
  const session = loadSession();
  const results = loadResults();
  const streak = currentStreak();
  const hour = new Date().getHours();
  const greetName = s.profile.name ? `, ${s.profile.name}` : "";
  const greet = hour < 5 || hour >= 22 ? `Dobry wieczór${greetName}` : hour < 18 ? `Dzień dobry${greetName}` : `Dobry wieczór${greetName}`;
  const sub = hour < 5 || hour >= 22 ? humor("night") : results.length === 0 ? humor("morning") : humor("morning");
  const doneToday = s.dailyDone[todayKey()] || 0;
  const goal = s.profile.dailyGoal;
  const streakText = streak >= 7 ? humor("streak7", { n: streak }) : streak >= 3 ? humor("streak3", { n: streak }) : streak > 0 ? `${dniLabel(streak)} z rzędu.` : "Zacznij serię jedną decyzją.";
  const sessionMeta = session ? list.find((x) => x.id === session.scenarioId) : null;
  const contTarget = sessionMeta || list[0];
  const [daily, prasowkaData] = await Promise.all([dailyPick(), loadJSON("./content/prasowka.json").catch(() => null)]);
  const contLabel = sessionMeta
    ? `${sessionMeta.title} · krok ${Math.min((session.history?.length || 0) + 1, 3)} z 3`
    : `${contTarget.title} · od początku`;
  const reviews = visibleReviews().length;
  const byCat = (c) => list.filter((x) => x.category === c);
  const doneCat = (c) => new Set(results.filter((r) => r.category === c && !r.aborted).map((r) => r.scenarioId)).size;

  return tabScreen("start", "Start", [
    h("div", {}, h("h2", { class: "h1" }, greet), h("p", { class: "muted" }, sub)),
    startWelcome(),
    installEntry(),
    h("section", { class: "card hero streak-card", "aria-label": "Seria i cel dnia" },
      h("div", { class: "row" }, h("b", { class: "grow" }, `Seria: ${dniLabel(streak)}`), h("span", { class: "small tnum" }, `Cel: ${Math.min(doneToday, goal)} z ${goal}`)),
      h("div", { class: "bar hero", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(goal), "aria-valuenow": String(Math.min(doneToday, goal)), "aria-label": "Cel dnia" }, h("i", { style: { width: `${Math.min(100, (doneToday / goal) * 100)}%` } })),
      h("p", { class: "small" }, doneToday >= goal ? humor("goalDone") : streakText),
      h("button", { class: "continue", "data-testid": "continue", onclick: () => go(`#/scenariusz/${contTarget.id}`) },
        h("span", { class: "grow" }, h("b", { style: { display: "block" } }, sessionMeta ? "Kontynuuj" : "Zacznij scenariusz"), h("span", { class: "small" }, contLabel)),
        h("span", { class: "go" }, icon("play")))),
    dailyQuizEntryCard("card-daily-quiz-start"),
    prasowkaStartCard(prasowkaData),
    h("div", { class: "grid2" },
      h("a", { class: "tile", href: `#/scenariusz/${daily.id}?dzienna=1`, "data-testid": "tile-daily" }, h("span", { class: "ti" }, icon("timer")), h("b", {}, "Jedna decyzja dziennie"), h("span", { class: "small muted", "data-testid": "tile-daily-sub" }, dailyLabel(daily))),
      h("a", { class: "tile", href: "#/powtorki", "data-testid": "tile-reviews" }, h("span", { class: "ti blue" }, icon("refresh")), h("b", {}, "Powtórki na dziś"), h("span", { class: "small muted" }, reviews ? `${reviews} do zrobienia · ok. ${Math.max(1, Math.ceil(reviews * 0.7))} min` : "brak na dziś"))),
    h("div", { class: "row" }, h("h2", { class: "grow", style: { fontWeight: 800 } }, "Szybki scenariusz"), h("a", { href: "#/scenariusze", class: "btn btn-text" }, "Wszystkie")),
    h("div", { class: "grid3" },
      ["als", "bls", "urazy"].map((c) => {
        const all = byCat(c);
        const d = doneCat(c);
        return h("a", { class: "quick", href: all[0] ? `#/scenariusz/${all[0].id}` : "#/scenariusze", "data-testid": `quick-${c}` },
          catChip(c), h("span", { class: "small muted tnum" }, `${d} z ${all.length} sc.`),
          h("div", { class: `bar ${c}` }, h("i", { style: { width: `${all.length ? (d / all.length) * 100 : 0}%` } })));
      })),
    t15Footer(),
  ], { brand: true });
}

/** Po wstawieniu Startu do DOM: na niskim ekranie dymek dostaje kompaktowy jeden wiersz (nigdy nie jest usuwany automatycznie). */
export function fitStartScreen(root) {
  const bubble = root?.querySelector?.("[data-testid=wenfl-start]");
  const cta = root?.querySelector?.("[data-testid=continue]");
  if (bubble && cta) fitStartWelcome(bubble, cta);
}

/* ---------------- Nauka ---------------- */
/** Stan lekcji liczony z postępu użytkownika (B3): done / current (następna) / todo / locked. Nowy użytkownik: 0 zrobionych. */
export function lessonStates(p, s = getState()) {
  let assigned = false;
  return p.lessons.map((l) => {
    if (s.lessons[`${p.id}/${l.id}`] === "done") return "done";
    if (l.state === "locked" && !s.purchased) return "locked";
    if (!assigned) { assigned = true; return "current"; }
    return "todo";
  });
}

export async function naukaScreen() {
  const n = await loadNauka(loadJSON);
  const s = getState();
  const prog = (p) => lessonStates(p, s).filter((x) => x === "done").length;
  return tabScreen("nauka", "Nauka", [
    dailyQuizEntryCard("card-daily-quiz-nauka"),
    h("a", { class: "card accent", href: `#/nauka/${n.highlight.id}`, style: { textDecoration: "none" }, "data-testid": "erc2025" },
      h("div", { class: "row" }, h("span", { class: "tag", style: { background: "#1f1c00", color: "#f6e600" } }, "ZA DARMO"), h("span", { class: "small", style: { fontWeight: 700 } }, `${n.highlight.lessons.length} ${plural(n.highlight.lessons.length, "krótka lekcja", "krótkie lekcje", "krótkich lekcji")}`)),
      h("h2", { class: "h2", style: { marginTop: "6px" } }, n.highlight.title),
      h("p", { class: "small" }, n.highlight.subtitle),
      n.highlight.lessons.some(hasRichLesson) ? h("div", { class: "row", style: { marginTop: "6px" }, "data-testid": "erc2025-progress" }, h("div", { class: "bar torba grow" }, h("i", { style: { width: `${(prog(n.highlight) / n.highlight.lessons.length) * 100}%` } })), h("b", { class: "small tnum" }, `${prog(n.highlight)} z ${n.highlight.lessons.length}`)) : null),
    h("div", { class: "list" },
      n.paths.map((p) => {
        const d = prog(p);
        const sts = lessonStates(p, s);
        const next = p.lessons.find((l, i) => sts[i] === "current");
        return h("a", { class: "list-item", href: `#/nauka/${p.id}`, "data-testid": `path-${p.id}` },
          h("span", { class: `lead cat-${p.category}` }, icon(CAT_ICON[p.category])),
          h("span", { class: "grow" },
            h("span", { class: "row" }, h("b", { class: "grow" }, p.title), h("span", { class: "small tnum" }, `${d} z ${p.lessons.length}`)),
            h("span", { class: "s", style: { display: "block" }, "data-testid": `path-${p.id}-sub` }, p.lessons.some(hasRichLesson) ? `${p.lessons.length} ${plural(p.lessons.length, "lekcja", "lekcje", "lekcji")}${p.subtitle ? ` · ${p.subtitle}` : ""} · ${p.status || REVIEW_LABEL}` : p.subtitle || `Dalej: ${next ? next.title : "—"}`),
            h("div", { class: `bar ${p.category}`, style: { marginTop: "6px" } }, h("i", { style: { width: `${(d / p.lessons.length) * 100}%` } }))));
      })),
    (() => {
      const oslIds = ["l1", "l2", "l3", "l4", "l5", "l6", "l7", "l8"];
      const oslDone = oslIds.filter((id) => s.lessons?.[`osluch:${id}`] === "done").length;
      return h("a", { class: "list-item", href: "#/nauka/osluchiwanie", "data-testid": "path-osluchiwanie" },
        h("span", { class: "lead cat-bls" }, icon("ear")),
        h("span", { class: "grow" },
          h("span", { class: "row" }, h("b", { class: "grow" }, "Osłuchiwanie"), h("span", { class: "small tnum" }, `${oslDone} z ${oslIds.length}`)),
          h("span", { class: "s", style: { display: "block" }, "data-testid": "path-osluchiwanie-sub" }, `${oslIds.length} lekcji · płuca i serce, pytania z dźwiękiem · ${REVIEW_LABEL}`),
          h("div", { class: "bar bls", style: { marginTop: "6px" } }, h("i", { style: { width: `${(oslDone / oslIds.length) * 100}%` } }))));
    })(),
    n.later.filter((l) => l.id !== "osluch").map((l) => h("div", { class: "card outlined row", "aria-disabled": "true" }, icon("ear"), h("div", { class: "grow" }, h("b", {}, l.title), h("p", { class: "small muted" }, l.subtitle)), h("span", { class: "tag tag-later" }, "PÓŹNIEJ"))),
    [n.highlight, ...n.paths].every((p) => p.lessons.some(hasRichLesson)) ? t15Footer() : mockFooter("Lekcje"),
  ]);
}

export async function pathScreen(pathId) {
  const n = await loadNauka(loadJSON);
  const p = n.highlight.id === pathId ? { ...n.highlight, category: "torba" } : n.paths.find((x) => x.id === pathId);
  if (!p) return go("#/nauka");
  const s = getState();
  const sts = lessonStates(p, s);
  const stateOf = (l) => sts[p.lessons.indexOf(l)];
  const cur = p.lessons.find((l) => stateOf(l) === "current");
  const done = sts.filter((x) => x === "done").length;
  const mark = (st) => st === "done" ? h("span", { style: { color: "var(--poprawna-main)" } }, icon("checkCircle")) : st === "current" ? h("span", { style: { color: "var(--secondary)" } }, icon("clock")) : st === "locked" ? icon("lock") : icon("chev");
  return subScreen("nauka-sciezka", n.highlight.id === pathId || p.lessons.some(hasRichLesson) ? p.title : `Ścieżka ${CAT_LABEL[p.category] || ""}`.trim(), [
    h("div", { class: `card`, style: { background: `var(--${["als", "bls", "urazy"].includes(p.category) ? p.category : "surface"}-container, var(--surface-container-high))` } },
      h("div", { class: "row" }, icon(CAT_ICON[p.category] || "book"), h("b", { class: "h2 grow" }, p.title)),
      h("p", { class: "small" }, `${p.lessons.length} ${plural(p.lessons.length, "lekcja", "lekcje", "lekcji")}${p.lessons.some(hasRichLesson) ? "" : " · makieta"}`),
      h("div", { class: "row" }, h("div", { class: `bar ${p.category} grow` }, h("i", { style: { width: `${(done / p.lessons.length) * 100}%` } })), h("b", { class: "tnum" }, `${done} z ${p.lessons.length}`)),
      p.lessons.some(hasRichLesson) ? h("div", { style: { marginTop: "8px" } }, reviewLabels({}, p)) : null),
    h("div", { class: "list" },
      p.lessons.map((l) => {
        const st = stateOf(l);
        return listItem({ href: st === "locked" ? null : `#/lekcja/${p.id}/${l.id}`, onclick: st === "locked" ? () => go("#/zakup") : null, lead: mark(st), title: l.title, sub: st === "locked" ? "pełna wersja" : `${l.minutes} min${st === "current" ? " · następna" : st === "done" ? " · zrobiona" : ""}`, trailing: null });
      })),
    cur ? h("button", { class: "btn btn-filled btn-big btn-block", onclick: () => go(`#/lekcja/${p.id}/${cur.id}`) }, `Kontynuuj: ${cur.title.split(" ·")[0]}`) : null,
    p.lessons.some(hasRichLesson) ? t15Footer() : mockFooter("Treści lekcji"),
  ], { backTo: "#/nauka" });
}
function mockLabelShort() { return "makieta"; }

/** Lekcja: krótka treść → pytanie kontrolne → powtórka.
 *  Nauka ERC 2025 (feature/nauka-erc2025): lekcja z prawdziwą treścią ma pola summary / sections / quiz
 *  (schemat: docs/nauka-lekcje-schemat.md). Lekcje bez tych pól (makiety pozostałych ścieżek) działają jak dotąd. */
const ERC_LEGAL = "Oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału";
const REVIEW_LABEL = "Treść do weryfikacji";
const EDU_NOTE = "Materiał edukacyjny, nie do użytku przy pacjencie.";
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const str = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

/** Sekcje lekcji: tablica sekcji { heading?, paragraphs?, bullets? } albo samych akapitów (stringów). */
function lessonSections(l) {
  const raw = l.sections ?? l.content ?? l.body ?? l.paragraphs;
  return arr(raw).map((s) => {
    if (typeof s === "string") return { heading: "", paragraphs: [s], bullets: [] };
    if (!s || typeof s !== "object") return null;
    return {
      ...(typeof s.id === "string" ? { id: s.id } : {}),
      heading: str(s.heading ?? s.title),
      paragraphs: arr(s.paragraphs ?? s.text ?? s.body).map(str).filter(Boolean),
      bullets: arr(s.bullets ?? s.items ?? s.points).map((b) => (typeof b === "object" ? str(b?.text) : str(b))).filter(Boolean),
    };
  }).filter((s) => s && (s.heading || s.paragraphs.length || s.bullets.length));
}

/** Ramka „kluczowa zmiana”: string, tablica akapitów albo { title?, text | paragraphs }. */
function keyChange(l) {
  const k = l.keyChange ?? l.key_change ?? l.keyPoint;
  if (!k) return null;
  if (typeof k === "object" && !Array.isArray(k)) {
    const paragraphs = arr(k.text ?? k.paragraphs ?? k.body).map(str).filter(Boolean);
    const bullets = arr(k.bullets ?? k.items).map(str).filter(Boolean);
    return paragraphs.length || bullets.length ? { title: str(k.title) || "Kluczowa zmiana", paragraphs, bullets } : null;
  }
  const paragraphs = arr(k).map(str).filter(Boolean);
  return paragraphs.length ? { title: "Kluczowa zmiana", paragraphs, bullets: [] } : null;
}

/** Źródło: string albo { chapter, section, pages, text }. */
function sourceText(src) {
  if (!src) return "";
  if (typeof src === "string") return src;
  if (Array.isArray(src)) return src.map(sourceText).filter(Boolean).join("; ");
  if (typeof src === "object") {
    if (src.text) return str(src.text);
    return [src.chapter ?? src.rozdzial, src.section ?? src.sekcja, src.pages ?? src.strony].map(str).filter(Boolean).join(", ");
  }
  return "";
}

/** Pytanie kontrolne: quiz { question, options: [{key, text}], correct (key), explanation, source }; obsługiwane też starsze aliasy. Opcje jako stringi dostają id "o1"…"o4". */
function lessonQuestion(l) {
  const q = l.question ?? l.checkQuestion ?? l.quiz;
  if (!q || typeof q !== "object") return null;
  const opts = arr(q.options ?? q.answers ?? q.choices).map((o, i) => {
    if (typeof o === "string") return { id: `o${i + 1}`, text: o, correct: false };
    if (!o || typeof o !== "object") return null;
    return { id: str(o.key ?? o.id) || `o${i + 1}`, text: str(o.text ?? o.label), correct: o.correct === true };
  }).filter((o) => o && o.text);
  if (opts.length < 2) return null;
  let correctId = str(q.correctId ?? q.correctOptionId ?? q.answerId);
  if (!correctId && typeof q.correct === "string") correctId = q.correct;
  if (!correctId && Number.isInteger(q.correctIndex) && opts[q.correctIndex]) correctId = opts[q.correctIndex].id;
  if (!correctId) correctId = opts.find((o) => o.correct)?.id || "";
  if (!opts.some((o) => o.id === correctId)) return null; // bez poprawnej odpowiedzi pytanie nie nadaje się do oceny
  return { text: str(q.text ?? q.question ?? q.prompt), options: opts, correctId, explanation: str(q.explanation ?? q.feedback), source: sourceText(q.source ?? q.sources ?? l.source) };
}

/** Nauka „Torba ZRM” (0.8.5 build 38): lekcja może mieć kilka pytań w tablicy quizzes[] (albo questions[]). Bez tej tablicy działa pojedyncze quiz jak dotąd (ERC 2025). */
function lessonQuestions(l) {
  const multi = Array.isArray(l?.quizzes) ? l.quizzes : Array.isArray(l?.questions) ? l.questions : null;
  if (multi && multi.length) {
    const qs = multi.map((q) => {
      const normalized = q && typeof q === "object" ? lessonQuestion({ quiz: q, source: l.source }) : null;
      return normalized ? { ...normalized, active: q.active, explicitId: q.id != null ? String(q.id) : null } : null;
    }).filter(Boolean);
    if (qs.length) return qs.map((q, i) => ({ ...q, originalIndex: i, originalId: q.explicitId ?? ("p" + (i + 1)) }));
  }
  const one = lessonQuestion(l);
  const raw = l?.question ?? l?.checkQuestion ?? l?.quiz;
  return one ? [{ ...one, active: raw?.active, originalId: "single", originalIndex: 0 }] : [];
}

const hasRichLesson = (l) => Boolean(l && (lessonSections(l).length || keyChange(l) || lessonQuestions(l).length));

/** Etykiety zawsze widoczne (także bez ?recenzja=1). Pola wewnętrzne reviewStatus i contentVersion NIE są pokazywane. */
function reviewLabels(l, p) {
  const status = str(l.status ?? p.status) || REVIEW_LABEL;
  const legal = str(p.sourcesLabel) || ERC_LEGAL;
  const note = str(l.educationalNote ?? p.educationalNote) || EDU_NOTE;
  const additional = ADDITIONAL_LESSONS.some((e) => e.pathId === p.id && e.lessonId === l.id);
  const extra = additional ? additionalLessonBanners(l).filter((label) => label !== status) : [];
  return h("div", { class: "lesson-labels", "data-testid": "lesson-labels" },
    h("p", { class: "lesson-review", role: "note", "data-testid": "lesson-review" }, icon("warn"), h("span", {}, h("b", {}, status))),
    extra.map((label) => h("p", { class: "lesson-review", role: "note", "data-testid": "lesson-review-extra" }, icon("warn"), h("span", {}, h("b", {}, label)))),
    h("p", { class: "lesson-legal", role: "note", "data-testid": "lesson-legal" }, legal),
    h("p", { class: "lesson-legal", "data-testid": "lesson-edu-note" }, note));
}

function richLessonScreen(n, p, l) {
  const sections = lessonSections(l);
  const kc = keyChange(l);
  const originalQuestions = lessonQuestions(l);
  const multi = originalQuestions.length > 1;
  const activeQuestions = originalQuestions.filter((x) => x.active !== false);
  const prepareQuestions = () => drawQuestions(activeQuestions, Infinity, () => Math.random(), (x) => x.originalId, (x) => x.text);
  let qs = prepareQuestions();
  let q = qs[0] || null;
  const body = h("div", { class: "stack lesson-rich", "data-testid": "lesson-rich" });
  const back = () => h("button", { class: "btn btn-filled btn-block", "data-testid": "lesson-back", onclick: () => go(`#/nauka/${p.id}`) }, "Wróć do ścieżki");
  const finish = () => { updateState((s) => { s.lessons[`${p.id}/${l.id}`] = "done"; }); markActiveToday(); };

  let score = 0;
  const showQuestion = (qi = 0) => {
    if (qi === 0) {
      score = 0;
      qs = prepareQuestions();
    }
    q = qs[qi];
    let answered = false;
    let advanced = false;
    const order = displayOrder(q.options, q); // Fisher–Yates przy każdym wyświetleniu; ocena po id
    const opts = order.map((o, i) => h("button", { class: "qopt", "data-opt-id": o.id, onclick: (e) => answer(o, e.currentTarget) }, h("span", { class: "key" }, "ABCD"[i] || String(i + 1)), h("span", { class: "grow" }, o.text)));
    const answer = (o, btn) => {
      if (answered) return;
      answered = true;
      const ok = o.id === q.correctId;
      if (ok) score++;
      opts.forEach((b) => { b.disabled = true; if (b.dataset.optId === q.correctId) b.classList.add("correct"); });
      if (!ok) {
        btn.classList.add("wrong");
        const reviewId = multi ? `lekcja-${p.id}-${l.id}-p${q.originalIndex + 1}` : `lekcja-${p.id}-${l.id}`;
        recordQuizWrong({ id: reviewId, reviewId, question: q.text }, undefined, { lesson: true });
        addReview({ id: reviewId, kind: "fiszka", category: p.category, title: l.title, question: q.text, answer: q.options.find((x) => x.id === q.correctId)?.text || "", source: q.source || "", reason: "Błąd w lekcji" });
      }
      const last = qi === qs.length - 1;
      if (last) finish();
      body.append(
        h("p", { class: ok ? "ok-box" : "bad-box", role: "status", "data-testid": "lesson-verdict" }, h("b", {}, ok ? "Poprawna odpowiedź. " : "Niepoprawna odpowiedź. "), ok ? "" : `Poprawna: ${q.options.find((x) => x.id === q.correctId)?.text || ""}`),
        q.explanation ? h("div", { class: "card lesson-expl wenfl-note", "data-testid": "lesson-explanation" }, wenflAvatar("wskazowka", 52), h("div", { class: "wenfl-note__text" }, h("p", { class: "overline" }, "Wyjaśnienie"), h("p", {}, q.explanation))) : null,
        q.source ? h("p", { class: "small lesson-source", "data-testid": "lesson-source" }, h("b", {}, "Źródło: "), q.source) : null,
        last ? back() : h("button", { class: "btn btn-filled btn-block", "data-testid": "lesson-quiz-next", onclick: () => { if (advanced) return; advanced = true; showQuestion(qi + 1); } }, `Następne pytanie (${qi + 2} z ${qs.length})`),
        multi ? h("p", { class: "small muted", "data-testid": "lesson-quiz-score" }, `Dotychczas poprawnie: ${score} z ${qi + 1}`) : null);
      body.querySelector("[data-testid=lesson-verdict]")?.scrollIntoView?.({ block: "nearest" });
    };
    body.replaceChildren(reviewLabels(l, p), h("p", { class: "overline", "data-testid": "lesson-q-counter" }, multi ? `Pytanie ${qi + 1} z ${qs.length}` : "Pytanie kontrolne"), h("p", { class: "question", "data-testid": "lesson-question" }, q.text), ...opts);
    window.scrollTo(0, 0);
  };

  const lessonLinks = (heading) => LESSON_LINKS.filter((link) => {
    if (link.pathId !== p.id || link.lessonId !== l.id || link.sectionHeading !== heading) return false;
    const target = [n.highlight, ...n.paths].find((x) => x && x.id === link.targetPathId);
    return Boolean(target?.lessons?.some((x) => x.id === link.targetLessonId));
  }).map((link) => h("p", { class: "lesson-link", "data-testid": "lesson-crosslink" },
    link.before,
    h("a", { href: "#/lekcja/" + link.targetPathId + "/" + link.targetLessonId }, h("b", {}, link.link)),
    link.after));

  body.append(
    reviewLabels(l, p),
    l.summary ? h("p", { class: "muted lesson-summary" }, str(l.summary)) : null,
    ...sections.map((s, i) => !kc && /^co się zmieniło/i.test(s.heading) ? h("aside", { class: "lesson-key", role: "note", "data-testid": "lesson-keychange" },
      h("p", { class: "overline" }, s.heading), s.paragraphs.map((t) => h("p", {}, t)),
      s.bullets.length ? h("ul", { class: "lesson-list" }, s.bullets.map((b) => h("li", {}, b))) : null)
    : h("section", { class: "card lesson-section" + (hasLessonIllustration(p, l, s) ? " lesson-section-illustrated" : ""), "data-testid": `lesson-section-${i + 1}` },
      s.heading ? (/pułapk|uwaga|ostrzeż/i.test(s.heading)
        ? h("div", { class: "wenfl-note", "data-testid": "wenfl-lesson-warning" }, wenflAvatar("uwaga", 52), h("h2", { class: "h3 lesson-h wenfl-note__text" }, s.heading))
        : h("h2", { class: "h3 lesson-h" }, s.heading)) : null,
      s.paragraphs.map((t) => h("p", {}, t)),
      s.bullets.length ? h("ul", { class: "lesson-list" }, s.bullets.map((b) => h("li", {}, b))) : null,
      lessonIllustration(p, l, s),
      lessonLinks(s.heading))),
    kc ? h("aside", { class: "lesson-key", role: "note", "data-testid": "lesson-keychange" },
      h("p", { class: "overline" }, kc.title), kc.paragraphs.map((t) => h("p", {}, t)),
      kc.bullets.length ? h("ul", { class: "lesson-list" }, kc.bullets.map((b) => h("li", {}, b))) : null) : null,
    l.source && !q ? h("p", { class: "small lesson-source" }, h("b", {}, "Źródło: "), sourceText(l.source)) : null,
    q ? h("button", { class: "btn btn-filled btn-big btn-block", onclick: () => showQuestion(0), "data-testid": "lesson-next" }, multi ? `Dalej: pytania kontrolne (${qs.length})` : "Dalej: pytanie kontrolne")
      : h("button", { class: "btn btn-filled btn-big btn-block", "data-testid": "lesson-done", onclick: () => { finish(); go(`#/nauka/${p.id}`); } }, "Oznacz jako zrobioną"),
  );
  return subScreen("lekcja", l.title, [body, h("button", { class: "btn btn-text", onclick: () => openFeedback({ type: "watpliwosc", screen: `lekcja/${p.id}/${l.id}`, scenarioId: null }) }, icon("flag"), "Zgłoś wątpliwość")], { backTo: `#/nauka/${p.id}`, closeIcon: true });
}

export async function lessonScreen(pathId, lessonId) {
  const n = await loadNauka(loadJSON);
  const p = n.highlight.id === pathId ? { ...n.highlight, category: "torba" } : n.paths.find((x) => x.id === pathId);
  const l = p?.lessons.find((x) => x.id === lessonId);
  if (!l) return go("#/nauka");
  if (l.state === "locked" && !getState().purchased) { go("#/zakup"); return null; } // B10
  runtime.currentScenarioId = null;
  if (hasRichLesson(l)) return richLessonScreen(n, p, l);
  const body = h("div", { class: "stack" });
  const showQuestion = () => {
    // B2: replaceChildren natywnie NIE spłaszcza tablic — rozwijamy je przez spread
    body.replaceChildren(
      h("p", { class: "overline" }, "Pytanie kontrolne"),
      h("p", { class: "question" }, "[Pytanie kontrolne — treść po recenzji klinicznej]"),
      ...["Odpowiedź A — [po recenzji]", "Odpowiedź B — [po recenzji]"].map((txt, i) =>
        h("button", { class: "qopt", onclick: (e) => {
          const ok = i === 0;
          body.querySelectorAll(".qopt").forEach((b) => (b.disabled = true));
          e.currentTarget.classList.add(ok ? "correct" : "wrong");
          if (!ok) addReview({ id: `lekcja-${p.id}-${l.id}`, kind: "fiszka", category: p.category, title: l.title, question: "[Pytanie kontrolne lekcji — makieta]", answer: "[Odpowiedź — po recenzji]", source: "", reason: "Błąd w lekcji" });
          updateState((s) => { s.lessons[`${p.id}/${l.id}`] = "done"; });
          markActiveToday();
          body.append(
            h("p", { class: ok ? "ok-box" : "bad-box", role: "status" }, ok ? humor("lessonDone") : humor("quizWrong")),
            h("button", { class: "btn btn-filled btn-block", "data-testid": "lesson-back", onclick: () => go(`#/nauka/${p.id}`) }, "Wróć do ścieżki"));
        } }, h("span", { class: "key" }, "AB"[i]), txt)));
  };
  body.append(
    h("div", { class: "card" }, h("p", { class: "overline" }, "Treść lekcji"), h("p", {}, "[Treść lekcji — po recenzji klinicznej]")),
    h("button", { class: "btn btn-filled btn-big btn-block", onclick: showQuestion, "data-testid": "lesson-next" }, "Dalej: pytanie kontrolne"));
  return subScreen("lekcja", l.title, [body, h("button", { class: "btn btn-text", onclick: () => openFeedback({ type: "watpliwosc", screen: `lekcja/${p.id}/${l.id}`, scenarioId: null }) }, icon("flag"), "Zgłoś wątpliwość"), mockFooter()], { backTo: `#/nauka/${p.id}`, closeIcon: true });
}

/* ---------------- Testy ---------------- */
/** Znacznik „Lekcje” (N6): te kafelki prowadzą do ścieżek w Nauce, nie do testu na czas. */
function lessonsTag() {
  return h("span", { class: "row", style: { gap: "6px" } }, h("span", { class: "tag tag-info" }, "Lekcje"), icon("chev"));
}

export async function testyScreen() {
  const s = getState();
  const session = loadSession();
  const idx = await loadIndex();
  const meta = session ? idx.scenarios.find((x) => x.id === session.scenarioId) : null;
  const reviews = visibleReviews().length;
  const mode = (ic, title, sub, href, extra, cls = "") => listItem({ href, lead: icon(ic), leadClass: cls, title, sub, trailing: extra || undefined, testid: `mode-${href.replace(/[#/]/g, "")}` });
  return tabScreen("testy", "Testy", [
    meta ? h("section", { class: "card row", style: { background: "var(--secondary-container)", color: "var(--on-secondary-container)" } },
      h("div", { class: "grow" }, h("p", { class: "overline", style: { color: "inherit" } }, "Przerwany scenariusz"), h("b", {}, `${meta.title} · krok ${(session.history?.length || 0) + 1}`)),
      h("button", { class: "btn btn-filled", onclick: () => go(`#/gra/${meta.id}?wznow=1`), "data-testid": "resume" }, "Wznów")) : null,
    h("div", { class: "list" },
      mode("timer", "Scenariusz na czas", "limit na każdy krok, parametry zmieniają się", "#/scenariusze"),
      mode("help", "Szybki quiz", "3 lub 5 pytań · ok. 1–2 min", "#/szybki-quiz", null, "cat-torba"),
      mode("doc", "Egzamin próbny", "w przygotowaniu — nie jest jeszcze dostępny", "#/egzamin"),
      listItem({ href: "#/powtorki", lead: icon("refresh"), title: "Powtórki błędów", sub: "opanowane po 2 poprawnych z rzędu", trailing: reviews ? h("span", { class: "badge", style: { position: "static" } }, String(reviews)) : undefined, testid: "mode-powtorki" }),
      mode("bag", "Torba ZRM", "Lekcje: leki z wykazu (zał. 1 pkt 31)", "#/nauka/torba", lessonsTag()),
      mode("fork", "Pułapki kompetencji", "Lekcje: samodzielnie czy po konsultacji?", "#/nauka/pulapki", lessonsTag())),
    h("p", { class: "small row", style: { flexWrap: "wrap", gap: "4px 8px" } }, h("span", { class: "tag tag-free" }, "ZA DARMO"), `${nScenariuszy(FREE_SCENARIOS)} i szybki quiz · reszta w`, h("a", { class: "link-48", href: "#/zakup", "data-testid": "to-full" }, "pełnej wersji")),
    mockFooter(),
  ]);
}

export async function scenarioListScreen() {
  const idx = await loadIndex();
  const purchased = getState().purchased;
  const results = loadResults();
  return subScreen("scenariusze", "Scenariusze", [
    h("div", { class: "list" },
      idx.scenarios.filter((x) => !x.hidden).map((m) => {
        const locked = !m.free && !m.testAccess && !purchased;
        const last = results.find((r) => r.scenarioId === m.id);
        return listItem({
          href: locked ? "#/zakup" : `#/scenariusz/${m.id}`,
          lead: icon(locked ? "lock" : CAT_ICON[m.category]), leadClass: `cat-${m.category}`,
          title: m.title,
          sub: `${m.level} · ok. ${m.estimatedMinutes} min${locked ? " · pełna wersja" : m.free ? " · za darmo" : m.testAccess ? " · wersja testowa" : ""}${last ? ` · ostatnio: ${verdict(last).passed ? "zaliczony" : "niezaliczony"}` : ""}`,
          testid: `sc-${m.id}`,
        });
      })),
    mockFooter("Scenariusze"),
  ], { backTo: "#/testy" });
}

export function examScreen() {
  return subScreen("egzamin", "Egzamin próbny", [
    h("div", { class: "big-circle" }, icon("doc")),
    h("div", { class: "row", style: { justifyContent: "center" } }, h("span", { class: "tag tag-info", "data-testid": "exam-soon" }, "Wkrótce")),
    h("h1", { class: "h2", style: { textAlign: "center" } }, "Egzamin próbny — w przygotowaniu"),
    h("p", { class: "muted", style: { textAlign: "center" } }, "Losowe scenariusze bez podpowiedzi i raport na końcu. W tej wersji prototypu egzaminu jeszcze nie ma — zakup pełnej wersji go nie odblokuje."),
    h("a", { class: "btn btn-filled btn-big btn-block", href: "#/scenariusze" }, "Scenariusz na czas"),
    h("a", { class: "btn btn-text btn-block", href: "#/zakup", "data-testid": "exam-full" }, "Zobacz, co będzie w pełnej wersji"),
  ], { backTo: "#/testy" });
}

/* ---------------- Wiedza ---------------- */
const WIEDZA_SEGMENTS = [["algorytmy", "Algorytmy"], ["leki", "Leki"], ["objawy", "Objawy"], ["badania", "Badania"], ["ekg", "EKG"], ["druk", "Do druku"]];
export async function wiedzaScreen() {
  const w = await loadJSON("./content/wiedza.json");
  let seg = sessionStorage.getItem("zrm-wiedza-seg");
  if (!WIEDZA_SEGMENTS.some(([k]) => k === seg)) seg = "leki";
  const body = h("div", { class: "stack", "data-testid": "wiedza-body" });
  const staticPanel = (k) => {
    const items = w.items.filter((i) => i.filter === k);
    const groups = [...new Set(items.map((i) => i.group))];
    return h("div", { class: "stack" },
      ...groups.map((g) => [h("p", { class: "section-title" }, g), h("div", { class: "list" }, items.filter((i) => i.group === g).map((i) => listItem({ href: i.route || "#/wiedza/" + i.id, lead: icon(i.icon), title: i.title, sub: i.subtitle, testid: "w-" + i.id })))]).flat(),
      h("p", { class: "small muted row", style: { justifyContent: "center" } }, icon("download"), "Wszystko dostępne offline · treści z 2026-12-05"),
      mockFooter());
  };
  const btns = WIEDZA_SEGMENTS.map(([k, label]) => h("button", { type: "button", "data-seg": k, "data-testid": "seg-" + k, "aria-pressed": String(k === seg), onclick: async () => {
    seg = k; sessionStorage.setItem("zrm-wiedza-seg", k);
    btns.forEach((b) => { const on = b.dataset.seg === seg; b.setAttribute("aria-pressed", String(on)); }); // 0.8.5 build 39: tylko aria-pressed; znacznik ✓ pokazuje/ukrywa CSS (.seg-wiedza), bez mutacji DOM
    await show();
  } }, icon("check"), label));
  const show = async () => { body.replaceChildren(seg === "algorytmy" ? await algorytmyPanel() : seg === "leki" ? await lekiPanel() : seg === "objawy" ? await objawyPanel() : seg === "badania" ? await badaniaPanel() : seg === "ekg" ? await ekgPanel() : staticPanel(seg)); };
  await show();
  return tabScreen("wiedza", "Wiedza", [
    h("div", { class: "seg seg-wiedza seg-wiedza-6", role: "group", "aria-label": "Dział wiedzy" }, btns),
    body,
  ]);
}

export async function wiedzaItemScreen(id) {
  if ((await loadLeki()).byId.has(id)) return lekCardScreen(id);
  if ((await loadAlgorytmy()).byId.has(id)) return algorytmDetailScreen(id);
  const w = await loadJSON("./content/wiedza.json");
  const i = w.items.find((x) => x.id === id);
  if (!i) return go("#/wiedza");
  const printBtn = h("button", { class: "icon-btn", "aria-label": "Drukuj", onclick: () => window.print() }, icon("print"));
  return subScreen("wiedza-pozycja", i.title, [
    h("p", { class: "small muted" }, i.subtitle),
    h("div", { class: "card" }, h("p", { class: "overline" }, "Opracowanie własne"), h("p", { class: "small muted", style: { marginTop: "8px" } }, "Oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału.")),
    h("div", { class: "row" }, h("button", { class: "btn btn-outline grow", onclick: () => window.print() }, icon("print"), "Drukuj"), h("button", { class: "btn btn-text", onclick: () => openFeedback({ type: "watpliwosc", screen: "wiedza/" + id }) }, icon("flag"), "Zgłoś wątpliwość")),
    mockFooter(),
  ], { backTo: "#/wiedza", actions: [printBtn] });
}

/* ---------------- Postępy ---------------- */
export function postepyScreen() {
  const results = loadResults().filter((r) => !r.aborted);
  const s = getState();
  if (!results.length && !s.quizStats.answered)
    return tabScreen("postepy", "Postępy", [
      h("div", { class: "big-circle" }, icon("chart")),
      h("h2", { class: "h2", style: { textAlign: "center" } }, humor("statsEmpty")),
      h("a", { class: "btn btn-filled btn-block", href: "#/scenariusze" }, "Pierwszy scenariusz"),
      laterTile(),
    ]);
  const steps = results.flatMap((r) => r.steps || []);
  const acc = steps.length ? Math.round((steps.filter((x) => x.correct).length / steps.length) * 100) : 0;
  const avg = steps.length ? (steps.reduce((a, x) => a + x.decisionMs, 0) / steps.length / 1000).toFixed(1).replace(".", ",") : "—";
  const days = ["Pn", "Wt", "Śr", "Cz", "Pt", "So", "Nd"];
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const set = new Set(s.streakDays);
  const catAcc = (c) => {
    const st = results.filter((r) => r.category === c).flatMap((r) => r.steps || []);
    return st.length ? Math.round((st.filter((x) => x.correct).length / st.length) * 100) : null;
  };
  const last7 = results.slice(0, 7).reverse();
  const maxAvg = Math.max(1, ...last7.map((r) => r.avgDecisionMs || 0));
  const weakest = ["als", "bls", "urazy"].map((c) => ({ c, a: catAcc(c) })).filter((x) => x.a != null).sort((a, b) => a.a - b.a)[0];
  return tabScreen("postepy", "Postępy", [
    h("div", { class: "grid3" },
      h("div", { class: "stat" }, h("b", {}, String(results.length)), h("span", { class: "small muted" }, plural(results.length, "scenariusz", "scenariusze", "scenariuszy"))),
      h("div", { class: "stat" }, h("b", {}, `${acc}%`), h("span", { class: "small muted" }, "trafne decyzje")),
      h("div", { class: "stat" }, h("b", {}, `${avg} s`), h("span", { class: "small muted" }, "śr. czas decyzji"))),
    h("section", { class: "card" },
      h("div", { class: "row" }, h("b", { class: "grow" }, `Seria: ${dniLabel(currentStreak())}`)),
      h("div", { class: "week", style: { marginTop: "10px" } }, days.map((d, i) => {
        const dd = new Date(monday);
        dd.setDate(monday.getDate() + i);
        const on = set.has(todayKey(dd));
        return h("div", { class: `d${on ? " on" : ""}`, role: "img", "aria-label": `${d}: ${on ? "trening" : "brak"}` }, h("i", {}, on ? icon("check") : ""), d);
      })),
      currentStreak() >= 7 ? h("p", { class: "small muted", style: { marginTop: "8px" } }, humor("streak7", { n: currentStreak() })) : null),
    h("section", { class: "card stack" }, h("b", {}, "Trafność według kategorii"),
      ["als", "bls", "urazy"].map((c) => {
        const a = catAcc(c);
        return h("div", { class: "hbar" }, catChip(c), h("div", { class: `bar ${c}` }, h("i", { style: { width: `${a ?? 0}%` } })), h("span", { class: "tnum" }, a == null ? "—" : `${a}%`));
      })),
    h("section", { class: "card" }, h("b", {}, "Czas decyzji, ostatnie sesje (s)"),
      last7.length < 3
        ? h("p", { class: "small muted", style: { marginTop: "8px" }, "data-testid": "chart-empty" }, "Za mało sesji na wykres (minimum 3).")
        : [h("div", { class: "bars", style: { marginTop: "10px" }, role: "img", "aria-label": `Średni czas decyzji w sekundach, ostatnie sesje: ${last7.map((r) => Math.round((r.avgDecisionMs || 0) / 1000)).join(", ")}` },
            last7.map((r) => h("div", { class: "barcol" }, h("span", { class: "xs tnum" }, String(Math.round((r.avgDecisionMs || 0) / 1000))), h("i", { style: { height: `${((r.avgDecisionMs || 0) / maxAvg) * 100}%` } })))),
          h("p", { class: "xs muted" }, `Skala: 0–${Math.round(maxAvg / 1000)} s`)]),
    weakest ? h("section", { class: "card row", style: { background: "var(--secondary-container)", color: "var(--on-secondary-container)" } },
      h("div", { class: "grow" }, h("p", { class: "overline", style: { color: "inherit" } }, "Słaby obszar"), h("b", {}, CAT_LABEL[weakest.c])),
      h("a", { class: "btn btn-filled", href: "#/scenariusze" }, "Ćwicz")) : null,
    h("section", { class: "card stack" }, h("b", {}, "Twoje omówienia"),
      results.slice(0, 5).map((r) => listItem({ href: `#/omowienie/${r.id}`, lead: icon(verdict(r).passed ? "check" : "close"), title: r.scenarioTitle, sub: `${new Date(r.finishedAt).toLocaleString("pl-PL")} · ${verdict(r).correct} z ${verdict(r).total}` }))),
    laterTile(),
  ]);
}
function laterTile() {
  return h("div", { class: "row small muted" }, h("span", { class: "tag tag-later" }, "PÓŹNIEJ"), "Odznaki i konkurs miesiąca (wymagają konta). Bez rankingów i porównań.");
}
