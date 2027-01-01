/**
 * ZRM Trener — Moduł „Nauka → Osłuchiwanie” (v2, czysta baza skóra v1).
 * 8 lekcji (6 Płuca + 2 Serce), 40 pytań, 4 typy pytań, 20 punktów anatomicznych na bazach 800×1120.
 * Zero technicznych ID i zero pól wewnętrznych/recenzenckich w UI dla ucznia.
 */
import { h, icon, openModal, snackbar } from "../ui.js";
import { loadJSON, navbar, subScreen, go, back, runtime, plural } from "../core.js";
import { getState, updateState, markActiveToday } from "../storage.js";
import { shuffle } from "../shuffle.js";
import { drawQuestions } from "../quiz-selection.js";
import { APP_NAME_TM } from "../config.js";
import { SCISZONY_ATTRIBUTION_FULL, SCISZONY_STATUS } from "../audio.js";
import { FIELDS, FIELD_LABEL, SIDE_LABEL, lungSideLabels, NAUKA_OUTSIDE, NAUKA_CLIP_PINS, naukaFieldOfPin, collectLungLessonClips, fieldClipLabels, clipUniqueKey } from "../osluchiwanie-4-pola.js";

const DATA_URL = "./content/osluchiwanie/nauka-osluchiwanie-v1.json";
const LIC_URL = "./content/osluchiwanie/rejestr-audio-licencje-v1.json";
const IMG_FRONT = "./content/osluchiwanie/klatka-skora-przod-v1.png";
const IMG_BACK = "./content/osluchiwanie/klatka-skora-tyl-v1.png";
const AUDIO_BASE = "./content/osluchiwanie/";

const BANNER_TEXT = "Treść do weryfikacji · Materiał edukacyjny, nie do użytku przy pacjencie";
const DISCLAIMER_TEXT = `${APP_NAME_TM} — materiał edukacyjny, nie wyrób medyczny.`;

/** Wszystkie 20 punktów osłuchowych na bazach 800×1120 (dokładne współrzędne % ze spec-nauka-osluchiwanie-v2.md). */
export const OSL_POINTS = {
  przod: [
    { label: "K", name: "Krtań / tchawica (szyja)", detail: "Przednia powierzchnia szyi, nad wcięciem szyjnym mostka", left: "50.0%", top: "17.4%", dashed: true, mirror: null },
    { label: "1P", name: "Pola górne, przód — strona prawa (2. pmż, P)", detail: "2. pmż, prawa linia środkowoobojczykowa", left: "33.1%", top: "28.1%", mirror: "1L" },
    { label: "1L", name: "Pola górne, przód — strona lewa (2. pmż, L)", detail: "2. pmż, lewa linia środkowoobojczykowa", left: "66.9%", top: "28.1%", mirror: "1P" },
    { label: "2P", name: "Pola środkowe, przód — strona prawa (4. pmż, P)", detail: "4. pmż, przymostkowo po stronie prawej", left: "38.1%", top: "38.8%", mirror: "2L" },
    { label: "2L", name: "Pola środkowe, przód — strona lewa (4. pmż, L)", detail: "4. pmż, przymostkowo po stronie lewej", left: "61.9%", top: "38.8%", mirror: "2P" },
    { label: "3P", name: "Podstawa / pole dolne boczne, przód — strona prawa (6. pmż, P)", detail: "6. pmż, prawa linia pachowa przednia", left: "28.8%", top: "50.0%", mirror: "3L" },
    { label: "3L", name: "Podstawa / pole dolne boczne, przód — strona lewa (6. pmż, L)", detail: "6. pmż, lewa linia pachowa przednia", left: "71.3%", top: "50.0%", mirror: "3P" },
  ],
  tyl: [
    { label: "1L", name: "Szczyt płuca, tył — strona lewa (ok. Th2, L)", detail: "Okolica nadłopatkowa, nad górnym brzegiem łopatki", left: "41.9%", top: "22.8%", mirror: "1P" },
    { label: "1P", name: "Szczyt płuca, tył — strona prawa (ok. Th2, P)", detail: "Okolica nadłopatkowa, nad górnym brzegiem łopatki", left: "58.1%", top: "22.8%", mirror: "1L" },
    { label: "2L", name: "Pola górne, tył — strona lewa (ok. Th3–Th4, L)", detail: "Przestrzeń międzyłopatkowa górna", left: "43.5%", top: "30.8%", mirror: "2P" },
    { label: "2P", name: "Pola górne, tył — strona prawa (ok. Th3–Th4, P)", detail: "Przestrzeń międzyłopatkowa górna", left: "56.5%", top: "30.8%", mirror: "2L" },
    { label: "3L", name: "Pola środkowe, tył — strona lewa (ok. Th5–Th6, L)", detail: "Przestrzeń międzyłopatkowa dolna", left: "43.5%", top: "39.3%", mirror: "3P" },
    { label: "3P", name: "Pola środkowe, tył — strona prawa (ok. Th5–Th6, P)", detail: "Przestrzeń międzyłopatkowa dolna", left: "56.5%", top: "39.3%", mirror: "3L" },
    { label: "4L", name: "Podstawa płuca lewego, tył (Th8–Th10, L)", detail: "Okolica podłopatkowa, poniżej dolnego kąta łopatki", left: "34.4%", top: "48.7%", mirror: "4P" },
    { label: "4P", name: "Podstawa płuca prawego, tył (Th8–Th10, P)", detail: "Okolica podłopatkowa, poniżej dolnego kąta łopatki", left: "65.6%", top: "48.7%", mirror: "4L" },
  ],
  serce: [
    { label: "A", name: "Ognisko aortalne (A) — 2. pmż, prawy brzeg mostka", detail: "2. pmż przy prawym brzegu mostka", left: "43.5%", top: "28.6%", mirror: null },
    { label: "P", name: "Ognisko pnia płucnego (P) — 2. pmż, lewy brzeg mostka", detail: "2. pmż przy lewym brzegu mostka", left: "56.5%", top: "28.6%", mirror: null },
    { label: "E", name: "Punkt Erba (E) — 3. pmż, lewy brzeg mostka", detail: "3. pmż przy lewym brzegu mostka", left: "56.5%", top: "36.2%", mirror: null },
    { label: "T", name: "Ognisko trójdzielne (T) — 4.–5. pmż, lewy brzeg mostka", detail: "4.–5. pmż przy lewym brzegu mostka", left: "56.5%", top: "43.8%", mirror: null },
    { label: "M", name: "Ognisko mitralne (M) — 5. pmż, lewa MCL", detail: "5. pmż w lewej linii środkowoobojczykowej (koniuszek serca)", left: "68.8%", top: "48.7%", mirror: null },
  ],
};

const HEART_LESSON_IDS = new Set(["l7", "l8"]);

const TYPE_LABEL = {
  rozpoznaj_dzwiek: "Rozpoznaj dźwięk",
  porownaj_punkty: "Porównaj punkty",
  wskaz_punkt: "Wskaż punkt",
  decyzja_kliniczna: "Decyzja kliniczna",
};

const WAVE_HEIGHTS = [35, 65, 90, 50, 75, 100, 60, 45, 85, 70, 55, 95, 40, 80, 65, 50, 90, 45, 60, 35];

/* ---------- zarządzanie aktywnym odtwarzaczem (zawsze maks. 1 klip naraz) ---------- */
let activeAudio = null;
let activeStopCb = null;

function stopActiveAudio() {
  if (activeAudio) {
    try { activeAudio.pause(); activeAudio.currentTime = 0; } catch {}
    activeAudio = null;
  }
  if (activeStopCb) {
    const cb = activeStopCb;
    activeStopCb = null;
    try { cb(); } catch {}
  }
}
window.addEventListener("hashchange", stopActiveAudio);

/** Krótki, przyjemny test dźwięku (Web Audio API) bez zewnętrznych plików. */
function playSoundTest() {
  stopActiveAudio();
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) throw new Error("no-ctx");
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const notes = [440, 554.37];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.16);
    });
    setTimeout(() => { try { ctx.close(); } catch {} }, 500);
    snackbar("Odtworzono krótki sygnał testowy. Jeśli nic nie słyszysz, sprawdź głośność i przełącznik wyciszenia.");
  } catch {
    snackbar("Sprawdź głośność urządzenia i upewnij się, że dźwięk nie jest wyciszony.");
  }
}

/* ---------- pomocniki danych i UI ---------- */
export function oslLessonKey(id) {
  return `osluch:${id}`;
}

export function isOslLessonDone(id, state = getState()) {
  return state.lessons?.[oslLessonKey(id)] === "done";
}

function cleanLessonTitle(rawTitle) {
  return String(rawTitle || "").replace(/^Lekcja\s+\d+\s*[·–—-]\s*/i, "").trim();
}

function lessonSection(lesson) {
  return HEART_LESSON_IDS.has(lesson.id) ? "serce" : "pluca";
}

function collectLessonClips(lesson) {
  const seen = new Set();
  const clips = [];
  for (const q of lesson.quizzes || []) {
    for (const c of q.audioClips || []) {
      const key = c.file || `prep:${c.label}`;
      if (seen.has(key)) continue;
      seen.add(key);
      clips.push({ ...c, _points: q.auscultationPoints || [] });
    }
  }
  return clips;
}

function lessonClipStats(lesson) {
  let playable = 0;
  let prep = 0;
  const files = new Set();
  for (const q of lesson.quizzes || []) {
    for (const c of q.audioClips || []) {
      if (c.file) {
        if (!files.has(c.file)) { files.add(c.file); playable += 1; }
      } else {
        prep += 1;
      }
    }
  }
  return { playable, prep };
}

function bannerEl() {
  return h("div", { class: "osl-banner", role: "note", "data-testid": "osl-verify-banner" },
    icon("info"),
    h("span", {}, BANNER_TEXT));
}

function disclaimerEl() {
  return h("p", { class: "footer-note", style: { textAlign: "center" } }, DISCLAIMER_TEXT);
}

/** Mapuje opis z auscultationPoints w JSON na widok (przod/tyl/serce) i etykiety pinów z OSL_POINTS. */
function resolvePointsFromJson(auscultationPoints = [], isHeartLesson = false) {
  if (!auscultationPoints.length) {
    return { view: isHeartLesson ? "serce" : "przod", labels: [isHeartLesson ? "M" : "1P"] };
  }
  const first = auscultationPoints[0];
  const rawView = String(first.view || "").toLowerCase();
  const text = auscultationPoints.map((p) => String(p.point || "")).join(" ").toLowerCase();

  let view = "przod";
  if (rawView.includes("tył") || rawView.includes("tyl")) view = "tyl";
  else if (rawView.includes("krtań") || rawView.includes("szyja")) view = "przod";
  else if (isHeartLesson || /ognisk|punkt erba|zastawk|przedsercow|mitraln|aortaln|trójdzieln/.test(text)) view = "serce";

  const labels = new Set();
  for (const ap of auscultationPoints) {
    const t = String(ap.point || "").toLowerCase();
    const v = String(ap.view || "").toLowerCase();
    if (view === "serce") {
      if (/aortaln|\(a\)/.test(t)) labels.add("A");
      if (/pnia płucnego|\(p\)/.test(t)) labels.add("P");
      if (/erba|\(e\)/.test(t)) labels.add("E");
      if (/trójdzieln|\(t\)/.test(t)) labels.add("T");
      if (/mitraln|koniusz|\(m\)/.test(t)) labels.add("M");
    } else if (v.includes("krtań") || v.includes("szyja") || /krta[nń]|tchawic/.test(t)) {
      labels.add("K");
    } else if (view === "tyl") {
      const both = /lewa i prawa|symetryczn|l\/p/.test(t);
      const right = both || /strona prawa|prawego|prawa/.test(t);
      const left = both || /strona lewa|lewego|lewa/.test(t);
      const addPair = (n) => {
        if (left) labels.add(`${n}L`);
        if (right) labels.add(`${n}P`);
        if (!left && !right) { labels.add(`${n}L`); labels.add(`${n}P`); }
      };
      if (/szczyt|nadłopatkow|th2/.test(t)) addPair(1);
      else if (/pola górne|th3|th4/.test(t)) addPair(2);
      else if (/pola środkowe|th5|th6/.test(t)) addPair(3);
      else if (/podstaw|th8|th10|podłopatkow/.test(t)) addPair(4);
      else addPair(4);
    } else {
      const both = /lewa i prawa|symetryczn|l\/p/.test(t);
      const right = both || /strona prawa|prawego|prawa/.test(t);
      const left = both || /strona lewa|lewego|lewa/.test(t);
      const addPair = (n) => {
        if (right) labels.add(`${n}P`);
        if (left) labels.add(`${n}L`);
        if (!left && !right) { labels.add(`${n}P`); labels.add(`${n}L`); }
      };
      if (/pola górne|ii przestrze|2\. pm/.test(t)) addPair(1);
      if (/pola środkowe|iv przestrze|4\. pm/.test(t)) addPair(2);
      if (/dolne boczne|pach|vi przestrze|v przestrze|6\. pm/.test(t)) addPair(3);
      if (!labels.size) addPair(1);
    }
  }
  if (!labels.size) {
    labels.add(view === "serce" ? "M" : view === "tyl" ? "4P" : "1P");
  }
  return { view, labels: [...labels] };
}

function fmtAudioTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function inferPhaseLabel(clip, isHeart) {
  if (isHeart) return "S1–S2";
  const t = `${clip?.label || ""} ${clip?.textDescription || ""}`.toLowerCase();
  if (/wydech/.test(t) && !/wdechowo-wydech/.test(t)) return "FAZA: WYDECH";
  if (/pod koniec wdechu|późny wdech/.test(t)) return "FAZA: PÓŹNY WDECH";
  if (/wdech/.test(t)) return "FAZA: WDECH";
  return "PĘTLA 8 S";
}

/** Komponent czystej bazy skóry v1 z interaktywnymi pinami (≥48×48 px) i etykietami P/L. */
function buildSkinMap({ view, activeLabels = [], correctLabels = [], interactive = true, compact = false, chipPrefix = "", onSelectPin, customChipText = null }) {
  const points = OSL_POINTS[view] || OSL_POINTS.przod;
  const isBack = view === "tyl";
  const leftSide = isBack ? "L · lewa" : "P · prawa";
  const rightSide = isBack ? "P · prawa" : "L · lewa";
  const imgSrc = isBack ? IMG_BACK : IMG_FRONT;
  const altText = isBack
    ? "Czysta baza anatomiczna klatki piersiowej — tył (perspektywa pacjenta: L po lewej, P po prawej)"
    : "Czysta baza anatomiczna klatki piersiowej — przód (perspektywa pacjenta: P po lewej, L po prawej)";

  const stage = h("div", { class: `osl-map-stage${compact ? " is-compact" : ""}`, "data-testid": "osl-map-stage", "data-view": view },
    h("span", { class: "osl-side-label left", "data-testid": "osl-side-left" }, leftSide),
    h("span", { class: "osl-side-label right", "data-testid": "osl-side-right" }, rightSide),
    h("img", { class: "osl-map-img", src: imgSrc, alt: altText, width: "800", height: "1120", draggable: "false" }),
    points.map((p) => {
      const isAct = activeLabels.includes(p.label);
      const isCor = correctLabels.includes(p.label);
      return h("button", {
        type: "button",
        class: `osl-pin${p.dashed ? " is-dashed" : ""}${isAct ? " is-active" : ""}${isCor ? " is-correct" : ""}`,
        style: { left: p.left, top: p.top },
        "aria-label": `${p.label} — ${p.name}`,
        "aria-pressed": isAct ? "true" : "false",
        "data-pin": p.label,
        "data-view": view,
        "data-testid": `osl-pin-${view}-${p.label}`,
        onclick: interactive && onSelectPin ? () => onSelectPin(p) : undefined,
      }, h("span", { class: "osl-pin-dot", "aria-hidden": "true" }, p.label));
    })
  );

  let chipText = customChipText;
  if (!chipText) {
    const activePts = points.filter((p) => activeLabels.includes(p.label));
    if (activePts.length === 1) chipText = `${chipPrefix}${activePts[0].name}`;
    else if (activePts.length > 1) chipText = `${chipPrefix}${activePts.map((p) => p.label).join(", ")} — ${activePts[0].detail}`;
    else chipText = "Dotknij punkt na klatce piersiowej";
  }

  return h("div", { class: "osl-map-card", "data-testid": "osl-map-card" },
    stage,
    h("div", { class: "osl-pin-chip", "data-testid": "osl-pin-chip" }, chipText));
}


/* ---------- 4 pola osłuchiwania płuc w Nauce (29.12.2026, decyzja Pawła) ---------- */
const F4_POS = { "szczyt-p": [1, 1], "szczyt-l": [2, 1], "podstawa-p": [1, 2], "podstawa-l": [2, 2] };
/** Jeden widok klatki (przód, czysta baza skóry) z 4 rozłącznymi polami. activeFields: pola wyróżnione; onSelect(field) dla pól klikalnych. */
function buildLungFieldsMap({ activeFields = [], interactive = true, compact = false, onSelect = null, chipText = null } = {}) {
  const stage = h("div", { class: `osl-map-stage f4-nauka${compact ? " is-compact" : ""}`, "data-testid": "osl-map-stage", "data-view": "pola4" },
    lungSideLabels({ overlay: true }),
    h("img", { class: "osl-map-img", src: IMG_FRONT, alt: "Czysta baza anatomiczna klatki piersiowej (perspektywa pacjenta: P po lewej, L po prawej)", width: "800", height: "1120", draggable: "false" }));
  const grid = h("div", { class: "f4-grid f4-grid-nauka", "data-testid": "f4-grid", role: interactive ? "group" : null, "aria-label": interactive ? "Pola osłuchiwania klatki piersiowej" : null });
  for (const f of FIELDS) {
    const [c, r] = F4_POS[f];
    const on = activeFields.includes(f);
    const side = f.endsWith("-p") ? "p" : "l";
    const level = f.startsWith("szczyt") ? "Szczyt" : "Podstawa";
    const attrs = { class: `f4-field${on ? " is-active" : ""}`, style: { gridColumn: String(c), gridRow: String(r) }, "data-field": f, "data-testid": `f4-field-${f}` };
    const kids = [h("span", { class: "f4-level" }, level), h("span", { class: "f4-side" }, SIDE_LABEL[side])];
    grid.append(interactive
      ? h("button", { type: "button", ...attrs, "aria-pressed": on ? "true" : "false", "aria-label": `${level}, ${side === "p" ? "strona prawa" : "strona lewa"} pacjenta`, onclick: onSelect ? () => onSelect(f) : undefined }, kids)
      : h("div", { ...attrs }, kids));
  }
  stage.append(grid);
  return h("div", { class: "osl-map-card", "data-testid": "osl-map-card" }, stage,
    chipText ? h("div", { class: "osl-pin-chip", "data-testid": "osl-pin-chip" }, chipText) : null);
}

/** Otwiera arkusz ze źródłem i licencją konkretnego nagrania. */
async function openClipLicenseSheet(clip) {
  let entry = null;
  try {
    const reg = await loadJSON(LIC_URL);
    entry = (reg.clips || []).find((c) => c.anonymousFile === clip.file) || null;
  } catch {}
  const m = openModal(
    h("div", { class: "stack" },
      h("h2", { class: "h2" }, "Źródło i licencja nagrania"),
      entry
        ? h("div", { class: "stack" },
            h("p", {}, h("b", {}, entry.phenomenon)),
            h("p", { class: "small" }, `Źródło: ${entry.sourceName}`),
            h("p", { class: "small" }, `Autorzy: ${entry.authors}`),
            h("p", { class: "small" }, "Licencja: ", h("a", { href: entry.licenseUrl, target: "_blank", rel: "noopener noreferrer" }, entry.license)),
            entry.changesApplied ? h("p", { class: "small muted" }, `Modyfikacje: ${entry.changesApplied}`) : null)
        : h("p", { class: "small" }, clip.attribution || "Nagranie ze zweryfikowanego zbioru naukowego (CC BY 4.0 / CC0)."),
      h("button", { class: "btn btn-outlined btn-block", onclick: () => { m.close(); go("#/nauka/osluchiwanie/licencje"); } }, "Wszystkie źródła i licencje nagrań"),
      h("button", { class: "btn btn-filled btn-block", onclick: () => m.close() }, "Zamknij")),
    { sheet: true, label: "Źródło i licencja nagrania" }
  );
}

/** Buduje odtwarzacz klipu audio (lub stan w_przygotowaniu dla file: null). */
function buildAudioPlayer(clip, { hideDescByDefault = false, isHeart = false, showCompare = false, compareNormalFile = null, onMirror = null, showLicenseLink = false, onRevealed = null } = {}) {
  if (!clip.file) {
    return h("div", { class: "osl-prep-box", "data-testid": "osl-clip-prep" },
      h("span", { class: "osl-prep-title" }, "Opis słowny · nagranie w przygotowaniu"),
      clip.label ? h("b", { class: "small" }, clip.label) : null,
      h("p", { class: "small", style: { lineHeight: 1.45 } }, clip.textDescription || "Opis kliniczny w przygotowaniu."));
  }

  let playing = false;
  let comparingNormal = false;
  let audioEl = null;
  let descVisible = !hideDescByDefault;

  const playIconWrap = h("span", { "aria-hidden": "true" }, icon("play"));
  const playBtn = h("button", {
    type: "button",
    class: "osl-play-btn",
    "aria-label": `Odtwórz nagranie: ${clip.label || "klip audio"}`,
    "aria-pressed": "false",
    "data-testid": "osl-play-btn",
  }, playIconWrap);

  const waveBars = WAVE_HEIGHTS.map((ht) => h("span", { style: { height: `${Math.round(ht * 0.24)}px` } }));
  const waveEl = h("div", { class: "osl-wave", "aria-hidden": "true" }, waveBars);
  const timeEl = h("span", { class: "tnum", "data-testid": "osl-audio-time" }, "0:00 / 0:08 · Pętla");
  const errEl = h("p", { class: "small", style: { color: "var(--error)", display: "none" } }, "");

  const descBox = h("div", {
    class: "osl-desc-box",
    "data-testid": "osl-text-desc",
    style: { display: descVisible ? "block" : "none" },
  },
    h("div", { class: "osl-desc-label" }, "Opis akustyczny"),
    h("p", {}, clip.textDescription || ""));

  const revealBtn = hideDescByDefault
    ? h("button", {
        type: "button",
        class: "osl-reveal-btn",
        "aria-expanded": "false",
        "data-testid": "osl-reveal-desc",
        onclick: () => {
          descVisible = !descVisible;
          descBox.style.display = descVisible ? "block" : "none";
          revealBtn.setAttribute("aria-expanded", String(descVisible));
          revealBtn.textContent = descVisible
            ? "Ukryj opis słowny"
            : "Pokaż opis słowny (bez dźwięku / dostępność)";
          if (descVisible && onRevealed) onRevealed();
        },
      }, "Pokaż opis słowny (bez dźwięku / dostępność)")
    : null;

  const setPlayingUi = (on) => {
    playing = on;
    playBtn.setAttribute("aria-pressed", String(on));
    playBtn.setAttribute("aria-label", on ? "Wstrzymaj nagranie" : `Odtwórz nagranie: ${clip.label || "klip audio"}`);
    playIconWrap.innerHTML = "";
    playIconWrap.appendChild(icon(on ? "pause" : "play"));
    waveEl.classList.toggle("is-playing", on);
    if (!on) {
      waveBars.forEach((b) => b.classList.remove("is-filled"));
    }
  };

  const currentSrc = () => AUDIO_BASE + (comparingNormal && compareNormalFile ? compareNormalFile : clip.file);

  const startPlayback = () => {
    stopActiveAudio();
    errEl.style.display = "none";
    const a = new Audio(currentSrc());
    a.loop = true;
    a.preload = "auto";
    audioEl = a;
    activeAudio = a;
    activeStopCb = () => setPlayingUi(false);

    a.addEventListener("timeupdate", () => {
      const dur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 8;
      const cur = a.currentTime || 0;
      timeEl.textContent = `${fmtAudioTime(cur)} / ${fmtAudioTime(dur)} · Pętla`;
      const ratio = Math.min(1, cur / dur);
      const filled = Math.round(ratio * waveBars.length);
      waveBars.forEach((b, idx) => b.classList.toggle("is-filled", idx < filled));
    });
    a.addEventListener("error", () => {
      stopActiveAudio();
      errEl.textContent = "Nie udało się odtworzyć nagrania — poniżej pokazano opis słowny.";
      errEl.style.display = "block";
      descVisible = true;
      descBox.style.display = "block";
      if (revealBtn) revealBtn.style.display = "none";
    });
    setPlayingUi(true);
    const p = a.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        stopActiveAudio();
        errEl.textContent = "Przeglądarka wstrzymała dźwięk — dotknij ponownie lub skorzystaj z opisu słownego.";
        errEl.style.display = "block";
        descVisible = true;
        descBox.style.display = "block";
      });
    }
  };

  playBtn.addEventListener("click", () => {
    if (playing) stopActiveAudio();
    else startPlayback();
  });

  const compareBtn = showCompare && compareNormalFile
    ? h("button", {
        type: "button",
        class: "osl-pill-btn",
        "aria-pressed": "false",
        "data-testid": "osl-compare-normal",
        onclick: () => {
          comparingNormal = !comparingNormal;
          compareBtn.setAttribute("aria-pressed", String(comparingNormal));
          compareBtn.textContent = comparingNormal ? "Wróć do nagrania lekcji" : "Porównaj z normą";
          if (playing) startPlayback();
        },
      }, "Porównaj z normą")
    : null;

  const mirrorBtn = onMirror
    ? h("button", {
        type: "button",
        class: "osl-pill-btn",
        "data-testid": "osl-mirror-pl",
        onclick: () => onMirror(),
      }, "P ↔ L")
    : null;

  const card = h("div", { class: "osl-player-card", "data-testid": "osl-audio-player", "data-audio-file": clip.file },
    clip.label
      ? h("div", { class: "row" },
          h("b", { class: "small grow" }, clip.label),
          h("span", { class: "osl-phase-pill" }, "Zalecane słuchawki"))
      : null,
    h("div", { class: "osl-player-row" }, playBtn, waveEl),
    h("div", { class: "osl-player-meta" },
      timeEl,
      h("span", { class: "osl-phase-pill" }, inferPhaseLabel(clip, isHeart))),
    errEl,
    (compareBtn || mirrorBtn) ? h("div", { class: "osl-player-actions" }, compareBtn, mirrorBtn) : null,
    revealBtn,
    descBox,
    showLicenseLink
      ? h("div", { class: "osl-player-meta", style: { paddingTop: "2px" } },
          h("button", { type: "button", class: "osl-link-btn", style: { minHeight: "36px", fontSize: "var(--fs-xs)" }, onclick: () => openClipLicenseSheet(clip), "data-testid": "osl-clip-license" }, "Źródło i licencja nagrania"),
          h("span", {}, "Zalecane słuchawki"))
      : null);

  card._revealDesc = () => {
    descVisible = true;
    descBox.style.display = "block";
    if (revealBtn) {
      revealBtn.setAttribute("aria-expanded", "true");
      revealBtn.textContent = "Ukryj opis słowny";
    }
  };

  return card;
}

/* ==================== EKRAN 1: GŁÓWNY MODUŁU OSŁUCHIWANIE ==================== */
export async function osluchiwanieHomeScreen() {
  stopActiveAudio();
  runtime.inSession = false;
  const data = await loadJSON(DATA_URL);
  const lessons = data.lessons || [];
  const state = getState();

  let activeSection = "pluca"; // "pluca" | "serce"
  const container = h("div", { class: "stack" });

  function renderBody() {
    container.innerHTML = "";
    const filtered = lessons.filter((l) => lessonSection(l) === activeSection);
    const doneInSection = filtered.filter((l) => isOslLessonDone(l.id, state)).length;
    const pct = filtered.length ? Math.round((doneInSection / filtered.length) * 100) : 0;
    const firstUndone = filtered.find((l) => !isOslLessonDone(l.id, state));

    const segPluca = h("button", {
      type: "button",
      class: "osl-seg-btn",
      "aria-pressed": activeSection === "pluca" ? "true" : "false",
      "data-testid": "osl-tab-pluca",
      onclick: () => { activeSection = "pluca"; renderBody(); },
    }, activeSection === "pluca" ? "✓ Płuca (6)" : "Płuca (6)");

    const segSerce = h("button", {
      type: "button",
      class: "osl-seg-btn",
      "aria-pressed": activeSection === "serce" ? "true" : "false",
      "data-testid": "osl-tab-serce",
      onclick: () => { activeSection = "serce"; renderBody(); },
    }, activeSection === "serce" ? "✓ Serce · A–M (2)" : "Serce · A–M (2)");

    const listEl = h("div", { class: "osl-lesson-list", "data-testid": "osl-lesson-list" },
      filtered.map((lesson) => {
        const idx = lessons.indexOf(lesson) + 1;
        const done = isOslLessonDone(lesson.id, state);
        const isCurrent = !done && firstUndone && firstUndone.id === lesson.id;
        const stats = lessonClipStats(lesson);
        const qCount = (lesson.quizzes || []).filter((q) => q && q.active !== false).length;

        const audioMeta = stats.playable > 0 && stats.prep > 0
          ? h("span", { class: "osl-chip-prep" }, "Część nagrań w przygotowaniu")
          : stats.playable > 0
            ? h("span", {}, `Audio · ${stats.playable} ${plural(stats.playable, "klip", "klipy", "klipów")}`)
            : h("span", { class: "osl-chip-prep" }, "Opis słowny · nagrania w przygotowaniu");

        return h("a", {
          class: `osl-lesson-item${isCurrent ? " is-current" : ""}`,
          href: `#/nauka/osluchiwanie/lekcja/${lesson.id}`,
          "data-testid": `osl-lesson-${idx}`,
        },
          h("span", { class: `osl-lesson-badge${done ? " is-done" : isCurrent ? " is-current" : ""}`, "aria-hidden": "true" },
            done ? icon("check") : isCurrent ? icon("play") : String(idx)),
          h("span", { class: "grow" },
            h("b", { style: { display: "block", fontSize: "var(--fs-small)", lineHeight: 1.35 } }, `${idx}. ${cleanLessonTitle(lesson.title)}`),
            h("span", { class: "osl-lesson-meta" },
              audioMeta,
              done ? h("span", { class: "osl-chip-done" }, "Ukończono") : isCurrent ? h("span", {}, "W toku") : null,
              h("span", {}, `${qCount} ${plural(qCount, "pytanie", "pytania", "pytań")}`))),
          h("span", { class: "chev", "aria-hidden": "true" }, icon("chev")));
      }));

    container.append(
      bannerEl(),
      h("section", { class: "osl-headphones-card", "data-testid": "osl-headphones-card" },
        h("span", { class: "osl-headphones-ico", "aria-hidden": "true" }, icon("volume")),
        h("div", { class: "grow" },
          h("b", { style: { display: "block", fontSize: "var(--fs-small)" } }, "Zalecane słuchawki"),
          h("p", { style: { fontSize: "var(--fs-xs)", opacity: 0.9 } }, "Głośnik słabo przenosi niskie tony płuc i serca.")),
        h("button", { type: "button", class: "osl-test-btn", onclick: playSoundTest, "data-testid": "osl-sound-test" }, "Test dźwięku")),
      h("div", { class: "osl-segmented", role: "group", "aria-label": "Wybór sekcji osłuchiwania" }, segPluca, segSerce),
      h("div", { class: "stack", style: { gap: "6px" } },
        h("div", { class: "row", style: { fontSize: "var(--fs-xs)" } },
          h("span", { class: "grow muted" }, `Postęp sekcji ${activeSection === "pluca" ? "Płuca" : "Serce"} (${lessons.length} lekcji łącznie)`),
          h("b", { class: "tnum" }, `${doneInSection} / ${filtered.length} lekcji (${pct}%)`)),
        h("div", { class: "bar bls" }, h("i", { style: { width: `${pct}%` } }))),
      listEl,
      h("div", { class: "osl-footer-bar" },
        h("a", { href: "#/nauka/osluchiwanie/licencje", class: "osl-link-btn", "data-testid": "osl-licenses-link" }, "Źródła i licencje nagrań"),
        h("span", { class: "small muted" }, APP_NAME_TM)),
      disclaimerEl()
    );
  }

  renderBody();

  return h("div", { class: "screen has-nav", "data-screen": "nauka-osluchiwanie" },
    h("header", { class: "topbar back" },
      h("button", { class: "icon-btn", "aria-label": "Wstecz do Nauki", onclick: () => back("#/nauka"), "data-testid": "back" }, icon("back")),
      h("h1", {}, "Osłuchiwanie"),
      h("span", { class: "osl-offline-pill", "data-testid": "osl-offline-pill" }, "Offline ✓")),
    h("main", { id: "main", class: "content", tabindex: "-1" }, container),
    navbar("nauka")
  );
}

/* ==================== EKRAN 2 i 3: LEKCJA (PŁUCA PRZÓD/TYŁ, SERCE A–M) ==================== */
/**
 * Deterministyczne mapowanie klip → widok + pin, na podstawie etykiety klipu (label) z nauka-osluchiwanie-v1.json.
 * Klucz: "<lekcja>|<label>". Gdy etykieta nie wskazuje miejsca (np. „Pacjent A”), użyto punktu z auscultationPoints pytania.
 */
const CLIP_PINS = {
  "l1|Podstawa płuca prawego, tył": ["tyl", "4P"],
  "l1|Punkt A — pole górne prawe, tył": ["tyl", "2P"],
  "l1|Punkt B — podstawa płuca prawego, tył": ["tyl", "4P"],
  "l2|Pole górne lewe, tył": ["tyl", "2L"],
  "l2|Pacjent A — świsty wydechowe": ["tyl", "4L"],
  "l2|Pacjent B — świsty wdechowo-wydechowe": ["tyl", "4L"],
  "l2|Zjawisko: „cicha klatka piersiowa” (próbka w przygotowaniu)": ["przod", "1P"],
  "l3|Zjawisko: furczenia (próbka w przygotowaniu)": ["przod", "2P"],
  "l3|Zjawisko A — stridor wdechowy nad krtanią (próbka w przygotowaniu)": ["przod", "K"],
  "l3|Nagranie B — świsty wydechowe nad płucami": ["tyl", "2L"],
  "l3|Zjawisko: stridor wdechowy (próbka w przygotowaniu)": ["przod", "K"],
  "l3|Zjawisko: głośny stridor wdechowy w obrzęku krtani (próbka w przygotowaniu)": ["przod", "K"],
  "l3|Zjawisko: stridor wdechowy spoczynkowy u dziecka (próbka w przygotowaniu)": ["przod", "K"],
  "l4|Podstawa płuca prawego, tył": ["tyl", "4P"],
  "l4|Punkt A — pole górne prawe, tył": ["tyl", "2P"],
  "l4|Punkt A — pole środkowe prawe, tył": ["tyl", "3P"],
  "l4|Punkt B — podstawa lewa, tył": ["tyl", "4L"],
  "l4|Podstawa płuca, tył — obraz mieszany": ["tyl", "4P"],
  "l5|Strona lewa — prawidłowy szmer pęcherzykowy": ["przod", "1L"],
  "l5|Strona prawa — zniesienie szmeru (próbka w przygotowaniu)": ["przod", "1P"],
  "l5|Zjawisko: zniesienie szmeru po stronie prawej przed odbarczeniem (próbka w przygotowaniu)": ["przod", "3P"],
  "l5|Zjawisko: ściszenie szmeru u podstawy z wypukiem stłumionym (próbka w przygotowaniu)": ["tyl", "4L"],
  "l5|Zjawisko: tarcie opłucnowe (próbka w przygotowaniu)": ["przod", "3P"],
  "l5|Zjawisko: różnicowanie tarcia opłucnowego i osierdziowego (próbka w przygotowaniu)": ["przod", "2L"],
  "l6|Wzorzec prawidłowego szmeru wentylacji nad polem płucnym": ["przod", "1P"],
  "l6|Pacha lewa — ściszenie/brak szmeru (próbka w przygotowaniu)": ["przod", "3L"],
  "l6|Wzorzec symetrycznego szmeru płucnego (uzupełnienie EtCO2)": ["przod", "1L"],
  "l6|Ponowne osłuchanie po nebulizacji — wyraźne świsty wydechowe": ["tyl", "2P"],
  "l7|Prawidłowe tony serca (~70/min)": ["serce", "M"],
  "l7|Zjawisko B — niemiarowość zupełna (próbka w przygotowaniu)": ["serce", "M"],
  "l8|Zjawisko: szorstki szmer skurczowy w stenozie aortalnej (próbka w przygotowaniu)": ["serce", "A"],
  "l8|Płuca — zachowany, symetryczny szmer pęcherzykowy": ["przod", "1P"],
  "l8|Serce — ściszone, głuche tony (próbka w przygotowaniu)": ["serce", "T"],
  "l8|Wzorzec prawidłowych tonów S1–S2 do porównania": ["serce", "M"],
  "l8|Zjawisko: rytm cwałowy S3 (próbka w przygotowaniu)": ["serce", "M"],
  "l8|Zjawisko: tarcie osierdziowe (próbka w przygotowaniu)": ["serce", "E"],
};

export function clipTarget(lessonId, clip, isHeart) {
  const t = CLIP_PINS[lessonId + "|" + (clip?.label || "")];
  if (t) return { view: t[0], pin: t[1] };
  const r = resolvePointsFromJson(clip?._points || [], isHeart);
  return { view: r.view, pin: r.labels[0] };
}

export async function osluchiwanieLessonScreen(lessonId) {
  stopActiveAudio();
  runtime.inSession = false;
  const data = await loadJSON(DATA_URL);
  const lessons = data.lessons || [];
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) return go("#/nauka/osluchiwanie");

  const lessonIdx = lessons.indexOf(lesson) + 1;
  const isHeart = lessonSection(lesson) === "serce";
  const clips = isHeart ? collectLessonClips(lesson) : collectLungLessonClips(lesson);
  const targets = clips.map((c) => isHeart ? clipTarget(lesson.id, c, isHeart) : { view: c._view, pin: c._pin });

  let selectedClipIdx = 0;
  let currentView = targets[0]?.view || (isHeart ? "serce" : "przod");
  let activePin = targets[0]?.pin || OSL_POINTS[currentView][0].label;

  const mapMount = h("div", {});
  const playerMount = h("div", {});

  const findClipFor = (view, pin) => targets.findIndex((t) => t.view === view && t.pin === pin);

  function selectClip(idx) {
    selectedClipIdx = idx;
    if (isHeart) lungMode = targets[idx].view !== "serce";
    if (clipField(idx) !== NAUKA_OUTSIDE) outsideSel = false;
    emptyField = null;
    playerMount.hidden = false;
    currentView = targets[idx].view;
    activePin = targets[idx].pin;
    renderMap();
    renderPlayer();
  }

  function selectPin(view, pin) {
    const idx = findClipFor(view, pin);
    if (idx >= 0 && idx !== selectedClipIdx) { selectClip(idx); return; }
    currentView = view;
    activePin = pin;
    renderMap();
  }

  const clipField = (i) => naukaFieldOfPin(targets[i].view, targets[i].pin);
  const lessonHasLung = !isHeart || targets.some((t) => t.view !== "serce");
  let lungMode = !isHeart; // lekcje płuc: zawsze 4 pola; lekcje serca: ognisko serca albo 4 pola dla klipu płucnego
  let outsideSel = false; // wybrany klip krtani/tchawicy (poza polami płuc)
  let emptyField = null; // dotknięte pole bez nagrań w tej lekcji (zaznaczone, bez zmiany klipu)

  const displayLabel = (i) => {
    const c = clips[i];
    if (c._displayLabel) return c._displayLabel;
    const f = clipField(i);
    if (f === null) return c.label || "Nagranie " + (i + 1);
    const group = clips.map((_, j) => j).filter((j) => clipField(j) === f);
    return fieldClipLabels(f, group.map((j) => ({ hasAudio: Boolean(clips[j].file) })))[group.indexOf(i)];
  };

  function renderLungLessonMap() {
    const f = clipField(selectedClipIdx);
    const active = emptyField ? [emptyField] : (!outsideSel && FIELDS.includes(f) ? [f] : []);
    const inField = FIELDS.includes(f) ? clips.map((c, i) => i).filter((i) => clipField(i) === f) : [];
    const outside = clips.map((c, i) => i).filter((i) => clipField(i) === NAUKA_OUTSIDE);
    const countText = (n) => n + " " + plural(n, "nagranie lub opis", "nagrania lub opisy", "nagrań lub opisów") + " w tej lekcji";
    let chip;
    if (emptyField) chip = FIELD_LABEL[emptyField] + ": " + countText(0);
    else if (outsideSel || f === NAUKA_OUTSIDE) chip = "Krtań i tchawica (poza polami płuc): " + countText(outside.length);
    else if (FIELDS.includes(f)) chip = FIELD_LABEL[f] + ": " + countText(inField.length);
    else chip = "Dotknij pola klatki piersiowej";
    const map = buildLungFieldsMap({ activeFields: active, interactive: true, chipText: chip, onSelect: (fld) => {
      const current = clipField(selectedClipIdx) === fld && !emptyField && !outsideSel;
      outsideSel = false;
      const idx = clips.findIndex((c, i) => clipField(i) === fld);
      if (current) { renderMap(); }
      else if (idx >= 0) { emptyField = null; selectClip(idx); }
      else { emptyField = fld; stopActiveAudio(); playerMount.hidden = true; renderMap(); }
    } });
    map.querySelector("[data-testid=osl-map-stage]")?.setAttribute("data-active-field", active[0] || "");
    const chipButton = (i, prefix) => h("button", {
      type: "button", class: "osl-clip-tab",
      "aria-pressed": i === selectedClipIdx ? "true" : "false",
      "data-testid": prefix + i,
      "data-source": (clips[i]._sources || []).map((x) => x.source).join(","),
      "data-content-key": clipUniqueKey(clips[i]),
      onclick: () => selectClip(i),
    }, displayLabel(i));
    const fieldClips = !emptyField && !outsideSel && FIELDS.includes(f) && inField.length > 0
      ? h("div", { class: "osl-clip-tabs f4-field-clips", role: "group", "aria-label": "Nagrania i opisy tego pola", "data-testid": "f4-field-clips" },
          inField.map((i) => chipButton(i, "f4-field-clip-")))
      : null;
    const outsideRow = outside.length
      ? h("div", { class: "osl-clip-tabs f4-outside", role: "group", "aria-label": "Nagrania spoza pól płuc", "data-testid": "f4-outside" },
          outside.map((i) => chipButton(i, "f4-outside-clip-")))
      : null;
    const toHeart = isHeart
      ? h("div", { class: "osl-segmented", role: "group", "aria-label": "Widok osłuchiwania" }, h("button", { type: "button", class: "osl-seg-btn", "data-testid": "osl-view-serce", onclick: () => { const idx = targets.findIndex((t) => t.view === "serce"); lungMode = false; if (idx >= 0) selectClip(idx); else renderMap(); } }, "Serce (A–M)"))
      : null;
    mapMount.append(h("div", { class: "stack", style: { gap: "10px" } }, toHeart, map, fieldClips, outsideRow));
  }

  function renderMap() {
    mapMount.innerHTML = "";
    if (lungMode) { renderLungLessonMap(); return; }
    const pts = OSL_POINTS[currentView] || OSL_POINTS.przod;
    if (!pts.some((p) => p.label === activePin)) activePin = pts[0].label;
    const map = buildSkinMap({ view: currentView, activeLabels: [activePin], interactive: true, onSelectPin: (p) => selectPin(currentView, p.label) });
    map.querySelector("[data-testid=osl-map-stage]")?.setAttribute("data-active-pin", activePin);
    const toLungs = lessonHasLung
      ? h("button", { type: "button", class: "osl-seg-btn", "data-testid": "osl-view-pluca", onclick: () => { const idx = targets.findIndex((t) => t.view !== "serce"); lungMode = true; if (idx >= 0) selectClip(idx); else renderMap(); } }, "Płuca · 4 pola")
      : null;
    mapMount.append(h("div", { class: "stack", style: { gap: "10px" } }, toLungs ? h("div", { class: "osl-segmented", role: "group", "aria-label": "Widok osłuchiwania" }, toLungs) : null, map));
  }

  function renderPlayer() {
    stopActiveAudio();
    playerMount.innerHTML = "";
    if (!clips.length) return;
    const clip = clips[selectedClipIdx] || clips[0];
    const normalRef = isHeart ? "audio/serce-norma-01.m4a" : "audio/pluca-norma-01.m4a";
    // W widoku 4 pól jedyna lista chipów jest przy wybranym polu; ogólna lista dublowała klipy i pokazywała inne pola.
    const clipTabs = !lungMode && clips.length > 1
      ? h("div", { class: "osl-clip-tabs", role: "group", "aria-label": "Wybór nagrania w lekcji" },
          clips.map((c, idx) => h("button", {
            type: "button", class: "osl-clip-tab",
            "aria-pressed": idx === selectedClipIdx ? "true" : "false",
            "data-testid": "osl-clip-tab-" + idx,
            onclick: () => selectClip(idx),
          }, isHeart ? displayLabel(idx) : (c.label || "Nagranie " + (idx + 1)))))
      : null;
    const mirrorHandler = () => {
      if (lungMode) {
        const f = clipField(selectedClipIdx);
        if (FIELDS.includes(f)) {
          const mirror = f.slice(0, -1) + (f.endsWith("p") ? "l" : "p");
          const idx = clips.findIndex((c, i) => clipField(i) === mirror);
          if (idx >= 0) selectClip(idx);
          else snackbar("Druga strona nie ma nagrania ani opisu w tym polu w tej lekcji.");
        } else snackbar("Nagranie dotyczy okolicy krtani i tchawicy.");
        return;
      }
      const cur = (OSL_POINTS[currentView] || []).find((p) => p.label === activePin);
      if (cur && cur.mirror) selectPin(currentView, cur.mirror);
      else snackbar("Ten punkt leży w linii środkowej lub należy do ognisk serca (A–M).");
    };
    const shownClip = clipField(selectedClipIdx) !== null ? { ...clip, label: displayLabel(selectedClipIdx) } : clip;
    const player = clip.file
      ? buildAudioPlayer(shownClip, { hideDescByDefault: false, isHeart, showCompare: clip.file !== normalRef, compareNormalFile: normalRef, onMirror: mirrorHandler, showLicenseLink: true })
      : buildAudioPlayer(shownClip, {});
    player.setAttribute("data-active-clip", String(selectedClipIdx));
    player.setAttribute("data-clip-label", shownClip.label || "");
    playerMount.append(h("div", { class: "stack", style: { gap: "10px" } }, clipTabs, player));
  }

  renderMap();
  renderPlayer();

  const theoryBlock = (lesson.sections && lesson.sections.length)
    ? h("details", { class: "osl-theory-details", "data-testid": "osl-theory-details" },
        h("summary", {}, "Materiał teoretyczny lekcji (" + lesson.sections.length + " " + plural(lesson.sections.length, "sekcja", "sekcje", "sekcji") + ")"),
        h("div", { class: "osl-theory-body" },
          lesson.summary ? h("p", { style: { fontWeight: 600 } }, lesson.summary) : null,
          lesson.sections.map((sec) => h("section", {}, h("h3", {}, sec.heading), (sec.paragraphs || []).map((par) => h("p", { style: { marginTop: "4px" } }, par))))))
    : null;

  const qCount = (lesson.quizzes || []).filter((q) => q && q.active !== false).length;
  return subScreen("nauka-osluchiwanie-lekcja", cleanLessonTitle(lesson.title), [
      bannerEl(), mapMount, playerMount, theoryBlock,
      h("a", { class: "osl-cta", href: "#/nauka/osluchiwanie/pytania/" + lesson.id, "data-testid": "osl-start-quiz" }, "Przejdź do pytań (" + qCount + ") →"),
      disclaimerEl(),
    ],
    { backTo: "#/nauka/osluchiwanie", actions: [h("span", { class: "osl-lesson-pill", "data-testid": "osl-lesson-pill" }, "Lekcja " + lessonIdx + "/" + lessons.length)] });
}

/* ==================== EKRAN 4: PYTANIA (4 TYPY) + PODSUMOWANIE LEKCJI ==================== */
function quizLungFields(q, isHeart, lessonId, qIdx) {
  const fields = new Set();
  let outside = false;
  for (const ap of q.auscultationPoints || []) {
    // Alternatywne miejsce odbarczenia nie zmienia miejsca, w którym osłuchano dźwięk.
    const primary = { ...ap, point: String(ap.point || "").replace(/\s*\(alternatywnie[^)]*\)/gi, "") };
    let r = resolvePointsFromJson([primary], isHeart);
    if (!isHeart && r.view === "serce" && /płuc|pola górne|pola środkowe|pola dolne/i.test(primary.point)) {
      r = resolvePointsFromJson([{ ...primary, point: primary.point.replace(/okolica przedsercowa|przedsercow\w*/gi, "") }], false);
    }
    for (const lab of r.labels || []) {
      const f = naukaFieldOfPin(r.view, lab);
      if (FIELDS.includes(f)) fields.add(f);
      if (f === NAUKA_OUTSIDE) outside = true;
    }
  }
  if (!isHeart && lessonId === "l6" && qIdx === 2) {
    // 5-punktowe osłuchiwanie: pola górne i dolne boczne obu stron (opis w pytaniu 1 tej lekcji).
    for (const pin of NAUKA_CLIP_PINS["l6|3|1"].pins) {
      const [view, lab] = pin.split("|");
      fields.add(naukaFieldOfPin(view, lab));
    }
  }
  return { fields: FIELDS.filter((f) => fields.has(f)), outside };
}

export async function osluchiwanieQuizScreen(lessonId) {
  stopActiveAudio();
  runtime.inSession = true;
  const data = await loadJSON(DATA_URL);
  const lessons = data.lessons || [];
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson) { runtime.inSession = false; return go("#/nauka/osluchiwanie"); }

  const lessonIdx = lessons.indexOf(lesson);
  const isHeart = lessonSection(lesson) === "serce";
  const originalQuestions = lesson.quizzes || [];
  const prepareQuestions = () => drawQuestions(
    originalQuestions.map((item, originalIndex) => ({
      item, originalIndex,
      id: item.id != null ? String(item.id) : lesson.id + "-p" + (originalIndex + 1),
      // Ten sam tekst przy innym nagraniu może oznaczać inne zadanie.
      text: String(item.question || "") + " " + (item.audioClips || []).map((c) => c.file || c.label || "").join(" "),
    })),
    Infinity,
  );
  let ordered = prepareQuestions();
  let questions = ordered.map((x) => x.item);

  let qIdx = 0;
  let score = 0;
  let selectedKey = null;
  let checked = false;
  let userPickedPin = null;

  const topTitle = h("h1", {}, `Pytanie 1 z ${questions.length}`);
  const topPill = h("span", { class: "osl-lesson-pill", "data-testid": "osl-q-type-pill" }, "");
  const body = h("div", { class: "stack" });

  function renderQuestion() {
    stopActiveAudio();
    body.innerHTML = "";

    if (qIdx >= questions.length) {
      renderSummary();
      return;
    }

    const q = questions[qIdx];
    const originalIndex = ordered[qIdx].originalIndex;
    selectedKey = null;
    checked = false;
    userPickedPin = null;

    topTitle.textContent = `Pytanie ${qIdx + 1} z ${questions.length}`;
    const typeName = TYPE_LABEL[q.questionType] || "Pytanie";
    topPill.textContent = `${isHeart ? "Serce" : "Płuca"} · ${typeName}`;

    const pct = Math.round(((qIdx + 1) / questions.length) * 100);
    let resolved = resolvePointsFromJson(q.auscultationPoints || [], isHeart);
    // Lekcje płuc: pytanie o pola płuc zawsze na 4 polach (np. l5, pole środkowe płuca w okolicy przedsercowej).
    if (!isHeart && resolved.view === "serce" && (q.auscultationPoints || []).some((ap) => /płuc|pola górne|pola środkowe|pola dolne/i.test(String(ap.point || "")))) {
      resolved = { ...resolved, view: "przod" };
    }
    const isPointQuestion = q.questionType === "wskaz_punkt";

    const mapWrap = h("div", {});
    const renderQMap = () => {
      mapWrap.innerHTML = "";
      if (resolved.view !== "serce") {
        // Osłuchiwanie płuc: 4 pola; każdy punkt pytania jest przeliczany w swoim własnym widoku.
        const { fields, outside } = quizLungFields(q, isHeart, lesson.id, originalIndex);
        const chipParts = [...fields.map((f) => FIELD_LABEL[f]), ...(outside ? ["Krtań i tchawica"] : [])];
        const chip = chipParts.join(" · ") || null;
        mapWrap.append(buildLungFieldsMap({ activeFields: fields, interactive: false, compact: true, chipText: chip || (outside ? "Okolica krtani i tchawicy (poza polami płuc)" : null) }));
        return;
      }
      if (isPointQuestion) {
        mapWrap.append(buildSkinMap({
          view: resolved.view,
          activeLabels: userPickedPin ? [userPickedPin] : [],
          correctLabels: checked ? resolved.labels : [],
          interactive: !checked,
          compact: true,
          chipPrefix: "Wybrano: ",
          customChipText: !userPickedPin && !checked ? "Wskaż punkt na klatce piersiowej (opcjonalnie podgląd) i wybierz odpowiedź poniżej" : null,
          onSelectPin: (p) => {
            userPickedPin = p.label;
            renderQMap();
          },
        }));
      } else {
        const customChip = (q.auscultationPoints || []).map((ap) => ap.point).join(" · ");
        mapWrap.append(buildSkinMap({
          view: resolved.view,
          activeLabels: resolved.labels,
          interactive: false,
          compact: true,
          customChipText: customChip || null,
        }));
      }
    };
    renderQMap();

    // Odtwarzacze klipów z domyślnie ukrytym opisem słownym (dla nagrań z plikiem)
    const quizLabels = (q.audioClips || []).map((clip) => clip.label);
    const byField = new Map();
    (q.audioClips || []).forEach((clip, ci) => {
      const entry = !isHeart ? NAUKA_CLIP_PINS[lesson.id + "|" + (originalIndex + 1) + "|" + (ci + 1)] : null;
      let fs;
      if (entry) fs = [...new Set(entry.pins.map((x) => naukaFieldOfPin(...x.split("|"))))];
      else {
        const t = clipTarget(lesson.id, { ...clip, _points: q.auscultationPoints || [] }, isHeart);
        const f = naukaFieldOfPin(t.view, t.pin);
        fs = f === null ? [] : [f];
      }
      if (!fs.length) return;
      const titleKey = fs.join(",");
      if (!byField.has(titleKey)) byField.set(titleKey, []);
      byField.get(titleKey).push(ci);
    });
    for (const [key, indices] of byField) {
      const fs = key.split(",");
      const clipsQ = (q.audioClips || []);
      const labels = fieldClipLabels(fs[0], indices.map((ci) => ({ hasAudio: Boolean(clipsQ[ci].file) })));
      indices.forEach((ci, j) => {
        const title = fs.map((f) => f === NAUKA_OUTSIDE ? "Krtań i tchawica" : FIELD_LABEL[f]).join(", ");
        quizLabels[ci] = title + labels[j].slice(labels[j].lastIndexOf(" – "));
      });
    }
    let quizPlayerIdx = 0;
    const players = (q.audioClips || []).map((original) => {
      const ci = quizPlayerIdx++;
      const generated = quizLabels[ci];
      const ab = (q.audioClips || []).length > 1 && generated !== original.label ? String.fromCharCode(65 + ci) + " · " : "";
      const clip = { ...original, label: ab + generated };
      return buildAudioPlayer(clip, {
        hideDescByDefault: clip.textDescriptionHiddenByDefault !== false,
        isHeart,
        showCompare: false,
        showLicenseLink: false,
      });
    });

    // Tasowanie opcji Fisher–Yates przy każdym wyświetleniu (ocenianie po kluczu opt.key)
    const shuffledOptions = shuffle(q.options || []);
    const letters = ["A", "B", "C", "D", "E", "F"];
    const feedbackSlot = h("div", {});
    let ctaBtn;

    const optButtons = shuffledOptions.map((opt, idx) => {
      const btn = h("button", {
        type: "button",
        class: "osl-opt",
        "aria-pressed": "false",
        "data-opt-key": opt.key,
        "data-testid": `osl-opt-${idx}`,
        onclick: () => {
          if (checked) return;
          selectedKey = opt.key;
          optButtons.forEach((b) => {
            const on = b.dataset.optKey === selectedKey;
            b.classList.toggle("is-selected", on);
            b.setAttribute("aria-pressed", String(on));
          });
          ctaBtn.disabled = false;
        },
      },
        h("span", { class: "osl-opt-letter", "aria-hidden": "true" }, letters[idx] || String(idx + 1)),
        h("span", { class: "grow" }, opt.text));
      return btn;
    });

    ctaBtn = h("button", {
      type: "button",
      class: "osl-cta",
      disabled: true,
      "data-testid": "osl-check-btn",
      onclick: () => {
        if (!checked) {
          if (!selectedKey) return;
          checked = true;
          const isOk = selectedKey === q.correct;
          if (isOk) score += 1;

          optButtons.forEach((b) => {
            b.disabled = true;
            const k = b.dataset.optKey;
            if (k === q.correct) b.classList.add("is-correct");
            else if (k === selectedKey && !isOk) b.classList.add("is-wrong");
          });

          // Automatycznie odsłoń opisy słowne po odpowiedzi
          players.forEach((pl) => { if (typeof pl._revealDesc === "function") pl._revealDesc(); });
          if (isPointQuestion) renderQMap();

          feedbackSlot.innerHTML = "";
          feedbackSlot.append(
            h("div", { class: `osl-feedback ${isOk ? "is-ok" : "is-err"}`, role: "status", "data-testid": "osl-feedback" },
              h("b", {}, isOk ? "Poprawna odpowiedź" : "Niepoprawna odpowiedź"),
              h("p", { class: "small" }, q.explanation || ""))
          );

          ctaBtn.textContent = qIdx + 1 < questions.length ? "Następne pytanie →" : "Podsumowanie lekcji →";
          ctaBtn.setAttribute("data-testid", "osl-next-btn");
          ctaBtn.disabled = false;
        } else {
          qIdx += 1;
          renderQuestion();
        }
      },
    }, "Sprawdź odpowiedź");

    body.append(
      h("div", { class: "osl-q-progress" }, h("i", { style: { width: `${pct}%` } })),
      bannerEl(),
      h("p", { style: { fontWeight: 700, fontSize: "var(--fs-body)", lineHeight: 1.4 }, "data-testid": "osl-question-text" }, q.question),
      mapWrap,
      players.length ? h("div", { class: "stack", style: { gap: "10px" } }, players) : null,
      h("div", { class: "osl-options", role: "group", "aria-label": "Odpowiedzi do wyboru", "data-testid": "osl-options" }, optButtons),
      feedbackSlot,
      ctaBtn,
      disclaimerEl()
    );
  }

  function renderSummary() {
    runtime.inSession = false;
    stopActiveAudio();
    const total = questions.length;
    const pct = total ? Math.round((score / total) * 100) : 0;

    updateState((s) => {
      s.lessons = s.lessons || {};
      s.lessons[oslLessonKey(lesson.id)] = "done";
      s.osluchiwanie = s.osluchiwanie || {};
      s.osluchiwanie[lesson.id] = { score, total, at: new Date().toISOString() };
    });
    markActiveToday();

    topTitle.textContent = "Podsumowanie lekcji";
    topPill.textContent = `Lekcja ${lessonIdx + 1}/${lessons.length}`;

    const nextLesson = lessons[lessonIdx + 1] || null;

    body.append(
      bannerEl(),
      h("section", { class: "card stack", style: { textAlign: "center", padding: "20px 16px" }, "data-testid": "osl-summary-card" },
        h("span", { style: { color: "var(--poprawna-main)", display: "inline-grid", placeItems: "center", margin: "0 auto" } }, icon("checkCircle", "ico-lg")),
        h("h2", { class: "h2" }, "Lekcja ukończona"),
        h("p", { class: "small muted" }, cleanLessonTitle(lesson.title)),
        h("p", { style: { fontSize: "var(--fs-display)", fontWeight: 800 }, class: "tnum", "data-testid": "osl-summary-score" }, `${score} / ${total}`),
        h("p", { class: "small" }, `Wynik: ${pct}% · Postęp zapisano na urządzeniu.`)),
      nextLesson
        ? h("a", { class: "osl-cta", href: `#/nauka/osluchiwanie/lekcja/${nextLesson.id}`, "data-testid": "osl-next-lesson" }, `Następna lekcja (${lessonIdx + 2}/${lessons.length}) →`)
        : null,
      h("button", {
        type: "button",
        class: "btn btn-outlined btn-block",
        "data-testid": "osl-retry-quiz",
        onclick: () => { ordered = prepareQuestions(); questions = ordered.map((x) => x.item); qIdx = 0; score = 0; runtime.inSession = true; renderQuestion(); },
      }, "Powtórz pytania z tej lekcji"),
      h("a", { class: "btn btn-text btn-block", href: "#/nauka/osluchiwanie", "data-testid": "osl-back-home" }, "Wróć do listy lekcji"),
      disclaimerEl()
    );
  }

  renderQuestion();

  return h("div", { class: "screen", "data-screen": "nauka-osluchiwanie-pytania" },
    h("header", { class: "topbar back" },
      h("button", {
        class: "icon-btn",
        "aria-label": "Zamknij pytania",
        "data-testid": "back",
        onclick: () => { runtime.inSession = false; stopActiveAudio(); back(`#/nauka/osluchiwanie/lekcja/${lesson.id}`); },
      }, icon("close")),
      topTitle,
      topPill),
    h("main", { id: "main", class: "content", tabindex: "-1" }, body)
  );
}

/* ==================== EKRAN: ŹRÓDŁA I LICENCJE NAGRAŃ ==================== */
export async function osluchiwanieLicensesScreen() {
  stopActiveAudio();
  runtime.inSession = false;
  const reg = await loadJSON(LIC_URL);
  const clips = reg.clips || [];

  return subScreen(
    "nauka-osluchiwanie-licencje",
    "Źródła i licencje nagrań",
    [
      bannerEl(),
      reg.generalUiDisclaimer
        ? h("section", { class: "card", "data-testid": "osl-lic-disclaimer" },
            h("p", { class: "small" }, reg.generalUiDisclaimer))
        : null,
      h("div", { class: "stack", "data-testid": "osl-lic-list" },
        clips.map((c, idx) => h("article", { class: "osl-lic-card", "data-testid": `osl-lic-item-${idx}` },
          h("b", {}, `${idx + 1}. ${c.phenomenon}`),
          c.locationNote ? h("p", { class: "small muted" }, `Lokalizacja: ${c.locationNote}`) : null,
          h("p", { class: "small" }, `Źródło: ${c.sourceName}`),
          h("p", { class: "small" }, `Autorzy: ${c.authors}`),
          h("p", { class: "small" },
            "Licencja: ",
            h("a", { href: c.licenseUrl, target: "_blank", rel: "noopener noreferrer" }, c.license),
            c.sourceUrl ? [" · ", h("a", { href: c.sourceUrl, target: "_blank", rel: "noopener noreferrer" }, "Strona źródła")] : null),
          c.changesApplied ? h("p", { class: "small muted" }, `Obróbka: ${c.changesApplied}`) : null))),
      h("article", { class: "osl-lic-card", "data-testid": "osl-lic-szmer-pecherzykowy-sciszony" },
        h("b", {}, "Szmer pęcherzykowy ściszony (ZRM-OSL-09-S01)"),
        h("p", { class: "small" }, SCISZONY_ATTRIBUTION_FULL),
        h("p", { class: "xs muted" }, SCISZONY_STATUS)),
      disclaimerEl(),
    ],
    { backTo: "#/nauka/osluchiwanie" }
  );
}
