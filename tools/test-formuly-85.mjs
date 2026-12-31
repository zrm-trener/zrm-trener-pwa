/** Build 85: formuły źródeł w omówieniach, polach „Dlaczego”, briefingu i karcie wiarygodności. */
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
const {isPlayable}=await import(pathToFileURL(path.join(root,'js/interactive.js')));

function flatten(x,p=[],out=[]) {
 if(typeof x==='string')out.push({path:p.join('.'),text:x});
 else if(Array.isArray(x))x.forEach((v,i)=>flatten(v,[...p,i],out));
 else if(x&&typeof x==='object')for(const [k,v] of Object.entries(x))flatten(v,[...p,k],out);
 return out;
}
const manifest=json('tools/md5-0.8.5-86.json');
const counts={debriefs:0,why:0,sources:0,fields:0,briefings:0,credibility:0};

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
  const [scenario,storage,core,src,legal,lung]=await Promise.all(
   ['screens/scenario.js','storage.js','core.js','sources.js','legal.js','osluchiwanie-4-pola.js'].map(load));
  const norm=s=>String(s??'').replace(/\s+/gu,' ').trim();
  const key=s=>norm(s).replace(/[\s.;,:!?·]+$/u,'').trim();
  let current=null;
  const mount=el=>{try{current?._onLeave?.();}catch{} current=el;document.body.replaceChildren(...(el?[el]:[]));return el;};
  const find=(el,id)=>el?[...el.querySelectorAll('[data-testid]')].find(x=>x.dataset.testid===id):null;
  const content=el=>{
   if(!el)return '';
   const c=el.cloneNode(true);
   for(const n of c.querySelectorAll('svg'))n.remove();
   return norm(c.textContent);
  };
  const words=t=>norm(t).match(/[\p{L}\p{N}]+/gu)||[];

  window.inspect85=async({m,results,fields,registry,initial})=>{
   const out=[];
   const check=(name,ok,detail='')=>out.push({name,ok:Boolean(ok),detail:ok?'':typeof detail==='string'?detail:JSON.stringify(detail)});
   const tally={debriefs:0,why:0,sources:0,fields:0,briefings:0,credibility:0};
   const card='K'+m.file.slice(0,2);
   const sc=await core.loadScenario(m.id);

   // Najdłuższe formuły sprawdzamy pierwsze, aby nie pomylić ich z krótszymi wariantami.
   function findFormulas(text) {
    let rest=norm(text);
    const found=[];
    for(const f of registry) {
     let from=0,i;
     while((i=rest.indexOf(f,from))!==-1) {
       found.push({f,i});
       rest=rest.slice(0,i)+' '.repeat(f.length)+rest.slice(i+f.length);
       from=i+f.length;
     }
    }
    found.sort((a,b)=>a.i-b.i);
    return {found,rest};
   }
   function split(text) {
    const parts=[];
    let depth=0,start=0;
    const add=end=>{
      for(const s of src.splitSourceSentences(text.slice(start,end))) {
        const k=key(s);
        if(k)parts.push(k);
      }
    };
    for(let i=0;i<text.length;i++) {
      const ch=text[i];
      if(ch==='(')depth++;
      else if(ch===')')depth=Math.max(0,depth-1);
      else if((ch===';'||ch==='·')&&depth===0&&text[i+1]&&text[i+1].trim()==='') {
        add(i);start=i+1;
      }
    }
    add(text.length);
    return parts;
   }
   function verify(name,inputs,actual) {
    inputs=inputs.filter(x=>typeof x==='string'&&x.trim()).map(norm);
    const a=norm(actual);
    const expected=[],sentences=[];
    for(const input of inputs) {
      const {found,rest}=findFormulas(input);
      for(const {f} of found)if(!expected.includes(f))expected.push(f);
      for(const s of split(rest)) {
        let cleaned=s.replace(/(?:^|[.])\s*Elementy resuscytacji:$/u,'').trim();
        // Build 94: po wycięciu formuły może zostać przed następnym zdaniem sama kropka,
        // np. „. (Uwaga źródłowa: …)”. Sprawdzamy całe zdanie bez tego separatora.
        if(found.length)cleaned=cleaned.replace(/^[.;,:]+\s+/u,'').trim();
        if(cleaned&&!cleaned.endsWith('Elementy resuscytacji:')&&!sentences.includes(cleaned))sentences.push(cleaned);
      }
    }
    const {found:rendered,rest}=findFormulas(a);
    const problems=[];
    if(rendered.length!==expected.length||expected.some(f=>rendered.filter(x=>x.f===f).length!==1))
      problems.push('liczba formuł: oczekiwano '+expected.length+', jest '+rendered.length);
    if(rendered.length) {
      const tail=rest.slice(rendered[0].i).replace(/Elementy resuscytacji:/g,'');
      if(tail.replace(/[\s.;,:!?·]/gu,''))problems.push('treść po formule: '+tail);
    }
    // Każda formuła jest poprzedzona całą pozostałą treścią.
    if(rendered.length>=2) {
      for(let j=1;j<rendered.length;j++) {
        const middle=rest.slice(rendered[j-1].i+rendered[j-1].f.length,rendered[j].i).replace(/Elementy resuscytacji:/g,'');
        if(middle.replace(/[\s.;,:!?·]/gu,''))problems.push('treść między formułami');
      }
    }
    const missing=sentences.filter(s=>!a.includes(s));
    if(missing.length)problems.push('brak zdań: '+JSON.stringify(missing));
    const outputParts=split(rest);
    const doubled=outputParts.filter((s,i)=>outputParts.indexOf(s)!==i);
    if(doubled.length)problems.push('powtórzone zdania: '+JSON.stringify(doubled));
    const before=new Set(inputs.flatMap(words)),after=new Set(words(a));
    const added=[...after].filter(w=>!before.has(w)),lost=[...before].filter(w=>!after.has(w));
    if(added.length)problems.push('dodane słowa: '+added.join(', '));
    if(lost.length)problems.push('utracone słowa: '+lost.join(', '));
    check(name,problems.length===0,{problems,inputs,actual:a});
   }

   if(initial) {
    try {
      const b=mount(await scenario.briefingScreen(m.id,new URLSearchParams()));
      const si=src.sourceInfo(sc),t17=find(b,'t17');
      check(card+': briefing wyrenderowany',b&&t17);
      verify(card+': briefing',[src.withDot(si.short||legal.T.ERC_LABEL),si.t17(sc.contentUpdated,sc.version)],content(t17));
      check(card+': briefing — obowiązkowy baner',!(sc.status==='testowy'||sc.reviewStatus)||find(b,'review-banner'));
      tally.briefings++;
    }catch(e){check(card+': briefing',false,String(e.stack||e));}
    try {
      const el=mount(await scenario.credibilityScreen(m.id));
      const si=src.sourceInfo(sc),c=sc.credibility||{};
      const clean=x=>typeof x==='string'?x.replace(/\s*\([^()]*sourceFormula\.chplVersions[^()]*\)/g,''):x;
      const block=find(el,'cred-sources'),g=find(el,'cred-guidelines');
      check(card+': karta wiarygodności wyrenderowana',block&&g);
      const sourceParts=[...block.querySelectorAll('[data-testid="src-short"],[data-testid="src-full"]')].map(content).join(' ');
      verify(card+': karta wiarygodności — źródła',[clean(src.withDot(si.short)),...(si.full?[clean(si.full)]:[])],sourceParts);
      const guidelines=src.credibilityText(c.guidelines,sc.guidelinesBasis,c.ercFormula,legal.T.ERC_LABEL);
      verify(card+': karta wiarygodności — wytyczne',[guidelines,src.credibilityText(c.guidelineChapter)],content(g?.querySelector('dd')));
      const noteInputs=[src.credibilityText(c.guidelinesNote),src.credibilityText(c.guidelinesFormulaNote)];
      if(noteInputs.some(Boolean))verify(card+': karta wiarygodności — uwagi',noteInputs,content(find(el,'cred-guidelines-note')));
      check(card+': karta wiarygodności — obowiązkowy baner',!(sc.status==='testowy'||sc.reviewStatus)||find(el,'review-banner'));
      check(card+': karta wiarygodności — linki',(si.links||[]).length===block.querySelectorAll('a').length);
      tally.credibility++;
    }catch(e){check(card+': karta wiarygodności',false,String(e.stack||e));}
   }

   for(const r of results) {
    try {
      localStorage.removeItem('zrm-trener-results-v1');
      storage.saveResult(r);
      const el=mount(await scenario.debriefScreen(r.id));
      check(card+'/'+r.id+': omówienie wyrenderowane',el);
      r.steps.forEach((s,i)=>{
        const label=card+'/'+r.id+'/'+s.nodeId+'/'+(i+1)+(s.testPath?'/'+s.testPath:'');
        const article=find(el,'step-'+(i+1));
        if(!article){check(label+': krok',false,'brak kroku');return;}
        const node=sc.nodes[s.nodeId];
        const co=(node?.options||[]).find(o=>o.correct);
        const display=v=>typeof v==='string'&&lung.isLungAuscultation(node)?lung.lungDisplayText(v):v;
        const why=id=>{
          const p=find(el,id);
          if(!p)return null;
          const c=p.cloneNode(true);
          c.querySelector('b')?.remove();
          return content(c);
        };
        const w=why('why-'+(i+1));
        check(label+': pole Dlaczego istnieje',w!==null);
        const drugStep=s.nodeType==='drugSelection'&&node?.type==='drugSelection';
        const multiItems87=['checklist','handover','assessment'].includes(s.nodeType)&&s.nodeType===node?.type?(node.actions||node.elements||node.items||[]):[];
        const multiStep=multiItems87.some(it=>typeof it.explanation==='string'&&it.explanation.trim());
        let drugSources=[];
        if(drugStep||multiStep) {
          // Build 86: niezależne oczekiwania z publicznych pól dawki, pozycji i kroku.
          const nonempty=xs=>xs.find(x=>typeof x==='string'&&x.trim())||'';
          const explanations=[];
          drugSources=[s.source].filter(x=>typeof x==='string'&&x.trim());
          for(const g of s.details?.given||[]) {
            const it=(node.items||[]).find(x=>x.id===g.id);
            if(!it)continue;
            const dose=g.dose?(it.doseStep?.options||[]).find(o=>o.label===g.dose):null;
            explanations.push(nonempty([dose?.explanation]),nonempty([it.explanation,it.feedback,it.debrief]));
            drugSources.push(...[dose?.source,it.source].filter(x=>typeof x==='string'&&x.trim()));
          }
          if(multiStep)for(const it of multiItems87){explanations.push(nonempty([it.explanation,it.feedback,it.debrief]));if(typeof it.source==='string'&&it.source.trim())drugSources.push(it.source);}
          explanations.push(nonempty([s.explanation]));
          if(!explanations.some(Boolean)) {
            for(const e of s.errors||[]) {
              if(nonempty([e.explanation]))explanations.push(e.explanation);
              if(typeof e.source==='string'&&e.source.trim())drugSources.push(e.source);
            }
            if(!explanations.some(Boolean))for(const g of s.consideredDrugs||[])explanations.push(nonempty([g.explanation]));
          }
          const bodies=[];
          for(const e of explanations.filter(Boolean)) {
            const m=e.match(/(?:^|[\s])(?:Źródło|Źródła):\s*/u);
            let body=e;
            if(m){body=e.slice(0,m.index).trim();drugSources.push(e.slice(m.index+m[0].length).trim());}
            const f=findFormulas(body);
            drugSources.push(...f.found.map(x=>x.f));
            bodies.push(f.rest);
          }
          const allowed=new Set(bodies.flatMap(words));
          if(multiStep)for(const it of multiItems87)words(it.label||it.name||'').forEach(x=>allowed.add(x));
          for(const g of s.details?.given||[]) {
            const it=(node.items||[]).find(x=>x.id===g.id);
            if((s.details?.given||[]).length>1&&it)words(it.label||it.name||'').forEach(x=>allowed.add(x));
          }
          const actualWords=new Set(words(w));
          const k=x=>words(x).join(' ');
          const all=' '+k(w)+' ';
          // Build 87: w krokach wielokrotnego wyboru pokazujemy tylko wyjaśnienia pozycji błędnych i pominiętych,
          // więc wymagamy obecności ogólnego wyjaśnienia kroku, a teksty pozycji są dozwolone.
          const stepKey87=k(nonempty([s.explanation]));
          const lost=bodies.filter(x=>k(x)&&!all.includes(' '+k(x)+' ')&&words(x).some(y=>!actualWords.has(y))&&(!multiStep||k(x)===stepKey87));
          const added=words(w).filter(x=>!allowed.has(x));
          const problems=[];
          if(added.length)problems.push('dodane słowa: '+added.join(', '));
          if(lost.length)problems.push('utracone wyjaśnienia: '+lost.join(' | '));
          if(w&&findFormulas(w).found.length)problems.push('formuła przed końcową listą źródeł');
          const parts=split(w||'');
          const doubled=parts.filter((x,j)=>parts.indexOf(x)!==j);
          if(doubled.length)problems.push('powtórzone zdania: '+JSON.stringify(doubled));
          check(label+': Dlaczego — lek i dawka',problems.length===0,{problems,explanations,actual:w});
        } else verify(label+': Dlaczego',[display(s.explanation)],w);
        tally.why++;
        if(!s.correct&&co) {
          verify(label+': Dlaczego poprawne',[co.explanation],why('why-ok-'+(i+1)));
          tally.why++;
        }
        const chips=[...article.children].filter(x=>x.classList.contains('src-chip'));
        const originals=[...new Set([...(drugStep||multiStep?drugSources:[s.source]),!s.correct?co?.source:null].filter(Boolean))];
        const chipText=chips.map(content).join(' ');
        if(originals.some(x=>typeof x==='string'&&x.trim()))verify(label+': źródła',originals,chipText);
        tally.sources++;
      });
      const crit=find(el,'crit-msg');
      const ci=r.steps.findIndex(s=>s.critical);
      if(crit&&ci>=0) {
        const st=r.steps[ci],co=(sc.nodes[st.nodeId]?.options||[]).find(o=>o.correct);
        const errs=(st.errors||[]).filter(e=>e.severity==='krytyczny');
        const original=(st.criticalExplain||[]).find(t=>typeof t==='string'&&t.trim())||errs.find(e=>e.explanation)?.explanation||co?.explanation||st.explanation||'[wyjaśnienie — po recenzji klinicznej]';
        const p=[...crit.querySelectorAll('p')].find(p=>[...p.querySelectorAll('b')].some(b=>b.textContent==='Dlaczego: '));
        let actual='';
        if(p) {
          let started=false;
          for(const n of p.childNodes) {
            if(started)actual+=n.textContent;
            else if(n.nodeType===1&&n.tagName==='B'&&n.textContent==='Dlaczego: ')started=true;
          }
        }
        verify(card+'/'+r.id+': błąd krytyczny — Dlaczego',[original],actual);
        tally.why++;
        const originals=[...new Set([...(st.criticalSources||[]),st.source,...errs.map(e=>e.source)].filter(t=>typeof t==='string'&&t.trim()))];
        if(originals.length) {
          verify(card+'/'+r.id+': błąd krytyczny — źródła',originals,[...crit.querySelectorAll('.src-chip')].map(content).join(' '));
          tally.sources++;
        }
      }
      if(r.synthetic)tally.fields+=r.steps.length;else tally.debriefs++;
    }catch(e){check(card+'/'+r.id+': omówienie',false,String(e.stack||e));}
   }
   mount(null);
   return {out,tally};
  };
 },BASE);

 const cards=json('scenarios/index.json').scenarios;
 const selected=cards.filter(m=>/^(0[1-9]|1[0-2])-/.test(m.file));
 check('12 aktualnych kart',selected.length===12,selected.length);
 const sources=await import(pathToFileURL(path.join(root,'js/sources.js')));
 const registry=new Set();
 for(const m of selected) {
   const sc=json('scenarios/'+m.file);
   for(const {path:p,text} of flatten(sc)) {
     for(const f of sources.extractSourceFormulas(text))registry.add(sources.exactSourceKey(f.text));
   }
 }
 for(const [card,prefix] of [['04','Oparte na wytycznych ESC 2023'],['09','Oparte na raporcie GOLD 2027'],['10','Oparte na: wytycznych EAU']]) {
   const m=selected.find(x=>x.file.startsWith(card+'-'));
   const sc=json('scenarios/'+m.file);
   const formulas=flatten(sc).flatMap(x=>sources.extractSourceFormulas(x.text).map(f=>f.text));
   check('K'+card+': długa formuła obecna',formulas.some(f=>f.startsWith(prefix)));
 }
 const ordered=[...registry].sort((a,b)=>b.length-a.length);
 function accept(res) {
   for(const x of res.out)check(x.name,x.ok,x.detail);
   for(const k of Object.keys(counts))counts[k]+=res.tally[k]||0;
 }
 for(const m of selected) {
   const sc=json('scenarios/'+m.file);
   const entries=[];

   for(const [nid,n] of Object.entries(sc.nodes)) {
     if(!isPlayable(n))continue;
     const clock={t:100000};
     let e=createEngine(sc,{now:()=>clock.t,variant:nid.endsWith('v')?'B':'A'});e.start();
     const saved=e.serialize();saved.nodeId=nid;
     if(saved.ext)saved.ext.stage=0;
     const entry={nid,saved};
     try {
       const sc2=structuredClone(sc),n2=sc2.nodes[nid];
       if(n2.timeLimitSec==null&&typeof n2.timeLimitProposalSec==='number'){n2.timeLimitSec=n2.timeLimitProposalSec;n2.timeLimitMissing=false;}
       e=createEngine(sc2,{now:()=>clock.t,variant:nid.endsWith('v')?'B':'A',restore:structuredClone(saved)});e.resume();
       if(Number(n2.timeLimitSec)>0) {
         if(n2.type==='drugSelection') {
           const wrong=(n2.items||[]).filter(i=>!i.correct&&!i.neutral&&i.doseStep&&!i.doseStepPending);
           if(wrong[0]){e.pickDrug(wrong[0].id);e.removeDrug(wrong[0].id);}
           if(wrong[1])e.pickDrug(wrong[1].id);
         }
         e.expireTimer();
       } else if(n2.type==='decision'&&n2.options?.length)e.choose(n2.options[0].id);
       e.abort();
       const v=e.getSnapshot();
       entry.debrief={id:'words-'+m.id+'-'+nid,scenarioId:m.id,scenarioVersion:sc.version,scenarioTitle:sc.title||'',totalSteps:v.totalSteps,
         aborted:true,hadCritical:v.hadCritical,score:v.score,maxScore:v.maxScore,correctCount:0,stepCount:v.history.length,decisionCount:0,avgDecisionMs:0,pauses:[],steps:v.history};
     }catch(e){check(m.file+'/'+nid+': przygotowanie omówienia',false,String(e));}
     entries.push(entry);
   }
   // Dodatkowe omówienia: każda pozostała pozycja leku i każda opcja decyzji.
   for(const [nid,n] of Object.entries(sc.nodes)) {
     if(!isPlayable(n)||!['drugSelection','decision'].includes(n.type))continue;
     const saved=entries.find(x=>x.nid===nid).saved;
     const choices=n.type==='drugSelection'
       ?(n.items||[]).flatMap(it=>!it.doseStepPending&&it.doseStep?.options?.length?it.doseStep.options.map(o=>({it,o})):[{it,o:null}])
       :(n.options||[]).map(o=>({o}));
     for(const [i,ch] of choices.entries()) {
       const clock={t:100000};
       const e=createEngine(sc,{now:()=>clock.t,variant:'A',restore:structuredClone(saved)});e.resume();
       try {
         if(n.type==='decision')e.choose(ch.o.id);
         else {
           e.pickDrug(ch.it.id);
           if(ch.o)e.pickDose(ch.it.id,ch.o.id);
           const s=e.serialize();
           if(s.phase==='decision'&&s.nodeId===nid&&s.history.length===0)e.finishStep();
         }
         e.abort();
         const v=e.getSnapshot();
         entries.push({nid:nid,debriefOnly:true,debrief:{id:'words-'+m.id+'-'+nid+'-'+i,scenarioId:m.id,scenarioVersion:sc.version,scenarioTitle:sc.title||'',totalSteps:v.totalSteps,
           aborted:true,hadCritical:v.hadCritical,score:v.score,maxScore:v.maxScore,correctCount:0,stepCount:v.history.length,decisionCount:0,avgDecisionMs:0,pauses:[],steps:v.history}});
       }catch(err){check(m.file+'/'+nid+': przygotowanie omówienia wyboru',false,String(err));}

     }
   }
   const results=entries.filter(x=>x.debrief).map(x=>x.debrief);
   accept(await page.evaluate(arg=>window.inspect85(arg),{m,results:[],fields:[],registry:ordered,initial:true}));
   for(let i=0;i<results.length;i+=60)
     accept(await page.evaluate(arg=>window.inspect85(arg),{m,results:results.slice(i,i+60),fields:[],registry:ordered,initial:false}));

   const fields=flatten(sc.nodes,['nodes']).filter(({path:p,text})=>text.trim()&&/(?:^|[.])(?:explanation|criticalExplain|source|deviceSource|answer)(?:[.]\d+)?$/.test(p));
   const synthetic=[];
   for(let i=0;i<fields.length;i+=40) {
     const steps=fields.slice(i,i+40).map(({path:p,text},j)=>{
       const nid=p.split('.')[1];
       const isSource=/(?:source|deviceSource)(?:[.]\d+)?$/i.test(p);
       return {nodeId:nid,optionId:'test',optionLabel:'Test',decisionMs:0,correct:j%2===0,critical:false,explanation:text,source:isSource?text:'Test',testPath:p};
     });
     const base=results[0];
     synthetic.push({...base,id:'fields-'+m.file+'-'+i,synthetic:true,hadCritical:false,totalSteps:steps.length,stepCount:steps.length,steps});
   }
   for(const batch of synthetic)accept(await page.evaluate(arg=>window.inspect85(arg),{m,results:[batch],fields:[],registry:ordered,initial:false}));
   check('K'+m.file.slice(0,2)+': sprawdzono pola karty',fields.length>0);
 }

 // Zasady porównania: tylko spacje i końcowa interpunkcja; różne lub podobne formuły pozostają osobne.
 const f=[...registry][0];
 const sample=sources.dedupeExplanation(f+'.   Źródło testowe. '+f.replaceAll(' ','  ')+';');
 check('dokładne powtórzenie formuły po normalizacji',sources.extractSourceFormulas(sample).length===1&&sources.exactSourceKey(sample).endsWith(f),sample);
 const a='Opracowanie własne oparte na wytycznych ERC 2025; ERC i Polska Rada Resuscytacji (PRC) nie zatwierdziły tego materiału.';
 const b='Opracowanie własne oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału.';
 const different=sources.dedupeSourceList(['Cytat testowy; '+a,b,a,'Zdanie testowe.','zdanie testowe.']);
 check('różne formuły pozostają całe i osobne',different.formulas.length===2&&different.text.includes(a)&&different.text.includes(b),different.text);
 check('różna wielkość liter nie jest usuwana',different.text.includes('Zdanie testowe.')&&different.text.includes('zdanie testowe.'),different.text);
 check('formuły są na końcu listy',different.text.endsWith(a+' '+b),different.text);
 for(const [k,v] of Object.entries(counts))check('sprawdzono '+k,v>0,v);
 console.log('ZAKRES: '+JSON.stringify(counts));
 check('brak błędów JS, konsoli i HTTP',errors.length===0,errors.join(' | '));
}catch(e){fail++;console.error('FAIL: wyjątek',e);}
finally{await browser?.close();server.close();}
console.log('WYNIK: '+pass+' PASS, '+fail+' FAIL');
process.exitCode=fail?1:0;
