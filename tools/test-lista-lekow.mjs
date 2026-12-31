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
const {needsDose,evaluateInteractive,transitionsOf,drugCreditsGroup}=await loadNew('js/interactive.js');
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


// Oczekiwania odczytane bezpośrednio z notatek kart, niezależnie od tabeli silnika.
const sourceMap=new Map();
for(const m of json('scenarios/index.json').scenarios) {
 if(!/^(0[1-9]|1[0-2])-/.test(m.file))continue;
 const sc=json('scenarios/'+m.file);
 const note=sc.reviewNote||'';
 if(!(note.includes('Mapowanie listy kontrolnej omówienia')))continue;
 const tail=note.slice(note.indexOf('Mapowanie listy kontrolnej omówienia'));
 // Późniejsze wersje dopisują kolejne uwagi po tym samym mapowaniu.
 const body=tail.slice(tail.indexOf('): ')+3).split(/[.][ ]+(?:Wersja |W v)[0-9]+| Skrócone źródło/u)[0];
 for(const fragment of body.split(' || ')) {
  const split=fragment.indexOf(' → ');
  const left=fragment.slice(0,split),right=fragment.slice(split+3);
  const sep=', punkt „';
  const k=left.indexOf(sep);
  const nid=left.slice(5,k),label=left.slice(k+sep.length,-1);
  const pairs=[];
  for(const part of right.split('; ')) {
   if(part.endsWith(' (bez podkroku dawki)')){const id=part.split(' ')[0];pairs.push([id,id==='lp-06'&&sc.id==='pochp-01'?'b1':null]);continue;}
   const colon=part.indexOf(': ');
   if(colon<0)continue;
   for(const opt of part.slice(colon+2).split(' albo '))pairs.push([part.slice(0,colon),opt.trim().split(/\s/)[0]]);
  }
  sourceMap.set([sc.id,nid,label].join('|'),pairs);
 }
}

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
  for(const h of c.history||[]) {
   delete h.groups;
   for(const g of h.details?.given||[])if(g.doseNote==='dawka do ustalenia — bez podkroku')g.doseNote=null;
  }
  return c;
 }

// Build 94, reguła (a): dopuszczalna różnica względem -83 to wyłącznie błędy „Brak leku z grupy”,
// które znikają (dawka niekrytyczna zalicza grupę) albo dochodzą (dawka krytyczna grupy nie zalicza).
function cleanA(x){const c=clean(x);for(const h of c.history||[]){if(h.errors)h.errors=h.errors.filter(e=>e.kind!=='group');if(h.criticalExplain)h.criticalExplain=h.criticalExplain.filter(t=>!String(t).startsWith('Brak leku z grupy'));delete h.nonCriticalErrors;delete h.criticalErrors;}return c;}
function ruleADiff(o,nw,n){
 if(o.score!==nw.score||o.maxScore!==nw.maxScore||o.passed!==nw.passed||o.hadCritical!==nw.hadCritical||o.stage!==nw.stage||o.points!==nw.points||o.stageDelta!==nw.stageDelta)return false;
 const key=e=>JSON.stringify([e.kind,e.id,e.severity,e.label]);
 const rest=es=>es.filter(e=>e.kind!=='group').map(key).sort();
 if(!eq(rest(o.errors),rest(nw.errors)))return false;
 const og=o.errors.filter(e=>e.kind==='group').map(key), ng=nw.errors.filter(e=>e.kind==='group').map(key);
 if(eq(og,ng))return false;
 const groups=n.groups||[];
 const okErr=e=>{const g=groups.find(x=>x.id===e.id);return g&&e.severity===(g.missingCritical===true?'krytyczny':'niekrytyczny');};
 return o.errors.filter(e=>e.kind==='group').every(okErr)&&nw.errors.filter(e=>e.kind==='group').every(okErr);
}
 async function scenario(name,sc,nid,actions,ending) {
  const N=run(newEngine,sc,nid,actions,ending),O=run(oldEngine,sc,nid,actions,ending);
  const h=N.state.history[0],oh=O.state.history[0];
  check(name+': zapis kroku',Boolean(h),JSON.stringify(N.summary));
  if(!h||!oh)return;
  const n=sc.nodes[nid];
  // Build 94, reguła (a): grupa zaliczona, gdy podano lek z grupy z dawką i drogą ocenioną jako poprawna albo niekrytyczna.
  const given94=(h.details?.given||[]).map(g=>{const it=n.items.find(i=>i.id===g.id);const d=g.dose?it?.doseStep?.options?.find(o=>o.label===g.dose):null;return {item:it,doseId:d?.id??null};});
  const expected=(n.groups||[]).map(g=>given94.some(d=>drugCreditsGroup(n,g,d,{nodeId:nid,scenarioId:sc.id})));
  check(name+': lista kontrolna',eq((h.groups||[]).map(g=>g.done),expected),JSON.stringify({actual:h.groups,expected}));
  const score=r=>({...r.summary,points:r.state.history[0]?.points,stageDelta:r.state.history[0]?.stageDelta,errors:r.state.history[0]?.errors});
  const sameScore=eq(score(N),score(O));
  if(!sameScore)differences.push({name,old:score(O),new:score(N)});
  const ruleAOnly=ruleADiff(score(O),score(N),n);
  check(name+': wynik, punkty, błędy i stageDelta jak w -83 albo różnica wyłącznie z reguły (a)',sameScore||ruleAOnly,JSON.stringify({old:score(O),new:score(N)}));
  check(name+': pozostały stan jak w -83 albo różnica wyłącznie z reguły (a)',(eq(clean(N.state),clean(O.state))&&eq(N.summary,O.summary))||(ruleAOnly&&eq(cleanA(N.state),cleanA(O.state))&&eq(N.summary,O.summary)));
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
 await flush();
 for(const m of cards) {
  const sc=loadCard(m.file),c='K'+m.file.slice(0,2);
  for(const [nid,n] of Object.entries(sc.nodes)) {
   if(n.type!=='drugSelection')continue;
   for(const [gi,g] of (n.groups||[]).entries()) {
    const spec=sourceMap.get([sc.id,nid,g.label].join('|'));
    if(!spec)continue;
    for(const [item,opt] of spec) {
     counts.mappings=(counts.mappings||0)+1;
     const it=n.items.find(x=>x.id===item);
     const name='doseOptions '+c+'/'+nid+'/'+g.id+'/'+item+' → '+opt;
     const positive=opt===null?[['pick',item]]:[['pick',item],['dose',item,opt]];
     const R=run(newEngine,sc,nid,positive,'finish');
     check(name+': pasująca para daje ✓',R.state.history[0]?.groups?.[gi]?.done===true,JSON.stringify(R.state.history[0]?.groups));
     pending.push({name,result:R.result,expected:(n.groups||[]).map(x=>sourceMap.get([sc.id,nid,x.label].join('|'))?.some(([i,o])=>i===item&&o===opt)||false)});
     if(opt!==null) {
      for(const o of it.doseStep.options.filter(o=>!spec.some(([i,v])=>i===item&&v===o.id))) {
       const bad=run(newEngine,sc,nid,[['pick',item],['dose',item,o.id]],'finish');
       // Build 94, reguła (a): inna dawka lub droga zalicza grupę, jeśli jej ocena to „błąd niekrytyczny”; krytyczna nie zalicza.
   const sevO=String(o.grade||'');
   const noncrit=sevO.includes('niekrytyczny')||(!sevO&&!o.critical&&!o.correct);
   check(name+': inna dawka lub droga '+o.id+(noncrit?' (niekrytyczna) zalicza grupę wg reguły (a)':' (krytyczna) nie daje ✓'),bad.state.history[0]?.groups?.[gi]?.done===noncrit,JSON.stringify(bad.state.history[0]?.groups));
      }
      const none=run(newEngine,sc,nid,[['pick',item]],'finish');
      const nh=none.state.history[0];
    check(name+': bez wybranej dawki nie daje ✓',nh?nh.groups?.[gi]?.done===false:none.state.phase==='decision'&&none.state.nodeId===nid,JSON.stringify({phase:none.state.phase,history:none.state.history}));
    const nt=run(newEngine,sc,nid,[['pick',item]],'timeout');
    check(name+': timeout bez dawki nie daje ✓',nt.state.history[0]?.groups?.[gi]?.done===false,JSON.stringify(nt.state.history[0]?.groups));
     }
    }
    const other=n.items.find(x=>x.group!==g.id&&!spec.some(([i])=>i===x.id)&&(!needsDose(x)||x.doseStep.options.length));
    if(other) {
     const actions=[['pick',other.id]];
     if(needsDose(other))actions.push(['dose',other.id,other.doseStep.options[0].id]);
     const bad=run(newEngine,sc,nid,actions,'finish');
     check('doseOptions '+c+'/'+nid+'/'+g.id+': inna pozycja nie daje ✓',bad.state.history[0]?.groups?.[gi]?.done===false);
    }
    // Każda grupa: pole w kopii karty w pamięci ma pierwszeństwo, także pusta lista.
    const [item,opt]=spec[0],it=n.items.find(x=>x.id===item);
    const copy=structuredClone(sc),cg=copy.nodes[nid].groups[gi];
    const alternative=(needsDose(it)?it.doseStep.options.find(o=>!spec.some(([i,v])=>i===item&&v===o.id)):null);
    if(alternative) {
     cg.doseOptions=[{item,option:alternative.id}];
     const before=JSON.stringify(copy);
     const old=run(newEngine,copy,nid,[['pick',item],['dose',item,opt]],'finish');
     const changed=run(newEngine,copy,nid,[['pick',item],['dose',item,alternative.id]],'finish');
     // Build 94, reguła (a): mapowanie wskazuje lek grupy, a o zaliczeniu decyduje ocena dawki (poprawna lub niekrytyczna), nie dokładna opcja.
     const altNoncrit=String(alternative.grade||'').includes('niekrytyczny')||(!alternative.grade&&!alternative.critical);
     check('pierwszeństwo JSON '+c+'/'+nid+'/'+g.id+' (reguła (a): liczy się lek z grupy i ocena dawki)',old.state.history[0]?.groups?.[gi]?.done===true&&changed.state.history[0]?.groups?.[gi]?.done===altNoncrit,JSON.stringify({old:old.state.history[0]?.groups,changed:changed.state.history[0]?.groups,alt:alternative.grade}));
     check('pierwszeństwo JSON bez zmiany karty '+c+'/'+nid+'/'+g.id,JSON.stringify(copy)===before);
    }
    cg.doseOptions=[];
    const empty=run(newEngine,copy,nid,opt===null?[['pick',item]]:[['pick',item],['dose',item,opt]],'finish');
    check('pierwszeństwo pustej listy JSON '+c+'/'+nid+'/'+g.id,empty.state.history[0]?.groups?.[gi]?.done===false);
    if(pending.length>=80)await flush();
   }
  }
 }
 await flush();
 check('51 par doseOptions w 34 punktach',counts.mappings===51&&sourceMap.size===34,JSON.stringify({mappings:counts.mappings,groups:sourceMap.size}));
 {
  const sc=structuredClone(loadCard(cards.find(m=>m.file.startsWith('09-')).file));
  sc.id='test-bez-mapowania';
  const nid='krok-3',n=sc.nodes[nid],it=n.items.find(x=>x.id==='lp-42n');
  const gi=n.groups.findIndex(g=>g.id===it.group);
  const good=it.doseStep.options.filter(o=>o.correct);
  check('reguła zastępcza: test dwóch poprawnych opcji',good.length===2);
  for(const o of it.doseStep.options) {
   const x=run(newEngine,sc,nid,[['pick',it.id],['dose',it.id,o.id]],'finish');
   // Build 94, reguła (a): bez mapowania grupę zalicza lek z grupy z dawką poprawną albo niekrytyczną.
   const okA=String(o.grade||'').includes('niekrytyczny')||String(o.grade||'')==='poprawna'||o.correct===true;
   check('reguła zastępcza: dwie poprawne opcje '+o.id+' (reguła (a): poprawna lub niekrytyczna zalicza)',x.state.history[0]?.groups?.[gi]?.done===okA,JSON.stringify(x.state.history[0]?.groups));
  }
  good[1].correct=false;
  const single=run(newEngine,sc,nid,[['pick',it.id],['dose',it.id,good[0].id]],'finish');
  check('reguła zastępcza: jedyna poprawna opcja',single.state.history[0]?.groups?.[gi]?.done===true);
  n.groups[gi].doseOptions=[{item:it.id,option:good[1].id}];
  const mapped=run(newEngine,sc,nid,[['pick',it.id],['dose',it.id,good[1].id]],'finish');
  check('pole JSON działa także bez wpisu w tabeli',mapped.state.history[0]?.groups?.[gi]?.done===true);
  const checklist={id:'test',type:'checklist',items:[{id:'a',label:'A',choiceStep:{options:[{id:'x',label:'X'},{id:'y',label:'Y'}]}} ,{id:'b',label:'B'}],
   groups:[{id:'g',label:'G',required:false,doseOptions:[{item:'a',option:'x'}]}]};
  const tr=transitionsOf(sc);
  for(const [work,done] of [[{checked:['a'],choices:{a:['x']}},true],[{checked:['a'],choices:{a:['y']}},false],[{checked:['b'],choices:{a:['x']}},false]]) {
   const x=evaluateInteractive(checklist,work,{variant:'A',el:0,transitions:tr,timedOut:false,schema:[]});
   check('doseOptions w kroku checklist '+JSON.stringify(work),x.groups.find(g=>g.id==='g')?.done===done,JSON.stringify(x.groups));
  }
 }
 check('12 kart',counts.cards===12,JSON.stringify(counts));
 // Build 94: K09 lp-06 ma podkrok dawki od v5.22, więc pozycji bez podkroku są 3 (K09 lp-24, K10 lp-24, K10 lp-30).
 check('3 istniejące pozycje bez podkroku dawki',counts.immediate===3,JSON.stringify(counts));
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
