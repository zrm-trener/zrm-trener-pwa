import { createEngine, formatMmSs } from "./engine.js";
import { lastResultFor, saveResult, resultFromSnapshot } from "./storage.js";

const app = document.getElementById("app");
const THEME_KEY = "zrm-trener-theme";
const LETTERS = ["A", "B", "C", "D"];

let catalog = [];
let engine = null;
let scenario = null;
let savedThisRun = false;
let tickTimer = null;
let clockTimer = null;
let pendingAbort = false;
let lastAnnouncedSec = null;
let lastAnnouncedPhase = null;
let didVibrateCritical = false;
let lastError = "";

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function preferredTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return "dark";
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const color = theme === "light" ? "#f9f9ff" : "#111318";
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", color);
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  localStorage.setItem(THEME_KEY, next);
  applyTheme(next);
  render();
}

function isOnline() {
  return navigator.onLine !== false;
}

function svg(inner, className = "ico") {
  return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${inner}</svg>`;
}

const icons = {
  poprawna: () =>
    svg(
      `<circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M7.2 12.3 10.4 15.5 16.8 8.6" fill="none" stroke="#00382d" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
    ),
  bledna: () =>
    svg(
      `<rect x="3" y="3" width="18" height="18" rx="4" fill="currentColor"/><path d="M8 8 L16 16 M16 8 L8 16" fill="none" stroke="#410002" stroke-width="2.2" stroke-linecap="round"/>`
    ),
  krytycznie: () =>
    svg(
      `<path fill="currentColor" d="M8 2.4h8L21.6 8v8L16 21.6H8L2.4 16V8L8 2.4Z"/><path d="M12 7.2v6" stroke="#410002" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="16.4" r="1.15" fill="#410002"/>`
    ),
  uwaga: () =>
    svg(
      `<path fill="currentColor" d="M12 3.2 22 20.5H2L12 3.2Z"/><path d="M12 9.5v5.2" stroke="#000" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="17.3" r="1.1" fill="#000"/>`
    ),
  spokojnie: () =>
    svg(
      `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7v5.2l3.4 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
    ),
  theme: () =>
    svg(
      `<circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2.8v2.2M12 19v2.2M3.9 12H6.1M17.9 12h2.2M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`
    ),
  back: () =>
    svg(
      `<path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
    ),
  offline: () =>
    svg(
      `<path d="M5 19h14M7.5 15.2c1.2-1.1 2.7-1.7 4.5-1.7s3.3.6 4.5 1.7M4.8 11.2A9.5 9.5 0 0 1 12 9c.7 0 1.4.07 2 .2M3 8A13 13 0 0 1 12 5c.9 0 1.8.1 2.6.28M3 3l18 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`
    ),
  online: () =>
    svg(
      `<path d="M5 19h14M7.5 15.2c1.2-1.1 2.7-1.7 4.5-1.7s3.3.6 4.5 1.7M4.8 11.2A9.5 9.5 0 0 1 12 8.8a9.5 9.5 0 0 1 7.2 2.4M3 8A13 13 0 0 1 12 5a13 13 0 0 1 9 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`
    ),
  trendUp: () =>
    svg(`<path d="M6 16 L12 8 L18 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`, "ico"),
  trendDown: () =>
    svg(`<path d="M6 8 L12 16 L18 8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`, "ico"),
};

function nowClock() {
  return new Date().toLocaleTimeString("pl-PL", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function connectivityChip() {
  if (isOnline()) {
    return `<span class="chip chip-online">${icons.online()} Online</span>`;
  }
  return `<span class="chip chip-offline">${icons.offline()} Offline</span>`;
}

function topbar({ title, back = false, showClock = true }) {
  return `
    <header class="topbar">
      ${
        back
          ? `<button class="icon-btn" type="button" data-action="home" aria-label="Wróć do listy scenariuszy">${icons.back()}</button>`
          : ""
      }
      <h1 class="brand">${esc(title)}</h1>
      ${showClock ? `<span class="clock js-clock nums" aria-hidden="true">${esc(nowClock())}</span>` : ""}
      ${connectivityChip()}
      <button class="icon-btn" type="button" data-action="theme" aria-label="${
        document.documentElement.dataset.theme === "light"
          ? "Włącz tryb ciemny"
          : "Włącz tryb jasny"
      }">${icons.theme()}</button>
    </header>`;
}

function banner(text) {
  if (!text) return "";
  return `<div class="banner" role="status">${icons.uwaga()}<span>${esc(text)}</span></div>`;
}

function disclaimer(extra) {
  const base = "Materiał edukacyjny, nie jest wyrobem medycznym.";
  return `<p class="disclaimer t-body-sm">${esc(base)}${extra ? " " + esc(extra) : ""}</p>`;
}

function formatDecisionTime(ms) {
  const sec = Math.max(0, ms / 1000);
  const formatted = sec < 10 ? sec.toFixed(1).replace(".", ",") : String(Math.round(sec));
  return `${formatted}\u00a0s`;
}

function renderMonitor(params, schema, { showExampleLegend = true } = {}) {
  const cells = schema
    .map((field) => {
      const p = params?.[field.id] || { value: "—", example: false, trend: "none" };
      const unit = field.unit ? `\u00a0${esc(field.unit)}` : "";
      let trend = "";
      if (p.trend === "up") {
        trend = `<span class="mon-trend up">${icons.trendUp()} wzrost</span>`;
      } else if (p.trend === "down") {
        trend = `<span class="mon-trend down">${icons.trendDown()} spadek</span>`;
      }
      const exClass = p.example ? " has-example" : "";
      return `<div class="monitor-cell">
        <span class="mon-label">${esc(field.label)}</span>
        <div class="mon-value${exClass}"><span class="mon-reading">${esc(p.value)}${unit}</span>${trend}</div>
      </div>`;
    })
    .join("");
  const anyExample = schema.some((f) => params?.[f.id]?.example);
  return `<section class="monitor" aria-label="Parametry pacjenta">
    <div class="monitor-head">
      <p class="t-overline">Monitor</p>
      ${anyExample && showExampleLegend ? `<span class="monitor-example">* przykład</span>` : ""}
    </div>
    <div class="monitor-grid">${cells}</div>
  </section>`;
}

function timerBar(snap, { idle = false, idleLabel = "Czas nie biegnie" } = {}) {
  if (idle) {
    return `<div class="timer-bar phase-spokojnie" role="timer" aria-label="Timer decyzji: wyłączony">
      <div class="timer-row">
        <div class="timer-meta">
          <span class="t-overline">Limit decyzji</span>
          <span class="timer-state">${icons.spokojnie()} ${esc(idleLabel)}</span>
        </div>
        <div class="timer-clock nums js-timer-clock">--:--</div>
      </div>
      <div class="timer-track" aria-hidden="true"><div class="timer-fill js-timer-fill" style="transform:scaleX(0)"></div></div>
    </div>`;
  }
  const remaining = snap.remainingMs;
  const limit = snap.timeLimitSec * 1000;
  const frac = limit > 0 ? Math.max(0, Math.min(1, remaining / limit)) : 0;
  const phase = snap.timerPhase;
  const labels = { spokojnie: "Spokojnie", uwaga: "Uwaga", krytycznie: "Krytycznie" };
  const icon = icons[phase] || icons.spokojnie;
  const pulse = phase === "krytycznie" ? " pulse" : "";
  const label = `${labels[phase]} · pozostało ${formatMmSs(remaining)}`;
  return `<div class="timer-bar phase-${phase}${pulse} js-timer-bar" role="timer" aria-label="${esc(label)}">
    <div class="timer-row">
      <div class="timer-meta">
        <span class="t-overline">Limit decyzji</span>
        <span class="timer-state js-timer-state">${icon()} ${labels[phase]}</span>
      </div>
      <div class="timer-clock nums js-timer-clock">${formatMmSs(remaining)}</div>
    </div>
    <div class="timer-track" aria-hidden="true"><div class="timer-fill js-timer-fill" style="transform:scaleX(${frac})"></div></div>
  </div>`;
}

function lastResultLine(item) {
  const result = lastResultFor(item.id);
  if (!result) return "";
  if (result.aborted) {
    return `<div class="last-result">${icons.uwaga()} Ostatni przebieg: przerwany · ${esc(result.score)} pkt</div>`;
  }
  if (result.passed) {
    return `<div class="last-result">${icons.poprawna()} Ostatni wynik: zaliczony · ${esc(result.score)}\u00a0/\u00a0${esc(result.maxScore)} pkt</div>`;
  }
  return `<div class="last-result">${icons.krytycznie()} Ostatni wynik: niezaliczony · ${esc(result.score)}\u00a0/\u00a0${esc(result.maxScore)} pkt</div>`;
}

function renderStart() {
  const cards = catalog.length
    ? catalog
        .map((item) => {
          const testBanner =
            item.status === "testowy"
              ? banner("SCENARIUSZ TESTOWY — brak treści medycznych")
              : "";
          const minutes = item.estimatedMinutes
            ? ` · ok. ${item.estimatedMinutes}\u00a0min`
            : "";
          return `<button type="button" class="scenario-card" data-action="open" data-id="${esc(item.id)}" aria-label="Otwórz scenariusz: ${esc(item.title)}">
            ${testBanner}
            <h2 class="t-title-md">${esc(item.title)}</h2>
            <div class="meta">
              ${item.area ? `<span class="chip">${esc(item.area)}</span>` : ""}
              ${item.level ? `<span class="chip">${esc(item.level)}</span>` : ""}
              ${minutes ? `<span class="chip">${esc(minutes.replace(/^ · /, ""))}</span>` : ""}
            </div>
            ${lastResultLine(item)}
          </button>`;
        })
        .join("")
    : `<p class="empty-hint t-body">Brak scenariuszy w katalogu.</p>`;

  const error = lastError
    ? `<div class="error-box" role="alert">${esc(lastError)}</div>`
    : "";

  app.innerHTML = `
    <div class="screen" data-screen="start">
      <a class="skip" href="#tresc">Przejdź do treści</a>
      ${topbar({ title: "ZRM Trener" })}
      <main id="tresc" class="content">
        <p class="t-overline" style="margin-bottom:8px">Scenariusze</p>
        <p class="t-body-md" style="margin:0 0 16px;color:var(--on-surface-variant)">Trening decyzji. Zegar startuje dopiero po zapoznaniu się z wezwaniem.</p>
        ${error}
        <div class="card-list">${cards}</div>
      </main>
      ${disclaimer()}
    </div>`;
}

function renderBriefing() {
  const s = scenario;
  app.innerHTML = `
    <div class="screen" data-screen="briefing">
      <a class="skip" href="#tresc">Przejdź do treści</a>
      ${topbar({ title: s.title, back: true })}
      ${timerBar(null, { idle: true, idleLabel: "Czas nie biegnie — przeczytaj wezwanie" })}
      <main id="tresc" class="content">
        ${s.status === "testowy" || s.banner ? banner(s.banner || "SCENARIUSZ TESTOWY — brak treści medycznych") : ""}
        <div class="meta" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">
          ${s.area ? `<span class="chip">${esc(s.area)}</span>` : ""}
          ${s.level ? `<span class="chip">${esc(s.level)}</span>` : ""}
          ${s.estimatedMinutes ? `<span class="chip">ok. ${esc(s.estimatedMinutes)}\u00a0min</span>` : ""}
        </div>
        <article class="call-card">
          <p class="t-overline">Wezwanie</p>
          <h2 class="t-title-md" style="margin:4px 0 8px">${esc(s.dispatch.title)}</h2>
          <p class="t-body">${esc(s.dispatch.text)}</p>
        </article>
        ${renderMonitor(engine.getSnapshot().params, s.paramSchema)}
      </main>
      <div class="footer-dock">
        <button type="button" class="btn btn-primary" data-action="start">Start — zaczyna się limit decyzji</button>
      </div>
    </div>`;
}

function renderDecision(snap) {
  const s = snap.scenario;
  const node = snap.node;
  const options = (node.options || []).slice(0, 4);
  const optionButtons = options
    .map((opt, i) => {
      const letter = LETTERS[i] || String(i + 1);
      return `<button type="button" class="option" data-action="choose" data-id="${esc(opt.id)}" data-testid="option-${esc(opt.id)}" aria-label="Opcja ${letter}: ${esc(opt.label)}">
        <span class="opt-letter" aria-hidden="true">${letter}</span>
        <span class="opt-label">${esc(opt.label)}</span>
      </button>`;
    })
    .join("");

  app.innerHTML = `
    <div class="screen" data-screen="decision">
      <a class="skip" href="#tresc">Przejdź do treści</a>
      ${topbar({ title: s.title, back: false, showClock: false })}
      ${timerBar(snap)}
      <main id="tresc" class="content">
        <div class="step-kicker">
          <p class="t-overline">Krok ${esc(snap.stepIndex)}</p>
          <button type="button" class="linkish" data-action="abort-ask">Przerwij</button>
        </div>
        ${s.status === "testowy" || s.banner ? banner(s.banner || "SCENARIUSZ TESTOWY — brak treści medycznych") : ""}
        <details class="call-card compact">
          <summary>
            <span class="t-overline">Wezwanie</span>
            <span class="t-title-sm">${esc(s.dispatch.title)}</span>
          </summary>
          <p class="t-body-md" style="margin-top:8px">${esc(s.dispatch.text)}</p>
        </details>
        ${renderMonitor(snap.params, s.paramSchema)}
      </main>
      <div class="footer-dock">
        <h2 class="question">${esc(node.description)}</h2>
        <div class="option-list">${optionButtons}</div>
      </div>
      <div class="sr-only" aria-live="assertive" aria-atomic="true" id="timer-live"></div>
    </div>`;
  updateLiveRegion(snap);
}

function statusForStep(step) {
  if (step.critical) return { key: "krytycznie", label: "Błąd krytyczny", icon: icons.krytycznie };
  if (step.timedOut) return { key: "bledna", label: "Brak decyzji w limicie czasu", icon: icons.bledna };
  if (step.correct) return { key: "poprawna", label: "Poprawna decyzja", icon: icons.poprawna };
  return { key: "bledna", label: "Błędna decyzja", icon: icons.bledna };
}

function renderDebrief(snap) {
  const s = snap.scenario;
  let outcomeClass = "fail";
  let outcomeIcon = icons.krytycznie;
  let outcomeTitle = "Niezaliczony";
  let outcomeSub = snap.hadCritical
    ? "Błąd krytyczny — scenariusz niezaliczony."
    : "Scenariusz niezaliczony.";
  if (snap.aborted) {
    outcomeClass = "abort";
    outcomeIcon = icons.uwaga;
    outcomeTitle = "Przerwany";
    outcomeSub = "Ten przebieg zapisano jako przerwany.";
  } else if (snap.passed) {
    outcomeClass = "pass";
    outcomeIcon = icons.poprawna;
    outcomeTitle = "Zaliczony";
    outcomeSub = "Brak błędu krytycznego, scenariusz ukończony.";
  }

  const steps = snap.history
    .map((step, i) => {
      const st = statusForStep(step);
      const cls = step.critical ? "critical" : step.correct ? "right" : "wrong";
      const bonus =
        step.timeBonus > 0 ? ` (w tym premia za czas: ${step.timeBonus})` : "";
      return `<article class="step-card ${cls}">
        <div class="step-top">
          <span style="color:${step.critical ? "var(--on-crit-container)" : step.correct ? "var(--ok)" : "var(--crit)"}">${st.icon()}</span>
          <div>
            <p class="t-overline">Krok ${i + 1}</p>
            <p class="t-title-sm">${esc(st.label)}</p>
          </div>
        </div>
        <p class="t-body-md">${esc(step.nodeDescription)}</p>
        <p class="t-title-sm" style="margin-top:8px">${esc(step.optionLabel)}</p>
        <div class="step-meta">
          <span>Czas decyzji: ${esc(formatDecisionTime(step.decisionMs))}</span>
          <span>Punkty: ${esc(step.points)} / ${esc(step.maxPoints)}${esc(bonus)}</span>
        </div>
        <p class="t-body">${esc(step.explanation)}</p>
        <p class="source"><strong>Źródło:</strong> ${esc(step.source || "—")}</p>
      </article>`;
    })
    .join("");

  const empty = snap.history.length
    ? ""
    : `<p class="t-body-md" style="color:var(--on-surface-variant)">Brak kroków do podsumowania (przerwano przed pierwszą decyzją).</p>`;

  app.innerHTML = `
    <div class="screen" data-screen="debrief">
      <a class="skip" href="#tresc">Przejdź do treści</a>
      ${topbar({ title: "Debrief", back: true })}
      <main id="tresc" class="content">
        ${s.status === "testowy" || s.banner ? banner(s.banner || "SCENARIUSZ TESTOWY — brak treści medycznych") : ""}
        <section class="outcome ${outcomeClass}">
          <div class="outcome-head">
            ${outcomeIcon()}
            <h2 class="t-title">${esc(outcomeTitle)}</h2>
          </div>
          <p class="t-body">${esc(outcomeSub)}</p>
          <p class="score-line nums">${esc(snap.score)} / ${esc(snap.maxScore)}</p>
          <p class="score-cap">Punkty zdobyte / maksimum na przebytej ścieżce</p>
        </section>
        <h2 class="t-title-sm" style="margin:0 0 12px">Przebieg kroków</h2>
        <div class="step-list">${steps || empty}</div>
      </main>
      <div class="footer-dock">
        <button type="button" class="btn btn-primary" data-action="home">Wróć do listy</button>
      </div>
      ${disclaimer()}
    </div>`;
}

function renderAbortModal() {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.dataset.action = "abort-cancel";
  backdrop.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="abort-title">
      <h2 id="abort-title" class="t-title">Przerwać scenariusz?</h2>
      <p class="t-body">Postęp tej sesji zostanie zapisany lokalnie jako przerwany. Nic nie jest wysyłane poza urządzenie.</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-action="abort-cancel">Anuluj</button>
        <button type="button" class="btn btn-danger" data-action="abort-confirm">Przerwij i zapisz</button>
      </div>
    </div>`;
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeAbortModal();
  });
  app.appendChild(backdrop);
  backdrop.querySelector("[data-action='abort-cancel']")?.focus();
}

function closeAbortModal() {
  pendingAbort = false;
  app.querySelector(".modal-backdrop")?.remove();
}

function persistIfNeeded(snap) {
  if (!snap || snap.phase !== "debrief" || savedThisRun) return;
  savedThisRun = true;
  saveResult(resultFromSnapshot(snap));
}

function stopTimers() {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
  if (clockTimer) {
    clearInterval(clockTimer);
    clockTimer = null;
  }
}

function startClock() {
  if (clockTimer) clearInterval(clockTimer);
  clockTimer = setInterval(() => {
    app.querySelectorAll(".js-clock").forEach((el) => {
      el.textContent = nowClock();
    });
  }, 1000);
}

function updateLiveRegion(snap) {
  const live = document.getElementById("timer-live");
  if (!live || !snap || snap.phase !== "decision") return;
  const sec = Math.ceil(snap.remainingMs / 1000);
  const phase = snap.timerPhase;
  if (phase !== lastAnnouncedPhase) {
    const names = { spokojnie: "Spokojnie", uwaga: "Uwaga", krytycznie: "Krytycznie" };
    live.textContent = `${names[phase]}. Pozostało ${sec} sekund.`;
    lastAnnouncedPhase = phase;
    lastAnnouncedSec = sec;
    return;
  }
  if (phase === "krytycznie" && sec !== lastAnnouncedSec) {
    live.textContent = `Pozostało ${sec} sekund.`;
    lastAnnouncedSec = sec;
  }
}

function updateTimerDom(snap) {
  const bar = app.querySelector(".js-timer-bar");
  if (!bar || snap.phase !== "decision") return;
  const clock = bar.querySelector(".js-timer-clock");
  const fill = bar.querySelector(".js-timer-fill");
  const state = bar.querySelector(".js-timer-state");
  const remaining = snap.remainingMs;
  const limit = snap.timeLimitSec * 1000;
  const frac = limit > 0 ? Math.max(0, Math.min(1, remaining / limit)) : 0;
  const phase = snap.timerPhase;
  if (clock) clock.textContent = formatMmSs(remaining);
  if (fill) fill.style.transform = `scaleX(${frac})`;
  bar.classList.remove("phase-spokojnie", "phase-uwaga", "phase-krytycznie", "pulse");
  bar.classList.add(`phase-${phase}`);
  if (phase === "krytycznie") bar.classList.add("pulse");
  const labels = { spokojnie: "Spokojnie", uwaga: "Uwaga", krytycznie: "Krytycznie" };
  if (state) state.innerHTML = `${(icons[phase] || icons.spokojnie)()} ${labels[phase]}`;
  bar.setAttribute("aria-label", `${labels[phase]} · pozostało ${formatMmSs(remaining)}`);
  if (phase === "krytycznie" && !didVibrateCritical) {
    didVibrateCritical = true;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (!reduce && navigator.vibrate) navigator.vibrate(80);
  }
  if (phase !== "krytycznie") didVibrateCritical = false;
  updateLiveRegion(snap);
}

function startTicking() {
  if (tickTimer) clearInterval(tickTimer);
  tickTimer = setInterval(() => {
    if (!engine) return;
    const snap = engine.tick();
    if (snap.phase !== "decision") {
      stopTimers();
      persistIfNeeded(snap);
      render();
      return;
    }
    updateTimerDom(snap);
  }, 100);
}

function render() {
  const leaveFocus = document.activeElement?.getAttribute?.("data-action");
  if (!scenario || !engine) {
    stopTimers();
    renderStart();
    startClock();
    return;
  }
  const snap = engine.getSnapshot();
  if (snap.phase === "briefing") {
    renderBriefing();
    startClock();
  } else if (snap.phase === "decision") {
    lastAnnouncedPhase = null;
    lastAnnouncedSec = null;
    didVibrateCritical = snap.timerPhase === "krytycznie";
    renderDecision(snap);
    startTicking();
    startClock();
  } else {
    persistIfNeeded(snap);
    renderDebrief(snap);
    startClock();
  }
  if (pendingAbort) renderAbortModal();
  void leaveFocus;
}

async function loadCatalog() {
  const res = await fetch("./scenarios/index.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(`Nie udało się wczytać katalogu scenariuszy (${res.status}).`);
  const data = await res.json();
  catalog = Array.isArray(data.scenarios) ? data.scenarios : [];
}

async function openScenario(id) {
  lastError = "";
  const item = catalog.find((s) => s.id === id);
  if (!item) {
    lastError = "Nie znaleziono scenariusza w katalogu.";
    render();
    return;
  }
  const res = await fetch(`./scenarios/${item.file}`, { cache: "no-cache" });
  if (!res.ok) {
    lastError = `Nie udało się wczytać pliku scenariusza (${res.status}).`;
    render();
    return;
  }
  const data = await res.json();
  scenario = data;
  engine = createEngine(data);
  savedThisRun = false;
  pendingAbort = false;
  render();
}

function goHome() {
  engine = null;
  scenario = null;
  savedThisRun = false;
  pendingAbort = false;
  lastError = "";
  render();
}

function onAction(action, target) {
  switch (action) {
    case "theme":
      toggleTheme();
      break;
    case "open":
      openScenario(target.dataset.id).catch((err) => {
        lastError = err.message || String(err);
        engine = null;
        scenario = null;
        render();
      });
      break;
    case "home":
      goHome();
      break;
    case "start":
      engine?.start();
      render();
      break;
    case "choose":
      engine?.choose(target.dataset.id);
      render();
      break;
    case "abort-ask":
      pendingAbort = true;
      renderAbortModal();
      break;
    case "abort-cancel":
      closeAbortModal();
      break;
    case "abort-confirm":
      pendingAbort = false;
      engine?.abort();
      render();
      break;
    default:
      break;
  }
}

app.addEventListener("click", (event) => {
  const el = event.target.closest("[data-action]");
  if (!el || !app.contains(el)) return;
  event.preventDefault();
  onAction(el.dataset.action, el);
});

window.addEventListener("online", () => render());
window.addEventListener("offline", () => render());

function registerWorker() {
  if (!("serviceWorker" in navigator)) return Promise.resolve(null);
  return navigator.serviceWorker.register("./sw.js").catch((err) => {
    console.warn("Service worker nie został zarejestrowany:", err);
    return null;
  });
}

applyTheme(preferredTheme());

registerWorker();

loadCatalog()
  .then(() => render())
  .catch((err) => {
    lastError = err.message || String(err);
    render();
  });

/** Haki dla testów headless (Playwright). */
window.__ZRM__ = {
  getEngine: () => engine,
  getSnapshot: () => engine?.getSnapshot() ?? null,
  expireTimer: () => {
    const snap = engine?.expireTimer();
    render();
    return snap;
  },
  openScenario,
  goHome,
};
