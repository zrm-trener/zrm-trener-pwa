/** Build 86: wyjaśnienia dawek, niepuste pola Dlaczego i jednolita formuła ERC/PRC. */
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

/* Zastrzeżenia ERC/PRC wykrywane bezpośrednio w tekście całego ekranu. */
function formulaVariants(text) {
 const t=String(text??'').replace(/\s+/gu,' ');
 const found=new Set();
 const re=/(?:ERC|ESC|RCEM|NPIS|autorzy[^.;]{0,65}?)[^.;]{0,120}?PRC[^.;]{0,40}?nie zatwierdzi(?:ły|li|ł) tego materiału/giu;
 for(const m of t.matchAll(re)) {
   let s=m[0];
   const erc=s.toUpperCase().indexOf('ERC');
   // Dodatkowe organizacje przed ERC są osobną treścią, ale sam zapis ERC/PRC ma być jednolity.
   if(erc>=0)s=s.slice(erc);
   s=s.replace(/nie zatwierdzi(?:ły|li|ł) tego materiału/iu,'nie zatwierdziły tego materiału');
   found.add(s);
 }
 return [...found];
}
const longFormula='ERC i Polska Rada Resuscytacji (PRC) nie zatwierdziły tego materiału.';
const shortFormula='ERC i PRC nie zatwierdziły tego materiału.';
check('formuła: wykrycie różnych wariantów',formulaVariants(longFormula+' '+shortFormula).length===2,formulaVariants(longFormula+' '+shortFormula));
check('formuła: powtórzenie tego samego wariantu',formulaVariants(longFormula+' '+longFormula).length===1);

const counts={cards:0,nodes:0,debriefs:0,why:0,items:0,doseOptions:0,correctDose:0,wrongDose:0,doseShown:0,doseDuplicate:0,considered:0,consideredTimeout:0,otherChoices:0,briefings:0,credibility:0,multiDrug:0};
const missing=new Map();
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
 await page.exposeFunction('formulaVariants',formulaVariants);

 await page.evaluate(async base=>{
  localStorage.removeItem('zrm-trener-recenzja');
  const load=f=>import(base+'js/'+f);
  const [scenario,storage,core,src,drugs]=await Promise.all(['screens/scenario.js','storage.js','core.js','sources.js','drug-debrief.js'].map(load));
  const norm=s=>String(s??'').replace(/\s+/gu,' ').trim();
  const key=s=>(norm(s).match(/[\p{L}\p{N}]+/gu)||[]).join(' ');
  const has=(a,b)=>Boolean(key(b))&&(' '+key(a)+' ').includes(' '+key(b)+' ');
  const first=(...xs)=>xs.find(x=>typeof x==='string'&&x.trim())||'';
  let current=null;
  const mount=el=>{try{current?._onLeave?.();}catch{} current=el;document.body.replaceChildren(...(el?[el]:[]));return el;};
  const find=(el,id)=>el?[...el.querySelectorAll('[data-testid]')].find(x=>x.dataset.testid===id):null;
  const content=el=>{
   if(!el)return '';
   const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
   const parts=[];
   while(w.nextNode()){if(!w.currentNode.parentElement?.closest('svg'))parts.push(w.currentNode.textContent);}
   return norm(parts.join(' '));
  };
  const whyContent=p=>{
   if(!p)return '';
   const c=p.cloneNode(true);
   c.querySelector('b')?.remove();
   return content(c);
  };

  window.inspect86=async({m,entries,initial})=>{
   const out=[];
   const check=(name,ok,detail='')=>out.push({name,ok:Boolean(ok),detail:ok?'':typeof detail==='string'?detail:JSON.stringify(detail)});
   const tally={};
   const inc=k=>tally[k]=(tally[k]||0)+1;
   const missing=[];
   const card='K'+m.file.slice(0,2);
   const sc=await core.loadScenario(m.id);
   const marker='WEWNETRZNA-NOTATKA-TESTU-86';
   const internals=[];
   const mark=(o,fields)=>{
    if(!o||typeof o!=='object')return;
    if(Array.isArray(o)){o.forEach(x=>mark(x));return;}
    for(const [k,v] of Object.entries(o)) {
     if(k==='reviewNote') {
       if(typeof v==='string'&&v.length>20)internals.push(v);
     } else mark(v);
    }
   };
   mark(sc);
   for(const n of Object.values(sc.nodes)) {
     n.reviewNote=marker;
     for(const it of [...(n.items||[]),...(n.options||[])]) {
       if(!it||typeof it!=='object')continue;
       it.reviewNote=marker;
       for(const o of it.doseStep?.options||[])o.reviewNote=marker;
     }
   }

   async function formulas(label,el) {
     const variants=await window.formulaVariants(content(el));
     check(label+': jeden wariant formuły ERC/PRC',variants.length<=1,variants.join(' | '));
   }
   function privateFields(label,el) {
     const text=content(el);
     const leaks=internals.filter(n=>text.includes(norm(n)));
     const tokens=['reviewNote','internalOnlyOriginalFile','prePublicationChecklistRef','editorialSeparationRule','sourceDeviationNotes'].filter(k=>text.includes(k));
     check(label+': pola wewnętrzne niewidoczne',!text.includes(marker)&&!leaks.length&&!tokens.length,[...leaks,...tokens].join(' | ')||marker);
   }
   if(initial) {
     for(const [kind,fn,counter] of [
       ['briefing',()=>scenario.briefingScreen(m.id,new URLSearchParams()),'briefings'],
       ['karta wiarygodności',()=>scenario.credibilityScreen(m.id),'credibility']]) {
       try {
        const el=mount(await fn());
        check(card+': '+kind+' wyrenderowany',el);
        await formulas(card+': '+kind,el);
        privateFields(card+': '+kind,el);
        inc(counter);
       }catch(e){check(card+': '+kind,false,String(e.stack||e));}
     }
   }

   for(const batch of entries) {
    try {
      const base=batch[0].result;
      const steps=batch.flatMap(e=>e.result.steps);
      const result={...base,id:'test86-'+m.file,steps,stepCount:steps.length,totalSteps:steps.length,hadCritical:batch.some(e=>e.result.hadCritical)};
      localStorage.removeItem('zrm-trener-results-v1');
      storage.saveResult(result);
      const el=mount(await scenario.debriefScreen(result.id));
      const label=card+'/'+batch.map(e=>e.name).join(',');
      if(!el){check(label+': omówienie',false,'brak omówienia');continue;}
      inc('debriefs');
      await formulas(label,el);
      privateFields(label,el);
      let i=0;
      for(const e of batch) {
       for(let j=0;j<e.result.steps.length;j++,i++) {
        const s=e.result.steps[j];
        const node=sc.nodes[s.nodeId];
        const lab=card+'/'+e.name;
        const article=find(el,'step-'+(i+1));
        const p=find(el,'why-'+(i+1));
        const why=whyContent(p);
        inc('why');
        const failContent=(where)=>{
          const id=lab+'/'+where;
          missing.push(id);
          out.push({name:id+': brak wyjaśnienia w karcie — uwaga dla House’a (FAIL z powodu treści)',ok:false,detail:'Karta nie zawiera wyjaśnienia dla ucznia.'});
        };
        if(!why) {
          // Puste wyświetlenie jest błędem treści tylko wtedy, gdy karta nie ma dostępnego wyjaśnienia.
          check(lab+': Dlaczego niepuste',false,'puste pole');
          const available=[];
          if(s.explanation)available.push(s.explanation);
          if(node?.type==='drugSelection') {
            for(const g of s.details?.given||[]) {
              const it=node.items.find(x=>x.id===g.id);
              const d=it?.doseStep?.options?.find(o=>o.label===g.dose);
              available.push(first(d?.explanation),first(it?.explanation,it?.feedback,it?.debrief));
            }
            for(const er of s.errors||[])available.push(first(er.explanation));
            for(const g of s.consideredDrugs||[])available.push(first(g.explanation));
          }
          if(!available.some(Boolean))failContent(s.nodeId);
        } else check(lab+': Dlaczego niepuste',true);

        if(!s.correct) {
          const co=(node?.options||[]).find(o=>o.correct);
          if(co) {
             const ok=find(el,'why-ok-'+(i+1));
             check(lab+': Dlaczego poprawne niepuste',Boolean(whyContent(ok)));
             if(!first(co.explanation))failContent(s.nodeId+'/'+co.id);
          }
        }

        if(j===0&&e.kind==='drug') {
          inc('items');
        }
        if(j===0&&e.kind==='drug'&&e.doseId) {
          inc('doseOptions');
          inc(e.doseCorrect?'correctDose':'wrongDose');
        }
        if(j===0&&e.kind==='other')inc('otherChoices');
        if(j===0&&e.kind==='multi')inc('multiDrug');

        if(node?.type==='drugSelection') {
          const given=s.details?.given||[];
          for(const g of given) {
            const it=(node.items||[]).find(x=>x.id===g.id);
            const d=g.dose?it?.doseStep?.options?.find(o=>o.label===g.dose):null;
            if(g.dose)check(lab+': wybrana dawka istnieje w karcie',Boolean(d),g.dose);
            const de=d?first(d.explanation):'';
            const ie=first(it?.explanation,it?.feedback,it?.debrief);
            const se=first(s.explanation);
            if(d&&!de&&!ie&&!se)failContent(it.id+'/'+d.id);
            if(!d&&!ie&&!se)failContent((it?.id||g.id));
            const body=v=>drugs.splitExplanationSource(v).body;
            if(de) {
              const db=body(de);
              let present=has(why,db);
              // Build 95: wąski wyjątek. Gdy omówienie scala dwa leki z tej samej grupy,
              // powtórzone zdanie zostaje tylko przy pierwszym z nich. Nie wymagamy wtedy pełnego tekstu dawki,
              // jeśli każde brakujące zdanie jest już w omówieniu, a pozostałe zdania tej dawki są przy niej.
              if(!present && e.kind==='multi' && it?.group) {
                const sameGroup=given.filter(g=>g.id!==it.id).map(g=>(node.items||[]).find(x=>x.id===g.id)).filter(x=>x&&x.group===it.group);
                if(sameGroup.length) {
                  const sentences=String(db).split(/(?<=[.!?])\s+/u).map(x=>x.trim()).filter(Boolean);
                  const missing=sentences.filter(x=>!has(why,x));
                  present=sentences.length>1 && missing.length===0;
                }
              }
              check(lab+': wyjaśnienie wybranej dawki '+it.id+'/'+d.id,present,{expected:db,actual:why});
              if(has(body(ie),db)||has(body(se),db))inc('doseDuplicate');
              else inc('doseShown');
            }
            for(const [name,expected] of [['pozycji',ie],['kroku',se]]) {
              if(!expected)continue;
              const whole=body(expected);
              if(has(why,whole)){check(lab+': wyjaśnienie '+name,true);continue;}
              // Po usunięciu powtórzeń każde zdanie powinno nadal być reprezentowane.
              const ws=new Set(key(why).split(' '));
              const absent=key(whole).split(' ').filter(w=>w&&!ws.has(w));
              check(lab+': wyjaśnienie '+name+' zachowane',absent.length===0,{expected:whole,actual:why,absent});
            }
          }
          if(given.length===1) {
            const g=given[0],it=node.items.find(x=>x.id===g.id);
            const d=g.dose?it?.doseStep?.options?.find(o=>o.label===g.dose):null;
            const db=d?drugs.splitExplanationSource(d.explanation).body:'';
            if(db&&has(why,db)) {
              const distinctGeneral=find(p,'general-why-'+g.id);
              const doseEl=find(p,'dose-why-'+g.id);
              const generalCorrect=!distinctGeneral||!doseEl||Boolean(doseEl.compareDocumentPosition(distinctGeneral)&Node.DOCUMENT_POSITION_FOLLOWING);
              const starts=key(why).startsWith(key(db))||has(key(why),db);
              check(lab+': kolejność dawki i wyjaśnienia ogólne',generalCorrect&&starts,why);
            }
          }
          const sentences=src.splitSourceSentences(why).map(key).filter(Boolean);
          const repeated=sentences.filter((x,k)=>sentences.indexOf(x)!==k);
          check(lab+': brak powtórzonych zdań w Dlaczego',repeated.length===0,{repeated,why});
          check(lab+': formuła poza treścią wyjaśnienia',src.extractSourceFormulas(why).length===0,why);
          if(article) {
            const chips=[...article.children].filter(x=>x.classList.contains('src-chip'));
            check(lab+': źródła po wyjaśnieniu',!p||chips.every(c=>Boolean(p.compareDocumentPosition(c)&Node.DOCUMENT_POSITION_FOLLOWING)));
            const formulaChips=chips.filter(c=>c.classList.contains('src-formula-chip'));
            check(lab+': formuła na końcu',formulaChips.length<=1&&(!formulaChips.length||chips[chips.length-1]===formulaChips[0])&&formulaChips.every(()=>chips.slice(chips.indexOf(formulaChips[0])).every(c=>c.classList.contains('src-formula-chip'))),chips.map(content).join(' | '));
          }
        }
        for(const g of s.consideredDrugs||[]) {
          const cp=find(article,'considered-why-'+g.id);
          const value=whyContent(cp);
          const it=node?.items?.find(x=>x.id===g.id);
          inc(g.kind==='timeout'?'consideredTimeout':'considered');
          check(lab+': rozważany lek '+g.id+' — Dlaczego niepuste',Boolean(value));
          const expected=first(it?.explanation,it?.feedback,it?.debrief);
          if(!expected&&!value)failContent('rozważany/'+g.id);
          if(expected) {
            const ws=new Set(key(value).split(' '));
            check(lab+': rozważany lek '+g.id+' — tekst z karty',key(drugs.splitExplanationSource(expected).body).split(' ').every(w=>ws.has(w)),{expected,value});
          }
        }
        if(e.kind==='considered'&&e.expectConsidered)check(lab+': zarejestrowano lek rozważany',(s.consideredDrugs||[]).some(g=>g.id===e.itemId)||j>0);
       }
      }
      // Dodatkowe pola omówienia sprawdzane raz dla całej grupy nie zmieniają kontroli kroków.
      for(let k=0;k<steps.length;k++) {
        const p=find(el,'why-'+(k+1));
        if(!p)check(label+'/'+(k+1)+': element Dlaczego',false,'brak elementu');
      }
      // Sprawdzenie pozostałych pól "Dlaczego" na całym ekranie.
      for(const b of el.querySelectorAll('b,strong')) {
        if(/^Dlaczego(?: poprawne| Twoja decyzja jest błędna)?:\s*$/u.test(b.textContent)) {
          const container=b.parentElement;
          const rest=norm(container.textContent).replace(b.textContent.trim(),'').trim();
          check(label+': każde Dlaczego w omówieniu',Boolean(rest),content(container));
        }
      }
    }catch(e){check(card+': wyjątek omówienia',false,String(e.stack||e));}
   }
   mount(null);
   return {out,tally,missing};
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
    for(const it of n.items||[]) {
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
  accept(await page.evaluate(arg=>window.inspect86(arg),{m,entries:[],initial:true}));
  // Każdy przypadek pozostaje osobnym omówieniem.
  const full=Boolean(process.env.FULL_FORMULAS);
  void full;
  for(let i=0;i<entries.length;i+=50) {
    const batch=entries.slice(i,i+50);
    const groups=[];
    // Kilka pierwszych przypadków renderujemy osobno, pozostałe łączymy dla wydajności.
    for(let j=0;j<batch.length;) {
      const size=i===0&&j<10?1:10;
      groups.push(batch.slice(j,j+size));j+=size;
    }
    accept(await page.evaluate(arg=>window.inspect86(arg),{m,entries:groups,initial:false}));
  }
  if(process.env.VERBOSE)console.log(m.file,JSON.stringify(counts));
 }

 // Syntetyczne przypadki: deduplikacja interpunkcji oraz całkowity brak wyjaśnienia.
 const drugs=await import(pathToFileURL(path.join(root,'js/drug-debrief.js')));
 const node={type:'drugSelection',items:[{id:'a',label:'Lek A',explanation:'Ogólne wyjaśnienie leku.  Dawka: 5 mg — domięśniowo!',doseStep:{options:[{id:'d',label:'D',explanation:'Dawka 5 mg, domięśniowo'}]}}]};
 const s={nodeType:'drugSelection',explanation:'Ogólne wyjaśnienie leku',details:{given:[{id:'a',dose:'D'}]}};
 const dd=drugs.drugDebrief(s,node);
 check('deduplikacja po normalizacji spacji i interpunkcji',drugs.explanationKey(dd.text)==='Dawka 5 mg domięśniowo Ogólne wyjaśnienie leku',dd.text);
 const node2={type:'drugSelection',items:[{id:'a',label:'Lek A',reviewNote:'NIE POKAZUJ',internalNotes:'NIE POKAZUJ',doseStep:{options:[{id:'d',label:'D',reviewNote:'NIE POKAZUJ'}]}}]};
 const empty=drugs.drugDebrief({nodeType:'drugSelection',explanation:'',details:{given:[{id:'a',dose:'D'}]}},node2);
 check('brak treści nie powoduje dopisywania tekstu ani ujawniania pól wewnętrznych',empty.text==='',empty.text);

 for(const k of ['cards','nodes','debriefs','why','items','doseOptions','correctDose','wrongDose','considered','briefings','credibility'])
   check('sprawdzono '+k,counts[k]>0,counts[k]);
 check('brak błędów JS, konsoli i HTTP',errors.length===0,errors.join(' | '));
}catch(e){fail++;console.error('FAIL: wyjątek',e);}
finally{await browser?.close();server.close();}
console.log('ZAKRES: '+JSON.stringify(counts));
console.log('UWAGI DLA HOUSE’A: '+missing.size);
for(const x of missing.keys())console.log('UWAGA DLA HOUSE’A: '+x);
console.log('WYNIK: '+pass+' PASS, '+fail+' FAIL');
process.exitCode=fail?1:0;
