/**
 * Osłuchiwanie płuc w 4 polach (szczyt prawy/lewy, podstawa prawa/lewa) — decyzja Pawła (Recenzent 1), 29.12.2026.
 * Moduł czysty (bez DOM). Całe mapowanie dotychczasowych punktów (przod-*, pacha-*, tyl-*) na 4 pola jest tutaj, w silniku;
 * pliki scenarios/ i content/osluchiwanie/ pozostają bez zmian.
 *
 * Zasada góra/dół: granica w połowie wysokości między najwyższym a najniższym punktem danego widoku w js/anatomy.js.
 *  - przód: przod-01 y=30 … pacha-01/przod-04 y=120 → granica y=75 → przod-01 (30), przod-02 (56) = szczyt; przod-03 (82), przod-04/pacha-01 (120) = podstawa;
 *  - tył:  tyl-01 y=40 … tyl-04 y=122 → granica y=81 → tyl-01 (40), tyl-02 (62) = szczyt; tyl-03 (90), tyl-04 (122) = podstawa.
 * Strona: sufiks -p / -l identyfikatora punktu (strona pacjenta).
 */

export const FIELDS = ["szczyt-p", "szczyt-l", "podstawa-p", "podstawa-l"];
export const FIELD_LABEL = {
  "szczyt-p": "Szczyt prawy",
  "szczyt-l": "Szczyt lewy",
  "podstawa-p": "Podstawa prawa",
  "podstawa-l": "Podstawa lewa",
};
/** Etykiety stron jak dotąd w widoku od przodu: prawa strona pacjenta po lewej stronie ekranu. */
export const SIDE_LABEL = { p: "P · prawa", l: "L · lewa" };

/** Wspólne oznaczenie stron pacjenta: krok scenariusza, omówienie i Nauka. */
export function lungSideLabels({ overlay = false } = {}) {
  const box = document.createElement("div");
  box.className = "f4-sides xs" + (overlay ? " f4-sides-overlay" : "");
  box.setAttribute("aria-hidden", "true");
  box.setAttribute("data-testid", "f4-sides");
  for (const side of ["p", "l"]) {
    const label = document.createElement("span");
    label.className = "f4-side-label f4-side-label-" + side;
    label.textContent = SIDE_LABEL[side];
    if (overlay) {
      label.classList.add("osl-side-label", side === "p" ? "left" : "right");
      label.setAttribute("data-testid", side === "p" ? "osl-side-left" : "osl-side-right");
    } else {
      label.setAttribute("data-testid", side === "p" ? "f4-side-p" : "f4-side-l");
    }
    if (side === "l") box.append(document.createTextNode(" "));
    box.append(label);
  }
  return box;
}

/** Podstawa identyfikatora punktu → poziom (góra = szczyt, dół = podstawa). */
export const LEVEL_BY_BASE = Object.freeze({
  "przod-01": "szczyt",
  "przod-02": "szczyt",
  "tyl-01": "szczyt",
  "tyl-02": "szczyt",
  "przod-03": "podstawa",
  "przod-04": "podstawa",
  "pacha-01": "podstawa",
  "tyl-03": "podstawa",
  "tyl-04": "podstawa",
});
/** Stała kolejność punktów źródłowych w polu (przód góra→dół, potem tył góra→dół). */
export const SOURCE_ORDER = ["przod-01", "przod-02", "tyl-01", "tyl-02", "przod-03", "przod-04", "pacha-01", "tyl-03", "tyl-04"];

/**
 * Rozstrzygnięcia konfliktów mapowania — uzupełni Doktor House (decyzja kliniczna). Klucz:
 *   "<id scenariusza>|<id kroku>|<wariant lub *>|<pole>"  np. "pochp-01|krok-1b|*|podstawa-p"
 * Wartość: { point: "<id punktu źródłowego, którego wynik pokazuje pole>" } albo { finding: "<tekst wskazany przez House>", audio: "<id audio lub null>" }.
 * Pusta tabela = brak rozstrzygnięć: pole z konfliktem pokazuje wszystkie różne wyniki punktów źródłowych.
 */
export const OVERRIDES = Object.freeze({
  "anafilaksja-01|krok-1b|*|podstawa-p": {"finding":"Obustronne rozlane świsty wydechowe, osłabiony szmer pęcherzykowy u podstawy obu płuc, bez trzeszczeń i rzężeń zastoinowych.","audio":"swisty-wydechowe"},
  "anafilaksja-01|krok-1b|*|podstawa-l": {"finding":"Obustronne rozlane świsty wydechowe, osłabiony szmer pęcherzykowy u podstawy obu płuc, bez trzeszczeń i rzężeń zastoinowych.","audio":"swisty-wydechowe"},
  "hipoglikemia-01|krok-1b|*|podstawa-p": {"finding":"Szmer pęcherzykowy symetryczny, nieco osłabiony; pojedyncze furczenia, które zmieniają się po odessaniu wydzieliny z jamy ustnej. Bez świstów i bez trzeszczeń.","audio":null},
  "hipoglikemia-01|krok-1b|*|podstawa-l": {"finding":"Szmer pęcherzykowy symetryczny, nieco osłabiony; pojedyncze furczenia, które zmieniają się po odessaniu wydzieliny z jamy ustnej. Bez świstów i bez trzeszczeń.","audio":null},
  "stan-padaczkowy-01|krok-1b|*|podstawa-p": {"finding":"Szmer pęcherzykowy symetryczny, nieco osłabiony; pojedyncze furczenia, które zmieniają się po odessaniu śliny. Bez trzeszczeń.","audio":null},
  "stan-padaczkowy-01|krok-1b|*|podstawa-l": {"finding":"Szmer pęcherzykowy symetryczny, nieco osłabiony; pojedyncze furczenia, które zmieniają się po odessaniu śliny. Bez trzeszczeń.","audio":null},
  "pochp-01|krok-1b|*|szczyt-p": {"finding":"Świsty wydechowe rozsiane, wydech wydłużony. Obustronnie symetrycznie, bez trzeszczeń.","audio":"swisty-wydechowe"},
  "pochp-01|krok-1b|*|szczyt-l": {"finding":"Świsty wydechowe rozsiane, wydech wydłużony. Obustronnie symetrycznie, bez trzeszczeń.","audio":"swisty-wydechowe"},
  "pochp-01|krok-1b|*|podstawa-p": {"finding":"Szmer pęcherzykowy wyraźnie ściszony, wydech wydłużony, pojedyncze świsty wydechowe. Obustronnie symetrycznie, bez trzeszczeń.","audio":"szmer-pecherzykowy-sciszony"},
  "pochp-01|krok-1b|*|podstawa-l": {"finding":"Szmer pęcherzykowy wyraźnie ściszony, wydech wydłużony, pojedyncze świsty wydechowe. Obustronnie symetrycznie, bez trzeszczeń.","audio":"szmer-pecherzykowy-sciszony"},
  "pochp-01|krok-3s|A|podstawa-p": {"finding":"Szmer pęcherzykowy nadal nieco ściszony na podstawach, świsty słabsze i rzadsze, wydech prawie prawidłowy. Obustronnie, bez trzeszczeń.","audio":"szmer-pecherzykowy-sciszony"},
  "pochp-01|krok-3s|A|podstawa-l": {"finding":"Szmer pęcherzykowy nadal nieco ściszony na podstawach, świsty słabsze i rzadsze, wydech prawie prawidłowy. Obustronnie, bez trzeszczeń.","audio":"szmer-pecherzykowy-sciszony"},
  "pochp-01|krok-3s|B|podstawa-p": {"finding":"Szmer pęcherzykowy wyraźnie ściszony, wydech wydłużony, pojedyncze świsty wydechowe. Obustronnie, bez trzeszczeń.","audio":"szmer-pecherzykowy-sciszony"},
  "pochp-01|krok-3s|B|podstawa-l": {"finding":"Szmer pęcherzykowy wyraźnie ściszony, wydech wydłużony, pojedyncze świsty wydechowe. Obustronnie, bez trzeszczeń.","audio":"szmer-pecherzykowy-sciszony"},
});

export const REVIEW_CONFLICT_MARK = "konflikt mapowania – czeka na decyzję";

/** Pole 4-polowe dla punktu osłuchowego albo null (punkt spoza osłuchiwania płuc, np. brzuch w karcie 10). */
export function fieldOfPoint(pointId) {
  const m = /^(.*)-([lp])$/.exec(String(pointId || ""));
  if (!m || !LEVEL_BY_BASE[m[1]]) return null;
  return LEVEL_BY_BASE[m[1]] + "-" + m[2];
}

/** Czy węzeł to osłuchiwanie płuc (nie badanie brzucha karty 10) z punktami dającymi się zmapować. */
export function isLungAuscultation(node) {
  return Boolean(node && node.type === "auscultation" && node.subtype !== "palpation" && (node.points || []).some((p) => fieldOfPoint(p.id)));
}

const orderIdx = (id) => { const i = SOURCE_ORDER.indexOf(String(id).replace(/-[lp]$/, "")); return i < 0 ? 99 : i; };

/** Punkty węzła należące do pola, w stałej kolejności. */
export function pointsOfField(node, field) {
  return (node?.points || []).filter((p) => fieldOfPoint(p.id) === field).sort((a, b) => orderIdx(a.id) - orderIdx(b.id));
}

/** Pole jest wymagane, jeśli zawiera co najmniej jeden wymagany punkt. */
export function fieldRequired(node, field) {
  return pointsOfField(node, field).some((p) => p.required);
}

const findingFor = (p, variant) => p.findingByVariant?.[variant] ?? p.finding ?? "";

/**
 * Wynik pola: lista różnych wyników punktów źródłowych (tekst + audio) w stałej kolejności.
 * conflict = więcej niż jeden różny wynik (tekst albo dźwięk). override = rozstrzygnięcie z OVERRIDES (jeśli jest).
 */
export function fieldResult(node, field, variant, scenarioFile = null) {
  const pts = pointsOfField(node, field);
  const results = [];
  for (const p of pts) {
    const finding = findingFor(p, variant);
    const audio = p.audio ?? null;
    if (!results.some((r) => r.finding === finding && r.audio === audio)) results.push({ finding, audio, from: [p.id] });
    else results.find((r) => r.finding === finding && r.audio === audio).from.push(p.id);
  }
  const conflict = results.length > 1;
  let override = null;
  if (conflict) {
    for (const vk of [variant ?? "*", "*"]) {
      const key = [scenarioFile ?? "", node?.id ?? "", vk, field].join("|");
      if (OVERRIDES[key]) { override = OVERRIDES[key]; break; }
    }
  }
  let shown = results;
  if (override) {
    if (override.point) {
      const p = pts.find((q) => q.id === override.point);
      if (p) shown = [{ finding: findingFor(p, variant), audio: p.audio ?? null, from: [p.id] }];
    } else if (typeof override.finding === "string") shown = [{ finding: override.finding, audio: override.audio ?? null, from: [] }];
  }
  return { field, points: pts.map((p) => p.id), results, shown, conflict, resolved: Boolean(override), required: pts.some((p) => p.required) };
}

/** Pola osłuchane: pole jest osłuchane, gdy osłuchano którykolwiek jego punkt źródłowy (dotknięcie pola oznacza wszystkie jego punkty). */
export function heardFields(node, clicked) {
  const set = new Set(clicked || []);
  return FIELDS.filter((f) => pointsOfField(node, f).some((p) => set.has(p.id)));
}

/* ---------- Nauka → Osłuchiwanie: dotychczasowe piny (widok + etykieta) → 4 pola ---------- */
/**
 * Piny Nauki (OSL_POINTS w js/screens/osluchiwanie.js), położenie pionowe w % wysokości bazy 800×1120:
 *  przód: 1P/1L 28,1% · 2P/2L 38,8% · 3P/3L 50,0% (K = krtań/tchawica, 17,4%, w linii środkowej — poza polami płuc);
 *  tył:   1L/1P 22,8% · 2L/2P 30,8% · 3L/3P 39,3% · 4L/4P 48,7%.
 * Granica w połowie zakresu pinów płucnych danego widoku: przód (28,1+50,0)/2 = 39,05% → 1 = szczyt, 2 i 3 = podstawa;
 * tył (22,8+48,7)/2 = 35,75% → 1 i 2 = szczyt, 3 i 4 = podstawa.
 * Strona: litera P/L w etykiecie pinu = strona pacjenta (tak jak w nazwach pinów).
 */
export const NAUKA_PIN_FIELD = Object.freeze({
  "przod|1P": "szczyt-p", "przod|1L": "szczyt-l",
  "przod|2P": "podstawa-p", "przod|2L": "podstawa-l",
  "przod|3P": "podstawa-p", "przod|3L": "podstawa-l",
  "tyl|1L": "szczyt-l", "tyl|1P": "szczyt-p",
  "tyl|2L": "szczyt-l", "tyl|2P": "szczyt-p",
  "tyl|3L": "podstawa-l", "tyl|3P": "podstawa-p",
  "tyl|4L": "podstawa-l", "tyl|4P": "podstawa-p",
});
export const NAUKA_OUTSIDE = "poza-polami"; // krtań/tchawica (pin K)
export function naukaFieldOfPin(view, pin) {
  if (view === "serce") return null;
  if (view === "przod" && pin === "K") return NAUKA_OUTSIDE;
  return NAUKA_PIN_FIELD[view + "|" + pin] ?? null;
}

/** QA Nauki 29.12.2026: każdy klip l1–l6, klucz "<lekcja>|<numer pytania>|<numer klipu>" (liczone od 1).
 * Klip opisujący kilka miejsc należy do wszystkich tych miejsc. Tylko pin K (krtań/tchawica) jest poza polami płuc. */
export const NAUKA_CLIP_PINS = Object.freeze({
  "l1|1|1": Object.freeze({"label": "Podstawa płuca prawego, tył", "pins": ["tyl|4P"]}),
  "l1|2|1": Object.freeze({"label": "Punkt A — pole górne prawe, tył", "pins": ["tyl|2P"]}),
  "l1|2|2": Object.freeze({"label": "Punkt B — podstawa płuca prawego, tył", "pins": ["tyl|4P"]}),
  "l1|3|1": Object.freeze({"label": "Wzorzec prawidłowego szmeru w górnym polu płucnym", "pins": ["tyl|1P", "tyl|1L"]}),
  "l1|4|1": Object.freeze({"label": "Prawidłowy szmer po odsunięciu łopatek", "pins": ["tyl|3P", "tyl|3L"]}),
  "l1|5|1": Object.freeze({"label": "Podstawa płuca prawego, tył", "pins": ["tyl|4P"]}),
  "l2|1|1": Object.freeze({"label": "Pole górne lewe, tył", "pins": ["tyl|2L"]}),
  "l2|2|1": Object.freeze({"label": "Pacjent A — świsty wydechowe", "pins": ["tyl|4L"]}),
  "l2|2|2": Object.freeze({"label": "Pacjent B — świsty wdechowo-wydechowe", "pins": ["tyl|4L"]}),
  "l2|3|1": Object.freeze({"label": "Zjawisko: „cicha klatka piersiowa” (próbka w przygotowaniu)", "pins": ["przod|1P", "przod|1L", "tyl|4P", "tyl|4L"]}),
  "l2|4|1": Object.freeze({"label": "Rozlane świsty wydechowe nad polami płucnymi", "pins": ["przod|1P", "przod|1L"]}),
  "l2|5|1": Object.freeze({"label": "Podstawa płuca lewego, tył — zaostrzenie POChP", "pins": ["tyl|4L"]}),
  "l3|1|1": Object.freeze({"label": "Zjawisko: furczenia (próbka w przygotowaniu)", "pins": ["przod|2P", "przod|2L"]}),
  "l3|2|1": Object.freeze({"label": "Zjawisko A — stridor wdechowy nad krtanią (próbka w przygotowaniu)", "pins": ["przod|K"]}),
  "l3|2|2": Object.freeze({"label": "Nagranie B — świsty wydechowe nad płucami", "pins": ["tyl|2L"]}),
  "l3|3|1": Object.freeze({"label": "Zjawisko: stridor wdechowy (próbka w przygotowaniu)", "pins": ["przod|K"]}),
  "l3|4|1": Object.freeze({"label": "Zjawisko: głośny stridor wdechowy w obrzęku krtani (próbka w przygotowaniu)", "pins": ["przod|K"]}),
  "l3|5|1": Object.freeze({"label": "Zjawisko: stridor wdechowy spoczynkowy u dziecka (próbka w przygotowaniu)", "pins": ["przod|K"]}),
  "l4|1|1": Object.freeze({"label": "Podstawa płuca prawego, tył", "pins": ["tyl|4P"]}),
  "l4|2|1": Object.freeze({"label": "Punkt A — pole górne prawe, tył", "pins": ["tyl|2P"]}),
  "l4|2|2": Object.freeze({"label": "Punkt B — podstawa płuca prawego, tył", "pins": ["tyl|4P"]}),
  "l4|3|1": Object.freeze({"label": "Punkt A — pole środkowe prawe, tył", "pins": ["tyl|3P"]}),
  "l4|3|2": Object.freeze({"label": "Punkt B — podstawa lewa, tył", "pins": ["tyl|4L"]}),
  "l4|4|1": Object.freeze({"label": "Podstawa płuca, tył — obraz mieszany", "pins": ["tyl|4P", "tyl|4L"]}),
  "l4|5|1": Object.freeze({"label": "Podstawa płuca, tył — obrzęk płuc", "pins": ["tyl|4P", "tyl|4L"]}),
  "l5|1|1": Object.freeze({"label": "Strona lewa — prawidłowy szmer pęcherzykowy", "pins": ["przod|1L"]}),
  "l5|1|2": Object.freeze({"label": "Strona prawa — zniesienie szmeru (próbka w przygotowaniu)", "pins": ["przod|1P"]}),
  "l5|2|1": Object.freeze({"label": "Zjawisko: zniesienie szmeru po stronie prawej przed odbarczeniem (próbka w przygotowaniu)", "pins": ["przod|3P"]}),
  "l5|3|1": Object.freeze({"label": "Zjawisko: ściszenie szmeru u podstawy z wypukiem stłumionym (próbka w przygotowaniu)", "pins": ["tyl|4L"]}),
  "l5|4|1": Object.freeze({"label": "Zjawisko: tarcie opłucnowe (próbka w przygotowaniu)", "pins": ["przod|3P"]}),
  "l5|5|1": Object.freeze({"label": "Zjawisko: różnicowanie tarcia opłucnowego i osierdziowego (próbka w przygotowaniu)", "pins": ["przod|2L"]}),
  "l6|1|1": Object.freeze({"label": "Wzorzec prawidłowego szmeru wentylacji nad polem płucnym", "pins": ["przod|1P", "przod|1L", "przod|3P", "przod|3L"]}),
  "l6|2|1": Object.freeze({"label": "Pacha prawa — głośny szmer wentylacji", "pins": ["przod|3P"]}),
  "l6|2|2": Object.freeze({"label": "Pacha lewa — ściszenie/brak szmeru (próbka w przygotowaniu)", "pins": ["przod|3L"]}),
  "l6|3|1": Object.freeze({"label": "Wzorzec symetrycznego szmeru płucnego (uzupełnienie EtCO2)", "pins": ["przod|1P", "przod|1L", "przod|3P", "przod|3L"]}),
  "l6|4|1": Object.freeze({"label": "Ponowne osłuchanie po nebulizacji — wyraźne świsty wydechowe", "pins": ["tyl|2P", "tyl|2L"]}),
  "l6|5|1": Object.freeze({"label": "Wzorzec symetrycznej wentylacji po przeniesieniu pacjenta", "pins": ["przod|1P", "przod|1L", "przod|3P", "przod|3L"]}),
});

const normDesc = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
/** Klucz unikalności: plik audio, a przy braku pliku — treść opisu. */
export function clipUniqueKey(clip) {
  return clip?.file ? "audio:" + clip.file : "opis:" + normDesc(clip?.textDescription);
}

export function fieldClipLabels(field, items) {
  const title = field === NAUKA_OUTSIDE ? "Krtań i tchawica" : FIELD_LABEL[field];
  const totals = { true: items.filter((x) => x.hasAudio).length, false: items.filter((x) => !x.hasAudio).length };
  const counts = { true: 0, false: 0 };
  return items.map((x) => {
    const k = String(Boolean(x.hasAudio));
    counts[k] += 1;
    return title + " – " + (x.hasAudio ? "nagranie " : "opis ") + counts[k] + "/" + totals[k];
  });
}

/** Wszystkie wystąpienia klipów lekcji płuc, rozwinięte na pola i deduplikowane osobno w każdym polu. */
export function collectLungLessonClips(lesson) {
  const clips = [];
  const seen = new Map();
  (lesson.quizzes || []).forEach((q, qi) => {
    (q.audioClips || []).forEach((c, ci) => {
      const source = lesson.id + "|" + (qi + 1) + "|" + (ci + 1);
      const entry = NAUKA_CLIP_PINS[source];
      const pins = entry?.pins || [];
      for (const pinRef of pins) {
        const [view, pin] = pinRef.split("|");
        const field = naukaFieldOfPin(view, pin);
        const key = field + "\u0000" + clipUniqueKey(c);
        if (seen.has(key)) {
          const prev = clips[seen.get(key)];
          prev._sources.push({ source, label: c.label, view, pin, textDescription: c.textDescription || "" });
          continue;
        }
        seen.set(key, clips.length);
        clips.push({ ...c, _points: q.auscultationPoints || [], _view: view, _pin: pin, _field: field,
          _sources: [{ source, label: c.label, view, pin, textDescription: c.textDescription || "" }] });
      }
    });
  });
  for (const f of [...FIELDS, NAUKA_OUTSIDE]) {
    const group = clips.filter((c) => c._field === f);
    const labels = fieldClipLabels(f, group.map((c) => ({ hasAudio: Boolean(c.file) })));
    group.forEach((c, i) => { c._displayLabel = labels[i]; });
  }
  return clips;
}

/** Etykieta dotychczasowej grupy w debriefie → nazwy 4 pól, do których należą jej punkty. */
export function fieldGroupLabel(node, groupId, fallback = "") {
  const pts = (node?.points || []).filter((p) => p.group === groupId);
  const fs = FIELDS.filter((f) => pts.some((p) => fieldOfPoint(p.id) === f));
  if (!fs.length) return lungDisplayText(fallback);
  if (fs.length === 2 && fs.every((f) => f.startsWith("szczyt"))) return "Szczyty płuc";
  if (fs.length === 2 && fs.every((f) => f.startsWith("podstawa"))) return "Podstawy płuc";
  if (fs.length === 4) return "Wszystkie pola płuc";
  return fs.map((f) => FIELD_LABEL[f]).join(", ");
}

/** Zamiana wskazówek kierunkowych w tekstach interfejsu 4 pól; oryginalne dane pozostają bez zmian. */
const DISPLAY_TEXT = [
  ["Pacjentka siedzi pochylona do przodu; masz dostęp do klatki z przodu i z tyłu.", "Pacjentka siedzi pochylona; masz dostęp do klatki piersiowej."],
  ["Masz dostęp do klatki z przodu i z tyłu.", "Masz dostęp do klatki piersiowej."],
  [" (przód i tył)", ""],
  [" z przodu i z tyłu", " we wszystkich polach"],
  ["obu stron, przód i tył, w tym podstawy płuc", "szczytów i podstaw obu płuc"],
  ["górne pola z dolnymi i przód z tyłem; tył i podstawy płuc wymagają osłuchania, bo wiele zmian słychać tylko tam.", "górne pola z dolnymi; podstawy płuc wymagają osłuchania, bo wiele zmian słychać tylko tam."],
];
export function lungDisplayText(text) {
  if (typeof text !== "string") return text;
  let out = text;
  for (const [a, b] of DISPLAY_TEXT) out = out.replace(a, b);
  return out
    .replace(/,?\s*\((?:przód|tył|pacha|linie pachowe)\)/giu, "")
    .replace(/,\s*(?:przód|tył|pacha|plecy)(?=[,;.]|$)/giu, "")
    .replace(/(?<![\p{L}])(?:przód|tył|pacha)(?![\p{L}])/giu, "");
}
