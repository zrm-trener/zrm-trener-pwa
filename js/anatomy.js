/**
 * Geometria rysunku osłuchiwania (karta 09+): niewidoczne strefy trafienia punktów `ausk-<id>`.
 * Moduł czysty (bez DOM). Współrzędne w układzie rysunku (viewBox 200×200); środek tułowia x = 100.
 *
 * Widok z przodu: lewa strona pacjenta po PRAWEJ stronie rysunku. Widok z tyłu: lewa strona pacjenta po LEWEJ stronie rysunku.
 * Pozycje strefy wyliczane są z identyfikatora punktu (`<podstawa>-l|p`), nie z JSON-a karty (JSON nie ma współrzędnych).
 * Promień strefy 15 j. = ok. 27 px na ekranie 390 px (średnica ≥ 48 px).
 */
export const VIEW_W = 200;
export const VIEW_H = 200;
export const ZONE_R = 15;
export const CX = 100;

/** Podstawa id → { y, dx }: dx = odległość od osi ciała (lateralnie), y = wysokość. */
const FRONT = {
  "przod-01": { y: 30, dx: 28 },  // dół nadobojczykowy / szczyt płuca
  "przod-02": { y: 56, dx: 30 },  // II przestrzeń międzyżebrowa, linia środkowoobojczykowa
  "przod-03": { y: 82, dx: 30 },  // IV przestrzeń międzyżebrowa, linia środkowoobojczykowa
  "pacha-01": { y: 120, dx: 56 }, // VI przestrzeń międzyżebrowa, linia pachowa środkowa
};
const BACK = {
  "tyl-01": { y: 40, dx: 34 },  // nad grzebieniem łopatki
  "tyl-02": { y: 62, dx: 17 },  // przestrzeń międzyłopatkowa ok. Th3
  "tyl-03": { y: 90, dx: 17 },  // przestrzeń międzyłopatkowa ok. Th5–Th6
  "tyl-04": { y: 122, dx: 40 }, // podstawy płuc, poniżej dolnego kąta łopatki
};

/* Rysunek zewnętrzny (szkic Projektanta, tylko tryb dev ?rysunek=projektant): własny układ współrzędnych i strefy z pliku SVG. */
let provider = null;
export function useDrawing(p) { provider = p || null; }
export const drawingBox = () => (provider ? provider.viewBox : [0, 0, VIEW_W, VIEW_H]);
export const drawingName = () => (provider ? provider.name : "własny");

/** Strefa punktu w danym widoku albo null (nieznana podstawa / zły widok). */
/**
 * Alias identyfikatorów punktów osłuchowych: Karta 02 v2.0 nazywa pola dolne boczne (grupa „pachy”, linie pachowe)
 * „przod-04-l|p”, a rysunki klatki (własny i szkic Projektanta) mają strefę „pacha-01-l|p”. Bez aliasu tych punktów
 * nie da się trafić na rysunku. Alias działa tylko wtedy, gdy punkt nie ma własnej strefy.
 */
const ZONE_ALIAS = { "przod-04-l": "pacha-01-l", "przod-04-p": "pacha-01-p" };
export function zoneOf(point) {
  const z = provider ? provider.zoneOf(point) : ownZone(point);
  if (z || !point || !ZONE_ALIAS[point.id]) return z;
  const alias = { ...point, id: ZONE_ALIAS[point.id] };
  const za = provider ? provider.zoneOf(alias) : ownZone(alias);
  return za ? { ...za, id: point.id } : null;
}
function ownZone(point) {
  const m = /^(.*)-([lp])$/.exec(point?.id || "");
  if (!m) return null;
  const view = point.view;
  const def = (view === "back" ? BACK : FRONT)[m[1]];
  if (!def) return null;
  const isLeft = m[2] === "l";
  const toRight = view === "back" ? !isLeft : isLeft; // przód: lewa pacjenta po prawej stronie rysunku
  return { id: point.id, view, cx: CX + (toRight ? def.dx : -def.dx), cy: def.y, r: ZONE_R };
}

/** Punkt trafiony przez dotknięcie (x, y) w widoku `view`: najbliższy środek w promieniu strefy, inaczej null. */
export function hitPoint(points, view, x, y) {
  let best = null, bestD = Infinity;
  for (const p of points || []) {
    if (p.view !== view) continue;
    const z = zoneOf(p);
    if (!z) continue;
    const d = Math.hypot(x - z.cx, y - z.cy);
    if (d <= z.r && d < bestD) { best = p; bestD = d; }
  }
  return best;
}
