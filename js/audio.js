/**
 * Dźwięki osłuchowe (karta 09, wersja testowa): mapa plików, odtwarzacz i atrybucja KAUH (CC BY 4.0).
 * Źródło mapy: tresci-medyczne/eksport-dla-defibrylatora/2026-12-13/audio-karta09/README.md (Doktor House, 13.12.2026).
 *  - o tym, czy punkt ma nagranie, decyduje WYŁĄCZNIE ta mapa (nie pole audioStatus w karcie: tam wszędzie „do pozyskania”);
 *  - punkt z identyfikatorem audio, którego nie ma w mapie (szmer-pecherzykowy-sciszony), pokazuje opis słowny i „Nagranie w przygotowaniu.”
 *    — nigdy nie podstawiamy innego nagrania;
 *  - brak autoodtwarzania: dźwięk rusza dopiero po dotknięciu przycisku Odtwórz; klip gra raz (bez zapętlania) i da się go zatrzymać;
 *  - plik jest pobierany przez fetch (service worker → cache, działa offline) i odtwarzany z adresu blob:, bo iOS/WebKit nie lubi
 *    odpowiedzi 200 na żądania Range z service workera;
 *  - błąd odtwarzania (brak pliku, blokada autoplay, wyciszenie) = punkt jak bez pliku, bez komunikatu o błędzie.
 */
import { h, icon, openModal } from "./ui.js";

export const AUDIO_BASE = "./scenarios/audio/";
/** identyfikator w polu audio karty → plik w scenarios/audio/ */
export const AUDIO_MAP = Object.freeze({ "swisty-wydechowe": "swisty-wydechowe.m4a" });
/** Identyfikatory próbek (rejestr ZRM-OSL-09) rzeczywiście obecne w wersji testowej: swisty-wydechowe.m4a = ZRM-OSL-09-W02. */
export const SOUND_IDS = Object.freeze(["ZRM-OSL-09-W02"]);
export const NO_RECORDING = "Nagranie w przygotowaniu.";
/** Krótka atrybucja przy odtwarzaczu (Prawnik, 13.12.2026, pkt 1). */
export const SOUND_SHORT = "Dźwięk: KAUH (Fraiwan i in., 2021), CC BY 4.0, zmodyfikowany. Szczegóły: Źródła i licencje.";
export const DOI_URL = "https://doi.org/10.17632/jwyy9np4gv.3";
export const LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/deed.pl";

export const audioFileFor = (point) => (point?.audio && Object.hasOwn(AUDIO_MAP, point.audio) ? AUDIO_BASE + AUDIO_MAP[point.audio] : null);

const ext = (href) => h("a", { href, target: "_blank", rel: "noopener noreferrer", class: "link-48", style: { display: "inline", minHeight: "0", overflowWrap: "anywhere" } }, href);

/** Sekcja „Dźwięki osłuchowe” z ekranu „Źródła i licencje” (Prawnik, 13.12.2026, pkt 2). Tylko ID próbek, które są w pakiecie. */
export function soundAttribution() {
  const ids = SOUND_IDS.join(", ");
  return h("div", { class: "stack", "data-testid": "src-sounds-text" },
    h("p", { class: "small" }, "Nagranie osłuchowe " + ids + " (świsty wydechowe) pochodzi ze zbioru »A dataset of lung sounds recorded from the chest wall using an electronic stethoscope«. Autorzy: Mohammad Fraiwan, Luay Fraiwan, Basheer Khassawneh, Ali Ibnian (2021). Źródło: Mendeley Data, v3, ", ext(DOI_URL), ". Licencja: CC BY 4.0, ", ext(LICENSE_URL), "."),
    h("p", { class: "small" }, "Zmiany wprowadzone przez ZRM Trener: z każdego nagrania wycięto fragment 8 s, znormalizowano głośność (ok. −23 LUFS), zmieniono częstotliwość próbkowania na 16 kHz, przekonwertowano do AAC 48 kb/s mono, zmieniono nazwy plików i usunięto metadane."),
    h("p", { class: "small" }, "Autorzy zbioru nie są powiązani z ZRM Trener i nie zatwierdzili tego materiału."));
}

/** Okno z pełną atrybucją (z odtwarzacza i z przycisku „Źródło dźwięku”), bez opuszczania scenariusza. */
export function soundSourcesSheet() {
  const m = openModal(h("div", { class: "stack" }, h("h2", { class: "h2" }, "Źródła i licencje · Dźwięki osłuchowe"), soundAttribution(),
    h("button", { class: "btn btn-filled btn-block", type: "button", onclick: () => m.close() }, "Zamknij")), { sheet: true, label: "Dźwięki osłuchowe — źródła i licencje" });
}

/* ---------------- odtwarzanie ---------------- */
let audioEl = null;
let stopCbs = [];
const blobs = new Map();
function blobUrl(file) {
  if (!blobs.has(file)) {
    const p = fetch(file).then((r) => { if (!r.ok) throw new Error("brak pliku"); return r.arrayBuffer(); }).then((b) => URL.createObjectURL(new Blob([b], { type: "audio/mp4" })));
    blobs.set(file, p); p.catch(() => blobs.delete(file));
  }
  return blobs.get(file);
}
/** Wczytanie z wyprzedzeniem (z cache), żeby start po dotknięciu przycisku szedł w tym samym geście użytkownika (iOS). */
export const preloadAudio = (file) => { if (file) blobUrl(file).catch(() => {}); };
export function stopAudio() {
  if (audioEl) { audioEl.pause(); try { audioEl.currentTime = 0; } catch { /* brak */ } }
  const cbs = stopCbs; stopCbs = [];
  cbs.forEach((f) => f());
}
if (typeof window !== "undefined") {
  window.addEventListener("hashchange", stopAudio);
  window.addEventListener("pagehide", stopAudio);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") stopAudio(); });
}

/** Odtwarzacz jednego punktu: przycisk ≥ 48 dp (Odtwórz / Zatrzymaj), krótka atrybucja i dostęp do pełnych źródeł. */
export function audioPlayer(file, label) {
  const status = h("span", { class: "sr-only", role: "status", "aria-live": "polite", "data-testid": "audio-status" });
  const txt = h("span", {}, "Odtwórz dźwięk");
  const btn = h("button", { class: "btn btn-tonal btn-block", type: "button", "data-testid": "audio-toggle", "aria-label": "Odtwórz dźwięk osłuchowy: " + label, "aria-pressed": "false", style: { minHeight: "48px" } }, icon("volume"), txt);
  const wrap = h("div", { class: "ausk-audio-player", "data-testid": "audio-player" });
  let playing = false;
  const ui = (on) => {
    playing = on;
    txt.textContent = on ? "Zatrzymaj dźwięk" : "Odtwórz dźwięk";
    btn.setAttribute("aria-label", (on ? "Zatrzymaj dźwięk osłuchowy: " : "Odtwórz dźwięk osłuchowy: ") + label);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    status.textContent = on ? "Odtwarzanie" : "Zatrzymano";
  };
  const fail = () => { stopAudio(); wrap.replaceChildren(h("p", { class: "small muted", "data-testid": "audio-missing" }, NO_RECORDING)); };
  btn.addEventListener("click", async () => {
    if (playing) { stopAudio(); return; }
    stopAudio();
    try {
      const url = await blobUrl(file);
      audioEl ||= new Audio();
      audioEl.loop = false; audioEl.src = url;
      audioEl.onended = () => { ui(false); stopCbs = []; };
      audioEl.onerror = fail;
      await audioEl.play();
      ui(true);
      const watch = setInterval(() => { if (!wrap.isConnected) { clearInterval(watch); stopAudio(); } }, 300);
      stopCbs.push(() => { clearInterval(watch); if (wrap.isConnected) ui(false); });
    } catch { fail(); }
  });
  wrap.append(btn, status,
    h("button", { class: "link-48 xs", type: "button", "data-testid": "audio-attribution", "aria-haspopup": "dialog", onclick: soundSourcesSheet, style: { textAlign: "left", fontWeight: "400", textDecoration: "underline", width: "100%" } }, SOUND_SHORT));
  preloadAudio(file);
  return wrap;
}
