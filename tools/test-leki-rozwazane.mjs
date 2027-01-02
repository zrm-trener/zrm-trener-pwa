/** Omówienie: złe leki rozważane, ale niepodane. Porównanie z buildem -82. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(process.argv[2] || repo);
let pw;
try { pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright"); }
catch (e) {
  if (process.env.PLAYWRIGHT_MODULE) throw e;
  pw = await import("/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs");
}
const json = (f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
let pass = 0, fail = 0;
function check(name, ok, detail = "") {
  if (ok) pass++; else fail++;
  if (!ok || process.env.VERBOSE) console.log((ok ? "PASS: " : "FAIL: ") + name + (ok ? "" : " -> " + detail));
}

const MIME = { ".html":"text/html; charset=utf-8", ".js":"application/javascript", ".css":"text/css", ".json":"application/json", ".svg":"image/svg+xml", ".woff2":"font/woff2" };
const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
const importMap = index.match(/<script type="importmap">[\s\S]*?<\/script>/)?.[0] || "";
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent((req.url || "/").split("?")[0].replace(/^\/+/, ""));
  if (!rel) {
    res.writeHead(200, { "Content-Type": MIME[".html"] });
    res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + importMap + '<link rel="icon" href="data:,"><link rel="stylesheet" href="./css/themes.css"><link rel="stylesheet" href="./css/styles.css"></head><body></body></html>');
    return;
  }
  const f = path.resolve(root, rel);
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + server.address().port + "/";
const {pathToFileURL}=await import('node:url');
const oldRoot=path.resolve(process.env.OLD_ROOT||path.join(root,'..','pwa-build-testowy-82'));
const loadOld=f=>import(pathToFileURL(path.join(oldRoot,f)));
const loadNew=f=>import(pathToFileURL(path.join(root,f)));
const {createEngine:oldEngine}=await loadOld('js/engine.js');
const {createEngine:newEngine}=await loadNew('js/engine.js');
const {needsDose}=await loadNew('js/interactive.js');
const {studentText}=await loadNew('js/screens/steps.js');

const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const labels={timeout:'wybrany, nie podany przed upływem czasu',withdrawn:'rozważany, wycofany'};
const loadCard=f=>{
 const sc=json('scenarios/'+f);
 for(const n of Object.values(sc.nodes))if(n.timeLimitSec==null&&typeof n.timeLimitProposalSec==='number'){n.timeLimitSec=n.timeLimitProposalSec;n.timeLimitMissing=false;}
 return sc;
};
function run(create,sc,nid,actions,ending) {
 const clock={t:100000};
 const variant=nid.endsWith('v')?'B':'A';
 let e=create(sc,{now:()=>clock.t,variant});e.start();
 const saved=e.serialize();saved.nodeId=nid;
 if(saved.ext)saved.ext.stage=0;
 e=create(sc,{now:()=>clock.t,variant,restore:saved});e.resume();
 for(const [action,id,dose] of actions) {
   if(action==='pick')e.pickDrug(id);
   if(action==='undo')e.removeDrug?.(id);
   if(action==='dose')e.pickDose(id,dose);
   if(action==='restore') {
     const s=JSON.parse(JSON.stringify(e.serialize()));
     e=create(sc,{now:()=>clock.t,variant,restore:s});e.resume();
   }
 }
 if(phaseOpen(e,nid)) {
   if(ending==='timeout') {
     clock.t=100000+Number(sc.nodes[nid].timeLimitSec)*1000;
     e.tick();
   } else e.finishStep();
 }
 const state=e.serialize();
 e.abort();
 const v=e.getSnapshot();
 return {state,summary:{score:v.score,maxScore:v.maxScore,passed:v.passed,hadCritical:v.hadCritical,stage:v.stage},result:{
   id:'test-83',scenarioId:sc.id,scenarioVersion:sc.version,scenarioTitle:sc.title||'',startedAt:new Date(100000).toISOString(),
   finishedAt:new Date(100000).toISOString(),totalSteps:v.totalSteps,aborted:v.aborted,hadCritical:v.hadCritical,
   score:v.score,maxScore:v.maxScore,correctCount:v.history.filter(s=>s.correct).length,stepCount:v.history.length,
   decisionCount:v.history.filter(s=>!s.timedOut).length,avgDecisionMs:0,pauses:[],steps:v.history
 }};
}
function phaseOpen(e,nid){const s=e.serialize();return s.phase==='decision'&&s.nodeId===nid&&s.history.length===0;}
function strip(x) {
 const c=structuredClone(x);
 for(const h of c.history||[])delete h.consideredDrugs;
 // Od -84 omówienie nie odhacza leku podanego w złej dawce lub niewłaściwą drogą.
 // Przy porównaniu ze starszym silnikiem odtwarzamy wyłącznie tę zmianę widoku.
 for(const h of c.history||[])for(const g of h.groups||[])if(g.wrongDose){g.done=true;delete g.wrongDose;}
 for(const h of c.history||[])for(const g of h.details?.given||[])if(g.doseNote==='dawka do ustalenia — bez podkroku')g.doseNote=null;
 return c;
}
function internalFree(s){return JSON.stringify(s);}

let browser;
const counts={wrong:0,timeout:0,withdrawn:0,reselected:0,immediate:0,correct:0};
const missing=[];
try {
 browser=await pw.chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:360,height:780},serviceWorkers:'block'});
 const page=await ctx.newPage();
 const errors=[];
 page.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status()+' '+r.url());});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(BASE);
 await page.evaluate(async base=>{
   const [scenario,storage]=await Promise.all([import(base+'js/screens/scenario.js'),import(base+'js/storage.js')]);
   window.renderDebrief=async(r)=>{
     r={...r,id:'test-'+Math.random().toString(36).slice(2)};
     localStorage.removeItem('zrm-trener-results-v1');
     storage.saveResult(r);
     const el=await scenario.debriefScreen(r.id);
     document.body.replaceChildren(el);
     const sections=[...el.querySelectorAll('[data-testid=considered-drugs]')];
     return {
       sections:sections.map(s=>({title:s.textContent,entries:[...s.querySelectorAll('li')].map(li=>({
         id:li.dataset.testid,text:li.textContent,
         empty:[...li.querySelectorAll('*'),li].some(x=>!x.textContent.trim())
       }))})),
       errorHtml:[...el.querySelectorAll('[data-testid=errors-list]')].map(x=>x.textContent),
       verdict:el.querySelector('[data-testid=verdict]')?.textContent,
       html:el.outerHTML
     };
   };
   window.renderDebriefPair=async(result)=>{
     const a=await window.renderDebrief(result);
     const c=structuredClone(result);
     for(const h of c.steps)delete h.consideredDrugs;
     const b=await window.renderDebrief(c);
     return {a,b:{errorHtml:b.errorHtml,verdict:b.verdict,sections:b.sections.length}};
   };
 },BASE);

 async function renderCheck(name,r,expected,it) {
   const {a,b}=await page.evaluate(async result=>window.renderDebriefPair(result),r.result);
   const entries=a.sections.flatMap(s=>s.entries);
   const p=[];
   if(entries.length!==expected.length)p.push('liczba wpisów '+entries.length+' zamiast '+expected.length);
   for(const ex of expected) {
     const el=entries.find(x=>x.id==='considered-'+ex.kind+'-'+ex.id);
     if(!el){p.push('brak wpisu '+ex.kind);continue;}
     if(!el.text.includes(labels[ex.kind]))p.push('brak etykiety '+labels[ex.kind]);
     if(ex.explanation) {
       if(!el.text.includes(studentText(ex.explanation)))p.push('brak wyjaśnienia');
     }
     if(el.empty)p.push('puste pole');
   }
   if(a.sections.some(s=>!s.title.includes('Leki rozważane, niepodane')))p.push('brak osobnej sekcji');
   if(!eq(a.errorHtml,b.errorHtml)||a.verdict!==b.verdict)p.push('zmieniona lista błędów lub wynik');
   for(const ex of expected)if(a.errorHtml.some(t=>t.includes(labels[ex.kind])))p.push('wpis informacyjny na liście błędów');
   const sectionText=a.sections.map(s=>s.title).join('\n');
   if(it?.reviewNote&&sectionText.includes(it.reviewNote))p.push('wyciek reviewNote');
   if(/reviewNote|Notatka recenzenta|explanationOrigin/.test(sectionText))p.push('pole wewnętrzne');
   check(name+': widok omówienia',p.length===0,p.join('; '));
 }

 function compare(name,sc,nid,actions,ending,expected,oldActions=actions,newEnding=ending) {
   const N=run(newEngine,sc,nid,actions,newEnding);
   const O=run(oldEngine,sc,nid,oldActions,ending);
   const h=N.state.history[0]||{};
   const actual=h.consideredDrugs||[];
   check(name+': wpisy',eq(actual,expected),JSON.stringify({actual,expected}));
   const same=eq(strip(N.state),O.state)&&eq(N.summary,O.summary);
   check(name+': wynik, punkty i stan jak w -82',same,same?'':JSON.stringify({new:N.summary,old:O.summary,nh:strip({history:[h]}).history[0],oh:O.state.history[0]}));
   for(const ex of expected) {
     const penalized=(h.errors||[]).some(e=>e.kind==='drug'&&e.id===ex.id);
     const given=(h.details?.given||[]).some(g=>g.id===ex.id);
     check(name+': bez kary i bez podania',!penalized&&!given);
   }
   return N;
 }
 const entry=(it,kind)=>{
   const explanation=[it.explanation,it.feedback,it.debrief].find(v=>typeof v==='string'&&v.trim());
   return {id:it.id,label:it.label||it.name||'',kind,status:labels[kind],...(explanation?{explanation}:{})};
 };

 for(const m of json('scenarios/index.json').scenarios) {
   const sc=loadCard(m.file),c=m.file.slice(0,2);
   for(const [nid,n] of Object.entries(sc.nodes)) {
     if(n.type!=='drugSelection')continue;
     for(const it of n.items||[]) {
       const name=c+'/'+nid+'/'+it.id;
       if(it.correct||it.neutral) {
         if(needsDose(it)) {
           compare(name+' poprawny/neutralny timeout',sc,nid,[['pick',it.id]],'timeout',[]);
           compare(name+' poprawny/neutralny cofnięcie',sc,nid,[['pick',it.id],['undo',it.id]],'finish',[]);
           counts.correct++;
         }
         continue;
       }
       counts.wrong++;
       if(![it.explanation,it.feedback,it.debrief].some(v=>typeof v==='string'&&v.trim()))missing.push(name);
       if(!needsDose(it)) {
         counts.immediate++;
         let T;
         if(it.setsVariant==='A'||it.setsVariant==='B') {
           // Od 101 pozycja zmieniająca wariant też czeka na zatwierdzenie; w -82 kliknięcie kończyło krok od razu.
           compare(name+' bez podkroku zatwierdzenie',sc,nid,[['pick',it.id]],'timeout',[],[['pick',it.id]],'finish');
           T=run(newEngine,sc,nid,[['pick',it.id]],'timeout');
           const h=T.state.history[0]||{};
           check(name+' bez podkroku timeout: koniec czasu przed zatwierdzeniem',h.timedOut===true&&h.optionId==='timeout'&&h.critical===true&&(h.consideredDrugs||[]).length===0,JSON.stringify({timedOut:h.timedOut,optionId:h.optionId,critical:h.critical}));
         } else T=compare(name+' bez podkroku timeout',sc,nid,[['pick',it.id]],'timeout',[]);
         const U=compare(name+' bez podkroku cofnięcie',sc,nid,[['pick',it.id],['undo',it.id]],'finish',[],[]);
         check(name+': lek bez podkroku pozostaje podany tylko po zatwierdzeniu',
           Boolean(T.state.history[0]?.details?.given?.some(g=>g.id===it.id)) &&
           !Boolean(U.state.history[0]?.details?.given?.some(g=>g.id===it.id)));
         continue;
       }
       const t=[entry(it,'timeout')],w=[]; // Nowy wymóg: wycofany przed zatwierdzeniem lek nie trafia do omówienia.
       const T=compare(name+' timeout',sc,nid,[['pick',it.id]],'timeout',t);
       await renderCheck(name+' timeout',T,t,it);counts.timeout++;
       for(const ending of ['finish','timeout']) {
         const U=compare(name+' cofnięcie '+ending,sc,nid,[['pick',it.id],['undo',it.id],['restore'],['pick',it.id],['undo',it.id]],ending,w);
         if(ending==='finish')await renderCheck(name+' cofnięcie',U,w,it);
       }
       counts.withdrawn++;
       const dose=(it.doseStep.options.find(o=>o.correct===true||o.grade==='poprawna')||it.doseStep.options[0]).id;
       const R=compare(name+' cofnięcie i ponowne podanie',sc,nid,[['pick',it.id],['undo',it.id],['pick',it.id],['dose',it.id,dose]],'finish',[]);
       check(name+': ponowne podanie zapisane jako błąd',(R.state.history[0]?.errors||[]).some(e=>e.kind==='drug'&&e.id===it.id));
       compare(name+' cofnięcie i timeout bez dawki',sc,nid,[['pick',it.id],['undo',it.id],['pick',it.id]],'timeout',t);
       counts.reselected++;
     }
   }
 }
 check('liczba złych leków',counts.wrong===199&&counts.timeout+counts.immediate===199&&counts.withdrawn===counts.timeout,JSON.stringify(counts));

 // Brak wyjaśnienia: tylko kopia karty w pamięci testu.
 {
   const m=json('scenarios/index.json').scenarios.find(x=>x.file.startsWith('02-'));
   const sc=loadCard(m.file),n=sc.nodes['krok-3'];
   const wrong=n.items.filter(i=>!i.correct&&!i.neutral&&needsDose(i));
   const [a,b]=wrong;
   delete a.explanation;delete a.feedback;delete a.debrief;
   delete b.explanation;b.feedback=b.debrief||'Treść feedbacku z karty testowej.';
   const actions=[['pick',a.id],['undo',a.id],['pick',b.id]];
   const expected=[{id:b.id,label:b.label||b.name||'',kind:'timeout',status:labels.timeout,explanation:b.feedback}];
   const R=compare('brak wyjaśnienia i fallback feedback',sc,'krok-3',actions,'timeout',expected);
   check('brak wyjaśnienia: wycofany lek nie tworzy wpisu',!(R.state.history[0].consideredDrugs||[]).some(x=>x.id===a.id));
   {
     const E=run(newEngine,sc,'krok-3',[['pick',a.id]],'timeout');
     check('brak wyjaśnienia: brak pustego pola w danych',!('explanation' in (E.state.history[0].consideredDrugs||[]).find(x=>x.id===a.id)));
   }
   await renderCheck('brak wyjaśnienia i fallback feedback',R,expected,null);
 }
 check('brak błędów JS',errors.length===0,errors.join(' | '));
}catch(e){fail++;console.error('FAIL: wyjątek',e);}
finally{await browser?.close();server.close();}
console.log('LICZNIKI: '+JSON.stringify(counts));
console.log('BEZ WYJAŚNIENIA: '+missing.length+(missing.length?' '+missing.join(', '):''));
console.log('WYNIK: '+pass+' PASS, '+fail+' FAIL');
process.exitCode=fail?1:0;
