/**
 * ZRM Trener — Moduł „Wiedza → Algorytmy” (v1).
 * 5 autorskich ścieżek postępowania ZRM (ERC 2025, Dz.U. 2025 poz. 576).
 * Zasada P1.3: zero dawek leków; wyłącznie INN, droga podania, rola i uprawnienia ZRM.
 * Zero technicznych ID i nawiasów [..] w widocznym UI.
 */
import { h, icon } from "../ui.js";
import { loadJSON, subScreen, go } from "../core.js";
import { loadLeki } from "./wiedza.js";

export const ALGORYTMY_URL = "./content/algorytmy-wiedza-v1.json";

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

/* ---------------- Ekran 1: Lista Wiedza → Algorytmy ---------------- */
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
            h("span", { class: "alg-card-meta" }, `${a.nodes.length} kroków · ok. ${a.estimatedReadMin} min · Offline ✓`)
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

/* ---------------- Stan sesji algorytmu ---------------- */
function sessionKey(algId) {
  return `zrm-alg-session-${algId}`;
}

function loadSession(alg) {
  const fresh = { mode: "step", currentNodeId: alg.startNodeId, history: [], checked: {}, showSummary: false };
  try {
    const parsed = JSON.parse(sessionStorage.getItem(sessionKey(alg.id)) || "null");
    if (!parsed || typeof parsed !== "object") return fresh;
    const nodeIds = new Set(alg.nodes.map((n) => n.id));
    const currentNodeId = nodeIds.has(parsed.currentNodeId) ? parsed.currentNodeId : alg.startNodeId;
    const history = Array.isArray(parsed.history) ? parsed.history.filter((id) => nodeIds.has(id)) : [];
    const checked = parsed.checked && typeof parsed.checked === "object" ? parsed.checked : {};
    const mode = parsed.mode === "map" ? "map" : "step";
    const showSummary = Boolean(parsed.showSummary);
    return { mode, currentNodeId, history, checked, showSummary };
  } catch {
    return fresh;
  }
}

function saveSession(algId, st) {
  try {
    sessionStorage.setItem(sessionKey(algId), JSON.stringify(st));
  } catch {}
}

/* ---------------- Komponenty szczegółu ---------------- */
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

/* ---------------- Ekrany 2, 3, 4: Szczegół algorytmu ---------------- */
export async function algorytmDetailScreen(id) {
  const { raw, byId } = await loadAlgorytmy();
  const alg = byId.get(id);
  if (!alg) return go("#/wiedza/algorytmy");

  const nodeById = new Map(alg.nodes.map((n) => [n.id, n]));
  const st = loadSession(alg);

  const drugByNorm = new Map();
  try {
    const leki = await loadLeki();
    for (const d of leki.list || []) {
      drugByNorm.set(normDrug(d.nazwa_wyswietlana), d);
      if (d.nazwa_inn) drugByNorm.set(normDrug(d.nazwa_inn), d);
    }
  } catch {}

  const stepPill = h("span", { class: "alg-step-pill", "data-testid": "alg-step-pill" }, "");
  const contentHost = h("div", { class: "stack", "data-testid": "alg-content" });

  const modeStepBtn = h("button", {
    type: "button",
    class: "alg-mode-btn",
    "data-testid": "alg-mode-step",
    "aria-pressed": String(st.mode === "step"),
    onclick: () => {
      st.mode = "step";
      saveSession(alg.id, st);
      render(false);
    },
  }, h("span", { class: "alg-mode-chk", "aria-hidden": "true" }, "✓"), "Krok po kroku");

  const modeMapBtn = h("button", {
    type: "button",
    class: "alg-mode-btn",
    "data-testid": "alg-mode-map",
    "aria-pressed": String(st.mode === "map"),
    onclick: () => {
      st.mode = "map";
      saveSession(alg.id, st);
      render(false);
    },
  }, h("span", { class: "alg-mode-chk", "aria-hidden": "true" }, "✓"), "Cała mapa");

  const goNode = (targetId) => {
    if (!nodeById.has(targetId)) return;
    st.history.push(st.currentNodeId);
    st.currentNodeId = targetId;
    st.showSummary = false;
    st.mode = "step";
    saveSession(alg.id, st);
    render(true);
  };

  const goBackStep = () => {
    if (st.showSummary) {
      st.showSummary = false;
      saveSession(alg.id, st);
      render(true);
      return;
    }
    if (!st.history.length) return;
    st.currentNodeId = st.history.pop();
    saveSession(alg.id, st);
    render(true);
  };

  const resetAll = () => {
    st.currentNodeId = alg.startNodeId;
    st.history = [];
    st.checked = {};
    st.showSummary = false;
    saveSession(alg.id, st);
    render(true);
  };

  function renderStepMode() {
    const node = nodeById.get(st.currentNodeId) || alg.nodes[0];
    const total = alg.nodes.length;

    if (st.showSummary) {
      stepPill.textContent = "Podsumowanie";
      return h("div", { class: "stack" },
        renderSummaryBlock(alg, raw, drugByNorm),
        h("div", { class: "alg-nav-bar" },
          h("button", { type: "button", class: "alg-btn-back", "data-testid": "alg-btn-back", onclick: goBackStep }, "← Cofnij krok"),
          h("button", { type: "button", class: "alg-btn-reset", "data-testid": "alg-btn-reset", onclick: resetAll }, "Resetuj")
        ),
        ercFooter(raw)
      );
    }

    const stepNum = node.stepOrder || (alg.nodes.indexOf(node) + 1);
    stepPill.textContent = `Krok ${stepNum} z ${total}`;

    // Okruszki z historii
    const trailIds = [...st.history, node.id];
    const crumbs = h("nav", { class: "alg-crumbs", "aria-label": "Ścieżka kroków", "data-testid": "alg-crumbs" });
    const seen = [];
    trailIds.forEach((nid, idx) => {
      const n = nodeById.get(nid);
      if (!n) return;
      const label = n.phase || n.title;
      const isLast = idx === trailIds.length - 1;
      if (!isLast && seen.length > 0 && seen[seen.length - 1] === label) return;
      if (isLast && seen.length > 0 && seen[seen.length - 1] === label) {
        if (crumbs.lastChild) crumbs.removeChild(crumbs.lastChild);
        if (crumbs.lastChild && crumbs.lastChild.classList?.contains("alg-crumb-sep")) crumbs.removeChild(crumbs.lastChild);
        seen.pop();
      }
      if (seen.length > 0) crumbs.append(h("span", { class: "alg-crumb-sep", "aria-hidden": "true" }, "→"));
      seen.push(label);
      if (isLast) {
        crumbs.append(h("span", { class: "alg-crumb-current", "aria-current": "step" }, label));
      } else {
        crumbs.append(h("button", {
          type: "button",
          class: "alg-crumb-btn",
          onclick: () => {
            st.history = trailIds.slice(0, idx);
            st.currentNodeId = nid;
            st.showSummary = false;
            saveSession(alg.id, st);
            render(true);
          },
        }, label));
      }
    });

    const pct = Math.min(100, Math.round((stepNum / Math.max(1, total)) * 100));
    const progress = h("div", {
      class: "alg-progress",
      role: "progressbar",
      "aria-valuemin": "1",
      "aria-valuemax": String(total),
      "aria-valuenow": String(stepNum),
      "aria-label": `Postęp algorytmu: krok ${stepNum} z ${total}`,
      "data-testid": "alg-progress",
    }, h("div", { class: "alg-progress-fill", style: { width: `${pct}%` } }));

    const tMeta = NODE_TYPE_META[node.type] || NODE_TYPE_META.action;
    const heading = h("h2", { class: "alg-node-title", tabindex: "-1", "data-testid": "alg-node-title" }, node.title);

    const card = h("article", { class: `alg-node-card alg-node-${node.type || "action"}`, "data-testid": "alg-node-card", "data-node-type": node.type || "action" },
      h("div", { class: "alg-node-head" },
        h("span", { class: "alg-kicker" }, `${tMeta.glyph} ${tMeta.label}${node.phase && node.phase.toLowerCase() !== tMeta.label.toLowerCase() ? " · " + node.phase : ""}`),
        node.type === "loop" ? h("span", { class: "alg-loop-tag", "data-testid": "alg-loop-tag" }, "↻ Pętla oceny") : null
      ),
      heading,
      node.body ? h("p", { class: "alg-node-body" }, node.body) : null,
      Array.isArray(node.branches) && node.branches.length
        ? h("div", { class: "alg-branches", "data-testid": "alg-branches" },
            node.branches.map((br, idx) => {
              const emph = br.emphasis === "danger" ? "danger" : br.emphasis === "neutral" ? "neutral" : "primary";
              return h("button", {
                type: "button",
                class: `alg-branch alg-branch-${emph}`,
                "data-testid": `alg-branch-${idx}`,
                "data-emphasis": emph,
                onclick: () => goNode(br.targetNodeId),
              },
                h("span", {}, br.label),
                h("span", { class: "alg-branch-arrow", "aria-hidden": "true" }, "→")
              );
            })
          )
        : null
    );

    // Checklista
    const checklistEl = Array.isArray(node.checklist) && node.checklist.length
      ? h("div", { class: "alg-checklist", "data-testid": "alg-checklist" },
          node.checklist.map((item, idx) => {
            const arr = Array.isArray(st.checked[node.id]) ? st.checked[node.id] : [];
            const isChecked = arr.includes(idx);
            const box = h("span", { class: "alg-check-box", "aria-hidden": "true" }, isChecked ? "✓" : "");
            const inp = h("input", {
              type: "checkbox",
              checked: isChecked,
              onchange: () => {
                const cur = new Set(Array.isArray(st.checked[node.id]) ? st.checked[node.id] : []);
                if (inp.checked) cur.add(idx); else cur.delete(idx);
                st.checked[node.id] = [...cur];
                saveSession(alg.id, st);
                lbl.classList.toggle("is-checked", inp.checked);
                box.textContent = inp.checked ? "✓" : "";
              },
            });
            const lbl = h("label", {
              class: `alg-check-row${isChecked ? " is-checked" : ""}`,
              "data-testid": `alg-check-${idx}`,
            }, inp, box, h("span", {}, item));
            return lbl;
          })
        )
      : null;

    // Substancje (P1.3)
    const substancesEl = renderSubstancesBlock(node.substances, raw);

    // Czerwona flaga i Pułapka ZRM
    const redFlagEl = node.redFlag
      ? h("div", { class: "alg-callout alg-callout-red", "data-testid": "alg-node-redflag" },
          h("div", { class: "alg-callout-title" }, "⚠ Czerwona flaga"),
          h("div", {}, node.redFlag)
        )
      : null;

    const trapEl = node.zrmTrap
      ? h("div", { class: "alg-callout alg-callout-trap", "data-testid": "alg-node-trap" },
          h("div", { class: "alg-callout-title" }, "▲ Pułapka w ZRM"),
          h("div", {}, node.zrmTrap)
        )
      : null;

    // Dolny pasek nawigacji
    const hasBranches = Array.isArray(node.branches) && node.branches.length > 0;
    const nextNode = node.nextNodeId ? nodeById.get(node.nextNodeId) : null;
    let nextBtn = null;
    if (!hasBranches && nextNode) {
      nextBtn = h("button", {
        type: "button",
        class: "alg-btn-next",
        "data-testid": "alg-btn-next",
        onclick: () => goNode(nextNode.id),
      }, `Dalej: ${nextNode.phase || "następny krok"} →`);
    } else if (!hasBranches && !nextNode) {
      nextBtn = h("button", {
        type: "button",
        class: "alg-btn-next",
        "data-testid": "alg-btn-summary",
        onclick: () => {
          st.showSummary = true;
          saveSession(alg.id, st);
          render(true);
        },
      }, "Przejdź do podsumowania →");
    }

    const navBar = h("div", { class: "alg-nav-bar" },
      h("button", {
        type: "button",
        class: "alg-btn-back",
        "data-testid": "alg-btn-back",
        disabled: st.history.length === 0,
        onclick: goBackStep,
      }, "← Cofnij krok"),
      nextBtn
    );

    const resetRow = h("div", { class: "alg-reset-row" },
      h("span", {}, `Krok ${stepNum} / ${total}`),
      h("button", {
        type: "button",
        class: "alg-btn-reset",
        "data-testid": "alg-btn-reset",
        onclick: resetAll,
      }, "Resetuj")
    );

    const wrap = h("div", { class: "stack" },
      crumbs,
      progress,
      card,
      checklistEl,
      substancesEl,
      redFlagEl,
      trapEl,
      navBar,
      resetRow,
      ercFooter(raw)
    );
    wrap._focusHeading = heading;
    return wrap;
  }

  function renderMapMode() {
    stepPill.textContent = `${alg.nodes.length} kroków`;
    const mapList = h("div", { class: "alg-map", "data-testid": "alg-map" },
      alg.nodes.map((n, i) => {
        const tMeta = NODE_TYPE_META[n.type] || NODE_TYPE_META.action;
        const totalChk = Array.isArray(n.checklist) ? n.checklist.length : 0;
        const doneChk = Array.isArray(st.checked[n.id]) ? st.checked[n.id].length : 0;
        const isCurrent = n.id === st.currentNodeId;
        return h("article", {
          class: `alg-map-item alg-node-${n.type || "action"}${isCurrent ? " is-current" : ""}`,
          "data-testid": `alg-map-item-${i}`,
        },
          h("div", { class: "alg-map-top" },
            h("span", { class: "alg-kicker" }, `${n.stepOrder || i + 1}. ${tMeta.glyph} ${tMeta.label}${n.phase ? " · " + n.phase : ""}`),
            totalChk ? h("span", { class: "alg-p13-tag" }, `Checklista ${doneChk}/${totalChk}`) : null
          ),
          h("h3", { style: { margin: 0, fontSize: "1rem", fontWeight: 800 } }, n.title),
          n.body ? h("p", { class: "alg-node-body" }, n.body) : null,
          Array.isArray(n.branches) && n.branches.length
            ? h("div", { class: "alg-map-branches" },
                n.branches.map((br) => {
                  const target = nodeById.get(br.targetNodeId);
                  const emph = br.emphasis === "danger" ? "danger" : br.emphasis === "neutral" ? "neutral" : "primary";
                  return h("div", { class: `alg-map-branch-chip alg-map-branch-${emph}` },
                    `${br.label} → ${target ? target.title : ""}`
                  );
                })
              )
            : null,
          Array.isArray(n.substances) && n.substances.length
            ? h("div", { class: "alg-drug-chips" },
                n.substances.map((s) =>
                  h("span", { class: `alg-perm-badge ${s.requiresConsultation ? "alg-perm-consult" : "alg-perm-auto"}` },
                    `${s.inn} (${s.requiresConsultation ? "konsultacja" : "ZRM"})`
                  )
                )
              )
            : null,
          h("button", {
            type: "button",
            class: "alg-map-open",
            "data-testid": `alg-map-open-${i}`,
            onclick: () => {
              st.currentNodeId = n.id;
              st.showSummary = false;
              st.mode = "step";
              saveSession(alg.id, st);
              render(true);
            },
          }, "Otwórz ten krok →")
        );
      })
    );

    return h("div", { class: "stack" },
      mapList,
      renderSummaryBlock(alg, raw, drugByNorm),
      ercFooter(raw)
    );
  }

  function render(shouldFocus) {
    modeStepBtn.setAttribute("aria-pressed", String(st.mode === "step"));
    modeMapBtn.setAttribute("aria-pressed", String(st.mode === "map"));
    const view = st.mode === "map" ? renderMapMode() : renderStepMode();
    contentHost.replaceChildren(view);
    if (shouldFocus) {
      window.scrollTo({ top: 0, behavior: "instant" });
      if (view._focusHeading) {
        queueMicrotask(() => { try { view._focusHeading.focus({ preventScroll: true }); } catch {} });
      }
    }
  }

  render(false);

  return subScreen("wiedza-algorytm", alg.shortTitle || alg.title, [
    legalBanner(),
    h("div", { class: "alg-mode-seg", role: "group", "aria-label": "Tryb wyświetlania algorytmu" }, modeStepBtn, modeMapBtn),
    contentHost,
  ], {
    backTo: "#/wiedza/algorytmy",
    actions: [stepPill],
  });
}
