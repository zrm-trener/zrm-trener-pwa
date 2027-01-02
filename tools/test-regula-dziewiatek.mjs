// Test ilustracji reguły dziewiątek v1.1 w lekcji Urazy l7.
// Użycie: node tools/test-regula-dziewiatek.mjs [katalog-aplikacji]
import { fileURLToPath } from "node:url";
import { checkSingleHeader } from "./test-single-header-helper.mjs";
import http from "node:http";
import { chromium } from "/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs";
const ROOT = path.resolve(process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
const VER = "0.8.5-96";
const MIME = { ".html":"text/html; charset=utf-8", ".js":"application/javascript", ".css":"text/css", ".json":"application/json", ".svg":"image/svg+xml", ".png":"image/png", ".webp":"image/webp", ".webmanifest":"application/manifest+json", ".woff2":"font/woff2", ".woff":"font/woff", ".ttf":"font/ttf", ".mp3":"audio/mpeg", ".m4a":"audio/mp4", ".jpg":"image/jpeg", ".ico":"image/x-icon" };
async function startServer(root = ROOT) {
  const server = http.createServer((req,res) => {
    const rel = (req.url || "/").split("?")[0] === "/" ? "index.html" : decodeURIComponent((req.url || "/").split("?")[0].replace(/^\/+/, ""));
    const f = path.join(root, rel);
    if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, {"Content-Type": MIME[path.extname(f)] || "application/octet-stream", "Cache-Control":"no-store"});
    fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => server.listen(0,"127.0.0.1",r));
  return {server, BASE:"http://127.0.0.1:"+server.address().port+"/"};
}
const launch = () => chromium.launch({executablePath:"/usr/bin/google-chrome",headless:true,args:["--no-sandbox","--hide-scrollbars"]});
async function newCtx(browser, { width = 390, height = 844, scheme = "light", review = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "pl-PL", serviceWorkers: "block", colorScheme: scheme, reducedMotion: "reduce" });
  await ctx.route("**/js/config.js*", async (route) => { const r = await route.fetch(); let t = await r.text(); t = t.replace(/BACKEND_MODE = "supabase"/, 'BACKEND_MODE = "local"'); await route.fulfill({ response: r, body: t }); });
  await ctx.route(/\.supabase\.co\//, (route) => route.abort());
  if (review) await ctx.addInitScript(() => { try { localStorage.setItem("zrm-trener-recenzja", "1"); } catch {} });
  const page = await ctx.newPage(); const errors = [];
  page.on("console", (m) => { if (m.type() === "error" && !/supabase|ERR_FAILED/.test(m.text())) errors.push("console: " + m.text()); });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("requestfailed", (r) => { if (!/supabase/.test(r.url())) errors.push("reqfail: " + r.url()); });
  page.on("response", (r) => { if (r.status() >= 400) errors.push("http " + r.status() + " " + r.url()); });
  return { ctx, page, errors };
}
const wait = (p, ms = 300) => p.waitForTimeout(ms);
async function onboard(p, base) {
  await p.goto(base); await p.waitForSelector("[data-screen=onboarding-1]", { timeout: 15000 });
  await p.click("[data-testid=ob-next]"); await wait(p); await p.click("[data-testid=ob-next]"); await wait(p);
  for (const k of ["t3","t4","t5"]) await p.click("[data-testid=cb-"+k+"]");
  await p.click("[data-testid=ob-next]"); await wait(p); await p.click("[data-testid=t7-no]"); await wait(p);
  await p.fill("#ob-name","Tester"); await p.click("[data-testid=ob-next]"); await p.waitForSelector("[data-screen=start]"); await wait(p, 500);
}
const SESSION_KEY = "zrm-trener-session-v1";
const session = (p) => p.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, SESSION_KEY);
const curNode = async (p) => (await session(p))?.engine?.nodeId ?? null;
async function openCard(p, base, card, ready) {
  await p.evaluate((k) => { localStorage.removeItem(k); location.hash = "#/start"; }, SESSION_KEY); await wait(p, 250);
  await p.evaluate((c) => { location.hash = "#/scenariusz/" + c; }, card); await p.waitForSelector("[data-screen=briefing]"); await wait(p, 150);
  await p.click("[data-testid=start]"); await p.waitForSelector(ready, { timeout: 15000 }); await wait(p, 300);
}
function reporter() {
  let passed=0,failed=0; const failures=[];
  const check=(name,cond,detail="")=>{
    if(cond){passed++;console.log("PASS: "+name);}
    else{failed++;const m="FAIL: "+name+(detail?" -> "+detail:"");failures.push(m);console.log(m);}
  };
  const finish=()=>{console.log("\nWYNIK: "+passed+" PASS, "+failed+" FAIL");if(failures.length)console.log(failures.join("\n"));return failed;};
  return {check,finish, counts: () => ({passed, failed})};
}
const overflow = (p) => p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const R=reporter();
const md=process.env.ILLUSTRATION_MD ? fs.readFileSync(process.env.ILLUSTRATION_MD,"utf8") : "## Wartości i sumy\n\nWartości dla głowy z szyją i dla kończyn obejmują całą część ciała, czyli przód i tył łącznie. Ich powtórzenie na obu widokach nie oznacza, że należy je dodawać dwukrotnie. Przód i tył tułowia są osobnymi strefami.\n\n| Strefa | Dorosły | Niemowlę (< 1. r.ż.) |\n|---|---:|---:|\n| Głowa z szyją | 9% | 18% |\n| Kończyny górne | 2 × 9% = 18% | 2 × 9% = 18% |\n| Przód tułowia | 18% | 18% |\n| Tył tułowia | 18% | 18% |\n| Kończyny dolne | 2 × 18% = 36% | 2 × 14% = 28% |\n| Krocze | 1% | nie wydzielono |\n| **Suma** | **100%** | **100%** |\n\n- Dorosły: 9 + 2 × 9 + 18 + 18 + 2 × 18 + 1 = **100%**. Krocze pokazano tylko na widoku z przodu.\n- Niemowlę (< 1. r.ż.): 18 + 2 × 9 + 18 + 18 + 2 × 14 = **100%**. Usunięto osobny punkt, odnośnik i etykietę krocza. W rysunku przód tułowia płynnie łączy się z przestrzenią między nogami, bez wydzielania kolejnej strefy.\n- Nie łączyć tego wariantu ze schematem: nogi po 13,5% i krocze 1%.\n\nKrótszy wariant, jeśli pełne wartości są dostępne obok jako tekst HTML:\n\n```text\nReguła dziewiątek — przód i tył dorosłego i niemowlęcia poniżej 1. roku życia z podziałem powierzchni ciała oraz dłoń pacjenta z palcami odpowiadająca około 1% TBSA.\n```\n\n## Integracja\n\n1. **Nie wdrażać przed ostatecznym zatwierdzeniem przez Pawła.** Po każdej zmianie wartości zaktualizować oba SVG, element `<desc>` i tekst alternatywny.\n2. Zalecane są **dwa pliki**, wybierane zgodnie z aktualnym motywiem aplikacji. W dostępnej kopii PWA motyw jest ustawiany atrybutem `data-mode=\"light\"` lub `data-mode=\"dark\"` na elemencie `<html>`. Należy reagować na zmianę tego atrybutu, ponieważ użytkownik może ręcznie wybrać motyw niezależnie od systemu.\n3. Jeśli aplikacja ma tylko motyw systemowy, można użyć `<picture>`:\n\n```html\n<figure>\n  <picture>\n    <source media=\"(prefers-color-scheme: dark)\" srcset=\"regula-dziewiatek-ciemny-v1.1.svg\">\n    <img src=\"regula-dziewiatek-jasny-v1.1.svg\"\n         width=\"360\" height=\"1652\"\n         alt=\"Reguła dziewiątek — przód i tył dorosłego i niemowlęcia poniżej 1. roku życia z podziałem powierzchni ciała oraz dłoń pacjenta z palcami odpowiadająca około 1% TBSA.\">\n  </picture>\n  <figcaption>Ocena rozległości oparzeń. Treść do weryfikacji · Materiał edukacyjny, nie do użytku przy pacjencie.</figcaption>\n</figure>\n```\n\n";
const expected=md.split("## Wartości i sumy")[1].split("## Dzieci")[0].split("\n")
 .filter(l=>l.startsWith("|")&&!l.startsWith("|---"))
 .map(l=>l.slice(1,-1).split("|").map(c=>c.trim().replaceAll("**","")));
const altText=md.split("Krótszy wariant")[1].split(String.fromCharCode(96).repeat(3))[1].replace(/^text\n/,"").trim();
const OUT=process.env.SCREENSHOT_DIR || path.join(ROOT,"screenshots-regula-dziewiatek");
const title="Ocena rozległości i głębokości oparzeń — reguła dziewiątek i dłoń pacjenta";
const sel='[data-testid=lesson-illustration-image]';

function save(name,buf){
 fs.mkdirSync(OUT,{recursive:true});
 let f=path.join(OUT,name+".png");
 for(let i=2;fs.existsSync(f);i++)f=path.join(OUT,name+"-"+i+".png");
 fs.writeFileSync(f,buf,{flag:"wx"});
 console.log("ZRZUT "+f);
}
const sw=fs.readFileSync(path.join(ROOT,"sw.js"),"utf8");
for(const [t,h] of [["jasny","0ee30b46bc8fc755ca7783d3d35be48d"],["ciemny","4360119d04a7a0d0009dd71704c5a52d"]]){
 const f="ilustracje/regula-dziewiatek-"+t+"-v1.1.svg";
 R.check("MD5 "+f,crypto.createHash("md5").update(fs.readFileSync(path.join(ROOT,f))).digest("hex")===h);
 R.check("precache "+f,sw.includes('"./'+f+'"'));
}

const {server,BASE}=await startServer(ROOT);
const browser=await launch();
const TEST_VERSION=(()=>{const c=fs.readFileSync(path.join(ROOT,"js/config.js"),"utf8");return c.match(/APP_VERSION = "([^"]+)"/)[1]+"-"+c.match(/APP_BUILD = "([^"]+)"/)[1];})();
async function setMode(p,mode){
 await p.evaluate(async ({mode,version})=>{
  const st=await import(new URL("js/storage.js?v="+version,document.baseURI).href);
  const th=await import(new URL("js/theme.js?v="+version,document.baseURI).href);
  st.updateState(s=>{s.settings.mode=mode;});
  th.applyTheme();
 },{mode,version:TEST_VERSION});
 await wait(p,200);
}
async function expectTheme(p,mode,tag){
 try{
  await p.waitForSelector(sel+'[data-theme="'+mode+'"]',{timeout:10000});
 }catch{}
 const d=await p.evaluate(sel=>{
  const els=[...document.querySelectorAll(sel)].filter(e=>e.getBoundingClientRect().width>0&&getComputedStyle(e).display!=="none");
  const e=els[0];if(!e)return null;
  const r=e.getBoundingClientRect();
  return {count:els.length,mode:e.dataset.theme,src:e.dataset.src,app:document.documentElement.dataset.mode,
   alt:e.getAttribute("alt")||e.getAttribute("aria-label"),role:e.getAttribute("role")||e.tagName.toLowerCase(),
   x:r.x,right:r.right,w:r.width,h:r.height,bg:e.querySelector("rect")?.getAttribute("fill"),
   section:e.closest("section")?.querySelector("h2")?.textContent};
 },sel);
 R.check(tag+" ilustracja "+mode,!!d&&d.count===1&&d.mode===mode&&d.app===mode&&d.src==="ilustracje/regula-dziewiatek-"+(mode==="dark"?"ciemny":"jasny")+"-v1.1.svg"&&d.bg?.toUpperCase()===(mode==="dark"?"#121316":"#F9F9FC"),JSON.stringify(d));
 R.check(tag+" właściwa sekcja",d?.section===title,d?.section);
 return d;
}
async function clipping(p,tag){
 const d=await p.evaluate(()=>{
  const roots=[document.querySelector(".lesson-section-illustrated"),document.querySelector('[data-testid=lesson-labels]')];
  const issues=[];
  const vw=document.documentElement.clientWidth;
  for(const root of roots){
   if(!root){issues.push("brak elementu");continue;}
   for(const e of [root,...root.querySelectorAll("*")]){
    if(e instanceof SVGElement && e.tagName.toLowerCase()!=="svg")continue;
    const r=e.getBoundingClientRect(),s=getComputedStyle(e);
    const hiddenHead=e.closest?.(".lesson-illustration-table thead");
    if(hiddenHead && getComputedStyle(hiddenHead).position==="absolute")continue;
    if(!r.width||!r.height||s.display==="none"||s.visibility==="hidden")continue;
    const id=e.tagName.toLowerCase()+(e.classList.length?"."+[...e.classList].join("."):"");
    if(r.left < -1 || r.right > vw+1)issues.push(id+" poza ekranem "+r.left.toFixed(1)+".."+r.right.toFixed(1));
    if(!(e instanceof SVGElement) && !e.matches(".lesson-illustration-table thead") && ((["hidden","clip"].includes(s.overflowX)&&e.scrollWidth>e.clientWidth+1)||(["hidden","clip"].includes(s.overflowY)&&e.scrollHeight>e.clientHeight+1)))
      issues.push(id+" przycięcie "+e.scrollWidth+"x"+e.scrollHeight);
   }
   const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
   while(walker.nextNode()){
    const n=walker.currentNode;
    if(!n.textContent.trim()||n.parentElement.closest("svg"))continue;
    if(n.parentElement.closest(".lesson-illustration-table thead") && getComputedStyle(n.parentElement.closest(".lesson-illustration-table thead")).position==="absolute")continue;
    const range=document.createRange();range.selectNodeContents(n);
    for(const r of range.getClientRects()){
     if(r.width&& (r.left < -1||r.right>vw+1))issues.push("tekst poza ekranem: "+n.textContent.trim().slice(0,60));
     const cell=n.parentElement.closest("th,td,.lesson-illustration-details,figcaption");
     if(cell){
      const c=cell.getBoundingClientRect();
      if(r.width&&(r.left<c.left-1||r.right>c.right+1||r.top<c.top-1||r.bottom>c.bottom+1))
       issues.push("tekst poza komórką: "+n.textContent.trim().slice(0,60));
     }
    }
   }
  }
  const svg=document.querySelector('[data-testid=lesson-illustration-image]');
  if(svg){
   const sr=svg.getBoundingClientRect();
   for(const t of svg.querySelectorAll("text")){
    if(t.getAttribute("data-cropped")==="true"&&getComputedStyle(t).display==="none"&&["Reguła dziewiątek","Ocena rozległości oparzeń","Treść do weryfikacji · Materiał edukacyjny, nie do użytku przy pacjencie"].includes(t.textContent.replaceAll("  "," ").trim()))continue;
    const r=t.getBoundingClientRect();
    if(r.left<sr.left-1||r.right>sr.right+1||r.top<sr.top-1||r.bottom>sr.bottom+1)
      issues.push("tekst poza SVG: "+t.textContent.trim().slice(0,60));
   }
  }
  return {issues:[...new Set(issues)],font:getComputedStyle(document.documentElement).fontSize,
   overflow:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth)-innerWidth};
 });
 R.check(tag+" brak ucięcia",d.issues.length===0,JSON.stringify(d));
 console.log("INFO "+tag+" "+JSON.stringify({font:d.font,pageOverflow:d.overflow}));
 return d;
}
async function banner(p,tag){
 const b=p.locator('[data-testid=lesson-review]');
 R.check(tag+" baner widoczny",await b.isVisible()&&(await b.innerText()).includes("Treść do weryfikacji"));
 R.check(tag+" informacja edukacyjna",await p.locator('[data-testid=lesson-edu-note]').isVisible());
}
async function capture(p,locator){
 const clip=await locator.evaluate(e=>{
  const r=e.getBoundingClientRect();
  return {x:Math.max(0,r.left+scrollX),y:Math.max(0,r.top+scrollY),width:r.width,height:r.height};
 });
 const hide=await p.addStyleTag({content:".topbar{visibility:hidden!important}"});
 try{return await p.screenshot({fullPage:true,clip});}
 finally{await hide.evaluate(e=>e.remove());}
}
try{
 for(const scheme of ["light","dark"]){
  const tag="[360 "+scheme+"]";
  const {ctx,page:p,errors}=await newCtx(browser,{width:360,height:740,scheme});
  try{
   await onboard(p,BASE);
   await p.evaluate(()=>location.hash="#/lekcja/urazy/l7");
   await p.waitForSelector(sel,{timeout:15000});
   await p.evaluate(()=>document.fonts.ready);
   const d=await expectTheme(p,scheme,tag+" automatyczny");
   R.check(tag+" szerokość co najmniej 320 px",!!d&&d.w>=320&&d.x>=0&&d.right<=361&&Math.abs(d.h/d.w-(1571-84)/360)<0.01,JSON.stringify(d));
   R.check(tag+" alt zgodny z .md",!!d?.alt&&d.alt===altText,d?.alt);

   const rows=await p.locator('[data-testid=lesson-illustration-table] tr').evaluateAll(trs=>trs.map(tr=>[...tr.children].map(c=>c.textContent.trim())));
   R.check(tag+" tabela zgodna z .md",JSON.stringify(rows)===JSON.stringify(expected),JSON.stringify(rows));
   await banner(p,tag);
   await checkSingleHeader(p,R.check,"nines",tag+" tekst 100%");
   const below=await p.evaluate(()=>{
    const a=document.querySelector(".lesson-illustration-figure").getBoundingClientRect();
    const b=document.querySelector('[data-testid=lesson-illustration-table]').getBoundingClientRect();
    return b.top>=a.bottom-1;
   });
   R.check(tag+" tabela pod ilustracją",below);
   await clipping(p,tag);
   if(!!process.env.SCREENSHOT_DIR){
    const label=scheme==="dark"?"ciemny":"jasny";
    await p.evaluate(()=>window.scrollTo(0,0));
    save("lekcja-l7-360-"+label+"-" + TEST_VERSION + "-v1.1",await p.screenshot());
    save("lekcja-l7-ilustracja-360-"+label+"-" + TEST_VERSION + "-v1.1",await capture(p,p.locator('[data-testid=lesson-illustration]')));
   }

   const other=scheme==="light"?"dark":"light";
   await p.emulateMedia({colorScheme:other});await wait(p,200);
   await expectTheme(p,other,tag+" automatyczna zmiana systemu");
   await setMode(p,scheme);
   await expectTheme(p,scheme,tag+" ręczny motyw aplikacji");
   await p.emulateMedia({colorScheme:scheme});await wait(p,100);
   await p.emulateMedia({colorScheme:other});await wait(p,100);
   await expectTheme(p,scheme,tag+" ręczny motyw niezależny od systemu");
   await setMode(p,"system");
   await expectTheme(p,other,tag+" powrót do automatycznego");
   await setMode(p,scheme);

   await p.evaluate(()=>{document.documentElement.style.fontSize="200%";});
   await p.addStyleTag({content:"html{font-size:200%!important}"});
   await wait(p,150);
   const fontInfo=await p.evaluate(()=>({root:getComputedStyle(document.documentElement).fontSize,cell:getComputedStyle(document.querySelector(".lesson-illustration-table td")).fontSize}));
   R.check(tag+" tekst 200%",fontInfo.root==="32px"&&fontInfo.cell==="32px",JSON.stringify(fontInfo));
   const zoom=await clipping(p,tag+" tekst 200%");
   R.check(tag+" tekst 200% bez poziomego przewijania",zoom.overflow<=1,JSON.stringify(zoom.overflow));
   await banner(p,tag+" tekst 200%");
   await checkSingleHeader(p,R.check,"nines",tag+" tekst 200%");
   if(!!process.env.SCREENSHOT_DIR){
    const table=p.locator('[data-testid=lesson-illustration-table]');
    await table.scrollIntoViewIfNeeded();
    save("lekcja-l7-tabela-200-360-"+(scheme==="dark"?"ciemny":"jasny")+"-" + TEST_VERSION + "-v1.1",await capture(p,table));
   }
   await p.evaluate(()=>{document.documentElement.style.fontSize="";for(const s of document.querySelectorAll("style"))if(s.textContent.includes("font-size:200%"))s.remove();});

   if(scheme==="light"){
    await p.setViewportSize({width:1280,height:900});await wait(p,200);
    const side=await p.evaluate(()=>{
     const a=document.querySelector('[data-testid=lesson-illustration-image]').getBoundingClientRect();
     const b=document.querySelector(".lesson-illustration-details").getBoundingClientRect();
     return {w:a.width,side:b.left>=a.right-1};
    });
    R.check("[1280] tabela obok ilustracji",side.side&&side.w>=320,JSON.stringify(side));
    await p.setViewportSize({width:390,height:844});await wait(p,100);
    const responsive=await p.locator(sel).boundingBox();
    R.check("[390] responsywna szerokość",responsive.width>d.w&&responsive.width<=390,JSON.stringify(responsive));
    await p.setViewportSize({width:360,height:740});

    await p.evaluate(()=>location.hash="#/lekcja/als/l7");
    await p.waitForFunction(()=>document.querySelector('[data-screen=lekcja]')?.innerText.includes("Bradykardia"));
    R.check("inna lekcja l7 bez tej ilustracji",await p.locator('[data-testid=lesson-illustration]').count()===0);
    await p.evaluate(()=>location.hash="#/lekcja/urazy/l7");
    await p.waitForSelector(sel);
    await expectTheme(p,scheme,"[360] powrót do lekcji");
   }
   R.check(tag+" brak błędów JS i przeglądarki",errors.length===0,errors.join(" | "));
  }finally{await ctx.close();}
 }
}catch(e){R.check("przebieg testu",false,String(e.stack||e));}
finally{await browser.close();server.close();}
R.finish();
process.exitCode=R.counts().failed?1:0;
