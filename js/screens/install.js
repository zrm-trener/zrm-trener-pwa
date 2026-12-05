/** Instalacja PWA: Android/Chrome (beforeinstallprompt) i iOS Safari (instrukcja). */
import { h, icon, openModal, snackbar } from "../ui.js";
import { runtime } from "../core.js";
import { APP_NAME } from "../config.js";

export function isStandalone() {
  return window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
}
export function isIOS() {
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function initInstall(onChange) {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    runtime.deferredInstall = e;
    onChange && onChange();
  });
  window.addEventListener("appinstalled", () => {
    runtime.deferredInstall = null;
    localStorage.setItem("zrm-trener-installed", "1");
    snackbar(`${APP_NAME} jest zainstalowany na ekranie głównym.`);
    onChange && onChange();
  });
}

export function canInstall() {
  return !isStandalone() && (Boolean(runtime.deferredInstall) || isIOS());
}

export async function promptInstall() {
  if (runtime.deferredInstall) {
    const ev = runtime.deferredInstall;
    runtime.deferredInstall = null;
    ev.prompt();
    const choice = await ev.userChoice.catch(() => null);
    if (choice?.outcome !== "accepted") snackbar("Możesz zainstalować później: Profil → Zainstaluj aplikację.");
    return;
  }
  if (isIOS()) return iosInstructions();
  genericInstructions();
}

export function iosInstructions() {
  const m = openModal(h("div", { class: "stack" },
    h("h2", { class: "h2" }, "Dodaj do ekranu początkowego"),
    h("p", { class: "small muted" }, "Na iPhonie instalacja działa w przeglądarce Safari:"),
    h("ol", { class: "stack", style: { paddingLeft: "20px", margin: 0 } },
      h("li", {}, "Otwórz tę stronę w ", h("b", {}, "Safari"), "."),
      h("li", {}, "Stuknij ", h("b", {}, "Udostępnij"), " ", icon("ios"), " na dolnym pasku."),
      h("li", {}, "Wybierz ", h("b", {}, "„Do ekranu początkowego”"), "."),
      h("li", {}, "Stuknij ", h("b", {}, "Dodaj"), ". Ikona ", APP_NAME, " pojawi się na ekranie.")),
    h("p", { class: "small muted" }, "Po instalacji aplikacja działa bez internetu i otwiera się na pełnym ekranie."),
    h("button", { class: "btn btn-filled btn-block", onclick: () => m.close(), "data-autofocus": true }, "Rozumiem")), { sheet: true, label: "Instrukcja instalacji na iOS" });
}

function genericInstructions() {
  const m = openModal(h("div", { class: "stack" },
    h("h2", { class: "h2" }, "Zainstaluj aplikację"),
    h("p", {}, "W Chrome na Androidzie: menu ⋮ → „Zainstaluj aplikację” albo „Dodaj do ekranu głównego”."),
    h("p", { class: "small muted" }, "Jeśli opcji nie ma, aplikacja może być już zainstalowana."),
    h("button", { class: "btn btn-filled btn-block", onclick: () => m.close() }, "Rozumiem")), { sheet: true, label: "Instalacja" });
}

/** Baner na Starcie (znika po instalacji albo odrzuceniu). */
export function installEntry() {
  if (!canInstall() || localStorage.getItem("zrm-trener-install-dismissed")) return null;
  const el = h("div", { class: "install-banner", "data-testid": "install-banner" },
    icon("install"),
    h("div", { class: "grow" }, h("b", { style: { display: "block" } }, "Zainstaluj na telefonie"), h("span", { class: "small" }, isIOS() ? "Safari → Udostępnij → Do ekranu początkowego" : "Działa offline, pełny ekran")),
    h("button", { class: "btn btn-filled", onclick: promptInstall, "data-testid": "install-btn" }, isIOS() ? "Jak?" : "Instaluj"),
    h("button", { class: "icon-btn", "aria-label": "Ukryj", onclick: () => { localStorage.setItem("zrm-trener-install-dismissed", "1"); el.remove(); } }, icon("close")));
  return el;
}
