/**
 * ZRM Trener — Moduł „Wiedza → Algorytmy” (v2, graficzne schematy blokowe SVG).
 * 8 autorskich ścieżek ZRM (ERC 2025, Dz.U. 2025 poz. 576).
 * Zasada P1.3: zero dawek leków i zero energii defibrylacji w całym UI.
 * Zero technicznych ID i nawiasów [..] w widocznym tekście.
 */
import { h, icon } from "../ui.js";
import { loadJSON, subScreen, go } from "../core.js";
import { loadLeki } from "./wiedza.js";
import { buildFlowchartSvg } from "./algorytmy-svg.js";

export const ALGORYTMY_URL = "./content/algorytmy-wiedza-v2.json";

const BANNER_TEXT = "Treść do weryfikacji · Materiał edukacyjny, nie do użytku przy pacjencie";
const ERC_FALLBACK = "Opracowanie własne oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału.";
const P13_FALLBACK = "Karty leków (wskazania i przeciwwskazania) znajdziesz w dziale Leki, a dawkowanie ćwiczymy wyłącznie w podsumowaniach scenariuszy.";

const NODE_TYPE_META = {
  start:      { glyph: "▶", label: "Start" },
  action:     { glyph: "●", label: "Działanie" },
  decision:   { glyph: "◆", label: "Decyzja" },
  loop:       { glyph: "↻", label: "Pętla oceny" },
  escalation: { glyph: "↗", label: "Eskalacja / Transport" },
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
            h("span", { class: "alg-card-meta" }, `Schemat SVG · ${a.nodes.length} kroków · ok. ${a.estimatedReadMin} min · Offline\u00A0✓`)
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

/* ---------------- Stan checklisty w sesji ---------------- */
function checkKey(algId) {
  return `zrm-alg-v2-chk-${algId}`;
}
function loadChecked(algId) {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(checkKey(algId)) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
function saveChecked(algId, checked) {
  try { sessionStorage.setItem(checkKey(algId), JSON.stringify(checked)); } catch {}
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
      }, "Otwórz Wiedza → Leki ›")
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
      h("p", { class: "alg-cta-kicker" }, "Powiązane leki (Wiedza → Leki · bez dawek)"),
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

/* ---------------- Ekran 2: Szczegół algorytmu — Flowchart SVG + Bottom Sheet ---------------- */
export async function algorytmDetailScreen(id) {
  const { raw, byId } = await loadAlgorytmy();
  const alg = byId.get(id);
  if (!alg) return go("#/wiedza/algorytmy");

  const nodeById = new Map(alg.nodes.map((n) => [n.id, n]));
  const checked = loadChecked(alg.id);

  const drugByNorm = new Map();
  try {
    const leki = await loadLeki();
    for (const d of leki.list || []) {
      drugByNorm.set(normDrug(d.nazwa_wyswietlana), d);
      if (d.nazwa_inn) drugByNorm.set(normDrug(d.nazwa_inn), d);
    }
  } catch {}

  // Stan Pan / Zoom / Fullscreen
  let scale = 1;
  let panX = 0;
  let panY = 0;
  let isFullscreen = false;
  let activeNode = null;

  const zoomLabel = h("span", { "data-testid": "alg-zoom-pct" }, "100%");
  const svgCanvas = h("div", { class: "alg-svg-canvas", "data-testid": "alg-svg-canvas" });
  const svgViewport = h("div", { class: "alg-svg-viewport", "data-testid": "alg-svg-viewport" }, svgCanvas);
  const diagramShell = h("section", { class: "alg-diagram-shell", "data-testid": "alg-diagram-shell" });

  function applyTransform() {
    scale = Math.max(0.8, Math.min(2.5, Math.round(scale * 100) / 100));
    if (scale <= 1) { panX = 0; panY = 0; }
    else {
      const maxPanX = Math.round(((scale - 1) * svgViewport.clientWidth) / 2 + 40);
      const maxPanY = Math.round(((scale - 1) * svgViewport.clientHeight) / 2 + 120);
      panX = Math.max(-maxPanX, Math.min(maxPanX, panX));
      panY = Math.max(-maxPanY, Math.min(maxPanY, panY));
    }
    svgCanvas.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
    zoomLabel.textContent = `${Math.round(scale * 100)}%`;
  }

  // Pan myszą / dotykiem + pinch-to-zoom
  const pointers = new Map();
  let lastSingle = null;
  let lastPinchDist = null;

  svgViewport.addEventListener("pointerdown", (ev) => {
    if (ev.target.closest?.(".alg-svg-node")) return;
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 1) lastSingle = { x: ev.clientX, y: ev.clientY };
    if (pointers.size === 2) {
      const [p1, p2] = [...pointers.values()];
      lastPinchDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    }
  });
  svgViewport.addEventListener("pointermove", (ev) => {
    if (!pointers.has(ev.pointerId)) return;
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 1 && scale > 1 && lastSingle) {
      panX += ev.clientX - lastSingle.x;
      panY += ev.clientY - lastSingle.y;
      lastSingle = { x: ev.clientX, y: ev.clientY };
      applyTransform();
    } else if (pointers.size === 2 && lastPinchDist) {
      const [p1, p2] = [...pointers.values()];
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (dist > 10) {
        scale = scale * (dist / lastPinchDist);
        lastPinchDist = dist;
        applyTransform();
      }
    }
  });
  const endPointer = (ev) => {
    pointers.delete(ev.pointerId);
    if (pointers.size < 2) lastPinchDist = null;
    if (pointers.size === 0) lastSingle = null;
  };
  svgViewport.addEventListener("pointerup", endPointer);
  svgViewport.addEventListener("pointercancel", endPointer);

  // Material 3 Bottom Sheet
  const sheetBody = h("div", { class: "alg-sheet-body" });
  const sheetEl = h("div", {
    class: "alg-sheet",
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Szczegóły kroku algorytmu",
    "data-testid": "alg-bottom-sheet",
  },
    h("div", { class: "alg-sheet-handle-row" }, h("span", { class: "alg-sheet-handle", "aria-hidden": "true" })),
    sheetBody
  );
  const sheetBackdrop = h("div", {
    class: "alg-sheet-backdrop",
    hidden: true,
    "data-testid": "alg-sheet-backdrop",
    onclick: (ev) => { if (ev.target === sheetBackdrop) closeSheet(); },
  }, sheetEl);

  const onKeyDown = (ev) => {
    if (ev.key === "Escape") {
      if (!sheetBackdrop.hidden) closeSheet();
      else if (isFullscreen) toggleFullscreen(false);
    }
  };
  document.addEventListener("keydown", onKeyDown);

  let flowchartSvg = null;

  function closeSheet() {
    sheetBackdrop.hidden = true;
    activeNode = null;
    if (flowchartSvg) flowchartSvg.setActiveNode(null);
  }

  function openSheet(node) {
    activeNode = node;
    if (flowchartSvg) flowchartSvg.setActiveNode(node.id);
    const tMeta = NODE_TYPE_META[node.type] || NODE_TYPE_META.action;
    const kickerText = `${tMeta.glyph} ${tMeta.label}${node.phase && node.phase.toLowerCase() !== tMeta.label.toLowerCase() ? " · " + node.phase : ""}`;

    const closeBtn = h("button", {
      type: "button",
      class: "alg-sheet-close",
      "aria-label": "Zamknij szczegóły kroku",
      "data-testid": "alg-sheet-close",
      onclick: closeSheet,
    }, "✕");

    const checklistEl = Array.isArray(node.checklist) && node.checklist.length
      ? h("div", { class: "stack", style: { gap: "8px" } },
          h("div", { class: "alg-checklist", "data-testid": "alg-sheet-checklist" },
            node.checklist.map((item, idx) => {
              const arr = Array.isArray(checked[node.id]) ? checked[node.id] : [];
              const isChecked = arr.includes(idx);
              const box = h("span", { class: "alg-check-box", "aria-hidden": "true" }, isChecked ? "✓" : "");
              const inp = h("input", {
                type: "checkbox",
                checked: isChecked,
                onchange: () => {
                  const cur = new Set(Array.isArray(checked[node.id]) ? checked[node.id] : []);
                  if (inp.checked) cur.add(idx); else cur.delete(idx);
                  checked[node.id] = [...cur];
                  saveChecked(alg.id, checked);
                  lbl.classList.toggle("is-checked", inp.checked);
                  box.textContent = inp.checked ? "✓" : "";
                },
              });
              const lbl = h("label", {
                class: `alg-check-row${isChecked ? " is-checked" : ""}`,
                "data-testid": `alg-sheet-check-${idx}`,
              }, inp, box, h("span", {}, item));
              return lbl;
            })
          ),
          h("button", {
            type: "button",
            class: "alg-btn-reset",
            style: { alignSelf: "flex-start" },
            "data-testid": "alg-sheet-reset",
            onclick: () => {
              checked[node.id] = [];
              saveChecked(alg.id, checked);
              openSheet(node);
            },
          }, "Resetuj checklistę")
        )
      : null;

    const substancesEl = renderSubstancesBlock(node.substances, raw);

    const redFlagEl = node.redFlag
      ? h("div", { class: "alg-callout alg-callout-red", "data-testid": "alg-sheet-redflag" },
          h("div", { class: "alg-callout-title" }, "⚠ Czerwona flaga"),
          h("div", {}, node.redFlag)
        )
      : null;

    const trapEl = node.zrmTrap
      ? h("div", { class: "alg-callout alg-callout-trap", "data-testid": "alg-sheet-trap" },
          h("div", { class: "alg-callout-title" }, "▲ Pułapka w ZRM"),
          h("div", {}, node.zrmTrap)
        )
      : null;

    // Przyciski przejścia do kolejnych węzłów na schemacie
    let nextLinksEl = null;
    if (Array.isArray(node.branches) && node.branches.length) {
      nextLinksEl = h("div", { class: "alg-branches", "data-testid": "alg-sheet-branches" },
        node.branches.map((br) => {
          const target = nodeById.get(br.targetNodeId);
          const emph = br.emphasis === "danger" ? "danger" : br.emphasis === "neutral" ? "neutral" : "primary";
          return h("button", {
            type: "button",
            class: `alg-branch alg-branch-${emph}`,
            onclick: () => { if (target) openSheet(target); },
          },
            h("span", {}, br.label),
            h("span", { class: "alg-branch-arrow", "aria-hidden": "true" }, "→")
          );
        })
      );
    } else if (node.nextNodeId && nodeById.has(node.nextNodeId)) {
      const target = nodeById.get(node.nextNodeId);
      nextLinksEl = h("button", {
        type: "button",
        class: "alg-btn-back",
        style: { width: "100%" },
        onclick: () => openSheet(target),
      }, `Następny krok: ${target.title} →`);
    }

    const firstScenario = Array.isArray(alg.relatedScenarios) && alg.relatedScenarios.length ? alg.relatedScenarios[0] : null;
    const scenarioCta = firstScenario
      ? h("a", {
          class: "alg-cta-btn",
          href: `#/scenariusz/${firstScenario.scenarioId}`,
          "data-testid": "alg-sheet-scenario-cta",
          onclick: closeSheet,
        },
          h("span", {}, `Ćwicz w scenariuszu: ${firstScenario.title}`),
          h("span", { "aria-hidden": "true" }, "→")
        )
      : null;

    sheetBody.replaceChildren(
      h("div", { class: "alg-sheet-head" },
        h("div", { class: "grow" },
          h("div", { class: `alg-kicker alg-node-${node.type || "action"}` }, kickerText),
          h("h2", { class: "alg-sheet-title", "data-testid": "alg-sheet-title" }, node.title)
        ),
        closeBtn
      ),
      node.body ? h("p", { class: "alg-node-body" }, node.body) : null,
      checklistEl,
      substancesEl,
      redFlagEl,
      trapEl,
      !substancesEl ? h("p", { class: "alg-p13-note", "data-testid": "alg-sheet-p13" }, p13Text(raw)) : null,
      nextLinksEl,
      scenarioCta
    );

    sheetBackdrop.hidden = false;
    sheetEl.scrollTop = 0;
  }

  // Zbuduj flowchart SVG
  flowchartSvg = buildFlowchartSvg(alg, { activeNodeId: null, onSelectNode: openSheet });
  svgCanvas.append(flowchartSvg);

  // Pasek narzędzi Pan/Zoom + Pełny ekran (wszystkie przyciski >= 48px)
  const fsBtn = h("button", {
    type: "button",
    class: "alg-tool-btn alg-tool-fs",
    "aria-label": "Pełny ekran schematu",
    "aria-pressed": "false",
    "data-testid": "alg-fullscreen-btn",
    onclick: () => toggleFullscreen(!isFullscreen),
  }, "⤢ Pełny ekran");

  function toggleFullscreen(next) {
    isFullscreen = Boolean(next);
    diagramShell.classList.toggle("is-fullscreen", isFullscreen);
    fsBtn.setAttribute("aria-pressed", String(isFullscreen));
    fsBtn.textContent = isFullscreen ? "✕ Zamknij" : "⤢ Pełny ekran";
    if (!isFullscreen) {
      scale = 1; panX = 0; panY = 0;
      applyTransform();
    }
  }

  const toolbar = h("div", { class: "alg-toolbar", role: "toolbar", "aria-label": "Powiększenie i widok schematu", "data-testid": "alg-toolbar" },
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
    }, "+"),
    fsBtn
  );

  diagramShell.append(toolbar, svgViewport);

  const screen = subScreen("wiedza-algorytm", alg.shortTitle || alg.title, [
    legalBanner(),
    diagramShell,
    h("p", { class: "alg-tap-hint" }, "Dotknij dowolny blok na schemacie, aby otworzyć szczegóły kroku"),
    renderHelperBox(alg, raw),
    renderSummaryBlock(alg, raw, drugByNorm),
    ercFooter(raw),
    sheetBackdrop,
  ], {
    backTo: "#/wiedza/algorytmy",
  });

  // Sprzątanie listenera klawiatury po wyjściu z ekranu
  const origRemove = screen.remove.bind(screen);
  screen.remove = () => {
    document.removeEventListener("keydown", onKeyDown);
    return origRemove();
  };

  return screen;
}
