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
