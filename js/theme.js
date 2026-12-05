/** Zastosowanie motywu: tryb (system/jasny/ciemny), akcent (5 motywów), rozmiar tekstu, kontrast, animacje. */
import { getState } from "./storage.js";

const mq = window.matchMedia("(prefers-color-scheme: dark)");

export function effectiveMode() {
  const m = getState().settings.mode;
  return m === "system" ? (mq.matches ? "dark" : "light") : m;
}

export function applyTheme() {
  const s = getState().settings;
  const root = document.documentElement;
  const mode = effectiveMode();
  root.dataset.mode = mode;
  root.dataset.accent = s.accent || "karetka";
  root.dataset.text = s.textSize === "large" ? "large" : "system";
  root.dataset.contrast = s.highContrast ? "high" : "normal";
  root.dataset.motion = s.reduceMotion ? "reduce" : "normal";
  const surface = getComputedStyle(root).getPropertyValue("--surface").trim() || (mode === "dark" ? "#121316" : "#f9f9fc");
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", surface));
}

mq.addEventListener?.("change", () => {
  if (getState().settings.mode === "system") applyTheme();
});
