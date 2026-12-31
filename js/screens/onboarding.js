/** Splash i onboarding (01–05 + osobny ekran zgody na statystyki). */
import { h, icon, openModal } from "../ui.js";
import { go, humor, logo, setConsentFlag, listItem } from "../core.js";
import { getState, updateState } from "../storage.js";
import { T, STATS_CONSENT } from "../legal.js";
import { APP_NAME, APP_SLOGAN, CONSENT_TEXT_VERSION, LEGAL_PLACEHOLDERS as P } from "../config.js";
import { onStatsConsentGranted } from "../backend.js";

export function splash() {
  return h("div", { class: "splash", "data-screen": "splash", role: "status" },
    h("h1", { class: "display splash-brand" }, logo({ horizontal: true })),
    h("p", { style: { fontWeight: 700 } }, APP_SLOGAN),
    h("div", { class: "sbar", "aria-hidden": "true" }, h("i")),
    h("p", { class: "small" }, humor("splash")),
    h("p", { class: "xs", style: { position: "absolute", bottom: "24px" } }, "Materiał edukacyjny · nie jest wyrobem medycznym"));
}

const STEPS = 5;
function dots(n) {
  return h("div", { class: "dots", role: "img", "aria-label": `Krok ${n} z ${STEPS}` }, Array.from({ length: STEPS }, (_, i) => h("i", { class: i + 1 === n ? "on" : "" })));
}
function obScreen(n, children, { backTo, skip, skipLabel = "Pomiń" } = {}) {
  return h("div", { class: "screen", "data-screen": `onboarding-${n}` },
    h("header", { class: "topbar back" },
      backTo ? h("button", { class: "icon-btn", "aria-label": "Wstecz", onclick: () => go(backTo) }, icon("back")) : h("span", { style: { width: "48px" } }),
      h("span", { class: "grow" }),
      skip ? h("button", { class: "btn btn-text", "data-testid": "ob-skip", onclick: () => go(skip, { replace: true }) }, skipLabel) : null),
    h("main", { id: "main", class: "content", tabindex: "-1" }, children));
}

export function docSheet(kind) {
  const title = kind === "regulamin" ? "Regulamin" : "Polityka prywatności";
  const m = openModal(h("div", { class: "stack" },
    h("h2", { class: "h2" }, title),
    h("p", {}, "Pełna treść tego dokumentu pojawi się w tej aplikacji przed publicznym startem. Będzie można ją przeczytać, zapisać i wydrukować."),
    h("p", { class: "small muted" }, `Administrator: ${P.admin}. Kontakt w sprawie danych: ${P.email}.`),
    h("button", { class: "btn btn-filled btn-block", onclick: () => m.close() }, "Zamknij")), { sheet: true, label: title });
}

/** Link do Polityki prywatności w aplikacji (otwiera ekran dokumentu, nie adres zewnętrzny). */
export function policyLink(txt) {
  return h("a", { href: "#", onclick: (e) => { e.preventDefault(); docSheet("polityka"); } }, txt);
}

export function onboarding(step) {
  const n = Number(step) || 1;
  if (n === 1)
    return obScreen(1, [
      h("div", { class: "ob-hero", "aria-hidden": "true" },
        h("div", { class: "ring tnum" }, "0:14"),
        h("div", { class: "stack grow" }, h("i", { style: { height: "22px", borderRadius: "8px", background: "rgba(255,255,255,.18)" } }), h("i", { style: { height: "22px", borderRadius: "8px", background: "var(--hero-accent)" } }), h("i", { style: { height: "22px", borderRadius: "8px", background: "rgba(255,255,255,.18)" } }))),
      h("h1", { class: "h1", style: { marginTop: "16px" } }, "Trening decyzji w karetce"),
      h("p", { class: "muted" }, "Wezwanie, parametry, zegar. Wybierasz, co robisz, a potem dostajesz omówienie ze źródłem: ERC 2025 i wykaz leków ratownika."),
      h("div", { class: "stack" },
        h("div", { class: "row" }, icon("timer"), h("span", {}, "Decyzje na czas")),
        h("div", { class: "row" }, icon("doc"), h("span", {}, "Omówienie ze źródłem przy każdym kroku")),
        h("div", { class: "row" }, icon("wifiOff"), h("span", {}, "Działa offline po instalacji"))),
      h("div", { class: "spacer" }),
      dots(1),
      h("button", { class: "btn btn-filled btn-big btn-block", onclick: () => go("#/onboarding/2", { replace: true }), "data-testid": "ob-next" }, "Dalej"),
    ], { skip: "#/onboarding/2", skipLabel: "Pomiń wprowadzenie" }); // B12: pomija tylko wprowadzenie; zastrzeżenie (krok 2) i zgody są obowiązkowe
  if (n === 2)
    return obScreen(2, [
      h("p", { class: "overline" }, "Zanim zaczniesz"),
      h("h1", { class: "h1" }, "To trening, nie protokół"),
      h("div", { class: "legal" }, h("p", { style: { fontWeight: 800, marginBottom: "6px" } }, "Materiał edukacyjny, nie wyrób medyczny"), h("p", { class: "small" }, T.T1)),
      h("div", { class: "row" }, h("span", { class: "lead" }, icon("wifiOff")), h("div", {}, h("b", {}, "Działa bez internetu"), h("p", { class: "small muted" }, "Po instalacji wszystko jest w telefonie."))),
      h("div", { class: "row" }, h("span", { class: "lead" }, icon("user")), h("div", {}, h("b", {}, "Bez konta"), h("p", { class: "small muted" }, "Wyniki zostają na tym telefonie. Konto i synchronizacja: później."))),
      h("div", { class: "spacer" }),
      dots(2),
      h("button", { class: "btn btn-filled btn-big btn-block", onclick: () => go("#/onboarding/3", { replace: true }), "data-testid": "ob-next" }, "Rozumiem"),
    ], { backTo: "#/onboarding/1" });
  if (n === 3) {
    // B12: zaznaczenia zostają po cofnięciu z ekranu statystyk (stan formularza, nie nowy tekst)
    const prev = !getState().onboarded && getState().consents?.textVersion === CONSENT_TEXT_VERSION ? getState().consents : null;
    const st = { t3: Boolean(prev?.t3), t4: Boolean(prev?.t4), t5: Boolean(prev?.t5), t6: Boolean(prev?.t6) };
    const nextBtn = h("button", { class: "btn btn-filled btn-big btn-block", disabled: !(st.t3 && st.t4 && st.t5), "data-testid": "ob-next", onclick: () => {
      updateState((s) => {
        s.consents = { ...(s.consents || {}), textVersion: CONSENT_TEXT_VERSION, at: new Date().toISOString(), t3: true, t4: true, t5: true, t6: st.t6, t6At: st.t6 ? new Date().toISOString() : null };
      });
      go("#/onboarding/4", { replace: true });
    } }, "Dalej");
    const upd = () => { nextBtn.disabled = !(st.t3 && st.t4 && st.t5); };
    const cb = (key, content, required) =>
      h("label", { class: "check" },
        h("input", { type: "checkbox", "data-testid": `cb-${key}`, checked: st[key] ? true : null, onchange: (e) => { st[key] = e.target.checked; upd(); } }),
        h("span", {}, content, h("span", { class: "req" }, required ? "wymagane" : "nieobowiązkowe")));
    const link = (txt, kind) => h("a", { href: "#", onclick: (e) => { e.preventDefault(); docSheet(kind); } }, txt);
    return obScreen(3, [
      h("p", { class: "overline" }, "Formalności, krótko"),
      h("h1", { class: "h1" }, "Zgody i oświadczenia"),
      h("p", { class: "small muted" }, "Pola są puste. Trzy pierwsze są potrzebne, żeby zacząć."),
      cb("t3", [T.T3_pre, link("Regulaminem", "regulamin"), T.T3_mid, link("Polityką prywatności", "polityka"), T.T3_post], true),
      h("div", { class: "list", "aria-label": "Dokumenty do przeczytania" },
        listItem({ onclick: () => docSheet("regulamin"), lead: icon("doc"), title: "Przeczytaj Regulamin", testid: "read-terms" }),
        listItem({ onclick: () => docSheet("polityka"), lead: icon("doc"), title: "Przeczytaj Politykę prywatności", testid: "read-policy" })),
      cb("t4", T.T4, true),
      cb("t5", T.T5, true),
      h("hr", { style: { border: 0, borderTop: "1px solid var(--outline-variant)", width: "100%" } }),
      cb("t6", T.T6, false),
      h("p", { class: "xs muted" }, "Zgodę na statystyki użycia zobaczysz osobno na następnym ekranie."),
      h("div", { class: "actionbar" }, dots(3), nextBtn),
    ], { backTo: "#/onboarding/2" });
  }
  if (n === 4) {
    const decide = (yes) => {
      setConsentFlag("stats", yes);
      if (yes) onStatsConsentGranted();
      go("#/onboarding/5", { replace: true });
    };
    return obScreen(4, [
      h("p", { class: "overline" }, "Dobrowolnie"),
      h("h1", { class: "h1", id: "t7-title" }, STATS_CONSENT.title),
      h("p", { "data-testid": "t7-body" }, STATS_CONSENT.body, " ", STATS_CONSENT.detailsPre, policyLink(STATS_CONSENT.detailsLink), STATS_CONSENT.detailsPost),
      h("div", { class: "info-box" }, icon("info"), h("span", {}, "Bez zgody aplikacja nie tworzy identyfikatora, niczego nie liczy i niczego nie wysyła.")),
      h("div", { class: "spacer" }),
      dots(4),
      h("div", { class: "consent-btns", role: "group", "aria-labelledby": "t7-title" },
        h("button", { class: "btn btn-outline btn-big", onclick: () => decide(false), "data-testid": "t7-no" }, STATS_CONSENT.no),
        h("button", { class: "btn btn-outline btn-big", onclick: () => decide(true), "data-testid": "t7-yes" }, STATS_CONSENT.yes)),
    ], { backTo: "#/onboarding/3" });
  }
  // 5: rola i cel
  const s = getState();
  let role = s.profile.role;
  let goal = s.profile.dailyGoal;
  const roles = [
    { id: "student", t: "Student/ka ratownictwa", s: "zaliczenia, praktyki, egzamin dyplomowy" },
    { id: "ratownik", t: "Ratownik/czka w ZRM lub na SOR", s: "utrzymanie formy, nowe wytyczne, rzadkie stany" },
  ];
  const roleBtns = roles.map((r) => h("button", { class: "choice", "aria-pressed": String(r.id === role), onclick: (e) => {
    role = r.id;
    roleBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(roles[i].id === role)));
  } }, h("span", { class: "grow" }, h("b", { style: { display: "block" } }, r.t), h("span", { class: "small" }, r.s))));
  const goals = [1, 3, 5];
  const goalBtns = goals.map((g) => h("button", { "aria-pressed": String(g === goal), onclick: () => {
    goal = g;
    goalBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(goals[i] === goal)));
  } }, `${g} / dzień`));
  const nameInput = h("input", { class: "input", id: "ob-name", autocomplete: "given-name", maxlength: "30", placeholder: "np. Michał", value: s.profile.name || "" });
  return obScreen(5, [
    h("p", { class: "overline" }, "Dopasujmy trening"),
    h("h1", { class: "h1" }, "Kim jesteś?"),
    roleBtns,
    h("div", { class: "field" }, h("label", { for: "ob-name" }, "Imię do powitania (opcjonalnie, tylko na telefonie)"), nameInput),
    h("p", { style: { fontWeight: 800 } }, "Cel dzienny: decyzje"),
    h("div", { class: "seg", role: "group", "aria-label": "Cel dzienny" }, goalBtns),
    h("p", { class: "small muted" }, humor("goal")),
    h("div", { class: "spacer" }),
    dots(5),
    h("button", { class: "btn btn-filled btn-big btn-block", "data-testid": "ob-next", onclick: () => {
      updateState((st) => {
        st.profile = { ...st.profile, role, dailyGoal: goal, name: nameInput.value.trim().slice(0, 30) };
        st.onboarded = true;
      });
      go("#/start", { replace: true }); // B7: Start zastępuje ostatni krok onboardingu — Wstecz ze Startu nie wraca do onboardingu
    } }, "Zaczynamy"),
  ], { backTo: "#/onboarding/4" });
}
