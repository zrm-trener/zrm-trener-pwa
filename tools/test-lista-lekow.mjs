/** Lista kontrolna w omówieniu: lek, dawka i droga. Porównanie wyników z buildem -83. */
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
const oldRoot=path.resolve(process.env.OLD_ROOT||path.join(root,'..','pwa-build-testowy-83'));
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
 return c;
}
function internalFree(s){return JSON.stringify(s);}


let browser;
const counts={cards:0,cardsWithDrugs:0,cardsWithGroups:0,groups:0,correct:0,wrongOption:0,wrongDrug:0,immediate:0,timeout:0,rendered:0};
const differences=[];
const fallback=[];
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
  window.renderGroups=async results=>{
   const out=[];
   for(let r of results) {
    r={...r,id:'groups-'+crypto.randomUUID()};
    localStorage.removeItem('zrm-trener-results-v1');storage.saveResult(r);
    const el=await scenario.debriefScreen(r.id);
    document.body.replaceChildren(el);
    const report=el.querySelector('[data-testid=groups-report]');
    out.push(report?[...report.querySelectorAll('li')].map(li=>({done:li.dataset.done,text:li.textContent})):[]);
   }
   document.body.replaceChildren();
   return out;
  };
 },BASE);

 const pending=[];
 async function flush() {
  if(!pending.length)return;
  const shown=await page.evaluate(rs=>window.renderGroups(rs),pending.map(x=>x.result));
  pending.forEach((p,i)=>{
   counts.rendered++;
   const actual=shown[i];
   const ok=actual.length===p.expected.length&&p.expected.every((g,j)=>actual[j].done===(g?'1':'0')&&
      (g?actual[j].text.startsWith('✓ zrobione:'):!actual[j].text.includes('✓')));
   check(p.name+': widok omówienia',ok,JSON.stringify({actual,expected:p.expected}));
  });
  pending.length=0;
 }
 function clean(x) {
  const c=structuredClone(x);
  for(const h of c.history||[])delete h.groups;
  return c;
 }
 async function scenario(name,sc,nid,actions,ending) {
  const N=run(newEngine,sc,nid,actions,ending),O=run(oldEngine,sc,nid,actions,ending);
  const h=N.state.history[0],oh=O.state.history[0];
  check(name+': zapis kroku',Boolean(h),JSON.stringify(N.summary));
  if(!h||!oh)return;
  const n=sc.nodes[nid];
  const expected=(n.groups||[]).map(g=>actions.some(([a,id])=>{
   if(a!=='pick')return false;
   const it=n.items.find(i=>i.id===id);
   if(!it?.correct||it.group!==g.id)return false;
   if(!needsDose(it))return true;
   const picked=actions.find(([a2,id2])=>a2==='dose'&&id2===id);
   if(!picked)return false;
   const opts=it.doseStep.options,o=opts.find(x=>x.id===picked[2]);
   if(opts.some(x=>typeof x.correct==='boolean'))return o?.correct===true;
   const good=opts.filter(x=>/poprawn/.test(String(x.grade||'')));
   return good.length===1&&good[0].id===o?.id;
  }));
  check(name+': lista kontrolna',eq((h.groups||[]).map(g=>g.done),expected),JSON.stringify({actual:h.groups,expected}));
  const score=r=>({...r.summary,points:r.state.history[0]?.points,stageDelta:r.state.history[0]?.stageDelta,errors:r.state.history[0]?.errors});
  const sameScore=eq(score(N),score(O));
  if(!sameScore)differences.push({name,old:score(O),new:score(N)});
  check(name+': wynik, punkty, błędy i stageDelta jak w -83',sameScore,JSON.stringify({old:score(O),new:score(N)}));
  check(name+': pozostały stan jak w -83',eq(clean(N.state),clean(O.state))&&eq(N.summary,O.summary));
  if(n.groups?.length) {
   pending.push({name,result:N.result,expected});
   if(pending.length>=80)await flush();
  }
 }

 const cards=json('scenarios/index.json').scenarios.filter(m=>/^(0[1-9]|1[0-2])-/.test(m.file));
 for(const m of cards) {
  counts.cards++;
  const sc=loadCard(m.file),c='K'+m.file.slice(0,2);
  let drugs=false,grouped=false;
  for(const [nid,n] of Object.entries(sc.nodes)) {
   if(n.type!=='drugSelection')continue;
   drugs=true;
   if(n.groups?.length)grouped=true;
   counts.groups+=(n.groups||[]).length;
   for(const it of n.items||[]) {
    const name=c+'/'+nid+'/'+it.id;
    if(!needsDose(it)) {
     counts.immediate++;
     await scenario(name+' bez podkroku',sc,nid,[['pick',it.id]],'finish');
     continue;
    }
    if(it.correct&&(n.groups||[]).some(g=>g.id===it.group)&&!it.doseStep.options.some(o=>typeof o.correct==='boolean'))fallback.push(name);
    for(const o of it.doseStep.options) {
     if(it.correct) {
      if(o.correct)counts.correct++;else counts.wrongOption++;
     } else counts.wrongDrug++;
     await scenario(name+'/'+o.id,sc,nid,[['pick',it.id],['dose',it.id,o.id]],'finish');
    }
    if(it.correct) {
     const good=it.doseStep.options.find(o=>o.correct);
     const bad=it.doseStep.options.find(o=>!o.correct);
     for(const actions of [[['pick',it.id]],...[good,bad].filter(Boolean).map(o=>[['pick',it.id],['dose',it.id,o.id]])]) {
      counts.timeout++;
      await scenario(name+' timeout '+JSON.stringify(actions),sc,nid,actions,'timeout');
     }
    }
   }
  }
  if(drugs)counts.cardsWithDrugs++;
  if(grouped)counts.cardsWithGroups++;
 }
 await flush();
 check('12 kart',counts.cards===12,JSON.stringify(counts));
 check('4 istniejące pozycje bez podkroku dawki',counts.immediate===4,JSON.stringify(counts));
 check('brak błędów JS',errors.length===0,errors.join(' | '));
}catch(e){fail++;console.error('FAIL: wyjątek',e);}
finally{await browser?.close();server.close();}
console.log('LICZNIKI: '+JSON.stringify(counts));
console.log('ZMIANY WYNIKU WZGLĘDEM -83: '+differences.length);
for(const d of differences)console.log(JSON.stringify(d));
console.log('ZASTĘPCZA REGUŁA: '+fallback.length+(fallback.length?' '+fallback.join(', '):''));
if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify({counts,differences,fallback},null,2));
console.log('WYNIK: '+pass+' PASS, '+fail+' FAIL');
process.exitCode=fail?1:0;
