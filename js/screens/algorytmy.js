/**
 * ZRM Trener — Moduł „Wiedza → Algorytmy” (v3.1 — zakładki „Schemat” (domyślna, SVG osadzony w widoku) i „Krok po kroku”).
 * 8 autorskich ścieżek ZRM (ERC 2025, Dz.U. 2025 poz. 576).
 * Zasada P1.3: zero dawek leków i zero energii defibrylacji w całym UI.
 * Zero technicznych ID i nawiasów [..] w widocznym tekście.
 */
import { h, icon } from "../ui.js";
import { loadJSON, subScreen, go } from "../core.js";
import { loadLeki } from "./wiedza.js";
import { buildFlowchartSvg } from "./algorytmy-svg.js";

export const ALGORYTMY_URL = "./content/algorytmy-wiedza-v3.json";

const BANNER_TEXT = "Treść do weryfikacji · Materiał edukacyjny, nie do użytku przy pacjencie";
const ERC_FALLBACK = "Opracowanie własne oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału.";
const P13_FALLBACK = "Karty leków (wskazania i przeciwwskazania) znajdziesz w dziale Leki, a dawkowanie ćwiczymy wyłącznie w podsumowaniach scenariuszy.";

const NODE_TYPE_META = {
  start:      { glyph: "▶", label: "Start" },
  action:     { glyph: "●", label: "Działanie" },
  decision:   { glyph: "◆", label: "Decyzja" },
  loop:       { glyph: "↻", label: "Pętla cyklu" },
  escalation: { glyph: "↗", label: "Eskalacja" },
  end:        { glyph: "✓", label: "Podsumowanie" },
};

let cache = null;
export async function loadAlgorytmy() {
  if (cache) return cache;
  const raw = await loadJSON(ALGORYTMY_URL);
  const byId = new Map((raw.algorithms || []).map((a) => [a.id, a]));
  cache = { raw, algorithms: raw.algorithms || [], categories: raw.categories || [], byId };
  return cache;
}

function normDrug(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function ercText(raw) {
  const s = (raw && raw.ercFormula ? String(raw.ercFormula).trim() : ERC_FALLBACK);
  return s.endsWith(".") ? s : s + ".";
}

function p13Text(raw) {
  return (raw && raw.p13Notice) ? String(raw.p13Notice).trim() : P13_FALLBACK;
}

function legalBanner() {
  return h("div", { class: "alg-banner", role: "note", "data-testid": "alg-banner" },
    h("span", { class: "alg-banner-ico", "aria-hidden": "true" }, "!"),
    h("span", {}, BANNER_TEXT)
  );
}

function ercFooter(raw) {
  return h("footer", { class: "alg-erc-footer", "data-testid": "alg-erc-footer" }, ercText(raw));
}

function catClass(catId) {
  return "alg-cat-" + String(catId || "kardiologia").replace(/[^a-z0-9-]/g, "");
}

function shortNodeTitle(node) {
  if (!node) return "";
  const phase = String(node.phase || "").trim();
  const title = String(node.title || "").trim();
  if (title.length <= 34) return title;
  if (phase && phase.length <= 28) return phase;
  const words = title.split(/\s+/);
  let out = "";
  for (const w of words) {
    if ((out + " " + w).trim().length > 30) break;
    out = (out + " " + w).trim();
  }
  return out || title;
}

function shortBranchLabel(label) {
  const s = String(label || "").trim();
  if (s.length <= 32) return s;
  const idx = s.indexOf("(");
  if (idx > 6 && idx <= 34) return s.slice(0, idx).trim();
  const dash = s.indexOf("—");
  if (dash > 0 && dash < 12) {
    const rest = s.slice(dash + 1).trim();
    const first = rest.split(",")[0].trim();
    const joined = s.slice(0, dash).trim() + " · " + first;
    if (joined.length <= 36) return joined;
  }
  return s.slice(0, 32).trim();
}

function cycleWord(n) {
  return n === 1 ? "cykl" : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? "cykle" : "cykli";
}

function stepWord(n) {
  return n === 1 ? "krok" : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? "kroki" : "kroków";
}

function classifyBranchTone(branch, currentNode, targetNode) {
  const isBackEdge = targetNode && typeof targetNode.stepOrder === "number" && typeof currentNode.stepOrder === "number" && targetNode.stepOrder < currentNode.stepOrder;
  const lbl = String(branch.label || "").toLowerCase();
  if (isBackEdge) return "loop";
  if (currentNode.type === "loop") {
    if (/^tak\b|rosc|stabiliz|popraw/.test(lbl)) return "ok";
    if (/^nie\b|brak rosc|kontynuacj|kolejn/.test(lbl)) return "loop";
  }
  if (branch.emphasis === "danger") return "danger";
  if (/^tak\b.*(drożn|wydoln|stabiln|prawidłow|brak nowych|rosc|popraw|wraca|odpowied)/.test(lbl)) return "ok";
  if (branch.emphasis === "primary") return "primary";
  return "neutral";
}

/* ---------------- Stepper ABCDE / <C>ABCDE ---------------- */
function getStepperConfig(algId) {
  if (algId === "alg-abcde") {
    return {
      steps: ["A", "B", "C", "D", "E"],
      resolve: (nodeId) => {
        if (nodeId.startsWith("abcde-a-")) return 0;
        if (nodeId.startsWith("abcde-b-")) return 1;
        if (nodeId.startsWith("abcde-c-")) return 2;
        if (nodeId.startsWith("abcde-d-")) return 3;
        if (nodeId.startsWith("abcde-e-")) return 4;
        if (nodeId === "abcde-start") return -1;
        return 5; // reocena / eskalacja / przekazanie — wszystkie A-E ukończone
      },
    };
  }
  if (algId === "alg-uraz-cabcde") {
    return {
      steps: ["<C>", "A", "B", "C", "D", "E"],
      resolve: (nodeId) => {
        if (nodeId === "uraz-c-krwotok") return 0;
        if (nodeId === "uraz-a-smr") return 1;
        if (nodeId.startsWith("uraz-b-")) return 2;
        if (nodeId.startsWith("uraz-c-")) return 3;
        if (nodeId.startsWith("uraz-d-")) return 4;
        if (nodeId.startsWith("uraz-e-")) return 5;
        if (nodeId === "uraz-start") return -1;
        return 6;
      },
    };
  }
  return null;
}

/* ---------------- Ekran 1: Lista 8 algorytmów ---------------- */
export async function algorytmyPanel() {
  const { raw, algorithms, categories } = await loadAlgorytmy();
  let selectedCat = sessionStorage.getItem("zrm-alg-cat") || "all";
  if (selectedCat !== "all" && !categories.some((c) => c.id === selectedCat)) selectedCat = "all";

  const listWrap = h("div", { class: "alg-list", "data-testid": "alg-list" });
  const chipsWrap = h("div", { class: "alg-chips", role: "group", "aria-label": "Filtruj algorytmy według kategorii", "data-testid": "alg-chips" });

  const renderList = () => {
    const filtered = selectedCat === "all" ? algorithms : algorithms.filter((a) => a.categoryId === selectedCat);
    listWrap.replaceChildren(
      ...filtered.map((a) =>
        h("a", {
          class: `alg-card ${catClass(a.categoryId)}`,
          href: `#/wiedza/algorytmy/${a.id}`,
          "data-testid": `alg-card-${a.id}`,
          "data-cat": a.categoryId,
        },
          h("div", { class: "alg-card-body" },
            h("span", { class: "alg-cat-pill" }, a.categoryLabel),
            h("span", { class: "alg-card-title" }, a.title),
            h("span", { class: "alg-card-meta" }, `Drzewko krok po kroku · ${a.nodes.length} kroków · ok. ${a.estimatedReadMin} min · Offline\u00A0✓`)
          ),
          h("span", { class: "alg-card-chev", "aria-hidden": "true" }, icon("chev"))
        )
      )
    );
  };

  const chipDefs = [
    { id: "all", label: `Wszystkie (${algorithms.length})` },
    ...categories.map((c) => ({ id: c.id, label: c.label })),
  ];

  const chipBtns = chipDefs.map((c) =>
    h("button", {
      type: "button",
      class: "alg-chip",
      "data-cat": c.id,
      "data-testid": `alg-chip-${c.id}`,
      "aria-pressed": String(c.id === selectedCat),
      onclick: () => {
        selectedCat = c.id;
        sessionStorage.setItem("zrm-alg-cat", selectedCat);
        chipBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === selectedCat)));
        renderList();
      },
    },
      h("span", { class: "alg-chip-chk", "aria-hidden": "true" }, "✓"),
      c.label
    )
  );
  chipsWrap.append(...chipBtns);
  renderList();

  return h("div", { class: "stack", "data-testid": "alg-panel" },
    legalBanner(),
    chipsWrap,
    listWrap,
    h("p", { class: "alg-p13-note", "data-testid": "alg-p13-list" }, p13Text(raw)),
    ercFooter(raw)
  );
}

/* ---------------- Komponenty współdzielone ---------------- */
function renderSubstancesBlock(substances, raw) {
  if (!Array.isArray(substances) || !substances.length) return null;
  return h("section", { class: "alg-substances", "data-testid": "alg-substances" },
    h("div", { class: "alg-substances-head" },
      h("h3", {}, "Substancje w tym kroku"),
      h("span", { class: "alg-p13-tag" }, "Bez dawek · P1.3")
    ),
    ...substances.map((s) =>
      h("div", { class: "alg-sub-item", "data-testid": "alg-sub-item" },
        h("div", { class: "alg-sub-top" },
          h("span", { class: "alg-sub-inn" }, s.inn),
          s.route ? h("span", { class: "alg-sub-route" }, s.route) : null
        ),
        s.role ? h("p", { class: "alg-sub-role" }, s.role) : null,
        s.requiresConsultation
          ? h("span", { class: "alg-perm-badge alg-perm-consult", "data-testid": "alg-badge-consult" }, "⚠ Wymaga konsultacji / teletransmisji")
          : h("span", { class: "alg-perm-badge alg-perm-auto", "data-testid": "alg-badge-auto" }, "✓ Samodzielnie (ZRM)")
      )
    ),
    h("div", {},
      h("p", { class: "alg-p13-note", "data-testid": "alg-p13-notice" }, p13Text(raw)),
      h("a", {
        class: "alg-p13-link",
        href: "#/wiedza",
        onclick: () => { sessionStorage.setItem("zrm-wiedza-seg", "leki"); },
      }, "Otwórz dział Leki w Wiedzy")
    )
  );
}

function renderHelperBox(alg, raw) {
  if (alg.id === "alg-als-nzk" || alg.id === "alg-pls-epals") {
    return h("section", { class: "alg-helper-box", "data-testid": "alg-helper-box" },
      h("div", { class: "alg-helper-head" },
        h("span", { class: "alg-helper-title" }, "Przyczyny odwracalne · 4H / 4T"),
        h("span", { class: "alg-p13-tag" }, "Bez dawek · P1.3")
      ),
      h("div", { class: "alg-helper-grid" },
        h("div", {}, h("b", {}, "4H: "), "Hipoksja · Hipowolemia · Hipo/hiperkaliemia · Hipotermia"),
        h("div", {}, h("b", {}, "4T: "), "Odma prężna · Tamponada · Toksyny · Zakrzepica")
      ),
      alg.id === "alg-pls-epals"
        ? h("p", { class: "alg-p13-note", style: { marginTop: "6px" } }, "Masa ciała dziecka szacowana narzędziami pomiarowymi (np. taśma Broselowa). " + p13Text(raw))
        : null
    );
  }
  if (alg.id === "alg-abcde") {
    return h("section", { class: "alg-helper-box", "data-testid": "alg-helper-box" },
      h("div", { class: "alg-helper-head" },
        h("span", { class: "alg-helper-title" }, "Zasada ABCDE w ZRM"),
        h("span", { class: "alg-p13-tag" }, "Offline ✓")
      ),
      h("p", { style: { margin: 0, fontSize: "0.85rem", lineHeight: 1.45 } },
        "Wykryj zagrożenie życia, lecz je natychmiast i po każdej interwencji lub zmianie stanu pacjenta wróć do punktu A i powtórz ocenę."
      )
    );
  }
  return null;
}

function renderSummaryBlock(alg, raw, drugByNorm) {
  const redFlags = Array.isArray(alg.redFlags) ? alg.redFlags : [];
  const zrmTraps = Array.isArray(alg.zrmTraps) ? alg.zrmTraps : [];
  const esc = Array.isArray(alg.escalationCriteria) ? alg.escalationCriteria : [];
  const scenarios = Array.isArray(alg.relatedScenarios) ? alg.relatedScenarios : [];
  const drugs = Array.isArray(alg.relatedDrugs) ? alg.relatedDrugs : [];
  const paths = Array.isArray(alg.relatedLearningPaths) ? alg.relatedLearningPaths : [];

  return h("section", { class: "alg-summary", "data-testid": "alg-summary" },
    redFlags.length ? h("div", { class: "alg-callout alg-callout-red", "data-testid": "alg-summary-redflags" },
      h("div", { class: "alg-callout-title" }, `⚠ Czerwone flagi (${redFlags.length})`),
      h("ul", {}, redFlags.map((t) => h("li", {}, t)))
    ) : null,
    zrmTraps.length ? h("div", { class: "alg-callout alg-callout-trap", "data-testid": "alg-summary-traps" },
      h("div", { class: "alg-callout-title" }, `▲ Pułapki w ZRM (${zrmTraps.length})`),
      h("ul", {}, zrmTraps.map((t) => h("li", {}, t)))
    ) : null,
    esc.length ? h("div", { class: "alg-callout alg-callout-esc", "data-testid": "alg-summary-escalation" },
      h("div", { class: "alg-callout-title" }, `↗ Kryteria eskalacji i transportu (${esc.length})`),
      h("ul", {}, esc.map((t) => h("li", {}, t)))
    ) : null,
    scenarios.length ? h("div", { class: "alg-cta-card", "data-testid": "alg-summary-scenarios" },
      h("p", { class: "alg-cta-kicker" }, "Ćwicz w scenariuszu (dawkowanie w podsumowaniu)"),
      ...scenarios.map((sc) =>
        h("a", { class: "alg-cta-btn", href: `#/scenariusz/${sc.scenarioId}` },
          h("span", {}, sc.title),
          h("span", { "aria-hidden": "true" }, "→")
        )
      )
    ) : null,
    drugs.length ? h("div", { class: "alg-cta-card", "data-testid": "alg-summary-drugs" },
      h("p", { class: "alg-cta-kicker" }, "Powiązane leki (dział Leki w Wiedzy · bez dawek)"),
      h("div", { class: "alg-drug-chips" },
        drugs.map((d) => {
          const matched = drugByNorm.get(normDrug(d.inn));
          return h("a", {
            class: "alg-drug-chip",
            href: matched ? `#/wiedza/${matched.id}` : "#/wiedza",
            title: d.note || d.inn,
            onclick: () => { sessionStorage.setItem("zrm-wiedza-seg", "leki"); },
          }, d.inn);
        })
      ),
      h("p", { class: "alg-p13-note", "data-testid": "alg-summary-p13" }, p13Text(raw))
    ) : null,
    paths.length ? h("div", { class: "alg-cta-card", "data-testid": "alg-summary-paths" },
      h("p", { class: "alg-cta-kicker" }, "Powiązane ścieżki Nauki"),
      h("div", { class: "alg-drug-chips" },
        paths.map((p) =>
          h("a", { class: "alg-drug-chip", href: `#/nauka/${p.pathId}` }, p.title)
        )
      )
    ) : null
  );
}

function renderRefAccordion(alg, raw, drugByNorm) {
  let summaryTitle = "Czerwone flagi · Pułapki ZRM · Leki (bez dawek)";
  if (alg.id === "alg-als-nzk" || alg.id === "alg-pls-epals") {
    summaryTitle = "4H / 4T · Pułapki ZRM · Leki (bez dawek)";
  } else if (alg.id === "alg-abcde") {
    summaryTitle = "Pułapki ABCDE · Kryteria eskalacji · Leki";
  }

  const toggleLabel = h("span", { class: "alg-ref-toggle-label" }, "Rozwiń");
  const details = h("details", { class: "alg-ref-accordion", "data-testid": "alg-ref-accordion" },
    h("summary", { class: "alg-ref-summary", "data-testid": "alg-ref-summary" },
      h("span", { class: "alg-ref-summary-left" },
        h("span", { class: "alg-ref-caret", "aria-hidden": "true" }, "▸"),
        h("span", {}, summaryTitle)
      ),
      toggleLabel
    ),
    h("div", { class: "alg-ref-body", "data-testid": "alg-ref-body" },
      renderHelperBox(alg, raw),
      renderSummaryBlock(alg, raw, drugByNorm)
    )
  );
  details.addEventListener("toggle", () => {
    toggleLabel.textContent = details.open ? "Zwiń" : "Rozwiń";
  });
  return details;
}

/* ---------------- Ekran 2: Szczegół algorytmu — v3.1: zakładki „Schemat” (SVG) + „Krok po kroku” (drzewko v3) ---------------- */
export async function algorytmDetailScreen(id) {
  const { raw, byId } = await loadAlgorytmy();
  const alg = byId.get(id);
  if (!alg) return go("#/wiedza/algorytmy");

  const nodeById = new Map(alg.nodes.map((n) => [n.id, n]));
  const totalSteps = alg.nodes.length;
  const stepperCfg = getStepperConfig(alg.id);

  const drugByNorm = new Map();
  try {
    const leki = await loadLeki();
    for (const d of leki.list || []) {
      drugByNorm.set(normDrug(d.nazwa_wyswietlana), d);
      if (d.nazwa_inn) drugByNorm.set(normDrug(d.nazwa_inn), d);
    }
  } catch {}

  /* ---- Model stanu DecisionTreeState (spec v3 §3) ---- */
  const state = {
    algorithmId: alg.id,
    currentNodeId: alg.startNodeId || (alg.nodes[0] && alg.nodes[0].id),
    cycleCount: 1,
    history: [],
    checkedItems: {},
    lastDecisionBanner: null,
    cycleJustStarted: false,
  };

  function getCheckedArr(node) {
    const len = Array.isArray(node.checklist) ? node.checklist.length : 0;
    if (!state.checkedItems[node.id] || state.checkedItems[node.id].length !== len) {
      state.checkedItems[node.id] = new Array(len).fill(false);
    }
    return state.checkedItems[node.id];
  }

  function advanceTo(targetNodeId, branchInfo = null) {
    const currentNode = nodeById.get(state.currentNodeId);
    const targetNode = nodeById.get(targetNodeId);
    if (!currentNode || !targetNode) return;

    const isBackEdge = typeof targetNode.stepOrder === "number" &&
      typeof currentNode.stepOrder === "number" &&
      targetNode.stepOrder < currentNode.stepOrder;

    const prevStepIdx = stepperCfg ? stepperCfg.resolve(currentNode.id) : -1;
    const prevShort = stepperCfg && prevStepIdx >= 0 && prevStepIdx < stepperCfg.steps.length
      ? `${stepperCfg.steps[prevStepIdx]} ✓`
      : shortNodeTitle(currentNode);
    state.history.push({
      nodeId: currentNode.id,
      nodeShortTitle: prevShort,
      chosenBranchLabel: branchInfo ? branchInfo.label : undefined,
      chosenEmphasis: branchInfo ? branchInfo.tone : undefined,
      cycleAtStep: state.cycleCount,
      prevBanner: state.lastDecisionBanner,
    });

    if (isBackEdge) {
      state.cycleCount += 1;
      state.cycleJustStarted = true;
    } else {
      state.cycleJustStarted = false;
    }

    state.lastDecisionBanner = branchInfo
      ? { branchLabel: branchInfo.label, emphasis: branchInfo.tone }
      : null;

    state.currentNodeId = targetNode.id;
    renderTree();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function goBackStep() {
    if (!state.history.length) return;
    const prev = state.history.pop();
    state.currentNodeId = prev.nodeId;
    state.cycleCount = prev.cycleAtStep;
    state.lastDecisionBanner = prev.prevBanner || null;
    state.cycleJustStarted = false;
    renderTree();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function resetTree() {
    state.currentNodeId = alg.startNodeId || (alg.nodes[0] && alg.nodes[0].id);
    state.cycleCount = 1;
    state.history = [];
    state.checkedItems = {};
    state.lastDecisionBanner = null;
    state.cycleJustStarted = false;
    renderTree();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function tryAnotherBranch() {
    // Cofnij do ostatniego węzła decyzyjnego lub pętli w historii, albo od nowa
    for (let i = state.history.length - 1; i >= 0; i--) {
      const entry = state.history[i];
      const n = nodeById.get(entry.nodeId);
      if (n && Array.isArray(n.branches) && n.branches.length >= 2) {
        state.history = state.history.slice(0, i);
        state.currentNodeId = entry.nodeId;
        state.cycleCount = entry.cycleAtStep;
        state.lastDecisionBanner = entry.prevBanner || null;
        state.cycleJustStarted = false;
        renderTree();
        window.scrollTo({ top: 0, behavior: "instant" });
        return;
      }
    }
    resetTree();
  }

  /* ---- Kontener drzewka ---- */
  const treeHost = h("div", { class: "alg-tree-host", "data-testid": "alg-tree-host" });

  function renderChecklist(node) {
    const items = Array.isArray(node.checklist) ? node.checklist : [];
    if (!items.length) return null;
    const arr = getCheckedArr(node);
    return h("div", { class: "alg-tree-checklist", "data-testid": "alg-tree-checklist" },
      ...items.map((text, idx) => {
        const isOn = Boolean(arr[idx]);
        const row = h("button", {
          type: "button",
          class: `alg-tree-check-row${isOn ? " is-checked" : ""}`,
          role: "checkbox",
          "aria-checked": String(isOn),
          "data-testid": `alg-check-${idx}`,
          onclick: () => {
            arr[idx] = !arr[idx];
            row.classList.toggle("is-checked", arr[idx]);
            row.setAttribute("aria-checked", String(arr[idx]));
          },
        },
          h("span", { class: "alg-tree-check-box", "aria-hidden": "true" }, "✓"),
          h("span", { class: "alg-tree-check-text" }, text)
        );
        return row;
      })
    );
  }

  function renderProgressHeader(node) {
    const prevEntry = state.history.length ? state.history[state.history.length - 1] : null;

    if (stepperCfg) {
      const activeIdx = stepperCfg.resolve(node.id);
      const pills = stepperCfg.steps.map((lbl, idx) => {
        const isDone = activeIdx > idx;
        const isActive = activeIdx === idx;
        const cls = isDone ? "is-done" : isActive ? "is-active" : "is-upcoming";
        const suffix = isDone ? " ✓" : isActive ? " ●" : "";
        return h("span", {
          class: `alg-stepper-pill ${cls}`,
          "data-step": lbl,
          "data-state": isDone ? "done" : isActive ? "active" : "upcoming",
          "aria-current": isActive ? "step" : null,
        }, `${lbl}${suffix}`);
      });

      return h("div", { class: "alg-progress-wrap", "data-testid": "alg-progress-wrap" },
        h("div", { class: "alg-abcde-stepper", role: "list", "aria-label": "Etapy oceny", "data-testid": "alg-abcde-stepper" }, ...pills),
        h("div", { class: "alg-status-row" },
          prevEntry
            ? h("button", {
                type: "button",
                class: "alg-inline-back",
                "data-testid": "alg-back-step",
                onclick: goBackStep,
              }, `← Wróć · Ostatnio: ${prevEntry.nodeShortTitle}`)
            : h("span", { class: "alg-status-hint" }, `Krok ${node.stepOrder || 1} z ${totalSteps}`),
          h("span", { class: "alg-cycle-pill", "data-testid": "alg-cycle-badge" }, `Cykl ${state.cycleCount}`)
        )
      );
    }

    const pct = Math.max(8, Math.min(100, Math.round(((node.stepOrder || 1) / Math.max(1, totalSteps)) * 100)));
    const leftBadgeText = node.type === "loop"
      ? `Cykl ${state.cycleCount} · ${node.phase || "Ocena co 2 min"}`
      : `Cykl ${state.cycleCount} · Krok ${node.stepOrder || 1}`;

    const rightEl = state.lastDecisionBanner && node.type === "action"
      ? h("span", { class: "alg-chosen-tag", "data-testid": "alg-chosen-tag" },
          "Wybrano: ",
          h("b", {}, shortBranchLabel(state.lastDecisionBanner.branchLabel))
        )
      : prevEntry
        ? h("button", {
            type: "button",
            class: "alg-inline-back",
            "data-testid": "alg-back-step",
            onclick: goBackStep,
          }, `← Wróć · ${prevEntry.nodeShortTitle}`)
        : h("span", { class: "alg-status-hint" }, `Krok ${node.stepOrder || 1} z ${totalSteps}`);

    return h("div", { class: "alg-progress-wrap", "data-testid": "alg-progress-wrap" },
      h("div", { class: "alg-status-row" },
        h("span", { class: "alg-cycle-pill", "data-testid": "alg-cycle-badge" }, leftBadgeText),
        rightEl
      ),
      h("div", { class: "alg-progress-track", "aria-hidden": "true" },
        h("div", { class: "alg-progress-fill", style: { width: `${pct}%` } })
      )
    );
  }

  function renderBranchButtons(node) {
    const branches = Array.isArray(node.branches) ? node.branches : [];
    if (!branches.length) return null;
    const heading = node.type === "loop" ? "WYBIERZ WYNIK CYKLU" : "WYBIERZ DECYZJĘ";
    return h("section", { class: "alg-decisions", "data-testid": "alg-decisions" },
      h("p", { class: "alg-decisions-label" }, heading),
      ...branches.map((b, idx) => {
        const target = nodeById.get(b.targetNodeId);
        const tone = classifyBranchTone(b, node, target);
        const isBack = target && typeof target.stepOrder === "number" && typeof node.stepOrder === "number" && target.stepOrder < node.stepOrder;
        const mainTitle = isBack
          ? `${b.label} → rozpocznij Cykl ${state.cycleCount + 1}`
          : b.label;
        const subText = target
          ? (isBack
              ? `Wynik: powrót do „${shortNodeTitle(target)}” z licznikiem Cykl ${state.cycleCount + 1}`
              : `Wynik: ${target.title}`)
          : "";
        const trailingGlyph = isBack || tone === "loop" ? "↻" : tone === "ok" ? "✓" : "→";

        return h("button", {
          type: "button",
          class: `alg-decision-btn alg-tone-${tone}`,
          "data-testid": `alg-branch-btn-${idx}`,
          "data-target": b.targetNodeId,
          "data-tone": tone,
          onclick: () => advanceTo(b.targetNodeId, { label: b.label, tone }),
        },
          h("span", { class: "alg-decision-btn-body" },
            h("span", { class: "alg-decision-btn-title" }, mainTitle),
            subText ? h("span", { class: "alg-decision-btn-sub" }, subText) : null
          ),
          h("span", { class: "alg-decision-btn-ico", "aria-hidden": "true" }, trailingGlyph)
        );
      })
    );
  }

  function renderCycleSummaryCard() {
    const cycleEntries = state.history.filter((e) => e.cycleAtStep === state.cycleCount);
    const count = cycleEntries.length;
    const titles = [];
    for (const e of cycleEntries) {
      if (e.nodeShortTitle && !titles.includes(e.nodeShortTitle)) titles.push(e.nodeShortTitle);
    }
    const summaryText = count > 0
      ? `${count} ${stepWord(count)} wykonane · ${titles.slice(-4).join(" · ")}`
      : `Bieżący cykl ${state.cycleCount} — ocena odpowiedzi i decyzja o kontynuacji.`;

    return h("section", { class: "alg-cycle-summary", "data-testid": "alg-cycle-summary" },
      h("p", { class: "alg-cycle-summary-kicker" }, `✓ PODSUMOWANIE CYKLU ${state.cycleCount}`),
      h("p", { class: "alg-cycle-summary-text" }, summaryText)
    );
  }

  function renderCallouts(node) {
    const items = [];
    if (node.zrmTrap) {
      items.push(
        h("div", { class: "alg-callout alg-callout-trap", "data-testid": "alg-step-trap" },
          h("span", {}, h("b", {}, "▲ Pułapka ZRM: "), node.zrmTrap)
        )
      );
    }
    if (node.redFlag) {
      items.push(
        h("div", { class: "alg-callout alg-callout-red", "data-testid": "alg-step-redflag" },
          h("span", {}, h("b", {}, "⚠ Czerwona flaga: "), node.redFlag)
        )
      );
    }
    return items;
  }

  function renderTerminalFooter(node) {
    const totalVisited = state.history.length + 1;
    const firstScenario = Array.isArray(alg.relatedScenarios) && alg.relatedScenarios[0];
    const drugs = Array.isArray(alg.relatedDrugs) ? alg.relatedDrugs : [];

    return h("div", { class: "alg-end-wrap", "data-testid": "alg-end-wrap" },
      h("div", { class: "alg-path-stats", "data-testid": "alg-path-stats" },
        `Przebyta droga: ${totalVisited} ${stepWord(totalVisited)} · ${state.cycleCount} ${cycleWord(state.cycleCount)}`
      ),
      drugs.length ? h("div", { class: "alg-cta-card" },
        h("p", { class: "alg-cta-kicker" }, "Powiązane leki (dział Leki w Wiedzy · bez dawek)"),
        h("div", { class: "alg-drug-chips" },
          drugs.map((d) => {
            const matched = drugByNorm.get(normDrug(d.inn));
            return h("a", {
              class: "alg-drug-chip",
              href: matched ? `#/wiedza/${matched.id}` : "#/wiedza",
              onclick: () => { sessionStorage.setItem("zrm-wiedza-seg", "leki"); },
            }, d.inn);
          })
        ),
        h("p", { class: "alg-p13-note" }, p13Text(raw))
      ) : h("p", { class: "alg-p13-note" }, p13Text(raw)),
      h("div", { class: "alg-bottom-bar alg-bottom-bar-end" },
        h("button", {
          type: "button",
          class: "alg-btn-secondary",
          "data-testid": "alg-try-other-branch",
          onclick: tryAnotherBranch,
        }, "Sprawdź inną gałąź ↺"),
        firstScenario
          ? h("a", {
              class: "alg-btn-primary",
              href: `#/scenariusz/${firstScenario.scenarioId}`,
              "data-testid": "alg-go-scenario",
            }, "Ćwicz w scenariuszu →")
          : h("a", {
              class: "alg-btn-primary",
              href: "#/wiedza/algorytmy",
              "data-testid": "alg-go-scenario",
            }, "Wróć do listy →")
      )
    );
  }

  function renderTree() {
    const node = nodeById.get(state.currentNodeId);
    if (!node) return;
    const meta = NODE_TYPE_META[node.type] || NODE_TYPE_META.action;
    const isTerminal = node.type === "end" || (!node.nextNodeId && (!node.branches || !node.branches.length));
    const hasDecisions = Array.isArray(node.branches) && node.branches.length > 0;
    const nextTarget = node.nextNodeId ? nodeById.get(node.nextNodeId) : null;
    const isNextBackEdge = nextTarget && typeof nextTarget.stepOrder === "number" && typeof node.stepOrder === "number" && nextTarget.stepOrder < node.stepOrder;

    const pieces = [];

    // 1. Pasek postępu / Stepper ABCDE
    pieces.push(renderProgressHeader(node));

    // 2. Toast po wejściu w nowy cykl
    if (state.cycleJustStarted) {
      pieces.push(
        h("div", { class: "alg-cycle-toast", role: "status", "data-testid": "alg-cycle-toast" },
          `↻ Rozpoczęto Cykl ${state.cycleCount}`
        )
      );
    }

    // 3. Karta podsumowania cyklu (dla węzła loop)
    if (node.type === "loop") {
      pieces.push(renderCycleSummaryCard());
    }

    // 4. Główna karta kroku (lub kolorowa karta WYNIK DECYZJI dla action po decyzji)
    const showDecisionResultCard = node.type === "action" && state.lastDecisionBanner;
    if (showDecisionResultCard) {
      const tone = state.lastDecisionBanner.emphasis || "primary";
      pieces.push(
        h("section", {
          class: `alg-result-card alg-tone-${tone}`,
          "data-testid": "alg-decision-banner",
        },
          h("p", { class: "alg-result-kicker" }, `WYNIK DECYZJI · ${(node.phase || "DZIAŁANIE").toUpperCase()}`),
          h("h2", { class: "alg-step-title" }, node.title),
          node.body ? h("p", { class: "alg-step-body" }, node.body) : null
        )
      );
    } else {
      const kickerLeft = node.type === "loop"
        ? `↻ PĘTLA CYKLU · ${(node.phase || "OCENA").toUpperCase()}`
        : stepperCfg && node.phase
          ? `${meta.glyph} ${node.phase.toUpperCase()}`
          : `${meta.glyph} KROK ${node.stepOrder || 1} · ${(node.phase || meta.label).toUpperCase()}`;

      const stepCardChildren = [
        h("div", { class: "alg-step-head" },
          h("span", { class: "alg-step-kicker" }, kickerLeft),
          h("span", { class: `alg-step-badge alg-step-badge-${node.type}` }, meta.label.toUpperCase())
        ),
        h("h2", { class: "alg-step-title" }, node.title),
        node.body ? h("p", { class: "alg-step-body" }, node.body) : null,
      ];

      // W węźle decision pokaż punkty kontrolne jako zwiniętą, lekką sekcję — przyciski decyzji są od razu nad linią zgięcia
      if (node.type === "decision" && Array.isArray(node.checklist) && node.checklist.length) {
        stepCardChildren.push(
          h("details", { class: "alg-cue-details", "data-testid": "alg-cue-details" },
            h("summary", { class: "alg-cue-summary" }, `▸ Punkty oceny (${node.checklist.length})`),
            h("ul", { class: "alg-cue-list" },
              ...node.checklist.map((item) => h("li", {}, item))
            )
          )
        );
      }

      pieces.push(
        h("section", {
          class: `alg-step-card alg-step-type-${node.type}`,
          "data-testid": "alg-tree-step",
          "data-node-type": node.type,
        }, ...stepCardChildren)
      );
    }

    // 5. Interaktywna checklista (dla start, action, escalation, end, oraz loop bez gałęzi)
    if (node.type !== "decision") {
      const chk = renderChecklist(node);
      if (chk) pieces.push(chk);
    }

    // 6. Przyciski decyzji (dla decision i loop z branches[])
    if (hasDecisions) {
      pieces.push(renderBranchButtons(node));
    }

    // 7. Substancje w kroku (P1.3 — 0 dawek)
    const subs = renderSubstancesBlock(node.substances, raw);
    if (subs) pieces.push(subs);

    // 8. Pułapka ZRM / Czerwona flaga (dla kroków innych niż decision, żeby nie odpychać przycisków decyzji)
    if (node.type !== "decision") {
      const callouts = renderCallouts(node);
      if (callouts.length) pieces.push(...callouts);
    }

    // 9. Nota P1.3 na krokach działania bez bloku substancji
    if (node.type === "action" && (!node.substances || !node.substances.length)) {
      pieces.push(h("p", { class: "alg-p13-note alg-p13-center", "data-testid": "alg-p13-notice" }, p13Text(raw)));
    }

    // 10. Akcje dolne (Next / Back / Terminal)
    if (isTerminal) {
      pieces.push(renderTerminalFooter(node));
    } else if (!hasDecisions && nextTarget) {
      const nextLabel = node.type === "start"
        ? "Rozpocznij algorytm →"
        : isNextBackEdge
          ? `Wróć do ${shortNodeTitle(nextTarget)} (Cykl ${state.cycleCount + 1}) ↻`
          : `Następny krok: ${shortNodeTitle(nextTarget)} →`;

      const backBtnLabel = showDecisionResultCard ? "← Zmień" : "← Wróć";

      pieces.push(
        h("div", { class: "alg-bottom-bar", "data-testid": "alg-bottom-bar" },
          state.history.length > 0
            ? h("button", {
                type: "button",
                class: "alg-btn-secondary",
                "data-testid": "alg-back-step",
                onclick: goBackStep,
              }, backBtnLabel)
            : null,
          h("button", {
            type: "button",
            class: "alg-btn-primary",
            "data-testid": "alg-next-btn",
            onclick: () => advanceTo(nextTarget.id, null),
          }, nextLabel)
        )
      );
    }

    treeHost.replaceChildren(...pieces);
  }

  /* ---- v3.1: zakładka „Schemat” — flowchart SVG osadzony bezpośrednio w widoku (silnik SVG z v2) ---- */
  let scale = 1;
  let panX = 0;
  let panY = 0;
  let sheetNode = null;
  let viewMode = "schemat";

  const zoomLabel = h("span", { "data-testid": "alg-zoom-pct" }, "100%");
  const svgCanvas = h("div", { class: "alg-svg-canvas", "data-testid": "alg-svg-canvas" });
  const svgViewport = h("div", { class: "alg-svg-viewport", "data-testid": "alg-svg-viewport" }, svgCanvas);

  function applyTransform() {
    scale = Math.max(0.8, Math.min(2.5, Math.round(scale * 100) / 100));
    if (scale <= 1) { panX = 0; panY = 0; }
    else {
      const maxX = Math.max(120, (svgViewport.clientWidth || 360) * (scale - 1) * 0.75);
      const maxY = Math.max(200, (svgCanvas.scrollHeight || 600) * (scale - 1) * 0.75);
      panX = Math.max(-maxX, Math.min(maxX, panX));
      panY = Math.max(-maxY, Math.min(maxY, panY));
    }
    svgCanvas.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
    svgViewport.classList.toggle("is-zoomed", scale > 1);
    zoomLabel.textContent = `${Math.round(scale * 100)}%`;
  }

  // Pan po przybliżeniu schematu (przeciągnięcie palcem / myszą)
  let dragStart = null;
  svgViewport.addEventListener("pointerdown", (e) => {
    if (scale <= 1 || e.target.closest(".alg-svg-node")) return;
    dragStart = { x: e.clientX, y: e.clientY, px: panX, py: panY, id: e.pointerId };
    try { svgViewport.setPointerCapture(e.pointerId); } catch {}
  });
  svgViewport.addEventListener("pointermove", (e) => {
    if (!dragStart) return;
    panX = dragStart.px + (e.clientX - dragStart.x);
    panY = dragStart.py + (e.clientY - dragStart.y);
    applyTransform();
  });
  const endDrag = () => { dragStart = null; };
  svgViewport.addEventListener("pointerup", endDrag);
  svgViewport.addEventListener("pointercancel", endDrag);

  /* ---- Bottom Sheet z detalami węzła po kliknięciu bloku na schemacie ---- */
  const sheetBody = h("div", { class: "alg-sheet-body" });
  const sheetTitle = h("h2", { class: "alg-sheet-title", id: "alg-sheet-title" }, "");
  const sheetMeta = h("div", { class: "alg-sheet-meta" });
  const sheetPanel = h("div", {
    class: "alg-sheet",
    role: "dialog",
    "aria-modal": "true",
    "aria-labelledby": "alg-sheet-title",
    "data-testid": "alg-sheet",
  },
    h("div", { class: "alg-sheet-grabber", "aria-hidden": "true" }),
    h("div", { class: "alg-sheet-head" },
      h("div", { class: "alg-sheet-head-text" }, sheetMeta, sheetTitle),
      h("button", {
        type: "button",
        class: "alg-sheet-close",
        "aria-label": "Zamknij szczegóły kroku",
        "data-testid": "alg-sheet-close",
        onclick: closeSheet,
      }, "✕")
    ),
    sheetBody
  );

  const sheetBackdrop = h("div", {
    class: "alg-sheet-backdrop",
    hidden: true,
    "data-testid": "alg-sheet-backdrop",
    onclick: (e) => { if (e.target === sheetBackdrop) closeSheet(); },
  }, sheetPanel);

  function closeSheet() {
    sheetNode = null;
    sheetBackdrop.hidden = true;
    sheetBackdrop.classList.remove("is-open");
  }

  function openNodeSheet(node) {
    if (!node) return;
    sheetNode = node;
    const meta = NODE_TYPE_META[node.type] || NODE_TYPE_META.action;
    sheetMeta.replaceChildren(
      h("span", { class: "alg-node-type-badge" }, `${meta.glyph} ${meta.label}`),
      h("span", { class: "alg-node-step-tag" }, `Krok ${node.stepOrder || 1} z ${totalSteps}`),
      node.phase ? h("span", { class: "alg-node-phase-tag" }, node.phase) : null
    );
    sheetTitle.textContent = node.title;

    const parts = [];
    if (node.body) parts.push(h("p", { class: "alg-sheet-lead" }, node.body));

    if (Array.isArray(node.checklist) && node.checklist.length) {
      parts.push(
        h("ul", { class: "alg-sheet-plain-list" },
          ...node.checklist.map((item) => h("li", {}, item))
        )
      );
    }

    const subs = renderSubstancesBlock(node.substances, raw);
    if (subs) parts.push(subs);

    if (node.redFlag) {
      parts.push(h("div", { class: "alg-callout alg-callout-red" },
        h("div", { class: "alg-callout-title" }, "⚠ Czerwona flaga"),
        h("span", {}, node.redFlag)
      ));
    }
    if (node.zrmTrap) {
      parts.push(h("div", { class: "alg-callout alg-callout-trap" },
        h("div", { class: "alg-callout-title" }, "▲ Pułapka w ZRM"),
        h("span", {}, node.zrmTrap)
      ));
    }

    if (node.id !== state.currentNodeId) {
      parts.push(
        h("button", {
          type: "button",
          class: "alg-btn-primary alg-sheet-jump",
          "data-testid": "alg-sheet-jump",
          onclick: () => {
            closeSheet();
            setView("kroki");
            advanceTo(node.id, null);
          },
        }, "Przejdź do tego kroku w drzewku →")
      );
    }

    sheetBody.replaceChildren(...parts);
    sheetBackdrop.hidden = false;
    requestAnimationFrame(() => sheetBackdrop.classList.add("is-open"));
  }

  function renderMapSvg() {
    const visitedIds = state.history.map((e) => e.nodeId);
    const svg = buildFlowchartSvg(alg, {
      activeNodeId: state.currentNodeId,
      visitedNodeIds: visitedIds,
      onSelectNode: (node) => openNodeSheet(node),
    });
    svgCanvas.replaceChildren(svg);
    applyTransform();
  }

  /* ---- Zakładka „Schemat”: pasek powiększenia + pełny wykres SVG ---- */
  const schematPanel = h("section", {
    class: "alg-schemat-panel",
    id: "alg-panel-schemat",
    role: "tabpanel",
    "aria-labelledby": "alg-tab-schemat",
    "data-testid": "alg-schemat-panel",
  },
    h("div", { class: "alg-schemat-toolbar", "data-testid": "alg-schemat-toolbar" },
      h("button", {
        type: "button",
        class: "alg-tool-btn alg-tool-enlarge",
        "aria-label": "Powiększ schemat",
        "data-testid": "alg-zoom-enlarge",
        onclick: () => { scale += 0.25; applyTransform(); },
      },
        h("span", { "aria-hidden": "true" }, "⤢"),
        "Powiększ"
      ),
      h("div", { class: "alg-schemat-zoom", role: "group", "aria-label": "Powiększenie schematu" },
        h("button", {
          type: "button",
          class: "alg-tool-btn",
          "aria-label": "Pomniejsz schemat",
          "data-testid": "alg-zoom-out",
          onclick: () => { scale -= 0.25; applyTransform(); },
        }, "−"),
        h("button", {
          type: "button",
          class: "alg-tool-btn alg-tool-pct",
          "aria-label": "Resetuj powiększenie do 100%",
          "data-testid": "alg-zoom-reset",
          onclick: () => { scale = 1; panX = 0; panY = 0; applyTransform(); },
        }, zoomLabel),
        h("button", {
          type: "button",
          class: "alg-tool-btn",
          "aria-label": "Powiększ schemat",
          "data-testid": "alg-zoom-in",
          onclick: () => { scale += 0.25; applyTransform(); },
        }, "+")
      )
    ),
    h("p", { class: "alg-schemat-hint", "data-testid": "alg-schemat-hint" }, "Bieżący krok zaznaczony ramką. Dotknij dowolny blok, aby zobaczyć szczegóły."),
    svgViewport
  );

  /* ---- Zakładka „Krok po kroku”: górny pasek z ↺ Od nowa + interaktywne drzewko v3 ---- */
  const stepsPanel = h("section", {
    class: "alg-steps-panel",
    id: "alg-panel-kroki",
    role: "tabpanel",
    "aria-labelledby": "alg-tab-kroki",
    "data-testid": "alg-steps-panel",
    hidden: true,
  },
    h("div", { class: "alg-steps-bar", "data-testid": "alg-steps-bar" },
      h("button", {
        type: "button",
        class: "alg-steps-reset",
        "aria-label": "Zacznij algorytm od nowa",
        "data-testid": "alg-reset-btn",
        onclick: resetTree,
      },
        h("span", { "aria-hidden": "true" }, "↺"),
        "Od nowa"
      )
    ),
    treeHost
  );

  /* ---- Przełącznik 2 zakładek 50% / 50% (styl jak segmenty w Wiedza) ---- */
  const svgIco = (inner) => {
    const span = document.createElement("span");
    span.className = "alg-view-ico";
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
    return span;
  };
  const ICO_TREE = '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="12" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8.5 6H12v12H8.5M12 12h3.5"/>';
  const ICO_LIST = '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.3" fill="currentColor"/><circle cx="4.5" cy="12" r="1.3" fill="currentColor"/><circle cx="4.5" cy="18" r="1.3" fill="currentColor"/>';

  const mkTab = (mode, label, ico) => h("button", {
    type: "button",
    class: "alg-view-tab",
    id: mode === "schemat" ? "alg-tab-schemat" : "alg-tab-kroki",
    role: "tab",
    "aria-selected": String(mode === "schemat"),
    "aria-controls": mode === "schemat" ? "alg-panel-schemat" : "alg-panel-kroki",
    "data-view": mode,
    "data-testid": mode === "schemat" ? "alg-tab-schemat" : "alg-tab-kroki",
    onclick: () => setView(mode),
  },
    svgIco(ico),
    h("span", { class: "alg-view-label" }, label),
    h("span", { class: "alg-view-chk", "aria-hidden": "true" }, "✓")
  );
  const tabSchemat = mkTab("schemat", "Schemat", ICO_TREE);
  const tabKroki = mkTab("kroki", "Krok po kroku", ICO_LIST);
  const viewTabs = h("div", {
    class: "alg-view-tabs",
    role: "tablist",
    "aria-label": "Widok algorytmu",
    "data-testid": "alg-view-tabs",
  }, tabSchemat, tabKroki);

  function setView(mode) {
    viewMode = mode === "kroki" ? "kroki" : "schemat";
    const sch = viewMode === "schemat";
    tabSchemat.setAttribute("aria-selected", String(sch));
    tabKroki.setAttribute("aria-selected", String(!sch));
    tabSchemat.tabIndex = sch ? 0 : -1;
    tabKroki.tabIndex = sch ? -1 : 0;
    schematPanel.hidden = !sch;
    stepsPanel.hidden = sch;
    closeSheet();
    if (sch) renderMapSvg();
  }
  viewTabs.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = viewMode === "schemat" ? "kroki" : "schemat";
    setView(next);
    (next === "schemat" ? tabSchemat : tabKroki).focus();
  });

  const onKeyDown = (e) => {
    if (e.key === "Escape" && sheetNode) closeSheet();
  };
  document.addEventListener("keydown", onKeyDown);

  renderTree();
  renderMapSvg();
  setView("schemat");

  const screen = subScreen("wiedza-algorytm", alg.shortTitle || alg.title, [
    legalBanner(),
    viewTabs,
    schematPanel,
    stepsPanel,
    renderRefAccordion(alg, raw, drugByNorm),
    ercFooter(raw),
    sheetBackdrop,
  ], {
    backTo: "#/wiedza/algorytmy",
  });

  const origRemove = screen.remove.bind(screen);
  screen.remove = () => {
    document.removeEventListener("keydown", onKeyDown);
    return origRemove();
  };

  return screen;
}
