/** Zakładki: Start, Nauka, Testy, Wiedza, Postępy. */
import { h, icon, catChip, CAT_ICON, CAT_LABEL, openModal, snackbar } from "../ui.js";
import { tabScreen, subScreen, go, humor, loadIndex, loadJSON, loadScenario, listItem, mockFooter, t15Footer, runtime, openFeedback, plural, nDecyzji, nScenariuszy } from "../core.js";
import { verdict } from "../scoring.js";
import { getState, updateState, loadResults, loadSession, currentStreak, todayKey, addReview, markActiveToday } from "../storage.js";
import { FREE_SCENARIOS } from "../config.js";
import { installEntry } from "./install.js";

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
  const daily = await dailyPick();
  const contLabel = sessionMeta
    ? `${sessionMeta.title} · krok ${Math.min((session.history?.length || 0) + 1, 3)} z 3`
    : `${contTarget.title} · od początku`;
  const reviews = s.reviews.length;
  const byCat = (c) => list.filter((x) => x.category === c);
  const doneCat = (c) => new Set(results.filter((r) => r.category === c && !r.aborted).map((r) => r.scenarioId)).size;

  return tabScreen("start", "Start", [
    h("div", {}, h("h2", { class: "h1" }, greet), h("p", { class: "muted" }, sub)),
    installEntry(),
    h("section", { class: "card hero streak-card", "aria-label": "Seria i cel dnia" },
      h("div", { class: "row" }, h("b", { class: "grow" }, `Seria: ${dniLabel(streak)}`), h("span", { class: "small tnum" }, `Cel: ${Math.min(doneToday, goal)} z ${goal}`)),
      h("div", { class: "bar hero", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(goal), "aria-valuenow": String(Math.min(doneToday, goal)), "aria-label": "Cel dnia" }, h("i", { style: { width: `${Math.min(100, (doneToday / goal) * 100)}%` } })),
      h("p", { class: "small" }, doneToday >= goal ? humor("goalDone") : streakText),
      h("button", { class: "continue", "data-testid": "continue", onclick: () => go(`#/scenariusz/${contTarget.id}`) },
        h("span", { class: "grow" }, h("b", { style: { display: "block" } }, sessionMeta ? "Kontynuuj" : "Zacznij scenariusz"), h("span", { class: "small" }, contLabel)),
        h("span", { class: "go" }, icon("play")))),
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
  const n = await loadJSON("./content/nauka.json");
  const s = getState();
  const prog = (p) => lessonStates(p, s).filter((x) => x === "done").length;
  return tabScreen("nauka", "Nauka", [
    h("a", { class: "card accent", href: `#/nauka/${n.highlight.id}`, style: { textDecoration: "none" }, "data-testid": "erc2025" },
      h("div", { class: "row" }, h("span", { class: "tag", style: { background: "#1f1c00", color: "#f6e600" } }, "ZA DARMO"), h("span", { class: "small", style: { fontWeight: 700 } }, `${n.highlight.lessons.length} ${plural(n.highlight.lessons.length, "krótka lekcja", "krótkie lekcje", "krótkich lekcji")}`)),
      h("h2", { class: "h2", style: { marginTop: "6px" } }, n.highlight.title),
      h("p", { class: "small" }, n.highlight.subtitle)),
    h("div", { class: "list" },
      n.paths.map((p) => {
        const d = prog(p);
        const sts = lessonStates(p, s);
        const next = p.lessons.find((l, i) => sts[i] === "current");
        return h("a", { class: "list-item", href: `#/nauka/${p.id}`, "data-testid": `path-${p.id}` },
          h("span", { class: `lead cat-${p.category}` }, icon(CAT_ICON[p.category])),
          h("span", { class: "grow" },
            h("span", { class: "row" }, h("b", { class: "grow" }, p.title), h("span", { class: "small tnum" }, `${d} z ${p.lessons.length}`)),
            h("span", { class: "s", style: { display: "block" } }, p.subtitle || `Dalej: ${next ? next.title : "—"}`),
            h("div", { class: `bar ${p.category}`, style: { marginTop: "6px" } }, h("i", { style: { width: `${(d / p.lessons.length) * 100}%` } }))));
      })),
    n.later.map((l) => h("div", { class: "card outlined row", "aria-disabled": "true" }, icon("ear"), h("div", { class: "grow" }, h("b", {}, l.title), h("p", { class: "small muted" }, l.subtitle)), h("span", { class: "tag tag-later" }, "PÓŹNIEJ"))),
    mockFooter("Lekcje"),
  ]);
}

export async function pathScreen(pathId) {
  const n = await loadJSON("./content/nauka.json");
  const p = n.highlight.id === pathId ? { ...n.highlight, category: "torba" } : n.paths.find((x) => x.id === pathId);
  if (!p) return go("#/nauka");
  const s = getState();
  const sts = lessonStates(p, s);
  const stateOf = (l) => sts[p.lessons.indexOf(l)];
  const cur = p.lessons.find((l) => stateOf(l) === "current");
  const done = sts.filter((x) => x === "done").length;
  const mark = (st) => st === "done" ? h("span", { style: { color: "var(--poprawna-main)" } }, icon("checkCircle")) : st === "current" ? h("span", { style: { color: "var(--secondary)" } }, icon("clock")) : st === "locked" ? icon("lock") : icon("chev");
  return subScreen("nauka-sciezka", `Ścieżka ${CAT_LABEL[p.category] || ""}`.trim(), [
    h("div", { class: `card`, style: { background: `var(--${["als", "bls", "urazy"].includes(p.category) ? p.category : "surface"}-container, var(--surface-container-high))` } },
      h("div", { class: "row" }, icon(CAT_ICON[p.category] || "book"), h("b", { class: "h2 grow" }, p.title)),
      h("p", { class: "small" }, `${p.lessons.length} ${plural(p.lessons.length, "lekcja", "lekcje", "lekcji")} · ${mockLabelShort()}`),
      h("div", { class: "row" }, h("div", { class: `bar ${p.category} grow` }, h("i", { style: { width: `${(done / p.lessons.length) * 100}%` } })), h("b", { class: "tnum" }, `${done} z ${p.lessons.length}`))),
    h("div", { class: "list" },
      p.lessons.map((l) => {
        const st = stateOf(l);
        return listItem({ href: st === "locked" ? null : `#/lekcja/${p.id}/${l.id}`, onclick: st === "locked" ? () => go("#/zakup") : null, lead: mark(st), title: l.title, sub: st === "locked" ? "pełna wersja" : `${l.minutes} min${st === "current" ? " · następna" : st === "done" ? " · zrobiona" : ""}`, trailing: null });
      })),
    cur ? h("button", { class: "btn btn-filled btn-big btn-block", onclick: () => go(`#/lekcja/${p.id}/${cur.id}`) }, `Kontynuuj: ${cur.title.split(" ·")[0]}`) : null,
    mockFooter("Treści lekcji"),
  ], { backTo: "#/nauka" });
}
function mockLabelShort() { return "makieta"; }

/** Lekcja: krótka treść → pytanie kontrolne → powtórka. */
export async function lessonScreen(pathId, lessonId) {
  const n = await loadJSON("./content/nauka.json");
  const p = n.highlight.id === pathId ? { ...n.highlight, category: "torba" } : n.paths.find((x) => x.id === pathId);
  const l = p?.lessons.find((x) => x.id === lessonId);
  if (!l) return go("#/nauka");
  if (l.state === "locked" && !getState().purchased) { go("#/zakup"); return null; } // B10
  runtime.currentScenarioId = null;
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
          if (!ok) addReview({ id: `lekcja-${p.id}-${l.id}`, kind: "fiszka", category: p.category, title: l.title, question: "[Pytanie kontrolne lekcji — makieta]", answer: "[Odpowiedź — po recenzji]", source: "[źródło]", reason: "Błąd w lekcji" });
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
  const reviews = s.reviews.length;
  const mode = (ic, title, sub, href, extra, cls = "") => listItem({ href, lead: icon(ic), leadClass: cls, title, sub, trailing: extra || undefined, testid: `mode-${href.replace(/[#/]/g, "")}` });
  return tabScreen("testy", "Testy", [
    meta ? h("section", { class: "card row", style: { background: "var(--secondary-container)", color: "var(--on-secondary-container)" } },
      h("div", { class: "grow" }, h("p", { class: "overline", style: { color: "inherit" } }, "Przerwany scenariusz"), h("b", {}, `${meta.title} · krok ${(session.history?.length || 0) + 1}`)),
      h("button", { class: "btn btn-filled", onclick: () => go(`#/gra/${meta.id}?wznow=1`), "data-testid": "resume" }, "Wznów")) : null,
    h("div", { class: "list" },
      mode("timer", "Scenariusz na czas", "limit na każdy krok, parametry zmieniają się", "#/scenariusze"),
      mode("help", "Szybki quiz", "5–10 pytań · ok. 2 min", "#/quiz", null, "cat-torba"),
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
export async function wiedzaScreen() {
  const w = await loadJSON("./content/wiedza.json");
  let filter = sessionStorage.getItem("zrm-wiedza-filter") || "wszystko";
  let q = "";
  const listBox = h("div", { class: "stack" });
  const draw = () => {
    const items = w.items.filter((i) => (filter === "wszystko" || i.filter === filter) && (!q || i.title.toLowerCase().includes(q) || i.subtitle.toLowerCase().includes(q)));
    const groups = [...new Set(items.map((i) => i.group))];
    listBox.replaceChildren(
      ...(items.length ? groups.map((g) => [h("p", { class: "section-title" }, g), h("div", { class: "list" }, items.filter((i) => i.group === g).map((i) => listItem({ href: i.route || `#/wiedza/${i.id}`, lead: icon(i.icon), title: i.title, sub: i.subtitle, testid: `w-${i.id}` })))]).flat()
        : [h("p", { class: "muted", style: { textAlign: "center", padding: "24px" } }, "Nic nie znaleziono. Spróbuj innego słowa.")]));
  };
  const chips = ["wszystko", "algorytmy", "leki", "druk"].map((f) =>
    h("button", { class: "chip", "aria-pressed": String(f === filter), onclick: () => {
      filter = f;
      sessionStorage.setItem("zrm-wiedza-filter", f);
      chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.f === filter)));
      draw();
    }, "data-f": f }, f[0].toUpperCase() + f.slice(1)));
  draw();
  return tabScreen("wiedza", "Wiedza", [
    h("label", { class: "row", style: { background: "var(--surface-container-high)", borderRadius: "28px", padding: "0 16px", minHeight: "56px" } },
      icon("search"), h("span", { class: "sr-only" }, "Szukaj"),
      h("input", { type: "search", placeholder: "Szukaj: lek, algorytm, objaw", style: { border: 0, background: "transparent", flex: 1, minHeight: "48px", outline: "none" }, oninput: (e) => { q = e.target.value.trim().toLowerCase(); draw(); } })),
    h("div", { class: "chips", role: "group", "aria-label": "Filtry" }, chips),
    listBox,
    h("p", { class: "small muted row", style: { justifyContent: "center" } }, icon("download"), "Wszystko dostępne offline · treści z 2026-12-05"),
    mockFooter(),
  ]);
}

export async function wiedzaItemScreen(id) {
  const w = await loadJSON("./content/wiedza.json");
  const i = w.items.find((x) => x.id === id);
  if (!i) return go("#/wiedza");
  const printBtn = h("button", { class: "icon-btn", "aria-label": "Drukuj", onclick: () => window.print() }, icon("print"));
  if (i.drug)
    return subScreen("wiedza-lek", "", [
      h("div", { class: "row" }, h("span", { class: "lead cat-torba", style: { width: "56px", height: "56px", borderRadius: "16px" } }, icon("pill")), h("div", {}, h("h2", { class: "h2" }, i.title), h("p", { class: "small muted" }, "nazwa międzynarodowa"))),
      h("div", { class: "chips" }, h("span", { class: "tag tag-free" }, "Dz.U. 2025 poz. 576 · Lp. [x]"), h("span", { class: "tag tag-mock" }, "zał. 1 pkt 31")),
      h("dl", { class: "card" },
        kv("Postać wg wykazu", "[po recenzji]"),
        kv("Warunek w wykazie", "[samodzielnie / po konsultacji — po recenzji]"),
        kv("Dawka i droga", "wg ChPL i aktualnej wiedzy — w treningu pokazujemy po recenzji"),
        kv("W scenariuszach", "[lista po recenzji]")),
      listItem({ href: "#/karta/als-makieta-01", lead: icon("doc"), title: "Karta wiarygodności", sub: "mapa leków v0.1 · do weryfikacji medycznej" }),
      h("div", { class: "row" },
        h("a", { class: "btn btn-filled btn-big grow", href: "#/nauka/torba" }, "Ćwicz w Torbie ZRM"),
        h("button", { class: "icon-btn", style: { border: "1px solid var(--outline)" }, "aria-label": "Zgłoś wątpliwość", onclick: () => openFeedback({ type: "watpliwosc", screen: `wiedza/${id}` }) }, icon("flag"))),
      h("p", { class: "small muted" }, "Bez kalkulatora dawek. Materiał edukacyjny, nie do użytku przy pacjencie."),
      mockFooter(),
    ], { backTo: "#/wiedza", actions: [printBtn] });
  return subScreen("wiedza-pozycja", i.title, [
    h("p", { class: "small muted" }, i.subtitle),
    h("div", { class: "card" }, h("p", { class: "overline" }, "Opracowanie własne"), h("p", {}, "[Treść opracowania — po recenzji klinicznej]"), h("p", { class: "small muted", style: { marginTop: "8px" } }, "Oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału.")),
    h("div", { class: "row" }, h("button", { class: "btn btn-outline grow", onclick: () => window.print() }, icon("print"), "Drukuj"), h("button", { class: "btn btn-text", onclick: () => openFeedback({ type: "watpliwosc", screen: `wiedza/${id}` }) }, icon("flag"), "Zgłoś wątpliwość")),
    mockFooter(),
  ], { backTo: "#/wiedza", actions: [printBtn] });
}
function kv(k, v) { return h("div", { class: "kv" }, h("dt", {}, k), h("dd", {}, v)); }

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
