/**
 * Warstwy „zamykane Wstecz” (PWA: przycisk Wstecz przeglądarki i gest Androida).
 * Rozwinięty monitor i panel tlenu rejestrują się tu jako warstwy. Gdy choć jedna jest otwarta, w historii stoi JEDEN wpis-wartownik
 * (ten sam adres, bez zmiany hasha). Wstecz zdejmuje wartownika i zamyka najnowszą otwartą warstwę; gdy pozostały inne, wartownik wraca.
 * Gdy warstw nie ma (albo wszystkie już zamknięto przyciskami), Wstecz zachowuje się jak dotąd (router hashowy).
 */
const layers = []; // { id, close(), alive() }
let sentinel = false, ignore = 0;
const live = () => layers.filter((l) => l.alive());
// history.back() jest asynchroniczne: dopóki trwa zdejmowanie wartownika (ignore > 0), nowego nie wstawiamy — zrobi to popstate.
function ensureSentinel() { if (!sentinel && ignore === 0 && live().length) { history.pushState({ zrmLayer: 1 }, ""); sentinel = true; } }
// zdejmowanie odroczone o chwilę: przy zwijaniu monitora panel tlenu przechodzi z wiersza do pełnej postaci i rejestruje się ponownie
function dropSentinel() { setTimeout(() => { if (sentinel && live().length === 0) { sentinel = false; ignore++; history.back(); } }, 80); }
/** Rejestruje (albo odświeża) warstwę; najnowsza otwarta zamyka się pierwsza. */
export function openLayer(id, close, alive) {
  const i = layers.findIndex((l) => l.id === id); if (i >= 0) layers.splice(i, 1);
  layers.push({ id, close, alive });
  ensureSentinel();
}
/** Warstwa zamknięta innym sposobem (przycisk, Esc): zdejmij ją i, jeśli to była ostatnia, zużyj wpis-wartownika. */
export function closeLayer(id) {
  const i = layers.findIndex((l) => l.id === id); if (i >= 0) layers.splice(i, 1);
  dropSentinel();
}
export function layersState() { return { open: live().map((l) => l.id), sentinel }; }
if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    if (ignore > 0) { ignore--; ensureSentinel(); return; }
    if (!sentinel) return; // zwykła nawigacja — obsługuje router
    sentinel = false;
    const open = live();
    if (!open.length) { history.back(); return; } // wartownik został po warstwie, której już nie ma: Wstecz idzie dalej jak dotąd
    const top = open[open.length - 1];
    layers.splice(layers.indexOf(top), 1);
    top.close();
    ensureSentinel();
  });
  window.addEventListener("hashchange", () => { layers.length = 0; sentinel = false; });
}
