/** Ukryty panel admina (#/admin). Tryb local: dane DEMO + kolejka tego urządzenia. Tryb supabase: Supabase Auth + RLS. */
import { h, icon, snackbar } from "../ui.js";
import { go } from "../core.js";
import { mode, adminSession, adminLogin, adminLogout, adminLoadDashboard, adminSetStatus, pendingRecovery, adminRequestPasswordReset, adminUpdatePassword, recoveryError } from "../backend.js";
import { ADMIN_LOCAL_PASSWORD_SHA256, APP_NAME } from "../config.js";
import { FEEDBACK_TYPES } from "../legal.js";

const STATUS = [["nowe", "Nowe"], ["w-toku", "W toku"], ["zamkniete", "Zamknięte"]];
const TYPE_LABEL = Object.fromEntries(FEEDBACK_TYPES.map((t) => [t.id, t.label]));

function shell(children) {
  return h("div", { class: "screen", "data-screen": "admin", style: { maxWidth: "900px" } },
    h("header", { class: "topbar" }, h("h1", {}, `${APP_NAME} · panel admina`),
      adminSession() ? h("button", { class: "icon-btn", "aria-label": "Wyloguj", onclick: () => { adminLogout(); go("#/admin"); } }, icon("logout")) : null),
    h("main", { id: "main", class: "content", tabindex: "-1" }, children));
}

export async function adminScreen() {
  document.title = "Panel admina";
  if (pendingRecovery()) return setPasswordView();
  if (!adminSession()) return loginView();
  let data;
  try {
    data = await adminLoadDashboard();
  } catch (e) {
    adminLogout();
    return shell([h("p", { role: "alert" }, `Nie udało się wczytać danych: ${e.message}`), h("button", { class: "btn btn-filled", onclick: () => go("#/admin") }, "Zaloguj ponownie")]);
  }
  const max = Math.max(1, ...data.days.map((d) => d.launches));
  let filter = "wszystkie";
  const tbody = h("tbody");
  const drawRows = () => {
    tbody.replaceChildren(...data.feedback.filter((f) => filter === "wszystkie" || f.status === filter).map((f) => h("tr", { "data-testid": "fb-row" },
      h("td", {}, h("b", {}, f.title || "—"), h("div", { class: "xs muted" }, `${TYPE_LABEL[f.type] || f.type} · ${new Date(f.created_at).toLocaleString("pl-PL")}`), f.demo ? h("span", { class: "tag tag-mock" }, "DEMO") : f.local ? h("span", { class: "tag tag-free" }, "to urządzenie") : null),
      h("td", { class: "small" }, f.description, h("div", { class: "xs muted" }, `wersja ${f.app_version || "—"} · ekran: ${f.screen || "—"} · scenariusz: ${f.scenario_id || "—"}${f.contact ? ` · kontakt: ${f.contact}` : ""}`)),
      h("td", {}, h("label", { class: "sr-only", for: `st-${f.id}` }, "Status"), h("select", { class: "status-select", id: `st-${f.id}`, onchange: async (e) => {
        const ok = await adminSetStatus(f.id, e.target.value);
        if (ok) { f.status = e.target.value; snackbar("Zmieniono status."); } else snackbar("Nie udało się zmienić statusu.");
      } }, STATUS.map(([v, l]) => h("option", { value: v, selected: f.status === v ? true : null }, l)))))));
  };
  drawRows();
  const counts = Object.fromEntries(STATUS.map(([v]) => [v, data.feedback.filter((f) => f.status === v).length]));
  return shell([
    data.demo ? h("p", { class: "demo-flag", "data-testid": "demo-flag" }, "DANE DEMO — backend w trybie „local”. Liczby i zgłoszenia oznaczone DEMO są przykładowe. Prawdziwe są tylko pozycje „to urządzenie”.") : h("p", { class: "info-box" }, icon("info"), "Supabase (UE, Frankfurt) · dane na żywo"),
    h("div", { class: "grid2" },
      h("div", { class: "stat" }, h("b", { "data-testid": "launch-today" }, String(data.totals.today)), h("span", { class: "small muted" }, "uruchomienia dziś")),
      h("div", { class: "stat" }, h("b", {}, String(data.totals.launches)), h("span", { class: "small muted" }, "uruchomienia łącznie")),
      h("div", { class: "stat" }, h("b", {}, String(data.totals.todayDevices)), h("span", { class: "small muted" }, "unikalne urządzenia dziś")),
      h("div", { class: "stat" }, h("b", {}, String(data.totals.devices)), h("span", { class: "small muted" }, "unikalne urządzenia łącznie"))),
    data.local ? h("p", { class: "xs muted" }, `To urządzenie (tryb local): uruchomienia ${data.local.launches}, instalacje ${data.local.installs}, zgłoszenia ${data.local.feedback}.`) : null,
    h("section", { class: "card" }, h("b", {}, "Uruchomienia dziennie (14 dni)"),
      h("div", { class: "bars", style: { height: "120px", marginTop: "10px" }, role: "img", "aria-label": "Wykres uruchomień dziennie" }, data.days.map((d) => h("i", { title: `${d.day}: ${d.launches}`, style: { height: `${(d.launches / max) * 100}%` } }))),
      h("div", { class: "row xs muted", style: { justifyContent: "space-between" } }, h("span", {}, data.days[0]?.day || ""), h("span", {}, data.days[data.days.length - 1]?.day || ""))),
    h("div", { class: "row" }, h("h2", { class: "h2 grow" }, "Zgłoszenia"),
      h("label", { class: "sr-only", for: "flt" }, "Filtr"),
      h("select", { class: "status-select", id: "flt", onchange: (e) => { filter = e.target.value; drawRows(); } },
        h("option", { value: "wszystkie" }, `Wszystkie (${data.feedback.length})`), STATUS.map(([v, l]) => h("option", { value: v }, `${l} (${counts[v]})`)))),
    h("div", { style: { overflowX: "auto" } }, h("table", { class: "admin-table" }, h("thead", {}, h("tr", {}, h("th", {}, "Zgłoszenie"), h("th", {}, "Opis i kontekst"), h("th", {}, "Status"))), tbody)),
  ]);
}

function loginView() {
  const email = h("input", { class: "input", id: "ad-email", type: "email", autocomplete: "username", "data-testid": "ad-email" });
  const pass = h("input", { class: "input", id: "ad-pass", type: "password", autocomplete: "current-password", required: true, "data-testid": "ad-pass" });
  const err = h("p", { role: "alert", class: "small", style: { color: "var(--error)" } });
  const info = h("p", { role: "status", class: "small muted", "data-testid": "ad-forgot-sent" });
  return shell([
    h("form", { class: "card stack", style: { maxWidth: "420px" }, onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = "";
      const r = await adminLogin(email.value.trim(), pass.value, ADMIN_LOCAL_PASSWORD_SHA256).catch(() => ({ ok: false, error: "Brak połączenia z serwerem." }));
      if (r.ok) go("#/admin");
      else err.textContent = r.error;
    } },
      h("h2", { class: "h2" }, "Logowanie"),
      h("p", { class: "small muted" }, mode === "supabase" ? "Konto administratora Supabase (e-mail i hasło)." : "Tryb local: hasło panelu demo. Dane w tym trybie są przykładowe."),
      mode === "supabase" ? h("div", { class: "field" }, h("label", { for: "ad-email" }, "E-mail"), email) : null,
      h("div", { class: "field" }, h("label", { for: "ad-pass" }, "Hasło"), pass),
      err,
      h("button", { class: "btn btn-filled btn-block", type: "submit", "data-testid": "ad-login" }, "Zaloguj"),
      mode === "supabase" ? h("button", { class: "btn btn-text btn-block", type: "button", "data-testid": "ad-forgot", onclick: async () => {
        err.textContent = "";
        info.textContent = "";
        const r = await adminRequestPasswordReset(email.value.trim()).catch(() => ({ ok: false, error: "Brak połączenia z serwerem." }));
        if (r.ok) info.textContent = "Jeśli konto istnieje, wysłaliśmy wiadomość z linkiem do ustawienia hasła.";
        else err.textContent = r.error;
      } }, "Nie pamiętam hasła") : null,
      info),
    h("p", { class: "xs muted" }, "Strona ukryta, nieindeksowana. Panel nie pokazuje identyfikatorów instalacji."),
  ]);
}

function setPasswordView() {
  const s = adminSession() || {};
  const email = h("input", { class: "input", id: "ad-recovery-email", type: "email", value: s.email || "", readonly: true, autocomplete: "username", "data-testid": "ad-recovery-email" });
  const pass = h("input", { class: "input", id: "new-password", name: "password", type: "password", autocomplete: "new-password", required: true, minLength: 8, "data-testid": "new-password" });
  const err = h("p", { role: "alert", class: "small", style: { color: "var(--error)" } }, recoveryError());
  const ok = h("p", { role: "status", class: "ok-box", "data-testid": "ad-password-saved", hidden: true }, "Hasło zapisane");
  const save = h("button", { class: "btn btn-filled btn-block", type: "submit", "data-testid": "ad-save-password" }, "Zapisz hasło");
  return shell([
    h("form", { class: "card stack", style: { maxWidth: "420px" }, onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = "";
      ok.hidden = true;
      if ((pass.value || "").length < 8) { err.textContent = "Hasło musi mieć co najmniej 8 znaków."; pass.focus(); return; }
      save.disabled = true;
      const r = await adminUpdatePassword(pass.value).catch(() => ({ ok: false, error: "Brak połączenia z serwerem." }));
      save.disabled = false;
      if (!r.ok) { err.textContent = r.error; return; }
      ok.hidden = false;
      pass.value = "";
    } },
      h("h2", { class: "h2" }, "Ustaw nowe hasło"),
      h("p", { class: "small muted" }, "Wpisz nowe hasło do panelu administratora. Link z wiadomości jest jednorazowy."),
      h("div", { class: "field" }, h("label", { for: "ad-recovery-email" }, "E-mail"), email),
      h("div", { class: "field" }, h("label", { for: "new-password" }, "Nowe hasło"), pass),
      err, ok, save),
  ]);
}
