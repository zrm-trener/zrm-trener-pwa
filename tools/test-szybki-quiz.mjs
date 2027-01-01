/**
 * Regresja: każde wejście „Szybki quiz” otwiera quiz z pełnymi pytaniami.
 * Użycie: node tools/test-szybki-quiz.mjs [katalog-aplikacji]
 * Opcjonalnie: PLAYWRIGHT_MODULE, CHROME_PATH, SCREENSHOT_DIR.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(process.argv[2] || repo);
const modulePath = process.env.PLAYWRIGHT_MODULE || "playwright";
let pw;
try {
  pw = await import(modulePath);
} catch (e) {
  if (process.env.PLAYWRIGHT_MODULE) throw e;
  pw = await import("/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs");
}
const quiz = JSON.parse(fs.readFileSync(path.join(root, "content/quiz-przypomnienia.json"), "utf8"));
const excludedDaily = (await import(pathToFileURL(path.join(root, "js/quiz-config.js")).href)).QUIZ_ENGINE_CONFIG.excludeDailyIds;
quiz.questions = quiz.questions.filter(q => q.active !== false && !excludedDaily.includes(q.id));

{
 const r = root;
 const n = JSON.parse(fs.readFileSync(r + "/" + fs.readFileSync(r + "/js/config.js", "utf8").match(/export const NAUKA_FILE = "[.][/]([^"]+)"/)[1], "utf8"));
 const ex = JSON.parse(fs.readFileSync(r + "/config/nauka-wykluczenia-daily-v1.json", "utf8"));
 const excluded = new Set(ex.excluded.map(x => x.pathId + "/" + x.lessonId + "/" + x.quizIndex));
 excluded.add("urazy/l10/2");
 for(let i=0;i<6;i++)excluded.add("als/l13/"+i); // Tymczasowo do decyzji Doktora House'a.
 for (const p of [n.highlight, ...n.paths]) for (const l of p.lessons) {
  const list = Array.isArray(l.quizzes) && l.quizzes.length ? l.quizzes : [l.quiz];
  list.forEach((q, i) => {
   if (!excluded.has(p.id + "/" + l.id + "/" + i)) quiz.questions.push({
    id: "nauka-" + p.id + "-" + l.id + "-" + i,
    question: q.question,
    options: q.options.map(o => o.text),
    correctIndex: q.options.findIndex(o => o.key === q.correct),
   });
  });
 }
}
const cfg = fs.readFileSync(path.join(root, "js/config.js"), "utf8");
const ver = cfg.match(/APP_VERSION = "([^"]+)"/)[1] + "-" + cfg.match(/APP_BUILD = "([^"]+)"/)[1];
const MIME = { ".html":"text/html; charset=utf-8", ".js":"application/javascript", ".css":"text/css", ".json":"application/json", ".svg":"image/svg+xml", ".png":"image/png", ".webp":"image/webp", ".webmanifest":"application/manifest+json", ".ttf":"font/ttf", ".m4a":"audio/mp4", ".txt":"text/plain" };

const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  const prefix = "/zrm-trener-pwa/";
  if (!u.pathname.startsWith(prefix)) { res.writeHead(404); return res.end(); }
  const file = path.resolve(root, decodeURIComponent(u.pathname.slice(prefix.length)) || "index.html");
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(data);
  });
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + server.address().port + "/zrm-trener-pwa/";
const launchOpts = fs.existsSync(process.env.CHROME_PATH || "/usr/bin/google-chrome")
  ? { executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] } : {};
const browser = await pw.chromium.launch(launchOpts);
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) pass++; else fail++;
  console.log((ok ? "PASS: " : "FAIL: ") + name + (ok ? "" : " -> " + detail));
};
const T = id => '[data-testid="' + id + '"]';

async function shot(page, name) {
  if (!process.env.SCREENSHOT_DIR) return;
  fs.mkdirSync(process.env.SCREENSHOT_DIR, { recursive: true });
  let p = path.join(process.env.SCREENSHOT_DIR, name + ".png");
  for (let i = 2; fs.existsSync(p); i++) p = path.join(process.env.SCREENSHOT_DIR, name + "-" + i + ".png");
  await page.screenshot({ path: p, fullPage: true, animations: "disabled" });
}

const expectedErc = JSON.parse(fs.readFileSync(path.join(root, "content/quiz-przypomnienia.json"), "utf8")).ercFormula
  || "ERC i PRC nie zatwierdziły tego materiału";
async function labels(page, name) {
  const ok = await page.evaluate((expectedErc) => {
    const visible = text => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        const n = w.currentNode;
        if (!n.textContent.includes(text)) continue;
        const e = n.parentElement, s = getComputedStyle(e), r = e.getBoundingClientRect();
        if (r.width && r.height && s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0) return true;
      }
      return false;
    };
    return visible("Treść do weryfikacji")
      && visible("Materiał edukacyjny, nie do użytku przy pacjencie")
      && visible(expectedErc)
      && document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1;
  }, expectedErc);
  check(name + ": banery i brak overflow", ok);
}

async function ready(page) {
  await page.waitForSelector([T("dq-setup"), T("dq-review-last"), "[data-screen=quiz]", "[data-screen=blad]"].join(","));
  await page.waitForTimeout(450);
}

async function run(width, theme) {
  const name = width + "-" + theme;
  const ctx = await browser.newContext({
    ...pw.devices["Pixel 7"], viewport: { width, height: width === 360 ? 780 : 844 },
    isMobile: true, hasTouch: true, locale: "pl-PL", timezoneId: "Europe/Warsaw", colorScheme: theme,
  });
  ctx.setDefaultTimeout(6000);
  await ctx.addInitScript(() => {
    if (!location.protocol.startsWith("http")) return;
    if (!localStorage.getItem("zrm-trener-state-v2")) {
      localStorage.setItem("zrm-trener-state-v2", JSON.stringify({
        onboarded: true, consents: { stats: false }, profile: { name: "Tester" },
      }));
    }
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("requestfailed", r => errors.push(r.url() + " " + r.failure()?.errorText));
  page.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + r.url()); });

  const expectQuiz = async (entry) => {
    await ready(page);
    const text = await page.locator("#app").innerText();
    const ok = await page.locator(T("dq-setup")).isVisible()
      && (await page.locator(T("dq-pool-count")).innerText()).includes(String(quiz.questions.length))
      && !text.includes("treść po recenzji klinicznej");
    check(name + ": " + entry, ok, page.url() + " | " + text.slice(0, 180).replace(/\n/g, " "));
    return ok;
  };

  try {
    const manifest = await (await ctx.request.get(BASE + "manifest.webmanifest")).json();
    const shortcut = manifest.shortcuts.find(s => /^Szybki quiz/.test(s.name));
    check(name + ": manifest zawiera skrót quizu", !!shortcut);
    const entries = [
      ["Start", async () => {
        await page.goto(BASE + "#/start");
        await page.locator(T("card-daily-quiz-start-btn")).tap();
      }],
      ["Testy", async () => {
        await page.goto(BASE + "#/testy");
        await page.locator("#app a").filter({ hasText: "Szybki quiz" }).tap();
      }],
      ["puste Powtórki", async () => {
        await page.goto(BASE + "#/powtorki");
        await page.getByRole("link", { name: "Szybki quiz", exact: true }).tap();
      }],
      ["skrót z manifestu", async () => { await page.goto(new URL(shortcut.url, BASE).href); }],
      ["zapisany stary skrót #/quiz", async () => { await page.goto(BASE + "#/quiz"); }],
      ["bezpośredni #/szybki-quiz", async () => { await page.goto(BASE + "#/szybki-quiz"); }],
    ];
    for (const [entry, open] of entries) {
      await page.goto("about:blank");
      await open();
      await expectQuiz(entry);
      if (entry === "Testy") await shot(page, "po-" + ver + "-" + name + "-testy-szybki-quiz");
    }

    await page.goto("about:blank");
    await page.goto(BASE + "?recenzja=1#/quiz");
    await expectQuiz("stary adres w trybie recenzenta");
    await labels(page, name + " ustawienia");

    // Jeśli wejście z Testów otwiera niewłaściwy quiz, dalsze przejście wykonujemy na #/szybki-quiz.
    await page.goto("about:blank");
    await page.goto(BASE + "#/testy");
    await page.locator("#app a").filter({ hasText: "Szybki quiz" }).tap();
    await ready(page);
    if (!await page.locator(T("dq-setup")).isVisible()) {
      await page.goto("about:blank");
      await page.goto(BASE + "#/szybki-quiz");
      await page.waitForSelector(T("dq-setup"));
    }
    await page.locator(T("dq-start")).tap();
    const seen = new Set();
    for (let i = 0; i < 5; i++) {
      await page.waitForFunction(n => document.querySelector('[data-testid="dq-counter"]')?.textContent === n, "Pytanie " + (i + 1) + " z 5");
      const text = (await page.locator(T("dq-question")).innerText()).trim();
      const q = quiz.questions.find(x => x.question.trim() === text);
      check(name + ": pytanie " + (i + 1) + " z istniejącej puli", !!q, text);
      if (!q) throw new Error("Nieznane pytanie");
      seen.add(q.id);
      const answer = i === 1 ? (q.correctIndex + 1) % q.options.length : q.correctIndex;
      await page.locator(T("dq-opt-" + answer)).tap();
      await page.waitForSelector(T("dq-verdict"));
      await labels(page, name + " pytanie " + (i + 1));
      await page.locator(T("dq-next")).tap();
    }
    await page.waitForSelector(T("dq-summary"));
    const score = (await page.locator(T("dq-score")).innerText()).trim();
    check(name + ": wynik 4 z 5, pytania bez powtórzeń", score === "4 z 5" && seen.size === 5, score);
    await labels(page, name + " wynik");
    await shot(page, "po-" + ver + "-" + name + "-wynik");

    await page.goto("about:blank");
    await page.goto(BASE + "#/quiz?podglad=1");
    await ready(page);
    check(name + ": stary adres zachowuje podgląd", await page.locator(T("dq-review-last")).isVisible());

    await page.goto("about:blank");
    await page.goto(BASE + "#/szybki-quiz?podglad=1");
    await page.waitForSelector(T("dq-review-last"));
    check(name + ": podgląd zapisanych odpowiedzi", (await page.locator(T("dq-review-last")).innerText()).includes("Pytanie 5"));
    await labels(page, name + " podgląd");
    await page.getByRole("button", { name: "Wróć na Start" }).tap();
    await page.waitForSelector(".dq-done-card");
    check(name + ": powrót na Start", page.url().endsWith("#/start"));

    await page.goto(BASE + "#/powtorki");
    await page.waitForSelector(T("start-reviews"));
    const reviewText = await page.locator("#app").innerText();
    check(name + ": błędna odpowiedź zapisana w Powtórkach", !reviewText.includes("treść po recenzji klinicznej") && await page.locator("#app .list-item").count() > 0, reviewText);
    check(name + ": brak błędów JS i requestów", errors.length === 0, JSON.stringify(errors));
  } catch (e) {
    check(name + ": przebieg", false, String(e.stack || e));
  } finally {
    await ctx.close();
  }
}

try {
  await Promise.all([[360,"light"],[360,"dark"],[390,"light"],[390,"dark"]].map(([w,t]) => run(w,t)));
} finally {
  await browser.close();
  server.closeAllConnections();
  await new Promise(r => server.close(r));
}
console.log("WYNIK: " + pass + " PASS, " + fail + " FAIL");
process.exitCode = fail ? 1 : 0;
