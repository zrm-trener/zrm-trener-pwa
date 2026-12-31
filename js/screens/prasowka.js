/**
 * Ratownicza prasówka — Moduł 2 (wg spec-ratownicza-prasowka-v1.md).
 * Wydanie pilotażowe #01 czytane z content/prasowka.json (1:1 od Doktora House'a).
 * Wejście wyłącznie z ekranu Start (pod kaflem Quizu dnia) + archiwum wydań; BRAK linku w zakładce Wiedza.
 * Sekcja partner_promo pozostaje całkowicie ukryta gdy enabled:false lub brak pozycji.
 * Pola wewnętrzne (reviewers, prePublicationChecklistRef, reviewNote, legalGate, editorialSeparationRule) są ukryte.
 */
import { h, icon } from "../ui.js";
import { subScreen, go, loadJSON, openFeedback } from "../core.js";
import { getState, markPrasowkaRead } from "../storage.js";

const MONTHS_PL = [
  "STYCZNIA", "LUTEGO", "MARCA", "KWIETNIA", "MAJA", "CZERWCA",
  "LIPIECA", "SIERPNIA", "WRZEŚNIA", "PAŹDZIERNIKA", "LISTOPADA", "GRUDNIA",
];

function formatDateUpperPl(iso) {
  if (!iso || typeof iso !== "string") return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS_PL[m - 1] || m} ${y}`;
}

function normalizeIssues(data) {
  if (!data || typeof data !== "object") return [];
  if (Array.isArray(data.issues)) return data.issues;
  if (data.issueId || data.issueNumber) return [data];
  return [];
}

function activeBlocks(issue) {
  return (Array.isArray(issue?.blocks) ? issue.blocks : []).filter((b) => {
    if (!b || typeof b !== "object") return false;
    if (b.type === "partner_promo") return Boolean(b.enabled && Array.isArray(b.items) && b.items.length > 0);
    return true;
  });
}

function prasowkaLabels(issue) {
  return h("div", { class: "lesson-labels", "data-testid": "pras-labels" },
    h("p", { class: "lesson-review", role: "note", "data-testid": "pras-review-label" },
      icon("warn"), h("span", {}, h("b", {}, issue?.status || "Treść do weryfikacji"))),
    h("p", { class: "lesson-legal", role: "note", "data-testid": "pras-edu-label" },
      `${issue?.disclaimer || "Materiał edukacyjny, nie do użytku przy pacjencie"}. ${issue?.ercNotice || "Oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału"}.`));
}

/** Karta wejściowa „Ratownicza prasówka” na ekranie Start (bezpośrednio pod kaflem Szybkiego quizu dnia). */
export function prasowkaStartCard(issue) {
  if (!issue) return null;
  const readList = getState().prasowka?.readIssues || [];
  const isNew = !readList.includes(issue.issueId);
  const numStr = String(issue.issueNumber || 1).padStart(2, "0");
  const blocksCount = activeBlocks(issue).length;

  return h("a", {
    class: "card pras-start-card",
    href: `#/prasowka/${issue.issueNumber || 1}`,
    "data-testid": "card-prasowka-start",
    "aria-label": `Ratownicza prasówka, Wydanie #${numStr}`,
  },
    h("div", { class: "row", style: { alignItems: "center", gap: "8px" } },
      h("span", { class: "pras-start-ico", "aria-hidden": "true" }, icon("newspaper")),
      h("span", { class: "overline grow", style: { margin: 0 } }, `Ratownicza prasówka · Wydanie #${numStr}`),
      isNew
        ? h("span", { class: "pras-new-badge", "data-testid": "pras-new-badge" },
            h("i", { class: "pras-new-dot", "aria-hidden": "true" }), "Nowe")
        : null),
    h("h2", { class: "h3", style: { margin: "4px 0 2px" } }, issue.title),
    h("p", { class: "small muted", style: { margin: 0 } },
      `ok. 4 min czytania · ${blocksCount} sekcje · ${formatDateUpperPl(issue.publishedDate).toLowerCase()}`),
    h("p", { class: "dq-entry-disclaimer", style: { margin: "4px 0 0" } },
      `${issue.status || "Treść do weryfikacji"} · ${issue.disclaimer || "Materiał edukacyjny, nie do użytku przy pacjencie"}`));
}

/* ---------------- Renderowanie poszczególnych bloków wydania ---------------- */
function renderLawOrGuideline(b) {
  return h("section", { class: "stack pras-section", "data-testid": "pras-block-law" },
    h("h2", { class: "pras-sec-h" }, icon("gavel"), h("span", {}, "Zmiany w wytycznych i prawie")),
    h("article", { class: "card stack", style: { gap: "8px" } },
      h("div", { class: "row" },
        h("span", { class: "pras-badge-law" }, b.badge || "Prawo"),
        b.effectiveDate ? h("span", { class: "xs muted", style: { marginLeft: "auto" } }, `Od: ${b.effectiveDate}`) : null),
      h("h3", { class: "h3", style: { margin: 0 } }, b.title),
      b.summary ? h("p", { class: "small", style: { lineHeight: 1.55 } }, b.summary) : null,
      b.practicalTakeawaysTitle ? h("p", { class: "small", style: { fontWeight: 700, marginTop: "4px" } }, b.practicalTakeawaysTitle) : null,
      Array.isArray(b.practicalTakeaways) && b.practicalTakeaways.length
        ? h("ul", { class: "lesson-list small" }, ...b.practicalTakeaways.map((t) => h("li", {}, t)))
        : null,
      (b.sourceUrl || b.sourceName) ? h("p", { class: "xs muted pras-src-line" },
        h("b", {}, "Źródło: "),
        b.sourceUrl
          ? h("a", { href: b.sourceUrl, target: "_blank", rel: "noopener noreferrer", class: "pras-ext-link" }, b.sourceName || b.sourceUrl)
          : (b.sourceName || "")) : null));
}

function renderClinicalCase(b) {
  return h("section", { class: "stack pras-section", "data-testid": "pras-block-case" },
    h("h2", { class: "pras-sec-h" }, icon("doc"), h("span", {}, "Przypadek kliniczny")),
    h("article", { class: "card stack pras-case-card", style: { gap: "8px" } },
      h("span", { class: "pras-badge-case" }, b.badge || "Przypadek szkoleniowy"),
      b.anonymizationNotice ? h("p", { class: "xs muted", role: "note" }, b.anonymizationNotice) : null,
      h("h3", { class: "h3", style: { margin: 0 } }, b.title),
      b.scenario ? h("p", { class: "small", style: { lineHeight: 1.55 } }, b.scenario) : null,
      b.decisionTrap
        ? h("div", { class: "pras-trap-box" },
            h("p", { class: "overline", style: { margin: "0 0 4px" } }, "Pułapka decyzyjna"),
            h("p", { class: "small", style: { lineHeight: 1.5 } }, b.decisionTrap))
        : null,
      Array.isArray(b.keyTakeaways) && b.keyTakeaways.length
        ? h("ul", { class: "lesson-list small" }, ...b.keyTakeaways.map((t) => h("li", {}, t)))
        : null,
      Array.isArray(b.sources) && b.sources.length
        ? h("p", { class: "xs muted pras-src-line" }, h("b", {}, "Źródła: "), b.sources.join(" · "))
        : null));
}

function renderReadingList(b) {
  const items = Array.isArray(b.items) ? b.items : [];
  return h("section", { class: "stack pras-section", "data-testid": "pras-block-reading" },
    h("h2", { class: "pras-sec-h" }, icon("link"), h("span", {}, b.title || "Polecane linki")),
    h("div", { class: "card stack", style: { padding: "4px 16px", gap: 0 } },
      ...items.map((it) =>
        h("a", {
          class: "pras-link-row",
          href: it.url,
          target: "_blank",
          rel: "noopener noreferrer",
          "aria-label": `${it.title} (otwiera się w przeglądarce)`,
        },
          h("div", { class: "grow", style: { minWidth: 0 } },
            h("b", { class: "small", style: { display: "block" } }, it.title),
            h("span", { class: "xs muted", style: { display: "block", marginTop: "2px" } },
              `${it.source || ""}${it.date ? ` · ${it.date}` : ""} · zewn.`),
            it.summary ? h("p", { class: "xs muted", style: { margin: "4px 0 0", lineHeight: 1.45 } }, it.summary) : null),
          h("span", { class: "pras-link-ico", "aria-hidden": "true" }, icon("external"))))));
}

function renderFeaturedScenario(b, issueNumber) {
  const href = `#/scenariusz/${b.scenarioId}?zrodlo=prasowka-${issueNumber || 1}`;
  return h("section", { class: "stack pras-section", "data-testid": "pras-block-scenario" },
    h("h2", { class: "pras-sec-h" }, icon("play"), h("span", {}, b.badge || "Polecany scenariusz w aplikacji")),
    h("article", { class: "card stack pras-case-card", style: { gap: "8px" } },
      h("div", { class: "row", style: { flexWrap: "wrap", gap: "6px" } },
        b.area ? h("span", { class: "tag", style: { background: "var(--surface-container-highest)" } }, b.area) : null,
        b.level ? h("span", { class: "tag", style: { background: "var(--surface-container-highest)" } }, b.level) : null,
        b.estimatedMinutes ? h("span", { class: "xs muted", style: { marginLeft: "auto" } }, `ok. ${b.estimatedMinutes} min`) : null),
      h("h3", { class: "h3", style: { margin: 0 } }, b.title),
      b.description ? h("p", { class: "small", style: { lineHeight: 1.55 } }, b.description) : null,
      h("a", {
        class: "btn dq-hero-cta btn-block",
        href,
        "data-testid": "pras-scenario-cta",
      }, icon("play"), b.ctaLabel || "Przećwicz ten przypadek w scenariuszu")));
}

function renderNewsletterPreview() {
  const emailInput = h("input", {
    type: "email",
    class: "input",
    placeholder: "twoj@adres.pl",
    autocomplete: "email",
    "aria-label": "Adres e-mail do podglądu zapisu",
    "data-testid": "pras-nl-email",
  });
  const consentCb = h("input", {
    type: "checkbox",
    id: "pras-nl-rodo",
    "data-testid": "pras-nl-consent",
  });
  const msg = h("p", { class: "small", "aria-live": "polite", "data-testid": "pras-nl-msg", style: { display: "none" } });

  return h("section", { class: "card stack", "data-testid": "pras-newsletter-preview", style: { gap: "10px" } },
    h("p", { class: "overline", style: { margin: 0 } }, "Newsletter (podgląd testowy)"),
    h("h2", { class: "h3", style: { margin: 0 } }, "Otrzymuj nowe wydania na e-mail"),
    h("p", { class: "xs muted", role: "note" },
      "Tryb podglądu — formularz nie wysyła danych do zewnętrznego API. Treść zgody RODO oraz wysyłka przez Resend czekają na zatwierdzenie przez Prawnika."),
    emailInput,
    h("label", { class: "row small", for: "pras-nl-rodo", style: { alignItems: "flex-start", gap: "8px", cursor: "pointer" } },
      consentCb,
      h("span", { class: "xs muted" },
        "[Wersja robocza do zatwierdzenia przez Prawnika] Wyrażam zgodę na otrzymywanie „Ratowniczej prasówki” ZRM Trener na podany adres e-mail (double opt-in, wypis jednym kliknięciem).")),
    h("button", {
      type: "button",
      class: "btn btn-outlined btn-block dq-entry-btn",
      "data-testid": "pras-nl-submit",
      onclick: () => {
        const em = emailInput.value.trim();
        msg.style.display = "";
        if (!em || !em.includes("@")) {
          msg.className = "small bad-box";
          msg.textContent = "Wpisz poprawny adres e-mail (podgląd lokalny, bez wysyłki).";
          return;
        }
        if (!consentCb.checked) {
          msg.className = "small bad-box";
          msg.textContent = "Zaznacz zgodę RODO, aby sprawdzić podgląd zapisu.";
          return;
        }
        msg.className = "small ok-box";
        msg.textContent = "Podgląd działa poprawnie. Zapis nie został wysłany — wysyłka przez Resend ruszy po akceptacji Prawnika.";
      },
    }, "Zapisz się (podgląd bez wysyłki)"),
    msg);
}

/* ---------------- Ekran wydania Ratowniczej prasówki ---------------- */
export async function prasowkaScreen(match) {
  const data = await loadJSON("./content/prasowka.json");
  const issues = normalizeIssues(data);
  const reqNum = match && match[1] ? Number(match[1]) : null;
  const issue = (reqNum ? issues.find((x) => Number(x.issueNumber) === reqNum) : issues[0]) || issues[0];
  if (!issue) return go("#/start");

  markPrasowkaRead(issue.issueId);
  const numStr = String(issue.issueNumber || 1).padStart(2, "0");
  const blocks = activeBlocks(issue);

  const renderedBlocks = blocks.map((b) => {
    if (b.type === "guideline_or_law_update") return renderLawOrGuideline(b);
    if (b.type === "clinical_case") return renderClinicalCase(b);
    if (b.type === "reading_list") return renderReadingList(b);
    if (b.type === "featured_scenario") return renderFeaturedScenario(b, issue.issueNumber);
    return null; // partner_promo z enabled:false nie renderuje się wcale
  }).filter(Boolean);

  const archiveBtn = h("a", {
    class: "icon-btn",
    href: "#/prasowka/archiwum",
    "aria-label": "Archiwum wydań",
    "data-testid": "pras-archive-btn",
  }, icon("archive"));

  return subScreen("prasowka", "Ratownicza prasówka", [
    prasowkaLabels(issue),
    h("section", { class: "card hero pras-hero", "data-testid": "pras-hero" },
      h("p", { class: "pras-hero-overline" }, `WYDANIE #${numStr} · ${formatDateUpperPl(issue.publishedDate)}`),
      h("h2", { class: "pras-hero-title" }, issue.title),
      h("p", { class: "pras-hero-meta" }, `ok. 4 min czytania · ${blocks.length} sekcje`)),
    ...renderedBlocks,
    renderNewsletterPreview(),
    h("footer", { class: "stack", style: { gap: "6px", marginTop: "4px" } },
      h("p", { class: "xs muted" }, "Materiał edukacyjny, nie wyrób medyczny. Treści merytoryczne weryfikuje ratownik medyczny."),
      issue.legalDisclaimer ? h("p", { class: "xs muted" }, issue.legalDisclaimer) : null,
      h("button", {
        type: "button",
        class: "btn btn-text",
        style: { alignSelf: "flex-start" },
        onclick: () => openFeedback({ type: "watpliwosc", screen: `prasowka/${issue.issueNumber || 1}`, scenarioId: null }),
      }, icon("flag"), "Zgłoś wątpliwość")),
  ], { backTo: "#/start", actions: [archiveBtn] });
}

/* ---------------- Archiwum wydań ---------------- */
export async function prasowkaArchiveScreen() {
  const data = await loadJSON("./content/prasowka.json");
  const issues = normalizeIssues(data).slice().sort((a, b) => (Number(b.issueNumber) || 0) - (Number(a.issueNumber) || 0));

  return subScreen("prasowka-archiwum", "Archiwum wydań", [
    prasowkaLabels(issues[0]),
    h("div", { class: "stack", "data-testid": "pras-archive-list" },
      ...issues.map((iss) => {
        const numStr = String(iss.issueNumber || 1).padStart(2, "0");
        const count = activeBlocks(iss).length;
        return h("a", {
          class: "card pras-start-card",
          href: `#/prasowka/${iss.issueNumber || 1}`,
          "data-testid": `pras-archive-item-${iss.issueNumber || 1}`,
        },
          h("div", { class: "row" },
            h("span", { class: "overline grow", style: { margin: 0 } }, `WYDANIE #${numStr} · ${formatDateUpperPl(iss.publishedDate)}`),
            h("span", { class: "tag", style: { background: "var(--surface-container-highest)" } }, iss.issueLabel || `#${numStr}`)),
          h("h2", { class: "h3", style: { margin: "4px 0 2px" } }, iss.title),
          h("p", { class: "small muted", style: { margin: 0 } }, `${count} sekcje · otwórz wydanie`));
      })),
  ], { backTo: "#/prasowka" });
}
