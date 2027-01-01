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
const naukaRelative=fs.readFileSync(root + "/js/config.js", "utf8").match(/export const NAUKA_FILE = "[.][/]([^"]+)"/)[1];
const naukaUrl="./"+naukaRelative;
const nauka=JSON.parse(fs.readFileSync(path.join(root,naukaRelative),"utf8"));
const getLesson=(pid,lid)=>nauka.paths.find(p=>p.id===pid).lessons.find(l=>l.id===lid);
const lesson=getLesson("als","l13");
const quiz=JSON.parse(fs.readFileSync(path.join(root,"content/quiz-przypomnienia.json"),"utf8"));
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
 const base=name+"-v8-360-"+ver;
 let file=path.join(OUT,base+".png");
 for(let i=2;fs.existsSync(file);i++)file=path.join(OUT,base+"-"+i+".png");
 fs.writeFileSync(file,await page.screenshot(),{flag:"wx"});
 console.log("ZRZUT "+file);
}
check("MD5 Nauki v8",naukaRelative==="content/nauka-urazy-v8.json"&&crypto.createHash("md5").update(fs.readFileSync(path.join(root,naukaRelative))).digest("hex")==="5e7b05d0b8ac07dbed9562403ae32812");
check("MD5 quizu v1.3",crypto.createHash("md5").update(fs.readFileSync(path.join(root,"content/quiz-przypomnienia.json"))).digest("hex")==="25f0310c8e7ae1f536f8245813e11464");
const sw=fs.readFileSync(path.join(root,"sw.js"),"utf8");
check("precache Nauki z konfiguracji",sw.includes('"'+naukaUrl+'"')&&!sw.includes('"./content/nauka-urazy-v3.json"')&&!sw.includes("nauka-urazy-v4.json")&&!fs.existsSync(path.join(root,"content/nauka-urazy-v4.json"))&&!sw.includes("nauka-urazy-v5.json")&&!fs.existsSync(path.join(root,"content/nauka-urazy-v5.json"))&&!sw.includes("nauka-urazy-v6.json")&&!fs.existsSync(path.join(root,"content/nauka-urazy-v6.json"))&&!sw.includes("nauka-urazy-v7.json")&&!fs.existsSync(path.join(root,"content/nauka-urazy-v7.json"))&&!fs.existsSync(path.join(root,"content/lekcja-hipotermia-v1.1.json")));
{
 const q56=quiz.questions.find(q=>q.id==="qp-56"),q57=quiz.questions.find(q=>q.id==="qp-57");
 check("qp-56: poprawiona treść i correctIndex 3",q56.correctIndex===3&&q56.options[3]==="1 mg i.v. jeden raz, chyba że planowane jest natychmiastowe ECPR"&&q56.question==="Pacjent w NZK z głęboką hipotermią (temperatura głęboka 27°C) i rytmem VF. Jak według ERC 2025 podajesz adrenalinę?",q56);
 check("qp-56 i qp-57: obszar als",q56.area==="als"&&q57.area==="als");
 check("quiz v1.3: 160 pytań, 159 aktywnych",quiz.questions.length===160&&quiz.questions.filter(q=>q.active!==false).length===159);
 check("ALS: podtytuł 13 lekcji",nauka.paths.find(p=>p.id==="als").subtitle.includes("(13 lekcji)"));
}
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

  for(const [pid,lid,index,name] of [["als","l10",0,"als-l10"],["urazy","l3",3,"urazy-l3"]]){
   await nav("#/lekcja/"+pid+"/"+lid,T("lesson-rich"));
   const original=getLesson(pid,lid).sections[index];
   const sec=page.locator(T("lesson-section-"+(index+1)));
   const secText=await sec.innerText();
   const reference=original.paragraphs[original.paragraphs.length-1];
   check(tag+pid+"/"+lid+": treść v4 i jedno odsyłanie do l13",original.paragraphs.every(p=>secText.includes(p))&&secText.includes(original.heading)&&reference.includes(lesson.title)&&secText.split(reference).length===2&&await page.locator(T("lesson-crosslink")).count()===0&&await visible());
   if(pid==="urazy")check(tag+"urazy/l3: płyny 38–42°C",secText.includes("38–42°C"));
   texts.push(await page.locator(T("lesson-rich")).innerText());
   if(theme==="light")await shot(page,name+"-odsylacz-do-l13-jasny",sec.locator("p").last());
  }
  await nav("#/nauka/als",'[data-screen="nauka-sciezka"]');
  await page.locator('a[href="#/lekcja/als/l13"]').click();
  await page.waitForFunction(title=>location.hash==="#/lekcja/als/l13"&&document.querySelector('[data-testid=lesson-rich]')&&document.body.innerText.includes(title),lesson.summary);
  check(tag+"l13 otwiera się z listy ALS",await page.evaluate(()=>location.hash)==="#/lekcja/als/l13");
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
  await page.route("**/"+naukaRelative+"*",async route=>{
   const response=await route.fetch();
   const data=await response.json();
   const l=data.paths.find(p=>p.id==="als").lessons.find(l=>l.id==="l13");
   l.medicalBanner="DO WERYFIKACJI MEDYCZNEJ";
   l.internalOnly="SEKRETNA_NOTATKA_TESTOWA";
   await route.fulfill({response,json:data});
  });
  await nav("#/lekcja/als/l13",T("lesson-rich"));
  const both=async()=>await visible()&&await page.locator(T("lesson-review-extra")).isVisible()&&(await page.locator(T("lesson-review-extra")).innerText()).includes("DO WERYFIKACJI MEDYCZNEJ");
  const startBoth=await both();
  const startLeak=(await page.locator("body").innerText()).includes("SEKRETNA_NOTATKA_TESTOWA");
  await page.locator(T("lesson-next")).click();
  check(tag+"dodatkowy baner DO WERYFIKACJI MEDYCZNEJ widoczny, notatka ukryta",startBoth&&await both()&&!startLeak&&!(await page.locator("body").innerText()).includes("SEKRETNA_NOTATKA_TESTOWA"));
  await page.unroute("**/"+naukaRelative+"*");

  if(theme==="light"){
   await nav("#/szybki-quiz",T("dq-setup"));
   const pool=await page.locator(T("dq-pool-count")).innerText();
   check(tag+"quiz dnia bez l13 do decyzji House'a: 310 pytań",pool.includes("310"),pool);
   const chips=await page.locator(".dq-area-chip").allInnerTexts();
   console.log("CHIPY "+JSON.stringify(chips));
   const areas=chips.filter(t=>!t.startsWith("Wszystkie ("));
   const counts=areas.map(t=>Number((t.match(/\((\d+)\)\s*$/)||[])[1]));
   const als=areas.find(t=>t.includes("ALS i RKO dorosłych"))||"";
   const ur=areas.find(t=>t.includes("Urazy, krwotok, odma i wstrząs"))||"";
   check(tag+"chipy: 13 obszarów, suma 310, ALS 46, urazy 51",areas.length===13&&counts.reduce((a,b)=>a+b,0)===310&&/\(46\)\s*$/.test(als)&&/\(51\)\s*$/.test(ur),chips);
   const daily=await page.evaluate(async()=>{
    const s=await import("./js/quiz-selection.js");
    const c=await import("./js/core.js");
    const d=await import("./js/screens/daily-quiz.js");
    const q=await s.loadSupplementaryNauka(c.loadJSON);
    const n=await c.loadJSON((await import(new URL("js/config.js",document.baseURI).href)).NAUKA_FILE);
    const bank=d.normalizeQuizPool(await c.loadJSON("./content/quiz-przypomnienia.json")).pool;
    const q56=bank.find(x=>x.id==="qp-56");
    return {daily:q.filter(x=>x.id.startsWith("nauka-als-l13-")).length,
      lesson:n.paths.find(p=>p.id==="als").lessons.map(x=>x.id),
      q56:q56&&{area:q56.area,tag:q56.tag,correct:q56.options.find(o=>o.key===q56.correctKey)?.text}};
   });
   check(tag+"6 pytań l13 tymczasowo wykluczonych z quizu dnia, obecnych w Nauce",daily.daily===0&&daily.lesson.length===13,daily);
   const comparison=await page.evaluate(async()=>{
    const s=await import("./js/quiz-selection.js");
    const c=await import("./js/core.js");
    const d=await import("./js/screens/daily-quiz.js");
    const cfg=(await import("./js/quiz-config.js")).QUIZ_ENGINE_CONFIG;
    const file=(await import(new URL("js/config.js",document.baseURI).href)).NAUKA_FILE;
    const old=await c.loadJSON("./content/nauka-urazy-v3.json");
    const current=await c.loadJSON(file);
    const exclusions=[...s.parseNaukaExclusions(await c.loadJSON(cfg.naukaExclusionsFile)),...cfg.excludeNaukaIds];
    const bank=d.normalizeQuizPool(await c.loadJSON("./content/quiz-przypomnienia.json")).pool;
    const build=data=>s.dedupeQuestions([...bank,...s.naukaQuizQuestions(data,exclusions)]);
    const before=build(old),after=build(current);
    const ids=x=>x.map(q=>q.id).sort();
    const all=s.naukaQuizQuestions(current,[],{}, {dedupe:false});
    const deduped=s.naukaQuizQuestions(current);
    const texts=after.map(q=>s.normalizeQuestionText(q.question));
    const duplicate=s.dedupeQuestions([all[0],{...all[0],id:"test-duplicate-text"}]);
    const afterIds=new Set(after.map(q=>q.id));
    const excluded=s.parseNaukaExclusions(await c.loadJSON(cfg.naukaExclusionsFile));
    const excludedPresent=all.filter(q=>[q.id,...q.aliases].some(k=>[...excluded,...cfg.excludeNaukaIds].includes(k))&&afterIds.has(q.id));
    return {before:before.length,after:after.length,sameIds:JSON.stringify(ids(before))===JSON.stringify(ids(after)),all:all.length,deduped:deduped.length,uniqueTexts:new Set(texts).size,duplicate:duplicate.length,excludedPresent:excludedPresent.map(q=>q.id)};
   });
   check(tag+"deduplikacja i wykluczenia: ta sama pula 310 pytań co w v3",comparison.before===310&&comparison.after===310&&comparison.sameIds&&comparison.all===226&&comparison.deduped===226&&comparison.uniqueTexts===310&&comparison.duplicate===1&&comparison.excludedPresent.length===0,comparison);
   const legal=nauka.paths.find(p=>p.id==="als").sourcesLabel;
   await nav("#/lekcja/als/l13",T("lesson-rich"));
   check(tag+"l13 pokazuje pełną formułę źródeł z aktualnego pliku",(await page.locator(T("lesson-legal")).innerText()).includes(legal)&&legal.includes("Polska Rada Resuscytacji (PRC)"));
   check(tag+"silnik quizu dnia: qp-56 ma poprawioną odpowiedź i obszar als",daily.q56&&daily.q56.area==="als"&&daily.q56.tag==="als"&&daily.q56.correct==="1 mg i.v. jeden raz, chyba że planowane jest natychmiastowe ECPR",daily.q56);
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
