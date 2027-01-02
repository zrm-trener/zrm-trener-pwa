
// Test kart HT I–IV i schematu ECLS w lekcji ALS l13 (build 0.8.5-100).
// Użycie: node tools/test-hipotermia-karty-100.mjs [katalog-aplikacji]
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkSingleHeader } from "./test-single-header-helper.mjs";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs";
const ROOT = path.resolve(process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
const MIME = { ".html":"text/html; charset=utf-8", ".js":"application/javascript", ".css":"text/css", ".json":"application/json", ".svg":"image/svg+xml", ".png":"image/png", ".webp":"image/webp", ".webmanifest":"application/manifest+json", ".woff2":"font/woff2", ".woff":"font/woff", ".ttf":"font/ttf", ".mp3":"audio/mpeg", ".m4a":"audio/mp4", ".jpg":"image/jpeg", ".ico":"image/x-icon" };
const server = http.createServer((req,res) => {
  const u = (req.url || "/").split("?")[0];
  const rel = u === "/" ? "index.html" : decodeURIComponent(u.replace(/^\/+/, ""));
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {"Content-Type": MIME[path.extname(f)] || "application/octet-stream", "Cache-Control":"no-store"});
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0,"127.0.0.1",r));
const BASE = "http://127.0.0.1:" + server.address().port + "/";
let passed=0, failed=0; const failures=[];
const check=(name,cond,detail="")=>{ if(cond){passed++;console.log("PASS: "+name);} else {failed++;const m="FAIL: "+name+(detail?" -> "+detail:"");failures.push(m);console.log(m);} };
const md5=(f)=>crypto.createHash("md5").update(fs.readFileSync(f)).digest("hex");
const wait=(p,ms=300)=>p.waitForTimeout(ms);

const DIR = "/workspace/zrm-trener/projekt/03-szkic-aplikacji/";
const FILES = {
  "ilustracje/schemat-ecls-hipotermia-jasny-v1.1.svg": "1ea385135898e2cf4ce3be18dd581d89",
  "ilustracje/schemat-ecls-hipotermia-ciemny-v1.1.svg": "aa52b335dc3446df97c7613c3d1cb988",
};
const sw = fs.readFileSync(path.join(ROOT,"sw.js"),"utf8");
for (const [f,h] of Object.entries(FILES)) {
  check("MD5 " + f, md5(path.join(ROOT,f)) === h && md5(DIR + path.basename(f)) === h, md5(path.join(ROOT,f)));
  check("precache " + f, sw.includes('"./' + f + '"'));
}
check("MD5 hipotermia-stopnie-v1.1.md bez zmian", md5(DIR + "hipotermia-stopnie-v1.1.md") === "fb55338a4f0bb0181d31de7c62382fc4");
check("SVG stopni HT nie są w aplikacji (tylko wzorzec)", !fs.existsSync(path.join(ROOT,"ilustracje/hipotermia-stopnie-jasny-v1.1.svg")) && !fs.existsSync(path.join(ROOT,"ilustracje/hipotermia-stopnie-ciemny-v1.1.svg")));
for (const f of fs.readdirSync(path.join(ROOT,"content")).filter(f=>/^nauka-urazy-.*\.json$/.test(f))) {
  check("content/" + f + " bez zmian względem 64d4e36", execFileSync("git",["diff","64d4e36","--","content/"+f],{cwd:ROOT}).toString() === "");
}
const md = fs.readFileSync(DIR + "hipotermia-stopnie-v1.1.md","utf8");
const block = md.split("Struktura danych kart dla Defibrylatora")[1];
const jsonText = block.split(String.fromCharCode(96).repeat(3))[1].replace(/^json\n/, "");
const cards = JSON.parse(jsonText);
const cfg = fs.readFileSync(path.join(ROOT,"js/config.js"),"utf8");
const VERSION = cfg.match(/APP_VERSION = "([^"]+)"/)[1] + "-" + cfg.match(/APP_BUILD = "([^"]+)"/)[1];

const browser = await chromium.launch({executablePath:"/usr/bin/google-chrome",headless:true,args:["--no-sandbox","--hide-scrollbars"]});
async function open(width, scheme, mode, hash="#/lekcja/als/l13") {
  const ctx = await browser.newContext({ viewport:{width,height:780}, deviceScaleFactor:2, isMobile:true, hasTouch:true, locale:"pl-PL", serviceWorkers:"block", colorScheme:scheme, reducedMotion:"reduce" });
  await ctx.route("**/js/config.js*", async (route) => { const r = await route.fetch(); let t = await r.text(); t = t.replace(/BACKEND_MODE = "supabase"/, 'BACKEND_MODE = "local"'); await route.fulfill({ response:r, body:t }); });
  await ctx.route(/\.supabase\.co\//, (route) => route.abort());
  await ctx.addInitScript((mode) => { if (location.protocol.startsWith("http") && !localStorage.getItem("zrm-trener-state-v2")) localStorage.setItem("zrm-trener-state-v2", JSON.stringify({onboarded:true,purchased:true,consents:{stats:false},profile:{name:"Tester"},settings:{mode}})); }, mode);
  const page = await ctx.newPage(); const errors=[];
  page.on("console",(m)=>{ if(m.type()==="error" && !/supabase|ERR_FAILED/.test(m.text())) errors.push("console: "+m.text()); });
  page.on("pageerror",(e)=>errors.push("pageerror: "+e.message));
  page.on("response",(r)=>{ if(r.status()>=400) errors.push("http "+r.status()+" "+r.url()); });
  await page.goto(BASE + hash);
  await page.waitForSelector("[data-testid=lesson-section-1]",{timeout:15000});
  await wait(page,1200);
  return { ctx, page, errors };
}
async function setMode(page, mode) {
  await page.evaluate(async ({mode,version}) => {
    const st = await import(new URL("js/storage.js?v="+version, document.baseURI).href);
    const th = await import(new URL("js/theme.js?v="+version, document.baseURI).href);
    st.updateState(s=>{ s.settings.mode = mode; });
    th.applyTheme();
  }, {mode, version: VERSION});
  await wait(page, 400);
}
const overflow = (p) => p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth);
const visible = (el) => { if(!el) return false; const q=el.getBoundingClientRect(); return q.width>0 && q.height>0 && getComputedStyle(el).visibility!=="hidden"; };
const info = (p) => p.evaluate(() => {
  const vis = (el) => { if(!el) return false; const q=el.getBoundingClientRect(); return q.width>0 && q.height>0 && getComputedStyle(el).visibility!=="hidden"; };
  const ht = document.querySelector("[data-testid=ht-cards]");
  const ecls = document.querySelector("[data-testid=ecls-schema]");
  const img = ecls?.querySelector("[data-testid=ecls-image]");
  const sec = (n) => document.querySelector("[data-testid=lesson-section-"+n+"]");
  const after = (a,b) => !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING));
  const list = [...(ht?.querySelectorAll("[data-testid=ht-card]") || [])];
  return {
    app: document.documentElement.dataset.mode,
    htCount: document.querySelectorAll("[data-testid=ht-cards]").length,
    eclsCount: document.querySelectorAll("[data-testid=ecls-schema]").length,
    cards: list.map(c => ({
      stage: c.dataset.stage,
      tag: c.parentElement ? c.parentElement.tagName : "",
      heading: c.querySelector("h3")?.textContent,
      dl: c.querySelectorAll("dl").length,
      dts: [...c.querySelectorAll("dt")].map(x=>x.textContent),
      dds: [...c.querySelectorAll("dd")].map(x=>x.textContent),
      risk: c.querySelector(".ht-risk")?.textContent,
      riskBg: c.querySelector(".ht-risk") ? getComputedStyle(c.querySelector(".ht-risk")).backgroundColor : "",
      text: c.textContent,
    })),
    listTag: ht?.querySelector(".ht-list")?.tagName,
    htBanner: ht?.querySelector("[data-testid=ht-cards-banner]")?.textContent,
    htBannerVisible: vis(ht?.querySelector("[data-testid=ht-cards-banner]")),
    eclsBanner: ecls?.querySelector("[data-testid=ecls-banner]")?.textContent,
    eclsBannerVisible: vis(ecls?.querySelector("[data-testid=ecls-banner]")),
    htTitle: ht?.querySelector("h2")?.textContent,
    eclsTitle: ecls?.querySelector("h2")?.textContent,
    alt: ht?.querySelector("[data-testid=ht-cards-alt]")?.textContent,
    notes: [...(ht?.querySelectorAll("[data-testid=ht-notes] p") || [])].map(x=>x.textContent),
    source: ht?.querySelector("[data-testid=ht-source]")?.textContent,
    htText: ht?.textContent || "",
    eclsText: ecls?.textContent || "",
    theme: img?.getAttribute("data-theme"), src: img?.getAttribute("data-src"),
    imgAlt: img?.getAttribute("aria-label") || img?.getAttribute("alt"),
    imgRole: img?.getAttribute("role") || img?.tagName,
    imgW: img?.getBoundingClientRect().width,
    desc: ecls?.querySelector("[data-testid=ecls-description] p")?.textContent,
    cardsAfter0: after(sec(1), ht) && after(ht, sec(2)),
    eclsAfter3: after(sec(4), ecls) && after(ecls, sec(5)),
    svgInCards: ht ? ht.querySelectorAll("svg,img").length : -1,
  };
});

try {
  for (const [width, scheme, mode] of [[360,"light","light"],[360,"dark","dark"],[320,"light","light"],[320,"dark","dark"],[360,"dark","system"],[360,"light","system"]]) {
    const tag = "["+width+" "+mode+"/"+scheme+"]";
    const { ctx, page, errors } = await open(width, scheme, mode);
    const expect = mode === "system" ? scheme : mode;
    try { await page.waitForSelector('[data-testid=ecls-image][data-theme="'+expect+'"]',{timeout:8000}); } catch {}
    const d = await info(page);
    await checkSingleHeader(page, check, "ecls", tag+" tekst 100%");
    check(tag+" karty i ECLS w als/l13 po jednym razie", d.htCount===1 && d.eclsCount===1, JSON.stringify([d.htCount,d.eclsCount]));
    check(tag+" karty po sekcji 1 (klasyfikacja)", d.cardsAfter0);
    check(tag+" ECLS po sekcji 4 (transport do ECLS)", d.eclsAfter3);
    check(tag+" cztery karty HT I–IV jako lista", d.cards.length===4 && d.listTag==="OL" && d.cards.every(c=>c.tag==="OL") && d.cards.map(c=>c.stage).join()==="ht-1,ht-2,ht-3,ht-4", JSON.stringify([d.listTag,d.cards.map(c=>c.tag),d.cards.map(c=>c.stage)]));
    check(tag+" karty w HTML, bez SVG stopni", d.svgInCards===0, String(d.svgInCards));
    check(tag+" nagłówki stopni", d.cards.map(c=>c.heading).join("|")===cards.cards.map(c=>c.stage+" ("+c.severity+")").join("|"), d.cards.map(c=>c.heading).join("|"));
    const L = cards.labels;
    const bad=[];
    cards.cards.forEach((c,i)=>{
      const got = d.cards[i]; if(!got){bad.push(c.id);return;}
      const want = [c.classic.coreTemperature, c.revised.consciousness, c.revised.arrestRisk.label, c.vitalSigns, c.emsAction];
      for (const w of want) if (!got.dds.includes(w)) bad.push(c.id+":"+w.slice(0,25));
      for (const lab of [L.classic, L.revised, L.consciousness, L.arrestRisk, L.vitalSigns, L.emsAction]) if (!got.text.includes(lab)) bad.push(c.id+":etykieta");
      if (got.risk !== c.revised.arrestRisk.label) bad.push(c.id+":ryzyko");
      const tok = cards.colorTokens[c.revised.arrestRisk.colorToken];
      const hex = tok.background.slice(1);
      const rgb = "rgb(" + [0,2,4].map(k=>parseInt(hex.slice(k,k+2),16)).join(", ") + ")";
      if (got.riskBg !== rgb) bad.push(c.id+":kolor "+got.riskBg);
    });
    check(tag+" teksty, wartości i kolory ryzyka z MD", bad.length===0, bad.join(" | "));
    check(tag+" tytuł kart z MD", md.includes(d.htTitle) && d.htTitle.startsWith("Klasyfikacja hipotermii przypadkowej"), d.htTitle);
    check(tag+" alt kart z MD", md.includes(d.alt) && d.alt.startsWith("Klasyfikacja hipotermii przypadkowej HT I–IV"), d.alt);
    check(tag+" przypisy raz, w kolejności z MD", d.notes.join("|")===cards.notes.map(n=>n.text).join("|"), d.notes.length);
    check(tag+" źródło z MD", d.source===cards.source && d.htText.includes(cards.sourceStatus));
    check(tag+" baner kart widoczny", d.htBannerVisible && d.htBanner===cards.banner, d.htBanner);
    check(tag+" baner ECLS widoczny", d.eclsBannerVisible && d.eclsBanner===cards.banner, d.eclsBanner);
    check(tag+" ECLS motyw "+expect, d.theme===expect && d.app===expect && d.src==="ilustracje/schemat-ecls-hipotermia-"+(expect==="dark"?"ciemny":"jasny")+"-v1.1.svg", JSON.stringify([d.theme,d.app,d.src]));
    check(tag+" ECLS alt i role img", !!d.imgAlt && d.imgAlt.startsWith("Decyzja transportowa ZRM w hipotermii") && d.imgRole==="img", JSON.stringify([d.imgAlt,d.imgRole]));
    check(tag+" ECLS pełny opis tekstowy obok grafiki", !!d.desc && d.desc.startsWith("Decyzja transportowa ZRM w hipotermii (ERC 2025).") && d.desc.includes("HOPE"));
    if (width===360) check(tag+" ECLS co najmniej 300 px", d.imgW>=300, String(d.imgW));
    const internal = /colorToken|appliesTo|minimumFactors|"type"|ht-[1-4]"|lessonId|cardsAfterSection|eclsAfterSection|DO WERYFIKACJI|Rozbieżności/;
    check(tag+" brak pól wewnętrznych", !internal.test(d.htText) && !internal.test(d.eclsText) && !d.cards.some(c=>/ht-[1-4]/.test(c.text)));
    check(tag+" brak poziomego przewijania", await overflow(page) <= 1, String(await overflow(page)));

    const other = expect==="dark" ? "light" : "dark";
    await setMode(page, other);
    try { await page.waitForSelector('[data-testid=ecls-image][data-theme="'+other+'"]',{timeout:8000}); } catch {}
    const d2 = await info(page);
    check(tag+" ręczna zmiana motywu ECLS na "+other, d2.theme===other && d2.src.includes(other==="dark"?"ciemny":"jasny"), JSON.stringify([d2.theme,d2.src]));
    await checkSingleHeader(page, check, "ecls", tag+" po ręcznej zmianie motywu");
    await setMode(page, mode);

    await page.evaluate(()=>{ document.documentElement.style.fontSize="200%"; });
    await wait(page,300);
    const clipped = await page.evaluate(() => {
      const bad=[];
      for (const host of document.querySelectorAll("[data-testid=ht-cards],[data-testid=ecls-schema]"))
        for (const el of host.querySelectorAll("p,li,summary,h2,h3,dt,dd,span")) {
          if (el.closest(".sr-only")) continue;
          if (el.scrollWidth - el.clientWidth > 2 && getComputedStyle(el).overflowX!=="visible") bad.push(el.className+":"+el.textContent.slice(0,30));
        }
      return bad;
    });
    check(tag+" tekst 200% bez poziomego przewijania", await overflow(page) <= 1, String(await overflow(page)));
    check(tag+" tekst 200% bez przyciętego tekstu", clipped.length===0, clipped.slice(0,3).join(" | "));
    await page.waitForSelector('[data-testid=ecls-image][data-theme="'+expect+'"]',{timeout:8000});
    await checkSingleHeader(page, check, "ecls", tag+" tekst 200%");
    await page.evaluate(()=>{ document.documentElement.style.fontSize=""; });

    if (mode==="system") {
      await page.emulateMedia({ colorScheme: other });
      await wait(page,600);
      const d3 = await info(page);
      check(tag+" prefers-color-scheme zmienia ECLS na "+other, d3.theme===other, JSON.stringify([d3.theme,d3.app]));
    }
    check(tag+" 0 błędów JS", errors.length===0, errors.join(" | "));
    await ctx.close();
  }
  for (const hash of ["#/lekcja/als/l12","#/lekcja/urazy/l1","#/lekcja/urazy/l7"]) {
    const { ctx, page, errors } = await open(360,"light","light",hash);
    check(hash+" bez kart HT i ECLS", await page.locator("[data-testid=ht-cards],[data-testid=ecls-schema]").count()===0);
    check(hash+" 0 błędów JS", errors.length===0, errors.join(" | "));
    await ctx.close();
  }
} catch(e) { check("przebieg testu", false, String(e.stack||e)); }
await browser.close(); server.close();
console.log("\nWYNIK: "+passed+" PASS, "+failed+" FAIL");
if (failures.length) console.log(failures.join("\n"));
process.exitCode = failed ? 1 : 0;

