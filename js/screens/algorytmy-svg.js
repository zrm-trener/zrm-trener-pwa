/**
 * ZRM Trener — Autorski silnik graficznych schematów blokowych SVG (Wiedza → Algorytmy v2, build 0.8.5-51).
 * Zero zewnętrznych bibliotek. Paleta Karetka (CSS custom properties), WCAG 2.2 AA w light i dark.
 * Zero ucinania tekstu wielokropkiem, zero przecinania wnętrza bloczków przez linie pętli.
 * Zero technicznych ID i nawiasów [..] w etykietach SVG.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

function sEl(tag, attrs = {}, children = []) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c === null || c === undefined) continue;
    el.append(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return el;
}

/**
 * Zawija pełny tekst po wyrazach BEZ jakiegokolwiek ucinania i BEZ wielokropków.
 */
function wrapTextFull(text, maxChars) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = "";
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if ((cur + " " + w).length <= maxChars) {
      cur += " " + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function shortPillLabel(edge) {
  const raw = String(edge.label || "").trim();
  if (!raw) return "";
  if (/^TAK\b/i.test(raw)) return "TAK";
  if (/^NIE\b/i.test(raw)) return "NIE";
  const clean = raw.replace(/\s*\([^)]*\)/g, "").trim();
  if (clean.length <= 18) return clean;
  const words = clean.split(/\s+/);
  let out = "";
  for (const w of words) {
    const cand = out ? out + " " + w : w;
    if (cand.length <= 18) out = cand;
    else break;
  }
  return out || words[0];
}

function nodeTypeLabel(type) {
  switch (type) {
    case "start": return "Start";
    case "decision": return "Decyzja";
    case "loop": return "Pętla oceny";
    case "escalation": return "Eskalacja";
    case "end": return "Podsumowanie";
    default: return "Działanie";
  }
}

function abcdeBadge(node) {
  const t = String(node.title || "").trim();
  const m = t.match(/^([ABCDE])\s*[:\-—]/);
  if (!m) return null;
  const letter = m[1];
  const cls = { A: "abcde-a", B: "abcde-b", C: "abcde-c", D: "abcde-d", E: "abcde-e" }[letter] || "abcde-a";
  return { letter, cls };
}

/**
 * Wyznacza węzły ścieżki defibrylacyjnej (czerwony akcent w ALS / PLS-EPALS / BLS).
 */
function findDefibPathNodes(alg) {
  const set = new Set();
  if (alg.id === "alg-als-nzk" || alg.id === "alg-pls-epals" || alg.id === "alg-bls-aed") {
    for (const n of alg.nodes || []) {
      if (n.type === "action" && /defib|wyladowanie/i.test(n.id) && !/niedefib|brak-wyladowania|monitor/i.test(n.id)) {
        set.add(n.id);
      }
    }
  }
  return set;
}

/**
 * Oblicza deterministyczny, bezkolizyjny layout warstwowy (DAG) dla dowolnego algorytmu.
 * Szerokość płótna VB_W = 408: lewy korytarz pętli x=16, obszar węzłów x=36..372 (oś 204), prawy korytarz pętli x=392.
 */
function computeLayout(alg) {
  const nodes = alg.nodes || [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const order = new Map(nodes.map((n, i) => [n.id, n.stepOrder ?? i + 1]));
  const defibSet = findDefibPathNodes(alg);

  const forwardEdges = [];
  const backEdges = [];

  for (const n of nodes) {
    const oFrom = order.get(n.id);
    if (Array.isArray(n.branches) && n.branches.length) {
      for (const b of n.branches) {
        if (!byId.has(b.targetNodeId)) continue;
        const oTo = order.get(b.targetNodeId);
        const edge = {
          from: n.id,
          to: b.targetNodeId,
          label: b.label || "",
          pill: shortPillLabel(b),
          emphasis: b.emphasis === "danger" ? "danger" : b.emphasis === "neutral" ? "neutral" : "primary",
          cond: b.conditionType || "option",
        };
        if (oTo <= oFrom) backEdges.push(edge);
        else forwardEdges.push(edge);
      }
    } else if (n.nextNodeId && byId.has(n.nextNodeId)) {
      const oTo = order.get(n.nextNodeId);
      const edge = { from: n.id, to: n.nextNodeId, label: "", pill: "", emphasis: "neutral", cond: "next" };
      if (oTo <= oFrom) backEdges.push(edge);
      else forwardEdges.push(edge);
    }
  }

  // Warstwa (wiersz) wg najdłuższej ścieżki w DAG-u
  const rowOf = new Map();
  rowOf.set(alg.startNodeId, 0);
  for (let pass = 0; pass < nodes.length + 2; pass++) {
    let changed = false;
    for (const e of forwardEdges) {
      const rf = rowOf.get(e.from);
      if (rf === undefined) continue;
      const rt = rowOf.get(e.to);
      if (rt === undefined || rf + 1 > rt) {
        rowOf.set(e.to, rf + 1);
        changed = true;
      }
    }
    if (!changed) break;
  }
  for (const n of nodes) {
    if (!rowOf.has(n.id)) rowOf.set(n.id, Math.max(0, (n.stepOrder || 1) - 1));
  }

  const rowMap = new Map();
  for (const n of nodes) {
    const r = rowOf.get(n.id);
    if (!rowMap.has(r)) rowMap.set(r, []);
    rowMap.get(r).push(n);
  }
  const rowKeys = [...rowMap.keys()].sort((a, b) => a - b);
  for (const r of rowKeys) {
    rowMap.get(r).sort((a, b) => (order.get(a.id) || 0) - (order.get(b.id) || 0));
  }

  const VB_W = 408;
  const AXIS_X = 204;
  const boxes = new Map();
  let curY = 16;

  const rowHasIncomingPills = new Set();
  for (const e of forwardEdges) {
    if (e.pill) rowHasIncomingPills.add(rowOf.get(e.to));
  }

  for (let ri = 0; ri < rowKeys.length; ri++) {
    const r = rowKeys[ri];
    const rowNodes = rowMap.get(r);
    const cols = rowNodes.length;

    if (ri > 0) {
      curY += rowHasIncomingPills.has(r) ? 46 : 26;
    }

    let colCenters, colWidths;
    if (cols === 1) {
      const n = rowNodes[0];
      const w = (n.type === "decision" || n.type === "loop") ? 314 : n.type === "start" ? 316 : 324;
      colCenters = [AXIS_X];
      colWidths = [w];
    } else if (cols === 2) {
      colCenters = [118, 290];
      colWidths = [158, 158];
    } else {
      colCenters = [92, 204, 316];
      colWidths = [106, 106, 106];
    }

    let maxH = 0;
    const temp = [];
    for (let ci = 0; ci < cols; ci++) {
      const n = rowNodes[ci];
      const w = colWidths[ci];
      const isHex = n.type === "decision" || n.type === "loop";
      const hasAbcde = alg.id === "alg-abcde" ? abcdeBadge(n) : null;
      const textPad = isHex ? 40 : hasAbcde ? 48 : 20;
      const charW = cols === 3 ? 5.6 : 5.85;
      const approxChars = Math.max(13, Math.floor((w - textPad) / charW));

      const titlePrefix = n.type === "loop" ? "↻ " : n.type === "end" ? "✓ " : "";
      const titleLines = wrapTextFull(titlePrefix + n.title, approxChars);
      const subLines = n.phase && n.phase.toLowerCase() !== n.title.toLowerCase()
        ? wrapTextFull(n.phase, approxChars + 3)
        : [];

      const lineH = 13.5;
      const subLineH = 11.5;
      const contentH = titleLines.length * lineH + (subLines.length ? 4 + subLines.length * subLineH : 0) + 20;
      const h = Math.max(isHex ? 56 : 52, Math.ceil(contentH));
      if (h > maxH) maxH = h;
      temp.push({
        node: n,
        row: r,
        col: ci,
        cols,
        cx: colCenters[ci],
        w,
        h,
        titleLines,
        subLines,
        isHex,
        hasAbcde,
        isDefib: defibSet.has(n.id),
      });
    }

    for (const item of temp) {
      const x = Math.round(item.cx - item.w / 2);
      const y = Math.round(curY + (maxH - item.h) / 2);
      boxes.set(item.node.id, {
        ...item,
        x,
        y,
        right: x + item.w,
        bottom: y + item.h,
        cy: y + item.h / 2,
      });
    }

    curY += maxH;
  }

  return {
    vbW: VB_W,
    vbH: Math.round(curY + 34),
    axisX: AXIS_X,
    boxes,
    forwardEdges,
    backEdges,
    isAbcde: alg.id === "alg-abcde",
  };
}

function hexagonPoints(x, y, w, h) {
  const s = Math.min(18, Math.round(w * 0.11));
  const cy = y + h / 2;
  return [
    `${x + s},${y}`,
    `${x + w - s},${y}`,
    `${x + w},${cy}`,
    `${x + w - s},${y + h}`,
    `${x + s},${y + h}`,
    `${x},${cy}`,
  ].join(" ");
}

/**
 * Renderuje interaktywny <svg> dla algorytmu.
 */
export function buildFlowchartSvg(alg, { activeNodeId = null, visitedNodeIds = [], onSelectNode = () => {} } = {}) {
  const visitedSet = new Set(visitedNodeIds || []);
  const layout = computeLayout(alg);
  const { vbW, vbH, axisX, boxes, forwardEdges, backEdges, isAbcde } = layout;

  const defs = sEl("defs", {}, [
    ...[["neutral", "alg-arr-neutral"], ["danger", "alg-arr-danger"], ["primary", "alg-arr-primary"], ["loop", "alg-arr-loop"]].map(([cls, id]) =>
      sEl("marker", { id, viewBox: "0 0 10 10", refX: "8.5", refY: "5", markerWidth: "6", markerHeight: "6", orient: "auto-start-reverse" }, [
        sEl("path", { d: "M 1 1.5 L 8.5 5 L 1 8.5 z", class: `alg-svg-arr-head-${cls}` }),
      ])
    ),
  ]);

  const edgesLayer = sEl("g", { class: "alg-svg-edges", "aria-hidden": "true" });
  const pillsLayer = sEl("g", { class: "alg-svg-pills", "aria-hidden": "true" });
  const nodesLayer = sEl("g", { class: "alg-svg-nodes" });

  // 1. Krawędzie do przodu (forwardEdges)
  const outIndex = new Map();
  for (const e of forwardEdges) {
    const a = boxes.get(e.from);
    const b = boxes.get(e.to);
    if (!a || !b) continue;

    const siblings = forwardEdges.filter((x) => x.from === e.from);
    const idx = outIndex.get(e.from) || 0;
    outIndex.set(e.from, idx + 1);

    let sx = a.cx;
    if (siblings.length === 2) sx = idx === 0 ? a.cx - Math.min(38, a.w * 0.22) : a.cx + Math.min(38, a.w * 0.22);
    else if (siblings.length >= 3) sx = a.cx + (idx - 1) * Math.min(46, a.w * 0.28);
    const sy = a.bottom;
    const tx = b.cx;
    const ty = b.y;

    const midY = Math.round(sy + Math.min(22, Math.max(10, (ty - sy) * 0.45)));
    let d;
    if (Math.abs(sx - tx) < 3) {
      d = `M ${tx} ${sy} L ${tx} ${ty - 2}`;
    } else {
      d = `M ${Math.round(sx)} ${sy} L ${Math.round(sx)} ${midY} L ${Math.round(tx)} ${midY} L ${Math.round(tx)} ${ty - 2}`;
    }

    const arrKind = e.emphasis === "danger" ? "danger" : e.emphasis === "primary" ? "primary" : "neutral";
    edgesLayer.append(
      sEl("path", {
        d,
        fill: "none",
        class: `alg-svg-edge alg-svg-edge-${arrKind}`,
        "marker-end": `url(#alg-arr-${arrKind})`,
      })
    );

    if (e.pill) {
      const pw = Math.max(36, Math.min(126, e.pill.length * 6.0 + 16));
      const ph = 18;
      const px = Math.max(34, Math.min(vbW - 34 - pw, Math.round(tx - pw / 2)));
      const py = Math.max(sy + 4, Math.min(ty - ph - 5, Math.round((midY + ty) / 2 - ph / 2)));
      pillsLayer.append(
        sEl("g", { class: `alg-svg-pill alg-svg-pill-${arrKind}`, "data-pill": e.pill }, [
          sEl("rect", { x: px, y: py, width: pw, height: ph, rx: 9 }),
          sEl("text", { x: px + pw / 2, y: py + 12.5, "text-anchor": "middle" }, e.pill),
        ])
      );
    }
  }

  // 2. Krawędzie powrotne (pętle ↻ — lewa szyna dla lewej kolumny, prawa szyna dla środka/prawej kolumny, ZERO przecięć!)
  if (backEdges.length) {
    if (isAbcde) {
      const targetBox = boxes.get(backEdges[0].to);
      const railX = vbW - 18;
      const ys = backEdges.map((e) => boxes.get(e.from)?.cy).filter((v) => v != null);
      const minY = targetBox ? Math.round(targetBox.cy) : Math.min(...ys);
      const maxY = Math.max(...ys);

      // W ABCDE węzły interwencji leżą w prawej kolumnie lub po lewej — poprowadź lewe podłączenia przez lewą szynę, prawe przez prawą!
      const leftBacks = [];
      const rightBacks = [];
      for (const e of backEdges) {
        const fb = boxes.get(e.from);
        if (!fb) continue;
        // Sprawdź czy w tym samym wierszu na prawo od fb istnieje inny bloczek
        const hasRightNeighbor = [...boxes.values()].some((other) => other.node.id !== fb.node.id && other.row === fb.row && other.x > fb.right - 2);
        if (hasRightNeighbor) leftBacks.push({ e, fb });
        else rightBacks.push({ e, fb });
      }

      if (leftBacks.length && targetBox) {
        const leftRailX = 18;
        const lMaxY = Math.max(...leftBacks.map((x) => Math.round(x.fb.cy)));
        for (const { fb } of leftBacks) {
          edgesLayer.append(
            sEl("path", {
              d: `M ${fb.x} ${Math.round(fb.cy)} L ${leftRailX} ${Math.round(fb.cy)}`,
              fill: "none",
              class: "alg-svg-abcde-rail alg-svg-loop-path",
              "data-loop-from": fb.node.id,
              "data-loop-to": targetBox.node.id,
            })
          );
        }
        edgesLayer.append(
          sEl("path", {
            d: `M ${leftRailX} ${lMaxY} L ${leftRailX} ${minY} L ${targetBox.x - 3} ${minY}`,
            fill: "none",
            class: "alg-svg-abcde-rail alg-svg-loop-path",
            "data-loop-from": leftBacks[0].fb.node.id,
            "data-loop-to": targetBox.node.id,
            "marker-end": "url(#alg-arr-loop)",
          })
        );
        const midRailY = Math.round((minY + lMaxY) / 2);
        pillsLayer.append(
          sEl("g", { class: "alg-svg-abcde-badge", transform: `translate(${leftRailX}, ${midRailY}) rotate(-90)` }, [
            sEl("rect", { x: -64, y: -10, width: 128, height: 20, rx: 10 }),
            sEl("text", { x: 0, y: 3.5, "text-anchor": "middle" }, "↻ Re-ocena od A"),
          ])
        );
      }

      if (rightBacks.length && targetBox) {
        const rMaxY = Math.max(...rightBacks.map((x) => Math.round(x.fb.cy)));
        for (const { fb } of rightBacks) {
          edgesLayer.append(
            sEl("path", {
              d: `M ${fb.right} ${Math.round(fb.cy)} L ${railX} ${Math.round(fb.cy)}`,
              fill: "none",
              class: "alg-svg-abcde-rail alg-svg-loop-path",
              "data-loop-from": fb.node.id,
              "data-loop-to": targetBox.node.id,
            })
          );
        }
        edgesLayer.append(
          sEl("path", {
            d: `M ${railX} ${rMaxY} L ${railX} ${minY} L ${targetBox.right + 3} ${minY}`,
            fill: "none",
            class: "alg-svg-abcde-rail alg-svg-loop-path",
            "data-loop-from": rightBacks[0].fb.node.id,
            "data-loop-to": targetBox.node.id,
            "marker-end": "url(#alg-arr-loop)",
          })
        );
        const midRailY = Math.round((minY + rMaxY) / 2);
        pillsLayer.append(
          sEl("g", { class: "alg-svg-abcde-badge", transform: `translate(${railX}, ${midRailY}) rotate(-90)` }, [
            sEl("rect", { x: -64, y: -10, width: 128, height: 20, rx: 10 }),
            sEl("text", { x: 0, y: 3.5, "text-anchor": "middle" }, "↻ Re-ocena od A"),
          ])
        );
      }
    } else {
      let leftIdx = 0;
      let rightIdx = 0;
      for (const e of backEdges) {
        const a = boxes.get(e.from);
        const b = boxes.get(e.to);
        if (!a || !b) continue;
        const sy = Math.round(a.cy);
        const ty = Math.round(b.cy);
        // Jeśli węzeł a jest po lewej (ma sąsiada po prawej albo cx < axisX - 10), prowadź LEWĄ szyną!
        const hasRightNeighbor = [...boxes.values()].some((other) => other.node.id !== a.node.id && other.row === a.row && other.x > a.right - 2);
        const useLeft = hasRightNeighbor || a.cx < axisX - 10;

        let d, railX;
        if (useLeft) {
          railX = 18 + leftIdx * 8;
          leftIdx++;
          d = `M ${a.x} ${sy} L ${railX} ${sy} L ${railX} ${ty} L ${b.x - 3} ${ty}`;
        } else {
          railX = vbW - 18 - rightIdx * 8;
          rightIdx++;
          d = `M ${a.right} ${sy} L ${railX} ${sy} L ${railX} ${ty} L ${b.right + 3} ${ty}`;
        }

        edgesLayer.append(
          sEl("path", {
            d,
            fill: "none",
            class: "alg-svg-edge-loop alg-svg-loop-path",
            "data-loop-from": a.node.id,
            "data-loop-to": b.node.id,
            "stroke-dasharray": "5,3",
            "marker-end": "url(#alg-arr-loop)",
          })
        );

        const label = "↻ pętla";
        const pw = 66;
        const py = Math.round((sy + ty) / 2);
        pillsLayer.append(
          sEl("g", { class: "alg-svg-pill alg-svg-pill-loop", "data-pill": label, transform: `translate(${railX}, ${py}) rotate(-90)` }, [
            sEl("rect", { x: -pw / 2, y: -9, width: pw, height: 18, rx: 9 }),
            sEl("text", { x: 0, y: 3.5, "text-anchor": "middle" }, label),
          ])
        );
      }
    }
  }

  // 3. Węzły SVG (klikalne bloczki role="button")
  const nodeGroups = new Map();
  for (const n of alg.nodes) {
    const box = boxes.get(n.id);
    if (!box) continue;
    const { x, y, w, h, titleLines, subLines, isHex, hasAbcde, isDefib } = box;
    const type = n.type || "action";
    const shapeName = type === "start" ? "pill" : isHex ? "hexagon" : "rect";

    const g = sEl("g", {
      class: `alg-svg-node alg-svg-node-${type}${isDefib ? " alg-svg-node-defib" : ""}${activeNodeId === n.id ? " is-selected" : visitedSet.has(n.id) ? " is-visited" : ""}`,
      role: "button",
      tabindex: "0",
      "data-testid": `alg-svg-node-${n.stepOrder || 1}`,
      "data-node-id": n.id,
      "data-node-type": type,
      "data-shape": shapeName,
      "data-defib": isDefib ? "true" : "false",
      "aria-label": `${nodeTypeLabel(type)}: ${n.title}. Dotknij, aby otworzyć szczegóły kroku`,
    });

    if (isHex) {
      g.append(sEl("polygon", { points: hexagonPoints(x, y, w, h), class: "alg-svg-shape" }));
    } else if (type === "start") {
      g.append(sEl("rect", { x, y, width: w, height: h, rx: Math.round(h / 2), class: "alg-svg-shape" }));
    } else {
      g.append(sEl("rect", { x, y, width: w, height: h, rx: 11, class: "alg-svg-shape" }));
      if (type === "action" && !hasAbcde) {
        g.append(sEl("rect", { x: x + 1, y: y + 6, width: 4.5, height: h - 12, rx: 2, class: "alg-svg-accent-bar" }));
      }
    }

    let textCenterX = x + w / 2;
    if (hasAbcde) {
      g.append(
        sEl("rect", { x: x + 6, y: y + 6, width: 32, height: h - 12, rx: 7, class: `alg-svg-abcde-sq ${hasAbcde.cls}` }),
        sEl("text", { x: x + 22, y: y + h / 2 + 6, "text-anchor": "middle", class: `alg-svg-abcde-lt ${hasAbcde.cls}` }, hasAbcde.letter)
      );
      textCenterX = x + 42 + (w - 46) / 2;
    }

    const lineH = 13.5;
    const subLineH = 11.5;
    const totalTextH = titleLines.length * lineH + (subLines.length ? 4 + subLines.length * subLineH : 0);
    let ty = y + (h - totalTextH) / 2 + 10.5;

    titleLines.forEach((line, li) => {
      g.append(
        sEl("text", {
          x: Math.round(textCenterX),
          y: Math.round(ty + li * lineH),
          "text-anchor": "middle",
          class: "alg-svg-title",
        }, line)
      );
    });

    if (subLines.length) {
      const subStartY = ty + titleLines.length * lineH + 2;
      subLines.forEach((line, si) => {
        g.append(
          sEl("text", {
            x: Math.round(textCenterX),
            y: Math.round(subStartY + si * subLineH),
            "text-anchor": "middle",
            class: "alg-svg-sub",
          }, line)
        );
      });
    }

    const activate = (ev) => {
      ev.stopPropagation();
      for (const [id, el] of nodeGroups.entries()) {
        el.classList.toggle("is-selected", id === n.id);
      }
      onSelectNode(n);
    };
    g.addEventListener("click", activate);
    g.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        activate(ev);
      }
    });

    nodeGroups.set(n.id, g);
    nodesLayer.append(g);
  }

  const svg = sEl("svg", {
    class: "alg-svg",
    viewBox: `0 0 ${vbW} ${vbH}`,
    width: "100%",
    role: "img",
    "aria-label": `Graficzny schemat blokowy: ${alg.title}`,
    "data-testid": "alg-flowchart-svg",
  }, [defs, edgesLayer, pillsLayer, nodesLayer]);

  svg.setActiveNode = (nodeId) => {
    for (const [id, el] of nodeGroups.entries()) {
      el.classList.toggle("is-selected", id === nodeId);
    }
  };

  return svg;
}
