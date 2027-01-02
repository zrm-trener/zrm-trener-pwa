/** Build 88: uczeń nie widzi pustego znacznika [źródło] ani pustego nagłówka źródeł. */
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
const crypto=await import('node:crypto');

const {pathToFileURL}=await import('node:url');
const {createEngine}=await import(pathToFileURL(path.join(root,'js/engine.js')));
const {isPlayable,flowValues}=await import(pathToFileURL(path.join(root,'js/interactive.js')));

const counts={cards:0,nodes:0,debriefs:0,briefings:0,credibility:0,other:0,exports:0};
let browser;
try {
 browser=await pw.chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:360,height:780},colorScheme:'light',serviceWorkers:'block'});
 const page=await ctx.newPage();
 const errors=[];
 page.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status()+' '+r.url());});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(BASE);
 await page.evaluate(async base=>{
  localStorage.removeItem('zrm-trener-recenzja');
  const load=f=>import(base+'js/'+f);
  const [scenario,storage,core]=await Promise.all(['screens/scenario.js','storage.js','core.js'].map(load));
  const norm=s=>String(s??'').replace(/\s+/gu,' ').trim();
  let current=null;
  const mount=el=>{try{current?._onLeave?.();}catch{} current=el;document.body.replaceChildren(...(el?[el]:[]));return el;};
  function content(el) {
   if(!el)return '';
   const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
   const parts=[];
   while(w.nextNode()){if(!w.currentNode.parentElement?.closest('svg'))parts.push(w.currentNode.textContent);}
   return norm(parts.join(' '));
  }
  const heading=/^(?:ⓘ\s*)?(?:Źródło|Źródła|Źródła tego scenariusza|Źródło i licencja nagrania)\s*:?$/iu;
  function scan(el) {
   const problems=[];
   if(!el)return ['brak ekranu'];
   if(content(el).includes('[źródło]'))problems.push('znacznik [źródło]');
   const attrs=[el,...el.querySelectorAll('*')];
   for(const e of attrs) {
    for(const a of ['aria-label','title'])if((e.getAttribute(a)||'').includes('[źródło]'))problems.push('atrybut '+a);
   }
   for(const e of el.querySelectorAll('.src-chip,.lesson-source,.pras-src-line')) {
    const t=content(e);
    if(!t||heading.test(t)||/^(?:ⓘ\s*)?(?:Źródło|Źródła)\s*:\s*(?:undefined|null)?$/iu.test(t))problems.push('pusty blok: '+e.className+' '+t);
   }
   for(const e of el.querySelectorAll('h1,h2,h3,h4,b,strong,p,span,summary,div')) {
    const t=content(e);
    if(!heading.test(t))continue;
    // Nagłówek może być częścią akapitu z właściwą treścią.
    if(e.parentElement&&(['P','LI'].includes(e.parentElement.tagName))&&content(e.parentElement)!==t)continue;
    let sibling=e.nextElementSibling;
    let other='';
    while(sibling){other+=content(sibling);if(other)break;sibling=sibling.nextElementSibling;}
    if(!other) {
     const parent=e.parentElement;
     if(!parent||content(parent)===t)problems.push('pusty nagłówek źródeł: '+t);
    }
   }
   for(const e of el.querySelectorAll('[data-testid="src-short"]')) {
    if(!content(e)||content(e)==='.')problems.push('pusta formuła źródeł');
   }
   return [...new Set(problems)];
  }
  const out=[];
  const tally={};
  const inc=k=>tally[k]=(tally[k]||0)+1;
  const check=(name,ok,detail='')=>out.push({name,ok:Boolean(ok),detail:ok?'':typeof detail==='string'?detail:JSON.stringify(detail)});
  async function render(name,fn,counter='other') {
   try {
    const el=mount(await fn());
    if(el)el.querySelectorAll('details').forEach(d=>d.open=true);
    const p=scan(el);
    check(name+': brak pustych źródeł',!p.length,p);
    inc(counter);
    return el;
   }catch(e){check(name,false,String(e.stack||e));return null;}
  }
  const flush=()=>{const r={out:out.splice(0),tally:{...tally},missing:[]};for(const k of Object.keys(tally))delete tally[k];return r;};
  async function debrief(m,batch) {
   const steps=batch.flatMap(e=>e.result.steps);
   const base=batch[0].result;
   const result={...base,id:'test88-'+m.file,steps,stepCount:steps.length,totalSteps:steps.length,hadCritical:batch.some(e=>e.result.hadCritical)};
   localStorage.removeItem('zrm-trener-results-v1');
   storage.saveResult(result);
   return scenario.debriefScreen(result.id);
  }
  async function exported(el) {
   let text=null;
   const oldCreate=URL.createObjectURL;
   const oldClick=HTMLAnchorElement.prototype.click;
   let blob=null;
   URL.createObjectURL=b=>{blob=b;return oldCreate.call(URL,b);};
   HTMLAnchorElement.prototype.click=function(){};
   try {
    await el.querySelector('[data-testid="export"]').click();
    await new Promise(r=>setTimeout(r,0));
    if(blob)text=await blob.text();
   }finally{URL.createObjectURL=oldCreate;HTMLAnchorElement.prototype.click=oldClick;}
   return text;
  }

  window.inspect88=async({m,entries,initial})=>{
   const card='K'+m.file.slice(0,2);
   const sc=await core.loadScenario(m.id);
   if(initial) {
    await render(card+' briefing',()=>scenario.briefingScreen(sc.id,new URLSearchParams()),'briefings');
    await render(card+' karta wiarygodności',()=>scenario.credibilityScreen(sc.id),'credibility');
   }
   for(let i=0;i<entries.length;i+=20) {
    const batch=entries.slice(i,i+20);
    const name=card+'/'+batch.map(e=>e.name).join(',');
    const el=await render(name,()=>debrief(m,batch),'debriefs');
    if(el&&i===0) {
     const text=await exported(el);
     check(card+': eksport omówienia bez pustych źródeł',typeof text==='string'&&!text.includes('[źródło]')&&!/^\s*Źródło:\s*(?:undefined|null)?\s*$/mu.test(text),text===null?'brak eksportu':text.slice(0,500));
     inc('exports');
    }
   }
   return flush();
  };

  window.extra88=async({m,entries})=>{
   // Wszystkie źródła usunięte tylko w pamięci strony testowej.
   const sc=await core.loadScenario(m.id);
   const backup=structuredClone(sc);
   for(const variant of ['', '   ', '[źródło]']) {
    const strip=o=>{
     if(!o||typeof o!=='object')return;
     for(const k of Object.keys(o)) {
      if(['source','deviceSource','sourceFormula','guidelinesBasis','guidelines'].includes(k)&&typeof o[k]==='string') {
       if(variant==='[źródło]')delete o[k];else o[k]=variant;
      } else if(o[k]&&typeof o[k]==='object')strip(o[k]);
     }
    };
    strip(sc);
    const changed=structuredClone(entries);
    for(const e of changed)for(const s of e.result.steps) {
      strip(s);
      if(variant==='[źródło]')delete s.source;else s.source=variant;
    }
    const el=await render('K'+m.file.slice(0,2)+' usunięte źródła '+JSON.stringify(variant),()=>debrief(m,changed));
    if(el) {
     const withChips=[...el.querySelectorAll('article.step-card')].filter(a=>[...a.querySelectorAll(':scope > .src-chip')].some(c=>!content(c)));
     check('usunięte źródła: brak pustych elementów',!withChips.length);
     const text=await exported(el);
     check('usunięte źródła: eksport '+JSON.stringify(variant),typeof text==='string'&&!/^\s*Źródło:\s*(?:undefined|null)?\s*$/mu.test(text),text===null?'brak eksportu':text.slice(0,600));
    }
    for(const k of Object.keys(sc))delete sc[k];
    Object.assign(sc,structuredClone(backup));
   }

   // Niepuste źródło nadal jest widoczne.
   const sample=structuredClone(entries.slice(0,1));
   sample[0].result.steps[0].source='Źródło kontrolne testu 88.';
   const el=mount(await debrief(m,sample));
   check('niepuste źródło pozostaje widoczne',[...el.querySelectorAll('.src-chip')].some(c=>content(c).includes('Źródło kontrolne testu 88.')) || Boolean(content(el)&&el.querySelector('article.step-card > .src-chip')),content(el).slice(0,600));

   const review=await load('screens/review.js');
   for(const value of ['', '   ', null, '[źródło]', 'Źródło kontrolne powtórki.']) {
    storage.updateState(s=>{s.reviews=[];});
    storage.addReview({id:'test88-review',kind:'fiszka',category:'als',title:'Powtórka testowa',question:'Pytanie testowe',answer:'Odpowiedź testowa',source:value,reason:'Test'});
    const r=await render('powtórka '+JSON.stringify(value),()=>review.reviewSessionScreen());
    if(r) {
      const chips=[...r.querySelectorAll('.src-chip')];
      const expected=value==='Źródło kontrolne powtórki.';
      check('powtórka '+JSON.stringify(value)+': blok źródła',expected?chips.length===1&&content(chips[0])===value:chips.length===0,content(r));
    }
   }

   // Odpowiedzi w quizie z prawdziwym i usuniętym źródłem (zmiana tylko w pamięci).
   for(const value of [null,'']) {
      const quiz=await core.loadJSON('./content/quiz.json');
      const saved=quiz.questions.map(q=>q.source);
      if(value!==null)for(const q of quiz.questions)q.source=value;
      try {
       const q=await render('quiz przed odpowiedzią',()=>review.quizScreen());
       if(q) {
        const b=q.querySelector('[data-testid^="qopt-"]');
        check('quiz: dostępna odpowiedź',b);
        b?.click();
        const p=scan(q);
        check('quiz po odpowiedzi '+JSON.stringify(value),!p.length,p);
        check('quiz '+JSON.stringify(value)+': blok źródła',Boolean(q.querySelector('.src-chip'))===(value===null),content(q));
       }
      }finally{quiz.questions.forEach((q,i)=>q.source=saved[i]);}
   }

   const get=async f=>(await fetch(base+f)).json();
   const [amp,tabs,wiedza,alg,bad,jed,ekg]=await Promise.all(['screens/ampularium.js','screens/tabs.js','screens/wiedza.js','screens/algorytmy.js','screens/badania.js','screens/jednostki.js','screens/wiedza-ekg.js'].map(load));
   await amp.loadGrafika(base+'scenarios/grafika/');
   const n=await get(((await import(new URL("js/config.js", document.baseURI).href)).NAUKA_FILE.slice(2)));
   await render('Nauka',()=>tabs.naukaScreen());
   for(const p of [n.highlight,...n.paths])for(const l of p.lessons||[])await render('Lekcja/'+p.id+'/'+l.id,()=>tabs.lessonScreen(p.id,l.id));
   const drugs=await get('content/leki-wiedza-v4.2.json');
   for(const d of drugs.drugs)await render('Lek/'+d.id,()=>wiedza.lekCardScreen(d.id));
   const algs=await get('content/algorytmy-wiedza-v3.json');
   for(const a of algs.algorithms)await render('Algorytm/'+a.id,()=>alg.algorytmDetailScreen(a.id));
   const b=await get('content/badania-wiedza-v1.1.json');
   for(const a of b.examinations)await render('Badanie/'+a.id,()=>bad.badanieDetailScreen(a.id));
   const e=await get('content/ekg-wiedza-v1.1.json');
   for(const a of e.cards)await render('EKG/'+a.id,()=>ekg.ekgDetailScreen(a.id));
   await render('Jednostki',()=>jed.jednostkiScreen());
   const w=await get('content/wiedza.json');
   for(const i of w.items)await render('Wiedza/'+i.id,()=>tabs.wiedzaItemScreen(i.id));

   // Kontrola samego wykrywania: test musi zauważyć oba rodzaje błędów.
   const bad1=document.createElement('div');bad1.innerHTML='<span class="src-chip">[źródło]</span>';
   const bad2=document.createElement('section');bad2.innerHTML='<h2>Źródła</h2>';
   check('wykrywanie znacznika',scan(bad1).length>0);
   check('wykrywanie pustego nagłówka',scan(bad2).length>0);
   mount(null);
   return flush();
  };
 },BASE);

 const cards=json('scenarios/index.json').scenarios.filter(m=>/^(0[1-9]|1[0-2])-/.test(m.file));
 check('12 kart',cards.length===12,cards.length);
 function accept(res) {
   for(const x of res.out)check(x.name,x.ok,x.detail);
   for(const [k,v] of Object.entries(res.tally))counts[k]=(counts[k]||0)+v;
   for(const x of res.missing)missing.set(x,true);
 }
 for(const m of cards) {
  if(process.env.CARDS&&!process.env.CARDS.split(',').includes(m.file.slice(0,2)))continue;
  counts.cards++;
  const original=json('scenarios/'+m.file);
  const sc=structuredClone(original);
  const entries=[];
  for(const [nid,n] of Object.entries(sc.nodes)) {
   if(!isPlayable(n))continue;
   counts.nodes++;
   if(n.timeLimitSec==null&&typeof n.timeLimitProposalSec==='number'){n.timeLimitSec=n.timeLimitProposalSec;n.timeLimitMissing=false;}
   const variant=nid.endsWith('v')?'B':'A';
   const choices=[{kind:'timeout',name:nid+'/timeout'}];
   if(n.type==='decision')for(const o of n.options||[])choices.push({kind:'other',name:nid+'/'+o.id,o});
   if(n.type==='drugSelection') {
    choices.push({kind:'finish',name:nid+'/bez-leku'});
    for(const it of (n.items||[]).filter((it,j)=>j<3||it.correct)) {
      const ds=!it.doseStepPending&&it.doseStep?.options?.length?it.doseStep.options:[null];
      for(const o of ds)choices.push({kind:'drug',name:nid+'/'+it.id+(o?'/'+o.id:''),it,o});
      if(it.doseStep&&!it.doseStepPending&&it.doseStep.options?.length) {
        choices.push({kind:'considered',name:nid+'/'+it.id+'/wycofany',it});
        if(!it.correct&&!it.neutral)choices.push({kind:'considered-timeout',name:nid+'/'+it.id+'/niepodany-timeout',it});
      }
    }
    const available=(n.items||[]).filter(it=>!it.doseStepPending&&(!it.doseStep||it.doseStep.options?.length));
    const max=n.selection?.enforceOnScreen===false?null:n.selection?.maxItems;
    if(available.length>=2&&(!max||max>=2))choices.push({kind:'multi',name:nid+'/dwa-leki',many:available.slice(0,2)});
   }
   if(n.type==='assessment')for(const a of n.actions||[])choices.push({kind:'other',name:nid+'/'+a.id,a});
   if(n.type==='checklist'||n.type==='handover')for(const it of (n.type==='checklist'?n.items:n.elements)||[]) {
      choices.push({kind:'other',name:nid+'/'+it.id,it});
      for(const o of it.choiceStep?.options||[])choices.push({kind:'other',name:nid+'/'+it.id+'/'+o.id,it,choice:o});
   }
   if(n.type==='oxygenTherapy')for(const d of n.devices||[]) {
      const flows=flowValues(n,d);
      const selected=flows.length>1?[flows[0],flows[flows.length-1]]:flows;
      for(const f of selected)choices.push({kind:'other',name:nid+'/'+d.id+'/'+f,d,f});
   }
   if(n.type==='auscultation') {
      for(const point of n.points||[])choices.push({kind:'other',name:nid+'/'+point.id,point});
   }
   if(!['drugSelection','decision','oxygenTherapy'].includes(n.type))choices.push({kind:'finish',name:nid+'/koniec'});

   for(const ch of choices) {
    try {
      const clock={t:100000};
      const e0=createEngine(sc,{now:()=>clock.t,variant});e0.start();
      const saved=e0.serialize();saved.nodeId=nid;if(saved.ext)saved.ext.stage=0;
      const e=createEngine(sc,{now:()=>clock.t,variant,restore:saved});e.resume();
      const give=(it,o)=>{e.pickDrug(it.id);if(o)e.pickDose(it.id,o.id);};
      if(ch.kind==='timeout') {
        if(Number(n.timeLimitSec)>0)e.expireTimer();
        else if(n.type==='decision'&&n.options?.length)e.choose(n.options[0].id);
        else if(n.type!=='oxygenTherapy')e.finishStep();
      } else if(n.type==='decision')e.choose(ch.o.id);
      else if(ch.kind==='drug')give(ch.it,ch.o);
      else if(ch.kind==='multi')for(const it of ch.many)give(it,it.doseStep?.options?.[0]);
      else if(ch.kind==='considered'){e.pickDrug(ch.it.id);e.removeDrug(ch.it.id);}
      else if(ch.kind==='considered-timeout'){e.pickDrug(ch.it.id);e.expireTimer();}
      else if(ch.a)e.startAction(ch.a.id);
      else if(ch.choice)e.toggleChoice(ch.it.id,ch.choice.id);
      else if(ch.it)e.toggleItem(ch.it.id);
      else if(ch.d){e.setDevice(ch.d.id);e.setFlow(ch.f);}
      else if(ch.point)e.clickPoint(ch.point.id);

      let state=e.serialize();
      if(state.history.length===0&&state.phase==='decision'&&state.nodeId===nid&&n.type!=='decision') {
        if(n.type==='drugSelection'&&ch.kind==='considered') {
          // Jeśli krok nie pozwala zakończyć bez wyboru, upływ czasu zamyka krok.
        }
        e.finishStep();
        state=e.serialize();
        if(state.history.length===0&&state.phase==='decision'&&state.nodeId===nid&&Number(n.timeLimitSec)>0)e.expireTimer();
      }
      e.abort();
      const v=e.getSnapshot();
      if(!v.history.length) {
        check(m.file+'/'+ch.name+': utworzono krok omówienia',false,'brak historii');
        continue;
      }
      const h=v.history[0];
      if(ch.kind==='drug') {
        const given=h.details?.given||[];
        check(m.file+'/'+ch.name+': zapisano wybór',given.some(g=>g.id===ch.it.id&&(!ch.o||g.dose===ch.o.label)),given);
      }
      if(ch.kind==='considered') {
        check(m.file+'/'+ch.name+': wycofany lek nie trafia do nowego omówienia',!(h.consideredDrugs||[]).some(g=>g.kind==='withdrawn'),h.consideredDrugs);
        if(!ch.it.correct&&!ch.it.neutral) {
          // Zachowanie odczytu starszych zapisanych wyników.
          const explanation=[ch.it.explanation,ch.it.feedback,ch.it.debrief].find(v=>typeof v==='string'&&v.trim());
          h.consideredDrugs=[...(h.consideredDrugs||[]),{id:ch.it.id,label:ch.it.label||ch.it.name||'',kind:'withdrawn',status:'rozważany, wycofany',...(explanation?{explanation}:{})}];
        }
      }
      entries.push({name:ch.name,kind:ch.kind,itemId:ch.it?.id,doseId:ch.kind==='drug'?ch.o?.id:null,doseCorrect:Boolean(ch.o?.correct),
        expectConsidered:ch.kind==='considered'&&!ch.it.correct&&!ch.it.neutral,
        result:{id:'test86',scenarioId:m.id,scenarioVersion:sc.version,scenarioTitle:sc.title||'',totalSteps:v.totalSteps,
          aborted:true,hadCritical:v.hadCritical,score:v.score,maxScore:v.maxScore,correctCount:0,stepCount:v.history.length,decisionCount:0,avgDecisionMs:0,pauses:[],steps:v.history}});
    }catch(err){check(m.file+'/'+ch.name+': przygotowanie omówienia',false,String(err.stack||err));}
   }
  }
  accept(await page.evaluate(arg=>window.inspect88(arg),{m,entries:[],initial:true}));
  for(let i=0;i<entries.length;i+=100)
    accept(await page.evaluate(arg=>window.inspect88(arg),{m,entries:entries.slice(i,i+100),initial:false}));
  if(m.file.startsWith('12-')) {
   const bad=entries.filter(e=>e.name.startsWith('krok-w/'));
   const good=entries.filter(e=>e.result.steps[0]?.correct&&typeof e.result.steps[0]?.source==='string'&&e.result.steps[0].source.trim());
   accept(await page.evaluate(arg=>window.extra88(arg),{m,entries:[...good.slice(0,1),...bad]}));
  }
 }
 for(const k of ['cards','nodes','debriefs','briefings','credibility','other','exports'])check('sprawdzono '+k,counts[k]>0,counts[k]);
 check('brak błędów JS, konsoli i HTTP',errors.length===0,errors.join(' | '));
}catch(e){fail++;console.error('FAIL: wyjątek',e);}
finally{await browser?.close();server.close();}
console.log('ZAKRES: '+JSON.stringify(counts));
console.log('WYNIK: '+pass+' PASS, '+fail+' FAIL');
process.exitCode=fail?1:0;
