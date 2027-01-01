// Nowa lekcja als/l13 o hipotermii.
// Użycie: node tools/test-lekcja-hipotermia-99.mjs [katalog-aplikacji]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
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

import crypto from "node:crypto";
const lesson=JSON.parse(fs.readFileSync(path.join(root,"content/lekcja-hipotermia-v1.1.json"),"utf8"));
let pass=0,fail=0;
const check=(name,ok,detail="")=>{
 if(ok)pass++;else fail++;
 console.log((ok?"PASS: ":"FAIL: ")+name+(ok?"":" -> "+JSON.stringify(detail)));
};
const T=id=>'[data-testid="'+id+'"]';
const OUT=process.env.SCREENSHOT_DIR||"";
async function shot(page,name,locator=null){
 if(!OUT)return;
 fs.mkdirSync(OUT,{recursive:true});
 if(locator)await locator.evaluate(e=>e.scrollIntoView({block:"center"}));
 else await page.evaluate(()=>window.scrollTo(0,0));
 await page.waitForTimeout(250);
 const base=name+"-360-"+ver;
 let file=path.join(OUT,base+".png");
 for(let i=2;fs.existsSync(file);i++)file=path.join(OUT,base+"-"+i+".png");
 fs.writeFileSync(file,await page.screenshot(),{flag:"wx"});
 console.log("ZRZUT "+file);
}
check("MD5 lekcji v1.1",crypto.createHash("md5").update(fs.readFileSync(path.join(root,"content/lekcja-hipotermia-v1.1.json"))).digest("hex")==="5cde3f42368b932ffccb770f04e1c4a1");
check("precache lekcji i loadera",fs.readFileSync(path.join(root,"sw.js"),"utf8").includes('"./content/lekcja-hipotermia-v1.1.json"')&&fs.readFileSync(path.join(root,"sw.js"),"utf8").includes('"./js/nauka-loader.js"'));
const browser=await pw.chromium.launch({executablePath:process.env.CHROME_PATH||"/usr/bin/google-chrome",args:["--no-sandbox"]});
try{
 for(const theme of ["light","dark"]){
  const label=theme==="light"?"jasny":"ciemny";
  const tag=theme+" 360 px: ";
  const ctx=await browser.newContext({viewport:{width:360,height:780},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:"pl-PL",timezoneId:"Europe/Warsaw",colorScheme:theme,serviceWorkers:"block",reducedMotion:"reduce"});
  await ctx.addInitScript(theme=>{
   if(!location.protocol.startsWith("http"))return;
   if(!localStorage.getItem("zrm-trener-state-v2"))localStorage.setItem("zrm-trener-state-v2",JSON.stringify({onboarded:true,purchased:true,consents:{stats:false},profile:{name:"Tester"},settings:{mode:theme}}));
  },theme);
  const page=await ctx.newPage();
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  page.on("response",r=>{if(r.status()>=400)errors.push("HTTP "+r.status()+" "+r.url());});
  const nav=async(hash,selector)=>{
   await page.goto("about:blank");
   await page.goto(BASE+hash);
   await page.waitForSelector(selector);
  };
  const visible=async()=>{
   const b=page.locator(T("lesson-review"));
   return await b.count()===1&&await b.isVisible()&&(await b.innerText()).includes("Treść do weryfikacji");
  };
  const noOverflow=async()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  const texts=[];
  await nav("#/nauka/als",'[data-screen="nauka-sciezka"]');
  check(tag+"właściwy motyw",await page.evaluate(()=>document.documentElement.dataset.mode)===theme);
  const ids=await page.locator('[data-screen="nauka-sciezka"] a[href^="#/lekcja/als/"]').evaluateAll(a=>a.map(e=>e.getAttribute("href").split("/").pop()));
  const expected=Array.from({length:12},(_,i)=>"l"+(i+1));
  check(tag+"ALS l1–l12 zachowują id i kolejność",JSON.stringify(ids.slice(0,12))===JSON.stringify(expected),ids);
  check(tag+"l13 jest na końcu ALS",ids.length===13&&ids[12]==="l13",ids);
  check(tag+"lista: tytuł i brak poziomego przewijania",(await page.locator('[data-screen="nauka-sciezka"]').innerText()).includes(lesson.title)&&await noOverflow());

  await nav("#/lekcja/als/l10",T("lesson-rich"));
  const cross=page.locator(T("lesson-crosslink"));
  const original=JSON.parse(fs.readFileSync(path.join(root,"content/nauka-urazy-v3.json"),"utf8")).paths.find(p=>p.id==="als").lessons.find(l=>l.id==="l10").sections[0];
  const sec=page.locator(T("lesson-section-1"));
  const secText=await sec.innerText();
  check(tag+"l10 zachowuje treść sekcji o hipotermii",original.paragraphs.every(p=>secText.includes(p))&&secText.includes(original.heading));
  check(tag+"odsyłacz na końcu sekcji o hipotermii",await cross.count()===1&&await sec.locator(T("lesson-crosslink")).count()===1&&await cross.evaluate(e=>e.parentElement.lastElementChild===e));
  if(theme==="light")await shot(page,"als-l10-odsylacz-do-l13-jasny",cross);
  await cross.locator("a").click();
  await page.waitForFunction(title=>location.hash==="#/lekcja/als/l13"&&document.querySelector('[data-testid=lesson-rich]')&&document.body.innerText.includes(title),lesson.summary);
  check(tag+"odsyłacz z l10 otwiera l13",await page.evaluate(()=>location.hash)==="#/lekcja/als/l13");
  check(tag+"początek l13: baner widoczny",await visible());
  const lessonText=await page.locator(T("lesson-rich")).innerText();
  texts.push(lessonText);
  check(tag+"l13: wszystkie sekcje i akapity",lesson.sections.every(s=>lessonText.includes(s.heading)&&s.paragraphs.every(p=>lessonText.includes(p))));
  check(tag+"początek l13: brak poziomego przewijania",await noOverflow());
  await shot(page,"als-l13-poczatek-"+label);
  await page.locator(T("lesson-next")).click();
  const seen=new Set();
  let quizOk=true,bannersOk=true,widthOk=true;
  for(let i=0;i<lesson.quizzes.length;i++){
   await page.waitForSelector(T("lesson-question"));
   const text=(await page.locator(T("lesson-question")).innerText()).trim();
   const index=lesson.quizzes.findIndex(q=>q.question===text);
   if(index<0||seen.has(index)){quizOk=false;break;}
   seen.add(index);
   bannersOk=bannersOk&&await visible();
   widthOk=widthOk&&await noOverflow();
   texts.push(await page.locator(T("lesson-rich")).innerText());
   if(i===0)await shot(page,"als-l13-pytanie-"+label);
   const q=lesson.quizzes[index];
   const wrong=theme==="dark"&&i===0;
   const choice=wrong?q.options.find(o=>o.key!==q.correct).key:q.correct;
   await page.locator('[data-testid=lesson-rich] [data-opt-id="'+choice+'"]').click();
   const verdict=await page.locator(T("lesson-verdict")).innerText();
   if(!verdict.startsWith(wrong?"Niepoprawna odpowiedź.":"Poprawna odpowiedź."))quizOk=false;
   if((await page.locator(T("lesson-explanation")).innerText()).includes(q.explanation)===false)quizOk=false;
   texts.push(await page.locator(T("lesson-rich")).innerText());
   if(i<lesson.quizzes.length-1)await page.locator(T("lesson-quiz-next")).click();
  }
  check(tag+"quiz: 6 różnych pytań, poprawna ocena i wyjaśnienia",quizOk&&seen.size===6,[...seen]);
  check(tag+"quiz: baner widoczny przy każdym pytaniu",bannersOk);
  check(tag+"quiz: brak poziomego przewijania",widthOk);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("zrm-trener-state-v2")));
  check(tag+"ukończenie lekcji zapisane jako als/l13",saved.lessons?.["als/l13"]==="done",saved.lessons);
  if(theme==="dark"){
   const card=(saved.reviews||[]).find(r=>String(r.id).startsWith("lekcja-als-l13-p"));
   check(tag+"błędna odpowiedź trafia do Powtórek",Boolean(card),saved.reviews);
   if(card){
    await page.evaluate(id=>{
      const s=JSON.parse(localStorage.getItem("zrm-trener-state-v2"));
      s.reviews=s.reviews.map(r=>r.id===id?{...r,question:"Stara zapisana treść testowa"}:r);
      localStorage.setItem("zrm-trener-state-v2",JSON.stringify(s));
    },card.id);
    await nav("#/powtorki/sesja",T("rev-show"));
    const rt=await page.locator("body").innerText();
    check(tag+"Powtórki pokazują aktualną treść l13 i baner",rt.includes(card.question)&&!rt.includes("Stara zapisana treść testowa")&&await page.locator(T("rev-review-label")).isVisible());
    texts.push(rt);
   }
  }
  const leaked=texts.join("\n");
  check(tag+"pola wewnętrzne nie trafiają do UI",!/reviewStatus|contentVersion|nauka-als-v1|szkic przed recenzją Pawła|internalOnly/.test(leaked));

  // Sprawdzenie ogólnej obsługi obu banerów na kopii odpowiedzi sieciowej; plik treści pozostaje bez zmian.
  await page.route("**/content/lekcja-hipotermia-v1.1.json*",async route=>{
   const response=await route.fetch();
   const data=await response.json();
   data.medicalBanner="DO WERYFIKACJI MEDYCZNEJ";
   data.internalOnly="SEKRETNA_NOTATKA_TESTOWA";
   await route.fulfill({response,json:data});
  });
  await nav("#/lekcja/als/l13",T("lesson-rich"));
  const both=async()=>await visible()&&await page.locator(T("lesson-review-extra")).isVisible()&&(await page.locator(T("lesson-review-extra")).innerText()).includes("DO WERYFIKACJI MEDYCZNEJ");
  const startBoth=await both();
  const startLeak=(await page.locator("body").innerText()).includes("SEKRETNA_NOTATKA_TESTOWA");
  await page.locator(T("lesson-next")).click();
  check(tag+"dodatkowy baner DO WERYFIKACJI MEDYCZNEJ widoczny, notatka ukryta",startBoth&&await both()&&!startLeak&&!(await page.locator("body").innerText()).includes("SEKRETNA_NOTATKA_TESTOWA"));
  await page.unroute("**/content/lekcja-hipotermia-v1.1.json*");

  if(theme==="light"){
   await nav("#/szybki-quiz",T("dq-setup"));
   const pool=await page.locator(T("dq-pool-count")).innerText();
   check(tag+"quiz dnia bez l13 do decyzji House'a: 310 pytań",pool.includes("310"),pool);
   const daily=await page.evaluate(async()=>{
    const s=await import("./js/quiz-selection.js");
    const c=await import("./js/core.js");
    const q=await s.loadSupplementaryNauka(c.loadJSON);
    const l=await import("./js/nauka-loader.js");
    const n=await l.loadNauka(c.loadJSON);
    const base=await c.loadJSON("./content/nauka-urazy-v3.json");
    return {daily:q.filter(x=>x.id.startsWith("nauka-als-l13-")).length,
      lesson:n.paths.find(p=>p.id==="als").lessons.map(x=>x.id),
      base:base.paths.find(p=>p.id==="als").lessons.map(x=>x.id)};
   });
   check(tag+"lista wykluczeń v3 bez zmian znaczenia; dane bazowe nie są mutowane",daily.daily===0&&daily.base.length===12&&daily.lesson.length===13,daily);
  }
  check(tag+"0 błędów JS i HTTP",errors.length===0,errors);
  await ctx.close();
 }
}catch(e){
 check("wykonanie testu",false,String(e?.stack||e));
}finally{
 await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));
}
console.log("\nWYNIK: "+pass+" PASS, "+fail+" FAIL");
process.exitCode=fail?1:0;
