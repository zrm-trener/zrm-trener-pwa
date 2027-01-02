/** K02 krok 3: adrenalina, opcja „Inhalacja z nebulizatora” bez dawki. */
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


let browser;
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
  const [scenario,storage,amp,eng,steps]=await Promise.all(['screens/scenario.js','storage.js','screens/ampularium.js','engine.js','screens/steps.js'].map(f=>import(base+'js/'+f)));
  await amp.loadGrafika(base+'scenarios/grafika/');
  window.inspectView=el=>{
   document.body.replaceChildren(el);
   el.querySelectorAll('details').forEach(d=>d.open=true);
   const empty=[];
   for(const e of el.querySelectorAll('*')) {
    let hidden=false;
    for(let p=e;p;p=p.parentElement)if(p.hidden||p.style?.display==='none'){hidden=true;break;}
    if(hidden)continue;
    const dose=/dose|dawka/i.test((e.dataset?.field||'')+' '+(e.dataset?.testid||''));
    if(dose&&!e.textContent.trim())empty.push(e.outerHTML.slice(0,200));
    if((e.tagName==='DT'||e.tagName==='B'||e.tagName==='STRONG')&&/^(dawka|droga|droga podania|dawka i droga)\s*:?$/i.test(e.textContent.trim())) {
      const next=e.nextElementSibling;
      const rest=e.parentElement.textContent.replace(e.textContent,'').trim();
      if(!rest&&(!next||!next.textContent.trim()))empty.push(e.parentElement.outerHTML.slice(0,200));
    }
    if(e.tagName==='DD'&&!e.textContent.trim())empty.push(e.parentElement.outerHTML.slice(0,200));
   }
   const text=el.innerText;
   for(const line of text.split('\n').map(x=>x.trim())) {
     if(/^(dawka|droga|droga podania|dawka i droga)\s*[:–-]?\s*$/i.test(line)) {
       const lines=text.split('\n').map(x=>x.trim());
       const i=lines.indexOf(line);
       if(!/:$/.test(line))continue;
       empty.push(line+(lines[i+1]?' / '+lines[i+1]:''));
     }
   }
   if(/\bundefined\b|\bnull\b|\[\s*\]|\(\s*\)/.test(text))empty.push('pusty lub techniczny tekst');
   return {text,empty,html:el.outerHTML};
  };
  window.mountK02=async saved=>{
   const sc=await(await fetch(base+'scenarios/'+saved.file)).json();
   // Limit tylko w pamięci testu, aby sprawdzić timeout.
   for(const n of Object.values(sc.nodes))if(n.timeLimitSec==null&&typeof n.timeLimitProposalSec==='number'){n.timeLimitSec=n.timeLimitProposalSec;n.timeLimitMissing=false;}
   const clock={t:100000};
   const e=eng.createEngine(sc,{now:()=>clock.t,variant:'A',restore:structuredClone(saved.state)});e.resume();
   let view;
   const api={act(fn){fn(e);view?.refresh(e.getSnapshot());},finish(){e.finishStep();if(e.serialize().phase==='decision')view?.refresh(e.getSnapshot());return true;}};
   view=steps.renderStep(sc.nodes['krok-3'],e.getSnapshot(),api,sc);
   document.body.replaceChildren(view.el);
   window.k02={sc,e,clock,view,find:id=>[...view.el.querySelectorAll('[data-testid]')].find(x=>x.dataset.testid===id)};
  };
  window.k02Action=async action=>{
   const t=window.k02,{e,find,view}=t;
   const click=id=>{const x=find(id);if(!x)throw new Error('brak elementu '+id);x.click();};
   if(action==='pick'){click('drug-lp-14');click('drugs-next');}
   if(action==='other')e.pickDrug('lp-23');
   if(action==='neb')click('dose-lp-14-d6');
   if(action==='undo')click('drug-undo-lp-14');
   if(action==='finish')[...view.el.querySelectorAll('[data-testid=finish-step]')].at(-1).click();
   if(action==='timeout'){t.clock.t=100000+Number(t.sc.nodes['krok-3'].timeLimitSec)*1000;e.tick();}
   let state=e.serialize();
   if(state.history.length===0) {
     if(action==='other')view.refresh(e.getSnapshot());
     const f=[...view.el.querySelectorAll('[data-testid=finish-step]')].at(-1);
     const v=window.inspectView(view.el);
     return {state,finish:f?{label:f.textContent,disabled:f.getAttribute('aria-disabled')}:null,
       pending:Boolean(find('dose-pending')&&!find('dose-pending').hidden),
       undo:Boolean(find('drug-undo-lp-14')),
       options:[...view.el.querySelectorAll('[data-testid^=dose-lp-14-d]')].map(x=>({id:x.dataset.testid,text:x.textContent,checked:x.getAttribute('aria-checked')||x.getAttribute('aria-pressed'),cls:x.className})),
       ...v};
   }
   e.abort();
   const s=e.getSnapshot();
   const r={id:'k02-'+Math.random().toString(36).slice(2),scenarioId:t.sc.id,scenarioVersion:t.sc.version,scenarioTitle:t.sc.title||'',totalSteps:s.totalSteps,
     aborted:true,hadCritical:s.hadCritical,score:s.score,maxScore:s.maxScore,correctCount:0,stepCount:s.history.length,decisionCount:0,avgDecisionMs:0,pauses:[],steps:s.history};
   localStorage.removeItem('zrm-trener-results-v1');storage.saveResult(r);
   const d=await scenario.debriefScreen(r.id);
   const v=window.inspectView(d);
   const step=d.querySelector('[data-testid=step-1]');
   return {state,step:step?.innerText||'',considered:d.querySelector('[data-testid=considered-drugs]')?.innerText||'',...v};
  };
 },BASE);
 const m=json('scenarios/index.json').scenarios.find(x=>x.file.startsWith('02-'));
 const sc=loadCard(m.file),n=sc.nodes['krok-3'];
 const it=n.items.find(x=>x.id==='lp-14');
 const neb=it.doseStep.options.find(x=>x.label==='Inhalacja z nebulizatora');
 check('K02 krok 3: jedna adrenalina z 6 opcjami, nebulizacja bez dawki',
   n.items.filter(x=>/^adrenalin/i.test(x.name||x.label)).length===1&&it.doseStep.options.length===6&&neb&&!neb.dose&&!neb.route);
 const init=newEngine(sc,{now:()=>100000,variant:'A'});init.start();
 const saved=init.serialize();saved.nodeId='krok-3';if(saved.ext)saved.ext.stage=0;
 async function play(name,actions) {
   await page.evaluate(a=>window.mountK02(a),{file:m.file,state:saved});
   const out=[];
   for(const a of actions) {
     const r=await page.evaluate(a=>window.k02Action(a),a);
     out.push(r);
     check(name+' / '+a+': bez pustego pola dawki',r.empty.length===0,JSON.stringify(r.empty));
     check(name+' / '+a+': bez notatki wewnętrznej',!r.html.includes(neb.reviewNote)&&!r.html.includes('data-field="reviewNote"'));
     if(process.env.VERBOSE)console.log(JSON.stringify({name,a,finish:r.finish,pending:r.pending,undo:r.undo,options:r.options,
       text:r.step===undefined?r.text:'',step:r.step,considered:r.considered,history:r.state.history},null,1));
   }
   return out;
 }
 const [p,d,f]=await play('nebulizacja',['pick','neb','finish']);
 check('przed wyborem: zakończenie zablokowane',p.finish?.disabled==='true'&&p.pending,JSON.stringify(p.finish));
 check('nebulizacja zapisana jako wybrana opcja',d.state.ext?.work?.drugs?.some(x=>x.itemId==='lp-14'&&x.doseId==='d6'),JSON.stringify(d.state.ext?.work));
 check('po nebulizacji: zakończenie odblokowane',d.finish?.disabled==='false'&&!d.pending,JSON.stringify(d.finish));
 const h=f.state.history[0];
 check('nebulizacja: krok zakończony jako błąd krytyczny NZK',f.state.history.length===1&&f.state.history[0] &&
   h.details?.given?.some(g=>g.id==='lp-14'&&g.dose===neb.label),JSON.stringify(h));
 check('nebulizacja: omówienie z opcją i wyjaśnieniem',f.step?.includes(neb.label)&&f.text.includes(studentText(neb.explanation)),f.step);
 check('nebulizacja: bez wpisu o leku niepodanym',!f.considered,f.considered);

 const multi=await play('drugi lek bez dawki',['pick','other','neb']);
 check('nebulizacja nie odblokowuje innego leku bez dawki',multi[2].finish?.disabled==='true'&&multi[2].pending,JSON.stringify(multi[2].finish));

 const [,,nt]=await play('timeout po nebulizacji',['pick','neb','timeout']);
 const th=nt.state.history[0];
 check('timeout po nebulizacji: zachowana podana opcja',th?.details?.given?.some(g=>g.id==='lp-14'&&g.dose===neb.label),JSON.stringify(th));
 check('timeout po nebulizacji: omówienie z opcją',nt.step?.includes(neb.label),nt.step);

 const before=await play('timeout przed wyborem',['pick','timeout']);
 const bh=before[1].state.history[0];
 check('timeout przed wyborem: lek niepodany',bh&&!bh.details?.given?.some(g=>g.id==='lp-14'),JSON.stringify(bh));

 const undone=await play('cofnięcie przed wyborem',['pick','undo','finish']);
 check('cofnięcie przed wyborem odblokowuje zakończenie',undone[1].finish?.disabled==='false'&&!undone[1].state.ext.work.drugs.length);
 check('cofnięcie przed wyborem: lek niepodany',!undone[2].state.history[0]?.details?.given?.some(g=>g.id==='lp-14'));

 const restored=await play('ponowny wybór po cofnięciu',['pick','undo','pick','neb','finish']);
 check('ponowny wybór i nebulizacja',restored[4].state.history[0]?.details?.given?.some(g=>g.id==='lp-14'&&g.dose===neb.label));

 check('po wybraniu nebulizacji można cofnąć wybór przed zatwierdzeniem',d.undo===true);
 // Bezpośrednia próba cofnięcia już wybranej opcji w silniku.
 const P=[['pick','lp-14']],D=[...P,['dose','lp-14','d6']];
 const cases=[
  ['nebulizacja',D,'finish',true],
  ['timeout po nebulizacji',D,'timeout',true],
  ['cofnięcie po nebulizacji', [...D,['undo','lp-14']],'finish',false],
  ['cofnięcie po nebulizacji i timeout',[...D,['undo','lp-14']],'timeout',false],
  ['timeout przed wyborem',P,'timeout',false],
  ['cofnięcie przed wyborem',[...P,['undo','lp-14']],'finish',false],
  ['cofnięcie przed wyborem i timeout',[...P,['undo','lp-14']],'timeout',false],
 ];
 for(const [name,actions,ending,given] of cases) {
   const N=run(newEngine,sc,'krok-3',actions,ending),O=run(oldEngine,sc,'krok-3',name.startsWith('cofnięcie po nebulizacji')?[]:actions,ending);
   const hh=N.state.history[0];
   check(name+': podanie zgodne z oczekiwaniem',Boolean(hh?.details?.given?.some(g=>g.id==='lp-14'&&g.dose===neb.label))===given,JSON.stringify(hh));
   // Build 94, reguła (a): d6 (nebulizacja) to dawka krytyczna, więc grupa pierwszy-rzut nie jest zaliczona
   // i dochodzi krytyczny „Brak leku z grupy”. Silnik -82 zaliczał grupę po samym podaniu leku.
   const Nh=N.state.history[0], Oh=O.state.history[0];
   const grp=(Nh?.errors||[]).filter(e=>e.kind==='group'&&e.id==='pierwszy-rzut');
   const gN=(Nh?.groups||[]).find(g=>g.id==='pierwszy-rzut');
   const ruleA=given
     ? grp.length===1&&grp[0].severity==='krytyczny'&&gN?.done===false&&!(Oh?.errors||[]).some(e=>e.kind==='group')
     : grp.length===0;
   const stripA=x=>{const c=strip(x);for(const h of c.history||[]){if(h.errors)h.errors=h.errors.filter(e=>!(e.kind==='group'&&e.id==='pierwszy-rzut'));for(const g of h.groups||[])if(g.id==='pierwszy-rzut'){delete g.done;delete g.wrongDose;}if(h.criticalExplain)h.criticalExplain=h.criticalExplain.filter(t=>!String(t).startsWith('Brak leku z grupy: Lek pierwszego rzutu'));}return c;};
   check(name+': reguła (a) — krytyczna nebulizacja nie zalicza grupy pierwszy-rzut',ruleA,JSON.stringify({errors:Nh?.errors,groups:Nh?.groups}));
   check(name+': wynik jak w silniku -82 poza regułą (a)',eq(stripA(N.state),stripA(O.state))&&eq(N.summary,O.summary),JSON.stringify({N:N.summary,O:O.summary}));
   check(name+': brak dodatkowego wpisu dla adrenaliny',!(hh?.consideredDrugs||[]).length,JSON.stringify(hh?.consideredDrugs));
 }
 check('brak błędów JS',errors.length===0,errors.join(' | '));
}catch(e){fail++;console.error('FAIL: wyjątek',e);}
finally{await browser?.close();server.close();}
console.log('WYNIK: '+pass+' PASS, '+fail+' FAIL');
process.exitCode=fail?1:0;
