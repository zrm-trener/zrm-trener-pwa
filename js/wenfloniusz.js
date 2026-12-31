/** Wenfloniusz — komponent maskotki (specyfikacja Projektanta: spec-wenfloniusz-pwa-v1).
 * Ilustracje są dekoracyjne: alt="" i aria-hidden="true". Treść niesie tekst obok.
 * Ścieżki względne ./maskotka/ (GitHub Pages działa w podkatalogu, więc /maskotka/ by nie zadziałało).
 */
import { h } from "./ui.js";

const DIR = "./maskotka/";
const POSES = new Set(["powitanie", "wskazowka", "sukces", "uwaga", "blad-krytyczny"]);
const STATE_CLASS = {
  powitanie: "wenfl--start",
  wskazowka: "wenfl--hint",
  sukces: "wenfl--success",
  uwaga: "wenfl--warning",
  "blad-krytyczny": "wenfl--critical",
};

export const START_HIDDEN_KEY = "zrm-trener-wenfl-start-ukryty";

function poseOf(pose) { return POSES.has(pose) ? pose : "wskazowka"; }

function avatarImg(pose, size) {
  return h("img", {
    src: `${DIR}wenfloniusz-${poseOf(pose)}-avatar-v1.webp`,
    width: String(size), height: String(size), alt: "", "aria-hidden": "true", decoding: "async",
  });
}
function cardImg(pose) {
  return h("img", {
    src: `${DIR}wenfloniusz-${poseOf(pose)}-karta-v1.webp`,
    width: "320", height: "426", alt: "", "aria-hidden": "true", decoding: "async", loading: "lazy",
  });
}

/** Dymek kompaktowy z awatarem 52 dp. */
export function wenflCompact(pose, text, { close = false, onClose, testid, role, label = "Wiadomość od Wenfloniusza", className = "" } = {}) {
  const p = poseOf(pose);
  const el = h("aside", {
    class: `wenfl wenfl--compact ${STATE_CLASS[p]} ${className}`.trim(),
    "aria-label": label,
    role: role || null,
    "data-testid": testid || `wenfl-${p}`,
    "data-wenfl": p,
  },
    h("span", { class: "wenfl__avatar" }, avatarImg(p, 52)),
    h("div", { class: "wenfl__text" }, text),
    close ? h("button", {
      class: "wenfl__close", type: "button", "aria-label": "Ukryj wiadomość od Wenfloniusza", "data-testid": "wenfl-close",
      onclick: () => { el.remove(); onClose?.(); },
    }, "×") : null);
  return el;
}

/** Reakcja z kadrem karty 120–144 dp albo dużym awatarem. children to istniejąca treść bloku. */
export function wenflReaction(pose, children, { variant = "card", avatarSize = 72, testid, role, className = "" } = {}) {
  const p = poseOf(pose);
  const figure = variant === "avatar"
    ? h("span", { class: `wenfl__avatar wenfl__avatar--${avatarSize >= 80 ? "xl" : "lg"}` }, avatarImg(p, avatarSize))
    : h("span", { class: "wenfl__figure" }, cardImg(p));
  return h("div", {
    class: `wenfl wenfl--reaction ${variant === "avatar" ? "wenfl--reaction-avatar" : "wenfl--reaction-card"} ${STATE_CLASS[p]} ${className}`.trim(),
    role: role || null,
    "data-testid": testid || `wenfl-${p}`,
    "data-wenfl": p,
  }, figure, h("div", { class: "wenfl__body" }, children));
}

/** Sam awatar 52 dp do wstawienia obok istniejącego tekstu wskazówki lub ostrzeżenia. */
export function wenflAvatar(pose, size = 52) {
  const p = poseOf(pose);
  const cls = size >= 80 ? " wenfl__avatar--xl" : size >= 68 ? " wenfl__avatar--lg" : "";
  return h("span", { class: `wenfl__avatar${cls} ${STATE_CLASS[p]}`, "data-wenfl": p }, avatarImg(p, size));
}

export function startBubbleHidden() {
  try { return localStorage.getItem(START_HIDDEN_KEY) === "1"; } catch { return false; }
}
export function hideStartBubble() {
  try { localStorage.setItem(START_HIDDEN_KEY, "1"); } catch { /* brak localStorage */ }
}

/** Dymek powitalny na Starcie. null, gdy użytkownik go ukrył. */
export function startWelcome() {
  if (startBubbleHidden()) return null;
  return wenflCompact("powitanie", "Cześć! Wybierz scenariusz i sprawdź swoje decyzje.", {
    close: true, onClose: hideStartBubble, testid: "wenfl-start", className: "wenfl--start-bubble",
  });
}

/** Jeśli dymek wypycha główne CTA poza pierwszy ekran: kompaktowy jeden wiersz.
 *  Dymek NIGDY nie jest usuwany automatycznie (decyzja Pawła: na telefonie Wenfloniusz na Starcie ma być zawsze widoczny) —
 *  znika tylko po ręcznym zamknięciu krzyżykiem × (zapamiętanym w localStorage). */
export function fitStartWelcome(bubble, cta) {
  if (!bubble || !cta || !bubble.isConnected) return;
  const nav = document.querySelector(".navbar, nav.bottom-nav, nav");
  const limit = Math.min(window.innerHeight, nav ? nav.getBoundingClientRect().top : window.innerHeight) - 4;
  const ctaBottom = () => cta.getBoundingClientRect().bottom;
  if (ctaBottom() <= limit) return;
  bubble.classList.add("wenfl--oneline");
}

/** Przycisk „Podpowiedź” + dymek wskazówki, który pojawia się dopiero po kliknięciu. */
export function hintToggle(text, { testid = "wenfl-hint" } = {}) {
  const bubble = wenflCompact("wskazowka", text, { testid, className: "wenfl--hint-bubble" });
  bubble.hidden = true;
  const btn = h("button", {
    class: "btn btn-text wenfl-hint-btn", type: "button", "aria-expanded": "false", "data-testid": "wenfl-hint-btn",
    onclick: () => {
      const open = bubble.hidden;
      bubble.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
    },
  }, "Podpowiedź");
  return h("div", { class: "wenfl-hint-wrap", "data-testid": "wenfl-hint-wrap" }, btn, bubble);
}

/** Baner po poprzednim kroku: błąd krytyczny → blad-krytyczny, zwykły błąd → uwaga. */
export function previousStepBanner(snap) {
  const last = snap?.history?.[snap.history.length - 1];
  if (!last || last.correct) return null;
  if (last.critical) {
    return wenflReaction("blad-krytyczny", [
      h("b", { class: "wenfl__title" }, "Błąd krytyczny"),
      h("p", { class: "small" }, "Ta decyzja mogła zaszkodzić pacjentowi. Błąd krytyczny wyklucza zaliczenie scenariusza; możesz go dokończyć, by przećwiczyć dalsze kroki."),
    ], { variant: "avatar", avatarSize: 72, role: "alert", testid: "wenfl-critical-step", className: "wenfl--step-banner" });
  }
  // Build 95: gdy jedyne błędy kroku lekowego to pominięte wymagane grupy, komunikat mówi o niepełnym leczeniu.
  const errors = Array.isArray(last.errors) ? last.errors : [];
  const incomplete = last.nodeType === "drugSelection" && errors.length > 0 && errors.every((e) => e.kind === "group");
  const text = incomplete ? "leczenie jest niepełne. Szczegóły zobaczysz w omówieniu." : "poprzednia decyzja była błędna. Szczegóły zobaczysz w omówieniu.";
  return wenflCompact("uwaga", [h("b", {}, "Uwaga: "), text], {
    testid: "wenfl-warning-step", className: "wenfl--step-banner",
  });
}
