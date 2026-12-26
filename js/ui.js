/** Pomocniki DOM, ikony, okna dialogowe i snackbar. Bez zależności. */

/* zrmSafeReplace: replaceChildren(null) wstawiałoby tekst „null” — pomijamy null/undefined/false (QA 0.8.1, pkt 4). */
if (typeof Element !== "undefined" && !Element.prototype.zrmSafeReplace) {
  const rc = Element.prototype.replaceChildren;
  Element.prototype.zrmSafeReplace = true;
  Element.prototype.replaceChildren = function (...nodes) { return rc.apply(this, nodes.filter((n) => n != null && n !== false)); };
  for (const name of ["append", "prepend"]) { const orig = Element.prototype[name]; Element.prototype[name] = function (...nodes) { return orig.apply(this, nodes.filter((n) => n != null && n !== false)); }; }
}
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "style" && typeof v === "object") { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith("--")) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}
function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/* Ikony liniowe 24×24, własne (currentColor). */
const P = {
  home: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>',
  book: '<path d="M4 5c3-1.3 5.7-1.3 8 0v15c-2.3-1.3-5-1.3-8 0zM20 5c-3-1.3-5.7-1.3-8 0v15c2.3-1.3 5-1.3 8 0z"/>',
  timer: '<circle cx="12" cy="13" r="7.5"/><path d="M12 13V9M9.5 2.5h5M18.5 6.5l1.5-1.5"/>',
  library: '<path d="M6 3h11a1 1 0 0 1 1 1v16H7a2 2 0 0 1-2-2V4a1 1 0 0 1 1-1zM5 18a2 2 0 0 1 2-2h11M9 7h5"/>',
  chart: '<path d="M4 20h16M7 16V11M12 16V6M17 16v-7"/>',
  back: '<path d="M20 12H5M11 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  chevDown: '<path d="M6 9l6 6 6-6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="M7.5 12.5l3 3 6-6.5" stroke="var(--ico-on, #fff)"/>',
  xSquare: '<rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="currentColor" stroke="none"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" stroke="var(--ico-on, #fff)"/>',
  warn: '<path d="M12 3 2.5 20h19z" fill="currentColor" stroke="none"/><path d="M12 9.5v4.5M12 17v.5" stroke="var(--ico-on, #000)"/>',
  octagon: '<path d="M8.2 2.5h7.6l5.7 5.7v7.6l-5.7 5.7H8.2l-5.7-5.7V8.2z" fill="currentColor" stroke="none"/><path d="M12 7.5v6M12 16.5v.5" stroke="var(--ico-on, #fff)"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  volume: '<path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  wifi: '<path d="M2 9.5a15 15 0 0 1 20 0M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0M12 20h.01"/>',
  wifiOff: '<path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7M14 10.3A10 10 0 0 1 19 13M2 9.5a15 15 0 0 1 4.5-2.8M10.5 5.6A15 15 0 0 1 22 9.5M12 20h.01"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7" r="1"/>',
  phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="currentColor" stroke="none"/>',
  heart: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z" fill="currentColor" stroke="none"/>',
  bandage: '<rect x="2.5" y="8" width="19" height="8" rx="4" transform="rotate(-45 12 12)" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1" fill="var(--ico-on, #fff)" stroke="none"/>',
  bag: '<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V5h6v2.5M12 11v5M9.5 13.5h5"/>',
  fork: '<circle cx="6" cy="5" r="2"/><circle cx="18" cy="5" r="2"/><circle cx="12" cy="19" r="2"/><path d="M6 7c0 5 6 5 6 10M18 7c0 5-6 5-6 10"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  doc: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13l2 2 4-4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17v.5"/>',
  algo: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="12" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8.5 6H12v12H8.5M12 12h3.5"/>',
  pill: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M9.5 9.5l5 5"/>',
  cart: '<path d="M3 4h2l2.5 11h10L20 8H7M9.5 19.5h.01M16.5 19.5h.01"/>',
  install: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7v7M9 11l3 3 3-3M10 18.5h4"/>',
  ios: '<path d="M12 3v11M8 7l4-4 4 4M5 11v9h14v-9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  ear: '<path d="M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-6 0"/>',
  coffee: '<path d="M4 8h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h2a2 2 0 0 1 0 4h-2M8 3v2M12 3v2"/>',
  admin: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  flame: '<path d="M12 2c.5 3.5-2 5.5-2 8a4 4 0 0 0 8 0c0-3-2-5-2-8 2.5 2 5 5 5 9a9 9 0 1 1-18 0c0-3.5 2-6 4.5-8-.5 2 .5 3.5 1.5 4.5.5-2 1.5-3.5 3-5.5z"/>',
  archive: '<rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/>',
  gavel: '<path d="m14 13-7.5 7.5c-.83.83-2.17.83-3 0 0 0 0 0 0 0a2.12 2.12 0 0 1 0-3L11 10"/><path d="m16 16 6-6"/><path d="m8 8 6-6"/><path d="m9 7 8 8"/><path d="m21 11-8-8"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  newspaper: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/>',
};
export function icon(name, cls = "ico") {
  const s = P[name] || P.info;
  const span = document.createElement("span");
  span.className = "mark";
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">${s}</svg>`;
  return span;
}
export const CAT_ICON = { als: "bolt", bls: "heart", urazy: "bandage", torba: "bag", pulapki: "fork", "psychiatria-prawo": "gavel", "triage-zdarzenie-masowe": "flag" };
export const CAT_LABEL = { als: "ALS", bls: "BLS", urazy: "Urazy", torba: "Torba ZRM", pulapki: "Pułapki", "psychiatria-prawo": "Psychiatria / Prawo", "triage-zdarzenie-masowe": "Triaż / Masowe" };
export function catChip(cat) {
  return h("span", { class: `cat cat-${cat}` }, icon(CAT_ICON[cat] || "info"), CAT_LABEL[cat] || cat);
}

/* ---------- okna ---------- */
let lastFocus = null;
function trapFocus(container, onEsc) {
  const handler = (e) => {
    if (e.key === "Escape" && onEsc) {
      e.preventDefault();
      onEsc();
    }
    if (e.key !== "Tab") return;
    const f = [...container.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])')];
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  container.addEventListener("keydown", handler);
}

/**
 * Okno dialogowe lub arkusz dolny.
 * @returns {{close: Function, el: HTMLElement}}
 */
export function openModal(content, { sheet = false, label = "Okno", dismissible = true, onClose } = {}) {
  lastFocus = document.activeElement;
  document.querySelectorAll(".snackbar:not([data-update])").forEach((x) => x.remove()); // komunikat nie koliduje z oknem
  const box = h("div", { class: sheet ? "sheet" : "dialog", role: "dialog", "aria-modal": "true", "aria-label": label }, sheet ? h("div", { class: "handle" }) : null, content);
  const scrim = h("div", { class: `scrim${sheet ? "" : " center"}` }, box);
  const close = () => {
    scrim.remove();
    unlockScroll();
    onClose && onClose();
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  };
  if (dismissible)
    scrim.addEventListener("click", (e) => {
      if (e.target === scrim) close();
    });
  trapFocus(box, dismissible ? close : null);
  document.body.append(scrim);
  lockScroll(); // B6 (test iOS 16.12): tło pod otwartym arkuszem/oknem się nie przewija
  requestAnimationFrame(() => {
    const f = box.querySelector("[data-autofocus]") || box.querySelector("button, a[href], input, textarea");
    f && f.focus();
  });
  return { close, el: box };
}

let snackTimer = null;
export function snackbar(text, { action, onAction, duration = 5000 } = {}) {
  document.querySelector(".snackbar")?.remove();
  clearTimeout(snackTimer);
  const el = h("div", { class: "snackbar", role: "status", "aria-live": "polite" }, h("span", { class: "grow" }, text),
    action ? h("button", { class: "btn btn-text", onclick: () => { el.remove(); onAction && onAction(); } }, action) : null);
  document.body.append(el);
  if (duration) snackTimer = setTimeout(() => el.remove(), duration);
  return el;
}

export function fmtSec(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function download(filename, text, type = "text/plain;charset=utf-8") {
  const blob = new Blob([text], { type });
  const a = h("a", { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}

/* B6 (test iOS 16.12): blokada przewijania tła pod arkuszem lub oknem. Body dostaje position: fixed z zapamiętanym scrollY;
   gdy okno znika inaczej niż przez close() (np. nawigacja usuwa .scrim), blokadę zdejmuje MutationObserver. */
let scrollLocks = 0, lockedY = 0, lockObserver = null;
function lockScroll() {
  if (scrollLocks++ > 0) return;
  lockedY = window.scrollY;
  const b = document.body;
  b.style.position = "fixed"; b.style.top = "-" + lockedY + "px"; b.style.left = "0"; b.style.right = "0"; b.style.width = "100%";
  b.dataset.scrollLocked = "1";
  lockObserver = new MutationObserver(() => { if (scrollLocks > 0 && !document.querySelector(".scrim")) { scrollLocks = 1; unlockScroll(); } });
  lockObserver.observe(document.body, { childList: true });
}
function unlockScroll() {
  if (scrollLocks === 0 || --scrollLocks > 0) return;
  const b = document.body;
  b.style.position = ""; b.style.top = ""; b.style.left = ""; b.style.right = ""; b.style.width = "";
  delete b.dataset.scrollLocked;
  lockObserver?.disconnect(); lockObserver = null;
  window.scrollTo(0, lockedY);
}
