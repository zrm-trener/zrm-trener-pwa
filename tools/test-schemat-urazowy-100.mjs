
// Test schematu badania urazowego v1.1 w lekcji Urazy l1 (build 0.8.5-100).
// Użycie: node tools/test-schemat-urazowy-100.mjs [katalog-aplikacji]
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

const FILES = {
  "content/schemat-badania-urazowego-v1.1.json": ["56ff30c5116818405e221a2a3bca87bf", "/workspace/zrm-trener/tresci-medyczne/nauka/schemat-badania-urazowego-v1.1.json"],
  "ilustracje/schemat-badania-urazowego-jasny-v1.1.svg": ["43bc6b857f3672c785a151f611a96578", "/workspace/zrm-trener/projekt/03-szkic-aplikacji/schemat-badania-urazowego-jasny-v1.1.svg"],
  "ilustracje/schemat-badania-urazowego-ciemny-v1.1.svg": ["ac3c158f4643fae15f85a9d804169412", "/workspace/zrm-trener/projekt/03-szkic-aplikacji/schemat-badania-urazowego-ciemny-v1.1.svg"],
};
const sw = fs.readFileSync(path.join(ROOT,"sw.js"),"utf8");
for (const [f,[h,src]] of Object.entries(FILES)) {
  check("MD5 " + f, md5(path.join(ROOT,f)) === h && md5(src) === h, md5(path.join(ROOT,f)));
  check("precache " + f, sw.includes('"./' + f + '"'));
}
check("precache js/lesson-diagrams.js", sw.includes('"./js/lesson-diagrams.js"'));
for (const f of fs.readdirSync(path.join(ROOT,"content")).filter(f=>/^nauka-urazy-.*\.json$/.test(f))) {
  const diff = execFileSync("git",["diff","64d4e36","--","content/"+f],{cwd:ROOT}).toString();
  check("content/" + f + " bez zmian względem 64d4e36", diff === "");
}
const cfg = fs.readFileSync(path.join(ROOT,"js/config.js"),"utf8");
const VERSION = cfg.match(/APP_VERSION = "([^"]+)"/)[1] + "-" + cfg.match(/APP_BUILD = "([^"]+)"/)[1];
check("build 101", /APP_BUILD = "101"/.test(cfg) && sw.includes('const CACHE_VERSION = "zrm-trener-0.8.5-101"'));
const data = JSON.parse(fs.readFileSync(path.join(ROOT,"content/schemat-badania-urazowego-v1.1.json"),"utf8"));

const browser = await chromium.launch({executablePath:"/usr/bin/google-chrome",headless:true,args:["--no-sandbox","--hide-scrollbars"]});
async function open(width, scheme, mode, hash="#/lekcja/urazy/l1") {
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
const info = (p) => p.evaluate(() => {
  const host = document.querySelector("[data-testid=trauma-schema]");
  const img = host?.querySelector("[data-testid=trauma-schema-image]");
  const steps = [...(host?.querySelectorAll("[data-testid=trauma-step]") || [])];
  const sections = [...document.querySelectorAll("[data-testid^=lesson-section-]")];
  const last = sections.at(-1);
  const next = document.querySelector("[data-testid=lesson-next], [data-testid=lesson-done]");
  const after = (a,b) => !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING));
  const r = img?.getBoundingClientRect();
  const b = host?.querySelector("[data-testid=trauma-schema-banner]");
  const q = b?.getBoundingClientRect();
  return {
    host: !!host, app: document.documentElement.dataset.mode,
    theme: img?.getAttribute("data-theme"), src: img?.getAttribute("data-src"),
    alt: img?.getAttribute("aria-label") || img?.getAttribute("alt"), role: img?.getAttribute("role") || img?.tagName,
    w: r?.width, orders: steps.map(s=>s.dataset.order),
    banner: b?.textContent,
    bannerVisible: !!b && q.width>0 && q.height>0 && getComputedStyle(b).visibility!=="hidden",
    title: host?.querySelector("h2")?.textContent,
    text: host?.textContent || "",
    afterSections: after(last, host), beforeButton: after(host, next),
    count: document.querySelectorAll("[data-testid=trauma-schema]").length,
  };
});

try {
  for (const [width, scheme, mode] of [[360,"light","light"],[360,"dark","dark"],[320,"light","light"],[320,"dark","dark"],[360,"dark","system"],[360,"light","system"]]) {
    const tag = "["+width+" "+mode+"/"+scheme+"]";
    const { ctx, page, errors } = await open(width, scheme, mode);
    const expect = mode === "system" ? scheme : mode;
    try { await page.waitForSelector('[data-testid=trauma-schema-image][data-theme="'+expect+'"]',{timeout:8000}); } catch {}
    const d = await info(page);
    check(tag+" schemat w urazy/l1 raz", d.host && d.count===1, JSON.stringify(d.count));
    check(tag+" po sekcjach i przed przyciskiem", d.afterSections && d.beforeButton);
    check(tag+" motyw "+expect, d.theme===expect && d.app===expect && d.src==="ilustracje/schemat-badania-urazowego-"+(expect==="dark"?"ciemny":"jasny")+"-v1.1.svg", JSON.stringify([d.theme,d.app,d.src]));
    check(tag+" alt i role img", d.alt==="Schemat badania pacjenta po urazie" && d.role==="img", JSON.stringify([d.alt,d.role]));
    check(tag+" tytuł z JSON", d.title===data.title, d.title);
    await checkSingleHeader(page, check, "trauma", tag+" tekst 100%");
    check(tag+" baner widoczny", d.bannerVisible && /Treść do weryfikacji/.test(d.banner||""), d.banner);
    check(tag+" 12 etapów w kolejności 1,2,3,10,4…9,11,12", d.orders.join()==="1,2,3,10,4,5,6,7,8,9,11,12", d.orders.join());
    const missing=[];
    for (const s of data.steps) for (const k of ["label","short","description","decision","parallelNote"]) if (s[k] && !d.text.includes(s[k])) missing.push(s.order+":"+k);
    for (const s of data.steps) for (const f of s.redFlags||[]) if (!d.text.includes(f)) missing.push(s.order+":flaga");
    for (const s of data.steps) for (const b of s.branches||[]) for (const k of ["label","short"]) if (b[k] && !d.text.includes(b[k])) missing.push("gałąź "+k);
    for (const n of data.notes||[]) if (!d.text.includes(n)) missing.push("uwaga");
    for (const a of data.abbreviations||[]) if (!d.text.includes(a.meaning)) missing.push("skrót "+a.abbr);
    if (data.intro && !d.text.includes(data.intro)) missing.push("intro");
    if (data.disclaimer && !d.text.includes(data.disclaimer)) missing.push("disclaimer");
    check(tag+" pełna treść etapów z JSON", missing.length===0, missing.join(","));
    const ids = data.steps.flatMap(s=>[s.id, s.parallelFrom, s.parallelTo, ...(s.branches||[]).flatMap(b=>[b.id,b.next])]).filter(Boolean);
    const leaked = [...new Set(ids)].filter(id => id.includes("-") && d.text.includes(id) && !data.steps.some(s => [s.label,s.short,s.description,s.decision].some(t => typeof t==="string" && t.includes(id))));
    check(tag+" brak technicznych identyfikatorów", leaked.length===0, leaked.join(","));
    check(tag+" brak sekcji wewnętrznych MD", !/Rozbieżności do decyzji|nie dla ucznia|Wskazówki do grafiki/.test(d.text));
    check(tag+" brak poziomego przewijania", await overflow(page) <= 1, String(await overflow(page)));
    if (width===360) check(tag+" grafika co najmniej 300 px", d.w >= 300, String(d.w));

    await page.locator("[data-testid=trauma-step] summary").first().click();
    await wait(page,200);
    const opened = await page.locator("[data-testid=trauma-step] details").first().evaluate(e=>e.open);
    check(tag+" opis etapu się rozwija", opened);

    const other = expect==="dark" ? "light" : "dark";
    await setMode(page, other);
    try { await page.waitForSelector('[data-testid=trauma-schema-image][data-theme="'+other+'"]',{timeout:8000}); } catch {}
    const d2 = await info(page);
    check(tag+" ręczna zmiana motywu na "+other, d2.theme===other && d2.src.includes(other==="dark"?"ciemny":"jasny"), JSON.stringify([d2.theme,d2.src]));
    await checkSingleHeader(page, check, "trauma", tag+" po ręcznej zmianie motywu");
    await setMode(page, mode);

    await page.evaluate(()=>{ document.documentElement.style.fontSize="200%"; });
    await wait(page,300);
    const clipped = await page.evaluate(() => {
      const host=document.querySelector("[data-testid=trauma-schema]");
      const bad=[];
      for (const el of host.querySelectorAll("p,li,summary,h2,dt,dd,span,b")) {
        if (el.closest(".sr-only")) continue;
        if (el.scrollWidth - el.clientWidth > 2 && getComputedStyle(el).overflowX!=="visible") bad.push(el.className+":"+el.textContent.slice(0,30));
      }
      return bad;
    });
    check(tag+" tekst 200% bez poziomego przewijania", await overflow(page) <= 1, String(await overflow(page)));
    check(tag+" tekst 200% bez przyciętego tekstu", clipped.length===0, clipped.slice(0,3).join(" | "));
    await page.waitForSelector('[data-testid=trauma-schema-image][data-theme="'+expect+'"]',{timeout:8000});
    await checkSingleHeader(page, check, "trauma", tag+" tekst 200%");
    await page.evaluate(()=>{ document.documentElement.style.fontSize=""; });

    if (mode==="system") {
      await page.emulateMedia({ colorScheme: other });
      await wait(page,600);
      const d3 = await info(page);
      check(tag+" prefers-color-scheme zmienia grafikę na "+other, d3.theme===other, JSON.stringify([d3.theme,d3.app]));
    }
    check(tag+" 0 błędów JS", errors.length===0, errors.join(" | "));
    await ctx.close();
  }
  for (const hash of ["#/lekcja/urazy/l7","#/lekcja/als/l13","#/lekcja/als/l1"]) {
    const { ctx, page, errors } = await open(360,"light","light",hash);
    check(hash+" bez schematu urazowego", await page.locator("[data-testid=trauma-schema]").count()===0);
    check(hash+" 0 błędów JS", errors.length===0, errors.join(" | "));
    await ctx.close();
  }
} catch(e) { check("przebieg testu", false, String(e.stack||e)); }
await browser.close(); server.close();
console.log("\nWYNIK: "+passed+" PASS, "+failed+" FAIL");
if (failures.length) console.log(failures.join("\n"));
process.exitCode = failed ? 1 : 0;

