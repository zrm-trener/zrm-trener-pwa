/**
 * Ekran Przypomnienia (Ustawienia -> Przypomnienia), wg spec-quiz-przypomnienia-v1.md.
 * Domyślnie wyłączone (opt-in), godziny 07:30 / 12:30 / 19:00, cisza nocna 22:00-07:00,
 * tryb „Odsypiam po dyżurze nocnym” (12 h, localStorage zrm-trener-cisza-do, nie przerywa serii).
 * Bez wysyłki na zewnątrz; teksty zgody Web Push / RODO oznaczone jako robocze do zatwierdzenia przez Prawnika.
 */
import { h, icon } from "../ui.js";
import { subScreen, t15Footer } from "../core.js";
import {
  getState,
  updateState,
  getNightShiftMute,
  activateNightShiftMute,
  cancelNightShiftMute,
} from "../storage.js";
import { isIOS, isStandalone, iosInstructions } from "./install.js";

const SLOTS = [
  { key: "morning", label: "Rano" },
  { key: "noon", label: "Południe" },
  { key: "evening", label: "Wieczór" },
];

export function remindersScreen(_, query) {
  const wrap = h("div", { class: "stack", "data-testid": "reminders-body" });
  const liveRegion = h("div", { class: "sr-only", "aria-live": "polite", "data-testid": "rem-live" });
  const announce = (msg) => { liveRegion.textContent = ""; requestAnimationFrame(() => { liveRegion.textContent = msg; }); };

  const iosSafariNoPwa = query?.get("ios_preview") === "1" || (isIOS() && !isStandalone());

  const draw = () => {
    const s = getState();
    const r = s.reminders;
    const mute = getNightShiftMute();
    const isMulti = r.frequency === "multi";
    const activeCount = SLOTS.filter((sl) => r.activeSlots[sl.key]).length;

    const nodes = [];

    // 1. IosPushHintCard (tylko iOS Safari bez zainstalowanej PWA)
    if (iosSafariNoPwa && !r.iosHintDismissed) {
      nodes.push(
        h("section", { class: "ios-push-hint", "data-testid": "ios-push-hint", "aria-label": "Instrukcja powiadomień na iPhonie" },
          h("span", { class: "ios-push-ico", "aria-hidden": "true" }, icon("bell")),
          h("div", { class: "ios-push-text" },
            h("b", { class: "ios-push-title" }, "Na iPhonie włącz przypomnienia z ekranu początkowego"),
            h("p", { class: "small" }, "Udostępnij ", h("span", { class: "ios-inline-ico", "aria-hidden": "true" }, icon("ios")), " → Do ekranu początkowego"),
            h("p", { class: "small" }, "Potem otwórz ZRM Trener z ikony i wróć tutaj.")),
          h("div", { class: "ios-push-actions" },
            h("button", {
              type: "button",
              class: "icon-btn",
              "aria-label": "Ukryj podpowiedź",
              onclick: () => { updateState((st) => { st.reminders.iosHintDismissed = true; }); draw(); },
            }, icon("close")),
            h("button", {
              type: "button",
              class: "btn rem-ios-how",
              onclick: () => iosInstructions(),
            }, "Jak?"))));
    }

    // 2. Główny przełącznik „Przypomnienia o quizie” (domyślnie WYŁĄCZONY)
    const mainChecked = !iosSafariNoPwa && Boolean(r.enabled);
    nodes.push(
      h("section", { class: "card", "data-testid": "rem-master-card" },
        h("div", { class: "switch-row", style: { padding: 0 } },
          h("label", { class: "grow", for: "sw-rem-enabled" },
            h("b", { style: { display: "block" } }, "Przypomnienia o quizie"),
            h("span", { class: "small muted", "data-testid": "rem-master-sub" },
              iosSafariNoPwa ? "Niedostępne w karcie Safari" : "Powiadomienie, gdy czeka quiz dnia")),
          h("input", {
            id: "sw-rem-enabled",
            class: "switch",
            type: "checkbox",
            checked: mainChecked,
            disabled: iosSafariNoPwa,
            "data-testid": "rem-master-switch",
            onchange: (e) => {
              const on = e.currentTarget.checked;
              updateState((st) => { st.reminders.enabled = on; });
              announce(on ? "Włączono przypomnienia o quizie (tryb testowy)." : "Wyłączono przypomnienia o quizie.");
              draw();
            },
          })),
        h("p", { class: "xs muted", style: { marginTop: "10px" }, role: "note", "data-testid": "rem-legal-draft" },
          "Tryb testowy — bez wysyłki zewnętrznej. Tekst zgody na powiadomienia Web Push / RODO (cel: wyłącznie przypomnienia o quizie, bez marketingu) jest wersją roboczą do zatwierdzenia przez Prawnika przed wdrożeniem produkcyjnym.")));

    // 3. Sekcje poniżej przełącznika — widoczne tylko gdy przypomnienia są włączone (wg specu)
    if (mainChecked) {
      // TrybPoDyzurzeCard
      if (mute) {
        const leftTxt = mute.hoursLeft > 0
          ? `jeszcze ${mute.hoursLeft} h ${mute.minsLeft} min`
          : `jeszcze ${mute.minsLeft} min`;
        nodes.push(
          h("section", { class: "card rem-night-card active", "data-testid": "rem-night-card", "aria-label": "Tryb po dyżurze aktywny" },
            h("div", { class: "row", style: { alignItems: "flex-start", gap: "10px" } },
              h("span", { class: "rem-night-ico", "aria-hidden": "true" }, icon("moon")),
              h("div", { class: "grow" },
                h("b", { style: { display: "block" } }, "Odsypiam po dyżurze · aktywne"),
                h("p", { class: "small", style: { margin: "2px 0 0" }, "data-testid": "rem-night-status" },
                  `Cisza do ${mute.untilLabel} (${leftTxt}) · nie przerywa serii`))),
            h("button", {
              type: "button",
              class: "btn btn-outlined btn-block dq-entry-btn",
              "data-testid": "rem-night-cancel",
              onclick: () => {
                cancelNightShiftMute();
                announce("Anulowano wyciszenie po dyżurze.");
                draw();
              },
            }, "Anuluj wyciszenie")));
      } else {
        nodes.push(
          h("section", { class: "card rem-night-card", "data-testid": "rem-night-card", "aria-label": "Odsypiam po dyżurze nocnym" },
            h("div", { class: "row", style: { alignItems: "flex-start", gap: "10px" } },
              h("span", { class: "rem-night-ico", "aria-hidden": "true" }, icon("moon")),
              h("div", { class: "grow" },
                h("b", { style: { display: "block" } }, "Odsypiam po dyżurze nocnym"),
                h("p", { class: "small muted", style: { margin: "2px 0 0" } }, "Wycisza przypomnienia na 12 h · nie przerywa serii"))),
            h("button", {
              type: "button",
              class: "btn dq-hero-cta btn-block",
              "data-testid": "rem-night-activate",
              onclick: () => {
                if (s.settings?.vibration && navigator.vibrate) {
                  try { navigator.vibrate(10); } catch {}
                }
                const m = activateNightShiftMute();
                announce(`Wyciszono przypomnienia na 12 godzin, do ${m?.untilLabel || ""}. Seria dni pozostaje chroniona.`);
                draw();
              },
            }, "Wycisz na 12 h")));
      }

      // Jak często (2-segmentowy przełącznik >= 48 px)
      nodes.push(
        h("div", { class: "stack", style: { gap: "8px" } },
          h("p", { class: "rem-sec-title" }, "Jak często"),
          h("div", { class: "seg rem-freq-seg", role: "group", "aria-label": "Jak często przypominać" },
            h("button", {
              type: "button",
              "aria-pressed": String(!isMulti),
              "data-testid": "rem-freq-1x",
              onclick: () => {
                updateState((st) => {
                  st.reminders.frequency = "1x";
                  st.reminders.activeSlots = { morning: true, noon: false, evening: false };
                });
                draw();
              },
            }, !isMulti ? icon("check") : null, " 1× dziennie"),
            h("button", {
              type: "button",
              "aria-pressed": String(isMulti),
              "data-testid": "rem-freq-multi",
              onclick: () => {
                updateState((st) => {
                  st.reminders.frequency = "multi";
                  const cur = st.reminders.activeSlots;
                  const cnt = SLOTS.filter((x) => cur[x.key]).length;
                  if (cnt < 2) st.reminders.activeSlots = { morning: true, noon: false, evening: true };
                });
                draw();
              },
            }, isMulti ? icon("check") : null, " 2–3× dziennie"))));

      // Pory dnia (Rano 07:30 / Południe 12:30 / Wieczór 19:00)
      nodes.push(
        h("div", { class: "stack", style: { gap: "8px" } },
          h("p", { class: "rem-sec-title" }, "Pory dnia"),
          h("div", { class: "card stack", style: { padding: "4px 16px", gap: 0 }, "data-testid": "rem-slots" },
            ...SLOTS.map((sl) => {
              const active = Boolean(r.activeSlots[sl.key]);
              const disabledIn1x = !isMulti && !active;
              const subText = !isMulti
                ? (active ? "Wybrana" : "Dostępne przy 2–3× dziennie")
                : (active ? "Aktywna" : "Wyłączona");
              return h("div", { class: "rem-slot-row", "data-testid": `rem-slot-${sl.key}` },
                isMulti
                  ? h("input", {
                      type: "checkbox",
                      class: "rem-slot-cb",
                      checked: active,
                      "aria-label": `Pora dnia: ${sl.label}`,
                      onchange: (e) => {
                        const want = e.currentTarget.checked;
                        if (!want && activeCount <= 2) {
                          e.currentTarget.checked = true;
                          announce("Przy 2–3× dziennie muszą być zaznaczone co najmniej 2 pory.");
                          return;
                        }
                        updateState((st) => { st.reminders.activeSlots[sl.key] = want; });
                        draw();
                      },
                    })
                  : null,
                h("div", { class: "grow", style: { minWidth: 0 } },
                  h("b", { class: disabledIn1x ? "muted" : "", style: { display: "block" } }, sl.label),
                  h("span", { class: "small muted" }, subText)),
                h("input", {
                  type: "time",
                  class: "rem-time-input",
                  value: r.times[sl.key],
                  disabled: disabledIn1x,
                  "aria-label": `Godzina dla pory ${sl.label}`,
                  "data-testid": `rem-time-${sl.key}`,
                  onchange: (e) => {
                    const val = e.currentTarget.value;
                    if (val) updateState((st) => { st.reminders.times[sl.key] = val; });
                  },
                }));
            }))));

      // Ciche godziny (domyślnie 22:00 – 07:00)
      nodes.push(
        h("div", { class: "stack", style: { gap: "8px" } },
          h("p", { class: "rem-sec-title" }, "Ciche godziny"),
          h("section", { class: "card stack", "data-testid": "rem-quiet-card" },
            h("div", { class: "switch-row", style: { padding: 0 } },
              h("label", { class: "grow", for: "sw-rem-quiet" },
                h("b", { class: "tnum", style: { display: "block" }, "data-testid": "rem-quiet-range" },
                  `${r.quietHours.start} – ${r.quietHours.end}`),
                h("span", { class: "small muted" }, "Bez powiadomień w nocy (przesuwane na koniec ciszy)")),
              h("input", {
                id: "sw-rem-quiet",
                class: "switch",
                type: "checkbox",
                checked: Boolean(r.quietHours.enabled),
                "data-testid": "rem-quiet-switch",
                onchange: (e) => {
                  updateState((st) => { st.reminders.quietHours.enabled = e.currentTarget.checked; });
                  draw();
                },
              })),
            r.quietHours.enabled
              ? h("div", { class: "rem-quiet-pickers" },
                  h("label", { class: "small muted" }, "Od ",
                    h("input", {
                      type: "time",
                      class: "rem-time-input",
                      value: r.quietHours.start,
                      "data-testid": "rem-quiet-start",
                      onchange: (e) => { if (e.currentTarget.value) { updateState((st) => { st.reminders.quietHours.start = e.currentTarget.value; }); draw(); } },
                    })),
                  h("label", { class: "small muted" }, "Do ",
                    h("input", {
                      type: "time",
                      class: "rem-time-input",
                      value: r.quietHours.end,
                      "data-testid": "rem-quiet-end",
                      onchange: (e) => { if (e.currentTarget.value) { updateState((st) => { st.reminders.quietHours.end = e.currentTarget.value; }); draw(); } },
                    })))
              : null)));
    }

    wrap.replaceChildren(liveRegion, ...nodes);
  };

  draw();
  return subScreen("przypomnienia", "Przypomnienia", [wrap, t15Footer()], { backTo: "#/ustawienia" });
}
