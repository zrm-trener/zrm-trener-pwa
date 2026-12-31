/** Profil (28), Ustawienia (29), Wygląd (29b), Prywatność (30), Usuń dane (31), Zakup (32), Źródła (33), O aplikacji (34), Offline (35), Zgłoszenia. */
import { h, icon, openModal, snackbar, download } from "../ui.js";
import { subScreen, go, humor, initials, listItem, t15Footer, logo, runtime, openFeedback, setConsentFlag, nDecyzji, nScenariuszy, vibrationSupported, isIOS, isAndroid, loadIndex, loadScenario } from "../core.js";
import { sourceInfo } from "../sources.js";
import { sourceBlock } from "./scenario.js";
import { soundAttribution } from "../audio.js";
import { getState, updateState, exportAll, wipeAll } from "../storage.js";
import { T, STATS_CONSENT, FEEDBACK_TEXTS, FEEDBACK_TYPES } from "../legal.js";
import { APP_NAME, APP_NAME_TM, APP_SLOGAN, APP_VERSION, APP_BUILD, CONTENT_UPDATED, LEGAL_PLACEHOLDERS as P, PRICE_PLACEHOLDER, FREE_SCENARIOS, BACKEND_MODE, CHANGELOG } from "../config.js";
import { THEME_SWATCHES } from "../theme-swatches.js";
import { applyTheme } from "../theme.js";
import { withdrawStatsConsent, onStatsConsentGranted, submitFeedback, getInstallId, mode as backendMode, pendingFeedbackCount } from "../backend.js";
import { canInstall, promptInstall, isStandalone } from "./install.js";
import { docSheet, policyLink } from "./onboarding.js";

const ROLE_LABEL = { student: "student/ka ratownictwa", ratownik: "ratownik/czka w ZRM lub na SOR" };

/* ---------------- 28 profil ---------------- */
export function profilScreen() {
  const s = getState();
  return subScreen("profil", "Profil", [
    h("div", { class: "row" }, h("span", { class: "avatar", style: { width: "56px", height: "56px", fontSize: "1.25rem" } }, initials()),
      h("div", {}, h("b", { class: "h2" }, s.profile.name || "Gość"), h("p", { class: "small muted" }, `Gość · ${ROLE_LABEL[s.profile.role] || ""} · cel: ${nDecyzji(s.profile.dailyGoal)} dziennie`))),
    h("div", { class: "card row" }, icon("wifiOff"), h("div", {}, h("b", {}, "Synchronizacja: wyłączona"), h("p", { class: "small muted" }, "dane na telefonie · konto i kopia w chmurze: później (Faza 3)"))),
    s.purchased ? null : h("section", { class: "card hero row" },
      h("div", { class: "grow" }, h("p", { class: "overline", style: { color: "inherit", opacity: 0.8 } }, "Wersja darmowa"), h("b", {}, `${nScenariuszy(FREE_SCENARIOS)} i szybki quiz`)),
      h("a", { class: "btn btn-accent", href: "#/zakup", style: { background: "var(--hero-accent)", color: "var(--on-hero-accent)" } }, "Pełna wersja")),
    h("div", { class: "list" },
      canInstall() ? listItem({ onclick: promptInstall, lead: icon("install"), title: "Zainstaluj aplikację", sub: "ekran główny, pełny ekran, offline", testid: "pr-install" }) : null,
      listItem({ href: "#/ustawienia", lead: icon("settings"), title: "Ustawienia", sub: "motyw, powiadomienia, dźwięki", testid: "pr-settings" }),
      listItem({ href: "#/prywatnosc", lead: icon("lock"), title: "Prywatność i dane", sub: "eksport, zgody, usuwanie danych", testid: "pr-privacy" }),
      listItem({ onclick: () => openFeedback({ type: "pomysl", screen: "profil", scenarioId: null }), lead: icon("flag"), title: "Zgłoś pomysł lub błąd", sub: "pomysł, sugestia, błąd w treści lub w działaniu", testid: "pr-feedback" }),
      listItem({ href: "#/zrodla", lead: icon("doc"), title: "Źródła i licencje", testid: "pr-sources" }),
      listItem({ href: "#/o-aplikacji", lead: icon("info"), title: "O aplikacji", sub: "zastrzeżenia, wersja treści", testid: "pr-about" }),
      listItem({ href: "#/kontakt", lead: icon("phone"), title: "Kontakt", testid: "pr-contact" })),
    t15Footer(),
  ], { backTo: "#/start" });
}

/* ---------------- 29 ustawienia ---------------- */
function switchRow(label, desc, key, { onChange, testid, disabled } = {}) {
  const s = getState().settings;
  const id = `sw-${key}`;
  return h("div", { class: "switch-row" },
    h("label", { class: "grow", for: id }, h("b", { style: { display: "block" } }, label), desc ? h("span", { class: "small muted" }, desc) : null),
    h("input", { type: "checkbox", role: "switch", class: "switch", id, checked: s[key] && !disabled ? true : null, disabled: disabled || null, "data-testid": testid || id, onchange: (e) => {
      updateState((st) => { st.settings[key] = e.target.checked; });
      onChange && onChange(e.target.checked);
      applyTheme();
    } }));
}

export function ustawieniaScreen() {
  const s = getState().settings;
  const accentName = THEME_SWATCHES[s.accent]?.nazwa || "Karetka";
  const modeName = { system: "Systemowy", light: "Jasny", dark: "Ciemny" }[s.mode];
  return subScreen("ustawienia", "Ustawienia", [
    h("p", { class: "section-title" }, "Wygląd"),
    h("div", { class: "list" }, listItem({ href: "#/wyglad", lead: icon("palette"), title: "Wygląd", sub: `${modeName} · ${accentName}`, testid: "set-wyglad" })),
    h("p", { class: "section-title" }, "Powiadomienia"),
    h("div", { class: "list" },
      listItem({ href: "#/przypomnienia", lead: icon("bell"), title: "Przypomnienia o quizie", sub: getState().reminders?.enabled ? "włączone · godziny i tryb po dyżurze" : "wyłączone · 07:30 / 12:30 / 19:00, cisza 22:00–07:00", testid: "set-przypomnienia" }),
      switchRow("Jedna decyzja dziennie", "przypomnienie codziennie o 18:00 · w prototypie bez wysyłki", "notifDaily"),
      switchRow("Przypomnienia o powtórkach", "gdy są na dziś · w prototypie bez wysyłki", "notifReviews")),
    h("p", { class: "section-title" }, "Scenariusz"),
    h("div", { class: "list" },
      switchRow("Dźwięki: alarmy monitora, syrena", humor("sound"), "sound"),
      switchRow("Wibracja 5 s przed końcem", vibrationSupported() ? "razem ze zmianą koloru timera" : (isIOS() ? "niedostępne na iPhonie" : "niedostępne na tym urządzeniu"), "vibration", { disabled: !vibrationSupported() }),
      switchRow("Ogranicz animacje", "timer nie pulsuje, przejścia bez ruchu", "reduceMotion")),
    h("p", { class: "section-title" }, "Prywatność i pomoc"),
    h("div", { class: "list" },
      listItem({ href: "#/prywatnosc", lead: icon("lock"), title: "Prywatność i dane", sub: "zgody, eksport, usuwanie" }),
      listItem({ onclick: () => openFeedback({ type: "blad-aplikacja", screen: "ustawienia", scenarioId: null }), lead: icon("flag"), title: "Zgłoś pomysł lub błąd", testid: "set-feedback" }),
      listItem({ onclick: () => docSheet("regulamin"), lead: icon("doc"), title: "Regulamin", sub: `wersja ${CONTENT_UPDATED}` }),
      listItem({ onclick: () => docSheet("polityka"), lead: icon("doc"), title: "Polityka prywatności", sub: `wersja ${CONTENT_UPDATED}` }),
      listItem({ href: "#/zrodla", lead: icon("doc"), title: "Źródła i licencje" }),
      listItem({ href: "#/o-aplikacji", lead: icon("info"), title: "O aplikacji" }),
      listItem({ href: "#/kontakt", lead: icon("phone"), title: "Kontakt" })),
    t15Footer(),
  ], { backTo: "#/profil" });
}

/* ---------------- 29b wygląd ---------------- */
export function wygladScreen() {
  const s = getState().settings;
  const preview = h("div", { class: "grid2", role: "group", "aria-label": "Podgląd na żywo" },
    h("div", { class: "card hero", style: { padding: "12px" } }, h("b", { class: "small" }, `Dzień dobry${getState().profile.name ? `, ${getState().profile.name}` : ""}`), h("div", { class: "bar hero", style: { margin: "8px 0" } }, h("i", { style: { width: "60%" } })), h("span", { class: "continue", style: { marginTop: "4px", minHeight: "36px", padding: "6px 12px" } }, h("b", { class: "small" }, "Kontynuuj"))),
    h("div", { class: "card", style: { background: "var(--spokojnie-container)", color: "var(--spokojnie-on-container)", padding: "12px" } }, h("div", { class: "row small" }, icon("clock"), h("b", {}, "Spokojnie")), h("b", { class: "tnum", style: { fontSize: "1.75rem" } }, "0:14"), h("p", { class: "xs" }, "krok 2 z 3")));
  const seg = (key, opts, label) => {
    const btns = opts.map(([v, l]) => h("button", { "aria-pressed": String(s[key] === v), "data-testid": `${key}-${v}`, onclick: () => {
      updateState((st) => { st.settings[key] = v; });
      btns.forEach((b, i) => b.setAttribute("aria-pressed", String(opts[i][0] === v)));
      applyTheme();
    } }, s[key] === v ? "✓ " : "", l));
    return h("div", { class: "seg", role: "group", "aria-label": label }, btns);
  };
  const sw = Object.entries(THEME_SWATCHES).map(([id, t]) => h("button", { class: "swatch", "aria-pressed": String(s.accent === id), "aria-label": `Motyw ${t.nazwa}`, "data-testid": `accent-${id}`, onclick: () => {
    updateState((st) => { st.settings.accent = id; });
    sw.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
    applyTheme();
  }, "data-id": id }, h("i", { style: { background: `linear-gradient(135deg, ${t.light} 0 60%, ${t.lightC || t.dark} 60%)` } }), t.nazwa));
  return subScreen("wyglad", "Wygląd", [
    h("p", { class: "section-title" }, "Motyw"),
    seg("mode", [["system", "Zgodny z systemem"], ["light", "Jasny"], ["dark", "Ciemny"]], "Motyw"),
    h("p", { class: "section-title" }, "Kolory"),
    h("div", { class: "swatches" }, sw),
    h("div", { class: "switch-row", style: { padding: "8px 0" } },
      h("label", { class: "grow", for: "sw-myou" }, h("b", { style: { display: "block" } }, "Kolory z tapety (Material You)"), h("span", { class: "small muted" }, "Android 12+ w aplikacji natywnej. W wersji przeglądarkowej (PWA) system nie udostępnia kolorów tapety, więc opcja jest niedostępna. Stany i kategorie zostają stałe.")),
      h("input", { type: "checkbox", role: "switch", class: "switch", id: "sw-myou", disabled: true })),
    h("p", { class: "section-title" }, "Podgląd"),
    preview,
    h("p", { class: "small muted" }, "Kolory alarmu, timera, odpowiedzi i kategorii są stałe, żeby zawsze znaczyły to samo."),
    h("p", { class: "section-title" }, "Rozmiar tekstu"),
    seg("textSize", [["system", "Zgodny z systemem"], ["large", "Większy"]], "Rozmiar tekstu"),
    h("div", { class: "list", style: { background: "transparent" } },
      switchRow("Wysoki kontrast", "mocniejsze obrysy i tła", "highContrast"),
      switchRow("Teksty z humorem", "powitania i puste stany, nigdy w scenariuszu", "humor", { testid: "sw-humor" })),
  ], { backTo: "#/ustawienia" });
}

/* ---------------- 30 prywatność i dane ---------------- */
export function prywatnoscScreen() {
  const c = getState().consents || {};
  const statsSwitch = h("input", { type: "checkbox", role: "switch", class: "switch", id: "sw-stats", "data-testid": "sw-stats", checked: c.stats ? true : null, onchange: async (e) => {
    const on = e.target.checked;
    if (on) {
      // włączenie = zgoda; najpierw pełna treść zgody (nic nie jest wstępnie zaznaczone)
      e.target.checked = false;
      const m = openModal(h("div", { class: "stack" },
        h("h2", { class: "h2" }, STATS_CONSENT.title), h("p", { class: "small" }, STATS_CONSENT.body, " ", STATS_CONSENT.detailsPre, policyLink(STATS_CONSENT.detailsLink), STATS_CONSENT.detailsPost),
        h("div", { class: "consent-btns" },
          h("button", { class: "btn btn-outline", "data-testid": "t7-no", onclick: () => m.close() }, STATS_CONSENT.no),
          h("button", { class: "btn btn-outline", "data-testid": "t7-yes", onclick: () => {
            setConsentFlag("stats", true);
            onStatsConsentGranted();
            statsSwitch.checked = true;
            m.close();
            snackbar("Dziękujemy. Statystyki użycia włączone.");
          } }, STATS_CONSENT.yes))), { label: "Zgoda na statystyki użycia" });
      return;
    }
    setConsentFlag("stats", false);
    statsSwitch.disabled = true;
    const res = await withdrawStatsConsent();
    statsSwitch.disabled = false;
    const msg = `${STATS_CONSENT.withdrawnBase.replace(/^Zgoda wycofana\.\s*/, "")} ${res.serverDeleted ? `${STATS_CONSENT.withdrawnDeleted}.` : STATS_CONSENT.withdrawnAskEmail}`;
    const m = openModal(h("div", { class: "stack" }, h("h2", { class: "h2" }, "Zgoda wycofana"), h("p", { "data-testid": "withdraw-msg" }, msg),
      h("button", { class: "btn btn-filled btn-block", onclick: () => m.close() }, "OK")), { label: "Zgoda wycofana" });
  } });
  const mkt = h("input", { type: "checkbox", role: "switch", class: "switch", id: "sw-mkt", "data-testid": "sw-mkt", "aria-describedby": "mkt-text", checked: c.t6 ? true : null, onchange: (e) => setConsentFlag("t6", e.target.checked) });
  return subScreen("prywatnosc", "Prywatność i dane", [
    h("div", { class: "card row" }, icon("wifiOff"), h("p", { class: "small" }, "Twoje wyniki są tylko na tym telefonie. Nie wysyłamy ich nigdzie bez Twojej zgody.")),
    h("p", { class: "section-title" }, "Zgody (możesz wycofać)"),
    h("div", { class: "list" },
      h("div", { class: "switch-row" }, h("label", { class: "grow", for: "sw-mkt" }, h("b", { style: { display: "block" } }, "Informacje handlowe"), h("span", { class: "small muted" }, "powiadomienia")), mkt),
      h("p", { class: "xs muted", style: { padding: "0 16px 12px" }, id: "mkt-text", "data-testid": "t6-text" }, T.T6, c.t6At ? ` (zapisano lokalnie: ${new Date(c.t6At).toLocaleDateString("pl-PL")})` : ""),
      h("div", { class: "switch-row" }, h("label", { class: "grow", for: "sw-stats" }, h("b", { style: { display: "block" } }, STATS_CONSENT.settingsLabel), h("span", { class: "small muted" }, STATS_CONSENT.settingsDesc)), statsSwitch)),
    getInstallId() ? h("p", { class: "xs muted" }, `Identyfikator instalacji na tym urządzeniu: ${getInstallId().slice(0, 8)}… (usuwany po wycofaniu zgody)`) : h("p", { class: "xs muted", "data-testid": "no-id" }, "Na tym urządzeniu nie ma identyfikatora instalacji."),
    h("p", { class: "section-title" }, "Dokumenty i dane"),
    h("div", { class: "list" },
      listItem({ onclick: () => docSheet("polityka"), lead: icon("doc"), title: "Polityka prywatności", sub: "otwiera się i daje się zapisać" }),
      listItem({ onclick: () => docSheet("regulamin"), lead: icon("doc"), title: "Regulamin" }),
      listItem({ onclick: () => { download(`zrm-trener-dane-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(exportAll(), null, 2), "application/json"); snackbar("Zapisano plik z danymi (JSON)."); }, lead: icon("download"), title: "Eksport danych", sub: "plik z postępami (JSON)", testid: "export-data" }),
      listItem({ href: "#/kontakt", lead: icon("flag"), title: "Kontakt w sprawie danych" })),
    h("div", { class: "spacer" }),
    h("button", { class: "btn btn-outline btn-big btn-block", onclick: deleteDialog, "data-testid": "delete-data" }, icon("trash"), "Usuń dane z telefonu"),
    h("p", { class: "xs muted", style: { textAlign: "center" } }, `Usuwanie danych także przez stronę: ${P.usuwanieDanychUrl}`),
  ], { backTo: "#/profil" });
}

/* ---------------- 31 usuń dane ---------------- */
function deleteDialog() {
  const m = openModal(h("div", { class: "stack" },
    icon("trash"),
    h("h2", { class: "h2" }, "Usunąć dane z tego telefonu?"),
    h("p", { class: "small", "data-testid": "delete-note" }, "Usuniemy postępy, statystyki, powtórki i ustawienia. Tego nie da się cofnąć. " + `Zakup pełnej wersji zostaje ${storeAccount()}.`,),
    h("p", { class: "small muted" }, `Gdy pojawi się konto: ${T.T14}`),
    h("p", { class: "small", style: { fontWeight: 800 } }, "Najpierw zapisz kopię: Eksport danych."),
    h("div", { class: "actions row-end" },
      h("button", { class: "btn btn-text", onclick: () => m.close(), "data-autofocus": true }, "Anuluj"),
      h("button", { class: "btn btn-filled", "data-testid": "confirm-delete", onclick: async () => {
        if (getInstallId()) await withdrawStatsConsent();
        wipeAll();
        m.close();
        location.hash = "#/onboarding/1";
        location.reload();
      } }, "Usuń dane"))), { label: "Usuń dane" });
}

/* ---------------- 32 zakup (atrapa) ---------------- */
/** Konto sklepu w tekście „Usuń dane”: Google Play tylko na Androidzie (inaczej obiecywalibyśmy kanał, którego nie ma). */
function storeAccount() {
  if (isIOS()) return "na Twoim koncie App Store";
  if (isAndroid()) return "na Twoim koncie Google Play";
  return "na Twoim koncie w sklepie z aplikacjami";
}

/** Opis kanału płatności zależny od urządzenia (B16). */
function paymentChannel() {
  if (isIOS()) return "Płatność: App Store.";
  if (isAndroid()) return "Płatność: Google Play.";
  return "Płatność: sklep z aplikacjami na tym urządzeniu (Google Play albo App Store).";
}

export function zakupScreen() {
  let t8 = false;
  const buy = h("button", { class: "btn btn-filled btn-big btn-block", disabled: true, "data-testid": "buy", onclick: () => {
    const m = openModal(h("div", { class: "stack" }, h("h2", { class: "h2" }, "Prototyp: brak płatności"), h("p", {}, `To atrapa ekranu zakupu. Nie pobieramy żadnych opłat, cena „${PRICE_PLACEHOLDER}” to placeholder. W wydaniu sklepowym płatność obsłuży Google Play albo App Store, zależnie od urządzenia.`),
      h("button", { class: "btn btn-outline btn-block", onclick: () => { updateState((s) => { s.purchased = true; }); m.close(); snackbar("Tryb demo: odblokowano wszystkie scenariusze-makiety."); go("#/testy"); } }, "Odblokuj w trybie demo"),
      h("button", { class: "btn btn-text btn-block", onclick: () => m.close() }, "Zamknij")), { label: "Atrapa zakupu" });
  } }, icon("cart"), T.T8a);
  return subScreen("zakup", "Pełna wersja", [
    h("section", { class: "card hero" }, h("div", { class: "row" }, h("span", { class: "logo-sign" }, logo()), h("b", {}, `${APP_NAME} · pełna wersja`)),
      h("p", { class: "display tnum", style: { marginTop: "12px" } }, PRICE_PLACEHOLDER), h("p", { class: "small" }, "z VAT · jednorazowo · bez subskrypcji")),
    h("ul", { class: "stack", style: { listStyle: "none", padding: 0, margin: 0 } }, ["Wszystkie scenariusze ALS, BLS i urazy", "Egzamin próbny i pełne statystyki", "Torba ZRM i Pułapki kompetencji", "Aktualizacje treści w tej wersji"].map((t) => h("li", { class: "row" }, h("span", { style: { color: "var(--poprawna-main)" } }, icon("checkCircle")), t))),
    h("p", { class: "xs muted", "data-testid": "buy-seller" }, `Sprzedawca: ${P.sprzedawca}. ${paymentChannel()} Dostęp od razu po zakupie.`),
    h("p", { class: "small", style: { fontWeight: 700 } }, "Przed zakupem przeczytaj:"),
    h("div", { class: "list" },
      listItem({ onclick: () => docSheet("regulamin"), lead: icon("doc"), title: "Informacje przed zawarciem umowy", testid: "buy-info" }),
      listItem({ onclick: () => docSheet("regulamin"), lead: icon("doc"), title: "Regulamin", testid: "buy-terms" })),
    h("label", { class: "check" }, h("input", { type: "checkbox", "data-testid": "cb-t8", onchange: (e) => { t8 = e.target.checked; buy.disabled = !t8; } }), h("span", { class: "small" }, T.T8)),
    buy,
    h("button", { class: "btn btn-text", onclick: () => snackbar("Prototyp: brak zakupów do przywrócenia.") }, "Przywróć zakup"),
    h("p", { class: "xs muted" }, `Przy promocji: ${T.T18}`),
    h("p", { class: "xs muted", style: { textAlign: "center" } }, "PROTOTYP — atrapa ekranu, bez żadnych płatności."),
  ], { backTo: "#/profil" });
}

/* ---------------- 33 źródła i licencje ---------------- */
export async function zrodlaScreen() {
  const idx = await loadIndex();
  const scs = (await Promise.all(idx.scenarios.filter((x) => !x.hidden).map((m) => loadScenario(m.id).catch(() => null)))).filter(Boolean);
  const infos = scs.map((sc) => ({ sc, src: sourceInfo(sc) }));
  const ercGroup = infos.filter((x) => x.src.erc);
  const lic = (name, file, note) => listItem({ onclick: async () => {
    const txt = await fetch(`./licencje/${file}`).then((r) => r.text()).catch(() => "Brak pliku licencji offline.");
    const m = openModal(h("div", { class: "stack" }, h("h2", { class: "h2" }, name), h("pre", { style: { whiteSpace: "pre-wrap", fontSize: "12px", maxHeight: "50dvh", overflow: "auto" } }, txt), h("button", { class: "btn btn-filled btn-block", onclick: () => m.close() }, "Zamknij")), { sheet: true, label: name });
  }, lead: icon("doc"), title: name, sub: note });
  return subScreen("zrodla", "Źródła i licencje", [
    h("p", { "data-testid": "t11" }, T.T11),
    h("p", { class: "section-title" }, "Wytyczne i prawo"),
    // T16 per scenariusz: ERC/PRC tylko przy scenariuszach, które faktycznie na ERC się opierają; pozostałe mają własną formułę z pliku
    ercGroup.length ? h("section", { class: "card", "data-testid": "src-erc" }, h("b", {}, "ERC 2025 · Dz.U. 2025 poz. 576"), h("p", { class: "xs muted", style: { marginTop: "4px" } }, `Scenariusze: ${ercGroup.map((x) => x.sc.title).join("; ")}.`), h("p", { class: "small", style: { marginTop: "6px" }, "data-testid": "t16" }, T.T16), h("p", { class: "xs muted", style: { marginTop: "6px" } }, `${T.ERC_LABEL}.`)) : null,
    infos.filter((x) => !x.src.erc).map(({ sc }) => h("section", { class: "card", "data-testid": `src-${sc.id}` }, h("b", {}, sc.title), sourceBlock(sc))),
    h("p", { class: "section-title" }, "Dźwięki osłuchowe"),
    h("section", { class: "card", "data-testid": "src-sounds" }, h("div", { class: "row" }, icon("ear"), h("b", { class: "grow" }, "Dźwięki osłuchowe")), soundAttribution()),
    h("p", { class: "section-title" }, "Monitor wirtualny"),
    h("section", { class: "card", "data-testid": "src-monitor" }, h("p", { class: "small", "data-testid": "monitor-clause-src" }, T.MON_CLAUSE)),
    h("p", { class: "section-title" }, "Czcionki i oprogramowanie"),
    h("div", { class: "list" },
      lic("Atkinson Hyperlegible Next", "AtkinsonHyperlegibleNext-OFL-1.1.txt", "Braille Institute · SIL Open Font License 1.1"),
      lic("Inter (znaki ₂, µ, →, ✓)", "Inter-OFL-1.1.txt", "The Inter Project Authors · SIL Open Font License 1.1 · podzbiór glifów")),
    h("p", { class: "small muted" }, "Ikony interfejsu i logo ZRM Trener: opracowanie własne ZRM Trener. Napis w logo wykonano krojem Rubik (Copyright 2015 The Rubik Project Authors), licencja SIL Open Font License 1.1 (https://openfontlicense.org). Bez zewnętrznych bibliotek JavaScript."),
    h("p", { class: "small muted", "data-testid": "src-material-symbols" }, "Ikony „air” i „medication” (rysunki zastępcze tlenu i aerozolu w zakładce Wiedza → Leki): Material Symbols, Google, licencja Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0)."),
  ], { backTo: "#/profil" });
}

/* ---------------- 34 o aplikacji ---------------- */
export function oAplikacjiScreen() {
  return subScreen("o-aplikacji", "O aplikacji", [
    h("div", { class: "row" }, h("span", { class: "logo-sign logo-sign-about" }, logo()), h("div", {}, h("b", { class: "h2" }, APP_NAME), h("p", { class: "small muted" }, APP_SLOGAN))),
    h("section", { class: "legal" }, h("b", {}, "Zastrzeżenie"), h("p", { class: "small", style: { marginTop: "6px" }, "data-testid": "t1" }, T.T1)),
    h("section", { class: "card" }, h("p", { class: "overline" }, "Wersja"), h("b", {}, `Aplikacja ${APP_VERSION} (build ${APP_BUILD})`),
      h("p", { class: "small muted", style: { marginTop: "6px" } }, `Wykaz leków: Dz.U. 2025 poz. 576 · Aktualizacja treści: ${CONTENT_UPDATED} · Źródła każdego scenariusza: patrz „Źródła i licencje” i karta wiarygodności.`),
      CHANGELOG[0] ? h("details", { class: "changelog", "data-testid": "changelog" }, h("summary", {}, `Co nowego w ${CHANGELOG[0].version}`), h("ul", { class: "small" }, CHANGELOG[0].items.map((i) => h("li", {}, i)))) : null,
      h("p", { class: "xs muted", style: { marginTop: "6px" } }, `Backend: ${backendMode === "supabase" ? "Supabase (UE, Frankfurt)" : "lokalny (prototyp)"}`)),
    h("p", { class: "small muted" }, "Aplikacja nie jest powiązana z Ministerstwem Zdrowia, NFZ, LPR, ERC, PRC ani z pracodawcami autorów."),
    h("div", { class: "list" },
      listItem({ onclick: () => docSheet("regulamin"), lead: icon("doc"), title: "Regulamin" }),
      listItem({ onclick: () => docSheet("polityka"), lead: icon("lock"), title: "Polityka prywatności" }),
      listItem({ href: "#/zrodla", lead: icon("doc"), title: "Źródła i licencje" }),
      listItem({ href: "#/kontakt", lead: icon("flag"), title: "Kontakt" }),
      listItem({ href: "#/onboarding/2", lead: icon("info"), title: "Pokaż ponownie ekran zastrzeżeń" })),
    t15Footer(),
  ], { backTo: "#/profil" });
}

export function kontaktScreen() {
  return subScreen("kontakt", "Kontakt", [
    h("dl", { class: "card" },
      h("div", { class: "kv" }, h("dt", {}, "E-mail"), h("dd", {}, P.email)),
      h("div", { class: "kv" }, h("dt", {}, "Administrator danych"), h("dd", {}, P.admin)),
      h("div", { class: "kv" }, h("dt", {}, "Reklamacje"), h("dd", {}, P.email))),
    h("button", { class: "btn btn-filled btn-block", onclick: () => openFeedback({ type: "pomysl", screen: "kontakt", scenarioId: null }) }, icon("flag"), "Zgłoś pomysł lub błąd"),
    h("p", { class: "xs muted" }, "Dane kontaktowe zostaną uzupełnione przed publicznym startem."),
  ], { backTo: "#/profil" });
}

/* ---------------- 35 offline ---------------- */
export function offlineScreen() {
  const pending = pendingFeedbackCount();
  return subScreen("offline", "", [
    h("div", { class: "big-circle", style: { background: "var(--secondary-container)", color: "var(--on-secondary-container)" } }, icon(navigator.onLine ? "wifi" : "wifiOff")),
    h("h1", { class: "h1", style: { textAlign: "center" } }, navigator.onLine ? "Jesteś online" : "Jesteś offline"),
    h("p", { style: { textAlign: "center" } }, "Nic się nie zmienia: scenariusze, quizy, powtórki, wiedza i statystyki działają bez internetu."),
    navigator.onLine ? null : h("p", { class: "small muted", style: { textAlign: "center" }, "data-testid": "offline-joke" }, humor("offline")),
    h("div", { class: "card" }, h("p", { class: "small muted" }, "Poczeka na sieć:"), h("b", { class: "small" }, `wysłanie zgłoszeń (${pending} w kolejce) · statystyki (tylko po zgodzie) · pobranie nowych scenariuszy · zakup`)),
    h("div", { class: "spacer" }),
    h("button", { class: "btn btn-filled btn-big btn-block", onclick: () => go("#/start") }, "Rozumiem"),
  ], { backTo: "#/start", closeIcon: true });
}

/* ---------------- Zgłoś pomysł / błąd / wątpliwość ---------------- */
export function zglosScreen() {
  let ctx = {};
  try { ctx = JSON.parse(sessionStorage.getItem("zrm-feedback-ctx") || "{}"); } catch { /* brak */ }
  let type = ctx.type || "pomysl";
  const titleFor = (t) => (t === "watpliwosc" ? "Zgłoś wątpliwość" : "Zgłoś pomysł lub błąd");
  const placeholderFor = (t) => (t === "watpliwosc" ? "Opisz, co budzi wątpliwość i na jakim źródle się opierasz…" : "Opisz pomysł albo błąd…");
  // B8: wszystkie 5 rodzajów w każdym wejściu; nagłówek i podpowiedź reagują na zmianę rodzaju
  const apply = () => {
    const h1 = document.querySelector("[data-screen=zglos] h1");
    if (h1) h1.textContent = titleFor(type);
    desc.placeholder = placeholderFor(type);
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.id === type)));
  };
  const chips = FEEDBACK_TYPES.map((t) => h("button", { class: "chip", type: "button", "aria-pressed": String(t.id === type), "data-testid": `fb-type-${t.id}`, onclick: () => { type = t.id; apply(); }, "data-id": t.id }, t.label));
  const title = h("input", { class: "input", id: "fb-title", maxlength: "120", required: true, "data-testid": "fb-title", placeholder: "Krótki tytuł" });
  const desc = h("textarea", { class: "input", id: "fb-desc", maxlength: "4000", required: true, "data-testid": "fb-desc", "aria-describedby": "fb-warn", placeholder: placeholderFor(type) });
  // B2 (test iOS 16.12 / 17.12): przy otwartej klawiaturze pole z fokusem (zwłaszcza „Opis”) ma być w całości nad przyklejonym paskiem „Wyślij zgłoszenie”.
  // Na iPhonie klawiatura wysuwa się PO focusie i zmniejsza visualViewport, dlatego ustawienie jest ponawiane przy zmianie viewportu i przy pisaniu.
  const fieldAboveBar = (el) => {
    const bar = form.querySelector(".actionbar"); if (!bar || document.activeElement !== el) return;
    const vv = window.visualViewport;
    const visibleBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    const limit = Math.min(visibleBottom, bar.getBoundingClientRect().top) - 12;
    const topLimit = 72; // pod przyklejonym paskiem górnym
    const r = el.getBoundingClientRect();
    if (r.bottom > limit) window.scrollBy(0, Math.min(r.bottom - limit, Math.max(0, r.top - topLimit)));
    else if (r.top < topLimit && r.height <= limit - topLimit) window.scrollBy(0, r.top - topLimit);
  };
  const contact = h("input", { class: "input", id: "fb-contact", maxlength: "200", autocomplete: "email", "data-testid": "fb-contact", "aria-describedby": "fb-contact-note", placeholder: "e-mail lub telefon (opcjonalnie)" });
  let kbField = null;
  const kbAdjust = () => { if (!kbField || document.activeElement !== kbField) return; fieldAboveBar(kbField); setTimeout(() => kbField && fieldAboveBar(kbField), 120); setTimeout(() => kbField && fieldAboveBar(kbField), 350); };
  if (window.visualViewport) { window.visualViewport.addEventListener("resize", kbAdjust); window.visualViewport.addEventListener("scroll", kbAdjust); }
  window.addEventListener("resize", kbAdjust);
  for (const el of [desc, contact, title]) {
    el.addEventListener("focus", () => { kbField = el; kbAdjust(); });
    el.addEventListener("input", () => { if (document.activeElement === el) fieldAboveBar(el); });
    el.addEventListener("blur", () => { if (kbField === el) kbField = null; });
  }
  const err = h("p", { class: "small", role: "alert", style: { color: "var(--error)" } });
  const meta = { app: APP_VERSION, screen: ctx.screen || "—", scenario: ctx.scenarioId || "—" };
  const sendBtn = h("button", { class: "btn btn-filled btn-big btn-block", type: "submit", "data-testid": "fb-send" }, "Wyślij zgłoszenie");
  const form = h("form", { class: "stack", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (!title.value.trim() || !desc.value.trim()) {
      err.textContent = "Uzupełnij tytuł i opis.";
      (title.value.trim() ? desc : title).focus();
      return;
    }
    sendBtn.disabled = true;
    const res = await submitFeedback({ type, title: title.value.trim(), description: desc.value.trim(), contact: contact.value.trim(), screen: ctx.screen, scenarioId: ctx.scenarioId });
    sessionStorage.removeItem("zrm-feedback-ctx");
    const m = openModal(h("div", { class: "stack", "data-testid": "fb-result" },
      h("span", { style: { color: "var(--poprawna-main)" } }, icon("checkCircle")),
      h("h2", { class: "h2" }, res.sent ? "Dziękujemy, zgłoszenie wysłane" : "Zapisane — wyślemy po odzyskaniu sieci"),
      h("p", { class: "small muted" }, res.sent ? (backendMode === "local" ? "Prototyp w trybie lokalnym: zgłoszenie trafiło do panelu na tym urządzeniu." : "Zgłoszenie trafiło do zespołu ZRM Trener.") : "Brak internetu. Zgłoszenie czeka w kolejce na tym telefonie i wyślemy je automatycznie."),
      h("button", { class: "btn btn-filled btn-block", onclick: () => { m.close(); history.length > 1 ? history.back() : go("#/profil"); } }, "OK")), { label: "Zgłoszenie" });
  } },
    h("p", { style: { fontWeight: 800 } }, "Rodzaj zgłoszenia"),
    h("div", { class: "chips", role: "group", "aria-label": "Rodzaj zgłoszenia" }, chips),
    h("div", { class: "field" }, h("label", { for: "fb-title" }, "Tytuł"), title),
    h("div", { class: "warn-box", id: "fb-warn" }, icon("warn"), h("span", { "data-testid": "t13" }, T.T13)),
    h("div", { class: "field" }, h("label", { for: "fb-desc" }, "Opis"), desc),
    h("div", { class: "field" }, h("label", { for: "fb-contact" }, "Kontakt (opcjonalnie)"), contact, h("p", { class: "xs muted", id: "fb-contact-note" }, FEEDBACK_TEXTS.contactNote, " ", FEEDBACK_TEXTS.contactMore, policyLink(FEEDBACK_TEXTS.contactMoreLink), ".")),
    h("div", { class: "info-box", "data-testid": "fb-meta" }, icon("info"), h("span", { class: "xs" }, `Dołączymy automatycznie: wersja aplikacji ${meta.app} · ekran: ${meta.screen} · scenariusz: ${meta.scenario}. Bez identyfikatora instalacji.`)),
    err,
    h("p", { class: "xs muted" }, navigator.onLine ? "Bez internetu zapiszemy zgłoszenie i wyślemy je później." : "Jesteś offline — zgłoszenie zapiszemy i wyślemy później."),
    h("div", { class: "actionbar" }, sendBtn));
  return subScreen("zglos", titleFor(type), [form], { backTo: "#/profil", onBack: () => (history.length > 1 ? history.back() : go("#/profil")) });
}
