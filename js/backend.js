/**
 * Warstwa backendu z adapterem: "local" albo "supabase" (REST, bez SDK).
 *
 * Zasady (Prawnik, docs/teksty-prawne-prototyp-v1.md):
 *  - identyfikator instalacji to dana pseudonimowa; powstaje WYŁĄCZNIE po zgodzie na statystyki;
 *  - bez zgody nic nie jest liczone ani wysyłane (poza zgłoszeniem, które użytkownik wysyła sam);
 *  - wycofanie zgody: kasujemy ID lokalnie, zatrzymujemy wysyłkę, prosimy serwer o usunięcie rekordów tego ID.
 *
 * Kolejka offline: wszystko, co ma trafić na serwer, idzie najpierw do "outbox"
 * i jest wysyłane, gdy jest sieć (online, start aplikacji, powrót do aplikacji).
 */
import { APP_VERSION, BACKEND, BACKEND_MODE, ADMIN_RECOVERY_REDIRECT } from "./config.js";
export { ADMIN_RECOVERY_REDIRECT };

const K = {
  installId: "zrm-trener-install-id",
  installRegistered: "zrm-trener-install-registered",
  outbox: "zrm-trener-outbox",
  localServer: "zrm-trener-local-server", // symulacja serwera w trybie "local"
  adminSession: "zrm-trener-admin-session",
};

export const mode = BACKEND_MODE === "supabase" && BACKEND.supabaseUrl && BACKEND.supabaseAnonKey ? "supabase" : "local";

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key, v) {
  localStorage.setItem(key, JSON.stringify(v));
}
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function platform() {
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "inne";
}
function isStandalone() {
  return window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
}

/* ---------------- zgoda i ID instalacji ---------------- */

let consentGetter = () => false;
/** App przekazuje funkcję czytającą aktualną zgodę (state.consents.stats). */
export function bindConsent(fn) {
  consentGetter = fn;
}
function hasConsent() {
  return Boolean(consentGetter());
}

export function getInstallId() {
  return localStorage.getItem(K.installId);
}

/** Wywołaj po udzieleniu zgody. Dopiero tu powstaje identyfikator. */
export function onStatsConsentGranted() {
  if (!getInstallId()) localStorage.setItem(K.installId, uuid());
  enqueue({ kind: "install" });
  recordLaunch();
  flush();
}

/**
 * Wycofanie zgody.
 * @returns {Promise<{serverDeleted: boolean}>}
 */
export async function withdrawStatsConsent() {
  const id = getInstallId();
  // 1. zatrzymaj wysyłkę: usuń z kolejki wszystko, co dotyczy statystyk
  writeJSON(K.outbox, readOutbox().filter((i) => i.kind === "feedback"));
  // 2. skasuj ID lokalnie
  localStorage.removeItem(K.installId);
  localStorage.removeItem(K.installRegistered);
  if (!id) return { serverDeleted: false };
  // 3. poproś serwer o usunięcie rekordów tego ID
  try {
    if (mode === "supabase") {
      if (!navigator.onLine) return { serverDeleted: false };
      const res = await sbFetch("/rest/v1/rpc/delete_my_stats", {
        method: "POST",
        body: JSON.stringify({ p_install_id: id }),
      });
      return { serverDeleted: res.ok };
    }
    const srv = localServer();
    srv.launches = srv.launches.filter((l) => l.install_id !== id);
    srv.installs = srv.installs.filter((l) => l.install_id !== id);
    writeJSON(K.localServer, srv);
    const check = localServer();
    const gone = !check.launches.some((l) => l.install_id === id) && !check.installs.some((l) => l.install_id === id);
    return { serverDeleted: gone };
  } catch {
    return { serverDeleted: false };
  }
}

/* ---------------- kolejka ---------------- */

function readOutbox() {
  const v = readJSON(K.outbox, []);
  return Array.isArray(v) ? v : [];
}
function enqueue(item) {
  const box = readOutbox();
  box.push({ qid: uuid(), at: new Date().toISOString(), ...item });
  writeJSON(K.outbox, box.slice(-500));
}
export function pendingCount() {
  return readOutbox().length;
}
export function pendingFeedbackCount() {
  return readOutbox().filter((i) => i.kind === "feedback").length;
}

let launchRecorded = false;
/** Jedno uruchomienie = jedno załadowanie aplikacji. Tylko po zgodzie. */
export function recordLaunch() {
  if (!hasConsent() || !getInstallId() || launchRecorded) return;
  launchRecorded = true;
  enqueue({ kind: "launch", standalone: isStandalone() });
}

/**
 * Zgłoszenie pomysłu / błędu / wątpliwości. Nie zawiera ID instalacji.
 * @returns {Promise<{sent: boolean, queued: boolean}>}
 */
export async function submitFeedback(fb) {
  const record = {
    id: uuid(),
    type: fb.type,
    title: String(fb.title || "").slice(0, 120),
    description: String(fb.description || "").slice(0, 4000),
    contact: fb.contact ? String(fb.contact).slice(0, 200) : null,
    app_version: APP_VERSION,
    screen: fb.screen || null,
    scenario_id: fb.scenarioId || null,
    created_at: new Date().toISOString(),
  };
  enqueue({ kind: "feedback", record });
  const before = pendingFeedbackCount();
  await flush();
  const stillQueued = readOutbox().some((i) => i.kind === "feedback" && i.record?.id === record.id);
  return { sent: !stillQueued, queued: stillQueued, before };
}

let flushing = false;
/** Wysyła kolejkę. Bezpieczne do wielokrotnego wywoływania. */
export async function flush() {
  if (flushing || !navigator.onLine) return;
  flushing = true;
  try {
    const box = readOutbox();
    const keep = [];
    for (const item of box) {
      if (item.kind !== "feedback" && (!hasConsent() || !getInstallId())) continue; // brak zgody: wyrzuć
      let ok = false;
      try {
        ok = await sendItem(item);
      } catch {
        ok = false;
      }
      if (!ok) keep.push(item);
    }
    // zachowaj też to, co dopisano w trakcie wysyłki
    const added = readOutbox().filter((i) => !box.some((b) => b.qid === i.qid));
    writeJSON(K.outbox, [...keep, ...added]);
  } finally {
    flushing = false;
  }
}

async function sendItem(item) {
  const id = getInstallId();
  if (mode === "local") {
    const srv = localServer();
    if (item.kind === "launch") srv.launches.push({ install_id: id, created_at: item.at, app_version: APP_VERSION, standalone: item.standalone });
    if (item.kind === "install" && !srv.installs.some((i) => i.install_id === id))
      srv.installs.push({ install_id: id, created_at: item.at, app_version: APP_VERSION, platform: platform() });
    if (item.kind === "feedback") srv.feedback.unshift({ ...item.record, status: "nowe" });
    writeJSON(K.localServer, srv);
    return true;
  }
  if (item.kind === "launch") {
    const r = await sbFetch("/rest/v1/launches", {
      method: "POST",
      body: JSON.stringify({ install_id: id, app_version: APP_VERSION, standalone: Boolean(item.standalone), created_at: item.at }),
    });
    return r.ok;
  }
  if (item.kind === "install") {
    if (localStorage.getItem(K.installRegistered) === id) return true;
    const r = await sbFetch("/rest/v1/installs", {
      method: "POST",
      body: JSON.stringify({ install_id: id, app_version: APP_VERSION, platform: platform() }),
    });
    if (r.ok || r.status === 409) {
      localStorage.setItem(K.installRegistered, id);
      return true;
    }
    return false;
  }
  if (item.kind === "feedback") {
    const r = await sbFetch("/rest/v1/feedback", { method: "POST", body: JSON.stringify(item.record) });
    return r.ok || r.status === 409;
  }
  return true;
}

function sbFetch(path, init = {}, token) {
  return fetch(BACKEND.supabaseUrl + path, {
    ...init,
    headers: {
      apikey: BACKEND.supabaseAnonKey,
      Authorization: `Bearer ${token || BACKEND.supabaseAnonKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
      ...(init.headers || {}),
    },
  });
}

function localServer() {
  const v = readJSON(K.localServer, null);
  return v && Array.isArray(v.launches) ? v : { launches: [], installs: [], feedback: [] };
}

/** Start: podłącz zdarzenia sieci i wyślij zaległości. */
export function initBackend() {
  window.addEventListener("online", () => flush());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") flush();
  });
  recordLaunch();
  flush();
}

/* ---------------- panel admina ---------------- */

export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function adminSession() {
  try {
    const s = JSON.parse(sessionStorage.getItem(K.adminSession) || "null");
    if (s && s.expiresAt && s.expiresAt < Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}
export function adminLogout() {
  sessionStorage.removeItem(K.adminSession);
}


function emailFromJwt(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.email || payload.user_metadata?.email || "";
  } catch {
    return "";
  }
}

/**
 * Złap token odzyskiwania z hasha (albo ze schowka ustawionego w index.html przed routerem)
 * i zamień adres na #/admin, zanim router potraktuje access_token jako ścieżkę.
 * @returns {{ recovery: boolean, error?: string }}
 */
export async function consumeAuthRedirect() {
  const stashKey = "zrm-trener-auth-hash";
  const rawHash = sessionStorage.getItem(stashKey) || (location.hash.startsWith("#/") ? "" : location.hash.replace(/^#/, ""));
  sessionStorage.removeItem(stashKey);
  const params = new URLSearchParams(rawHash);
  const search = new URLSearchParams(location.search);
  const err = params.get("error_description") || params.get("error") || search.get("error_description") || search.get("error");
  const access = params.get("access_token");
  const isRecovery = params.get("type") === "recovery" || search.get("admin-recovery") === "1";
  const clean = () => {
    const url = new URL(location.href);
    url.searchParams.delete("admin-recovery");
    url.searchParams.delete("error");
    url.searchParams.delete("error_description");
    url.hash = "#/admin";
    const q = url.searchParams.toString();
    history.replaceState(null, "", url.pathname + (q ? "?" + q : "") + "#/admin");
  };
  if (err && isRecovery) {
    sessionStorage.setItem("zrm-trener-recovery-error", err);
    clean();
    return { recovery: false, error: err };
  }
  if (access && isRecovery) {
    const expiresIn = Number(params.get("expires_in") || 3600);
    let email = emailFromJwt(access);
    if (!email) {
      try {
        const r = await fetch(`${BACKEND.supabaseUrl}/auth/v1/user`, { headers: { apikey: BACKEND.supabaseAnonKey, Authorization: `Bearer ${access}` } });
        if (r.ok) email = (await r.json()).email || "";
      } catch { /* e-mail uzupełnimy puste pole */ }
    }
    sessionStorage.setItem(K.adminSession, JSON.stringify({
      mode: "supabase",
      token: access,
      refresh: params.get("refresh_token") || "",
      expiresAt: Date.now() + expiresIn * 1000,
      recovery: true,
      email,
    }));
    sessionStorage.removeItem("zrm-trener-recovery-error");
    clean();
    return { recovery: true };
  }
  if (search.get("admin-recovery") === "1") clean();
  return { recovery: Boolean(adminSession()?.recovery) };
}

export function pendingRecovery() {
  return Boolean(adminSession()?.recovery);
}

export function recoveryError() {
  return sessionStorage.getItem("zrm-trener-recovery-error") || "";
}

/** Odpowiednik supabase.auth.resetPasswordForEmail(email, { redirectTo }). */
export async function adminRequestPasswordReset(email) {
  if (mode !== "supabase") return { ok: false, error: "Odzyskiwanie hasła jest dostępne tylko w trybie Supabase." };
  const addr = (email || "").trim();
  if (!addr) return { ok: false, error: "Podaj e-mail, na który wyślemy link." };
  const url = `${BACKEND.supabaseUrl}/auth/v1/recover?redirect_to=${encodeURIComponent(ADMIN_RECOVERY_REDIRECT)}`;
  const r = await fetch(url, {
    method: "POST",
    headers: { apikey: BACKEND.supabaseAnonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email: addr }),
  });
  if (!r.ok) return { ok: false, error: "Nie udało się wysłać wiadomości. Spróbuj ponownie za chwilę." };
  return { ok: true };
}

/** Odpowiednik supabase.auth.updateUser({ password }). */
export async function adminUpdatePassword(password) {
  const s = adminSession();
  if (!s?.token) return { ok: false, error: "Brak sesji odzyskiwania. Otwórz świeży link z wiadomości." };
  const r = await fetch(`${BACKEND.supabaseUrl}/auth/v1/user`, {
    method: "PUT",
    headers: { apikey: BACKEND.supabaseAnonKey, Authorization: `Bearer ${s.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (!r.ok) {
    let msg = "Nie udało się zapisać hasła.";
    try {
      const j = await r.json();
      if (j?.msg) msg = j.msg;
      else if (j?.error_description) msg = j.error_description;
    } catch { /* zostaw domyślny */ }
    return { ok: false, error: msg };
  }
  if (s.recovery) {
    s.recovery = false;
    sessionStorage.setItem(K.adminSession, JSON.stringify(s));
  }
  sessionStorage.removeItem("zrm-trener-recovery-error");
  return { ok: true };
}

/** @returns {Promise<{ok: boolean, error?: string}>} */
export async function adminLogin(email, password, localHash) {
  if (mode === "local") {
    const h = await sha256Hex(password);
    if (h !== localHash) return { ok: false, error: "Nieprawidłowe hasło." };
    sessionStorage.setItem(K.adminSession, JSON.stringify({ mode: "local", expiresAt: Date.now() + 3600e3 }));
    return { ok: true };
  }
  const r = await fetch(`${BACKEND.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: BACKEND.supabaseAnonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!r.ok) return { ok: false, error: "Nieprawidłowy e-mail lub hasło." };
  const j = await r.json();
  sessionStorage.setItem(
    K.adminSession,
    JSON.stringify({ mode: "supabase", token: j.access_token, expiresAt: Date.now() + (j.expires_in || 3600) * 1000 })
  );
  return { ok: true };
}

/** Dane demo — wyraźnie oznaczone w panelu jako DEMO. */
function demoData() {
  const days = [];
  const base = new Date();
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(base);
    d.setDate(d.getDate() - i);
    const launches = 8 + ((i * 7) % 11) + (i < 4 ? 6 : 0);
    days.push({ day: d.toISOString().slice(0, 10), launches, devices: Math.max(3, Math.round(launches / 2.4)) });
  }
  const feedback = [
    { id: "demo-1", type: "pomysl", title: "Tryb nocny z czerwonym światłem", description: "DEMO: przykładowe zgłoszenie.", contact: null, app_version: "0.2.0", screen: "start", scenario_id: null, created_at: new Date(Date.now() - 86400e3).toISOString(), status: "nowe", demo: true },
    { id: "demo-2", type: "blad-aplikacja", title: "Timer miga po obrocie ekranu", description: "DEMO: przykładowe zgłoszenie.", contact: "demo@example.com", app_version: "0.2.0", screen: "decyzja", scenario_id: "als-makieta-01", created_at: new Date(Date.now() - 3 * 86400e3).toISOString(), status: "w-toku", demo: true },
    { id: "demo-3", type: "watpliwosc", title: "Źródło w kroku 2", description: "DEMO: przykładowe zgłoszenie.", contact: null, app_version: "0.1.0", screen: "omowienie", scenario_id: "als-makieta-01", created_at: new Date(Date.now() - 6 * 86400e3).toISOString(), status: "zamkniete", demo: true },
  ];
  return { days, feedback };
}

/**
 * @returns {Promise<{demo: boolean, totals: {launches:number, devices:number, today:number, todayDevices:number}, days: Array, feedback: Array, local?: object}>}
 */
export async function adminLoadDashboard() {
  const s = adminSession();
  if (!s) throw new Error("Brak sesji administratora.");
  if (s.mode === "local") {
    const demo = demoData();
    const srv = localServer();
    // dołóż prawdziwe dane z tego urządzenia (tryb local)
    const today = new Date().toISOString().slice(0, 10);
    const localToday = srv.launches.filter((l) => (l.created_at || "").slice(0, 10) === today).length;
    const days = demo.days.map((d) => (d.day === today ? { ...d, launches: d.launches + localToday } : d));
    const feedback = [...srv.feedback.map((f) => ({ ...f, demo: false, local: true })), ...demo.feedback];
    const totals = {
      launches: days.reduce((a, d) => a + d.launches, 0) + 412,
      devices: 57 + new Set(srv.installs.map((i) => i.install_id)).size,
      today: days[days.length - 1].launches,
      todayDevices: days[days.length - 1].devices,
    };
    return { demo: true, totals, days, feedback, local: { launches: srv.launches.length, installs: srv.installs.length, feedback: srv.feedback.length } };
  }
  const get = async (p) => {
    const r = await sbFetch(p, { headers: { Prefer: "" } }, s.token);
    if (!r.ok) throw new Error(`Błąd serwera (${r.status}).`);
    return r.json();
  };
  const [tot, days, feedback] = await Promise.all([
    get("/rest/v1/admin_stats_totals?select=*"),
    get("/rest/v1/admin_stats_daily?select=*&order=day.desc&limit=14"),
    get("/rest/v1/feedback?select=*&order=created_at.desc&limit=200"),
  ]);
  const t = tot[0] || {};
  return {
    demo: false,
    totals: { launches: t.launches_total || 0, devices: t.devices_total || 0, today: t.launches_today || 0, todayDevices: t.devices_today || 0 },
    days: days.reverse(),
    feedback,
  };
}

export async function adminSetStatus(id, status) {
  const s = adminSession();
  if (!s) return false;
  if (s.mode === "local") {
    const srv = localServer();
    const f = srv.feedback.find((x) => x.id === id);
    if (f) {
      f.status = status;
      writeJSON(K.localServer, srv);
    }
    return true; // demo: status zmienia się tylko w widoku
  }
  const r = await sbFetch(`/rest/v1/feedback?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ status }) }, s.token);
  return r.ok;
}
