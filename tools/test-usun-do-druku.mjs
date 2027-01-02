// Wiedza bez segmentu „Do druku”; drukowanie szczegółów i eksport omówień pozostają.
// Użycie: node tools/test-usun-do-druku.mjs [katalog-aplikacji]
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
let pass=0,fail=0;
const check=(name,ok,detail="")=>{
 if(ok){pass++;console.log("PASS: "+name);}
 else{fail++;console.log("FAIL: "+name+" -> "+(typeof detail==="string"?detail:JSON.stringify(detail)));}
};
const T=id=>'[data-testid="'+id+'"]';
const OUT=process.env.SCREENSHOT_DIR||"";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const data=JSON.parse(fs.readFileSync(path.join(root,"content/wiedza.json"),"utf8"));
const expectedIds=["algorytmy","leki","objawy","badania","ekg"];
const expectedLabels=["Algorytmy","Leki","Objawy","Badania","EKG"];

check("content/wiedza.json zawiera tylko alg-1 i alg-2",same(data.items.map(i=>i.id),["alg-1","alg-2"]),data.items.map(i=>i.id));
check("pozostałe pozycje content/wiedza.json bez zmian",crypto.createHash("md5").update(JSON.stringify(data)).digest("hex")==="3b770948e4745e198a3e500333cb3d39");
check("usunięte pozycje druk-alg i druk-omowienia",!data.items.some(i=>["druk-alg","druk-omowienia"].includes(i.id)||i.filter==="druk"));
const tabs=fs.readFileSync(path.join(root,"js/screens/tabs.js"),"utf8");
const segments=tabs.split(String.fromCharCode(10)).find(l=>l.includes("const WIEDZA_SEGMENTS"));
check("WIEDZA_SEGMENTS bez Do druku",!!segments&&!segments.includes("druk")&&!segments.includes("Do druku"),segments);
check("szczegóły pozycji zachowują przycisk i ikonę Drukuj",tabs.includes('"aria-label": "Drukuj"')&&tabs.includes('icon("print"), "Drukuj"'));

const scenario=JSON.parse(fs.readFileSync(path.join(root,"scenarios/index.json"),"utf8")).scenarios[0];
const browser=await pw.chromium.launch({executablePath:process.env.CHROME_PATH||"/usr/bin/google-chrome",args:["--no-sandbox"]});
try{
 for(const theme of ["light","dark"]){
  const label=theme==="light"?"jasny":"ciemny";
  const tag=theme+" 360 px: ";
  const ctx=await browser.newContext({viewport:{width:360,height:780},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:"pl-PL",timezoneId:"Europe/Warsaw",colorScheme:theme,serviceWorkers:"block",reducedMotion:"reduce",acceptDownloads:true});
  await ctx.addInitScript(theme=>{
   if(!location.protocol.startsWith("http"))return;
   if(!localStorage.getItem("zrm-trener-state-v2"))localStorage.setItem("zrm-trener-state-v2",JSON.stringify({onboarded:true,purchased:true,consents:{stats:false},profile:{name:"Tester"},settings:{mode:theme}}));
   window.__prints=0;
   window.print=()=>{window.__prints++;};
  },theme);
  const page=await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  page.on("response",r=>{if(r.status()>=400)errors.push("HTTP "+r.status()+" "+r.url());});

  const nav=async(hash,selector)=>{
   await page.evaluate(()=>{location.hash="#/start";});
   await page.waitForSelector('[data-screen="start"]');
   await page.waitForTimeout(100);
   await page.evaluate(h=>{location.hash=h;},hash);
   await page.waitForSelector(selector);
   await page.waitForTimeout(150);
  };
  const state=()=>page.evaluate(()=>({
   ids:[...document.querySelectorAll(".seg-wiedza [data-seg]")].map(b=>b.dataset.seg),
   labels:[...document.querySelectorAll(".seg-wiedza [data-seg]")].map(b=>b.textContent.trim()),
   active:[...document.querySelectorAll('.seg-wiedza [aria-pressed="true"]')].map(b=>b.dataset.seg),
   stored:sessionStorage.getItem("zrm-wiedza-seg"),
   body:document.querySelector('[data-testid="wiedza-body"]')?.innerHTML||"",
   text:document.querySelector('[data-screen="wiedza"]')?.innerText||""
  }));
  const shot=async name=>{
   if(!OUT)return;
   fs.mkdirSync(OUT,{recursive:true});
   await page.evaluate(()=>document.fonts.ready);
   await page.waitForTimeout(250);
   const base=name+"-"+label+"-360-"+ver;
   let file=path.join(OUT,base+".png");
   for(let i=2;fs.existsSync(file);i++)file=path.join(OUT,base+"-"+i+".png");
   fs.writeFileSync(file,await page.screenshot(),{flag:"wx"});
   console.log("ZRZUT "+file);
  };

  await page.goto(BASE+"#/wiedza");
  await page.waitForSelector('[data-screen="wiedza"] .seg-wiedza');
  let s=await state();
  check(tag+"właściwy motyw",await page.evaluate(()=>document.documentElement.dataset.mode)===theme);
  check(tag+"pięć segmentów w dotychczasowej kolejności",same(s.ids,expectedIds)&&same(s.labels,expectedLabels),{ids:s.ids,labels:s.labels});
  check(tag+"brak segmentu Do druku",await page.locator(T("seg-druk")).count()===0&&!s.text.includes("Do druku"));
  check(tag+"pierwsze wejście bez zapisu nadal pokazuje Leki",same(s.active,["leki"])&&s.stored===null,{active:s.active,stored:s.stored});
  await shot("01-wiedza");

  const panels={};
  for(const id of expectedIds){
   await page.click(T("seg-"+id));
   await page.waitForFunction(id=>document.querySelector('[data-testid="seg-'+id+'"]')?.getAttribute("aria-pressed")==="true"&&sessionStorage.getItem("zrm-wiedza-seg")===id,id);
   await page.waitForTimeout(250);
   s=await state();
   panels[id]=s.body;
   check(tag+"segment "+id+" działa",same(s.active,[id])&&s.body.length>0);
   check(tag+"segment "+id+" bez usuniętych pozycji",await page.locator(T("w-druk-alg")+","+T("w-druk-omowienia")).count()===0&&!s.text.includes("Karty algorytmów (A4)")&&!s.text.includes("eksport debriefu (tekst / druk do PDF)"));
   check(tag+"segment "+id+" bez poziomego przewijania",await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await nav("#/wiedza",'[data-screen="wiedza"] .seg-wiedza');
   s=await state();
   check(tag+"zapisany poprawny segment "+id+" pozostaje",same(s.active,[id])&&s.stored===id,{active:s.active,stored:s.stored});
  }

  for(const value of ["druk","nieistniejacy","","DRUK","__proto__","toString","null"]){
   await page.evaluate(v=>sessionStorage.setItem("zrm-wiedza-seg",v),value);
   await nav("#/wiedza",'[data-screen="wiedza"] .seg-wiedza');
   s=await state();
   check(tag+"wartość "+JSON.stringify(value)+" -> pierwszy segment Algorytmy i nadpisanie",same(s.active,["algorytmy"])&&s.stored==="algorytmy"&&s.body===panels.algorytmy,{active:s.active,stored:s.stored,same:s.body===panels.algorytmy});
  }

  // Stara wartość pozostaje po odświeżeniu strony.
  await nav("#/start",'[data-screen="start"]');
  await page.evaluate(()=>sessionStorage.setItem("zrm-wiedza-seg","druk"));
  await page.reload();
  await page.waitForSelector('[data-screen="start"]');
  await page.evaluate(()=>{location.hash="#/wiedza";});
  await page.waitForSelector('[data-screen="wiedza"] .seg-wiedza');
  s=await state();
  check(tag+"stara wartość druk po odświeżeniu -> Algorytmy",same(s.active,["algorytmy"])&&s.stored==="algorytmy",{active:s.active,stored:s.stored});
  await shot("02-wiedza-po-starej-wartosci-druk");

  for(const id of ["druk-alg","druk-omowienia"]){
   await nav("#/wiedza/"+id,'[data-screen="wiedza"] .seg-wiedza');
   await page.waitForFunction(()=>location.hash==="#/wiedza");
   check(tag+"stary adres #/wiedza/"+id+" wraca do Wiedzy",await page.evaluate(()=>location.hash)==="#/wiedza");
  }

  for(const [n,id] of ["alg-1","alg-2"].entries()){
   await nav("#/wiedza/"+id,'[data-screen="wiedza-pozycja"]');
   const iconBtn=page.locator('[data-screen="wiedza-pozycja"] button.icon-btn[aria-label="Drukuj"]');
   const button=page.locator('[data-screen="wiedza-pozycja"] button.btn-outline').filter({hasText:"Drukuj"});
   check(tag+id+": ikona Drukuj widoczna",await iconBtn.isVisible()&&await iconBtn.locator("svg").count()===1);
   check(tag+id+": przycisk Drukuj widoczny",await button.isVisible()&&await button.locator("svg").count()===1);
   await page.evaluate(()=>{window.__prints=0;});
   await iconBtn.click();
   check(tag+id+": ikona wywołuje drukowanie",await page.evaluate(()=>window.__prints)===1);
   await button.click();
   check(tag+id+": przycisk wywołuje drukowanie",await page.evaluate(()=>window.__prints)===2);
   if(n===0)await shot("03-szczegoly-pozycji-drukuj");
  }

  await page.evaluate(async sc=>{
   const imp=JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports;
   const st=await import(new URL(imp["./js/storage.js"],document.baseURI).href);
   st.saveResult({id:"test-usun-druk",scenarioId:sc.id,scenarioTitle:sc.title,category:sc.category||"als",
    startedAt:"2027-01-02T10:00:00.000Z",finishedAt:"2027-01-02T10:01:00.000Z",totalSteps:0,
    aborted:false,hadCritical:false,score:0,maxScore:0,correctCount:0,stepCount:0,decisionCount:0,avgDecisionMs:0,pauses:[],steps:[]});
   Object.defineProperty(navigator,"share",{value:undefined,configurable:true});
  },scenario);
  await nav("#/postepy",'[data-screen="postepy"]');
  const link=page.locator('[data-screen="postepy"] a[href="#/omowienie/test-usun-druk"]');
  check(tag+"Postępy pokazują zapisane omówienie",await link.count()===1);
  await link.click();
  await page.waitForSelector(T("export"));
  const exp=page.locator(T("export"));
  await exp.scrollIntoViewIfNeeded();
  await shot("04-postepy-omowienie-eksport");
  const [download]=await Promise.all([page.waitForEvent("download"),exp.click()]);
  const downloaded=fs.readFileSync(await download.path(),"utf8");
  check(tag+"Postępy: eksport pobiera plik omówienia",download.suggestedFilename()==="omowienie-"+scenario.id+"-2027-01-02.txt"&&downloaded.includes(scenario.title),{name:download.suggestedFilename(),text:downloaded.slice(0,300)});
  await page.evaluate(()=>{window.__prints=0;});
  await page.locator(T("print")).click();
  check(tag+"Postępy: drukowanie omówienia nadal działa",await page.evaluate(()=>window.__prints)===1);

  await page.setViewportSize({width:1280,height:800});
  await nav("#/wiedza",'[data-screen="wiedza"] .seg-wiedza');
  s=await state();
  check(tag+"szeroki ekran: pięć segmentów bez poziomego przewijania",same(s.ids,expectedIds)&&await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  check(tag+"0 błędów JS i HTTP",errors.length===0,errors);
  await ctx.close();
 }
}catch(e){
 check("wykonanie testu",false,String(e?.stack||e));
}finally{
 await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));
}
console.log("WYNIK: "+pass+" PASS, "+fail+" FAIL");
process.exitCode=fail?1:0;
