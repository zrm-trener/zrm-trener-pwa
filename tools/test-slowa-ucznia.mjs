/** Słowa kontrolne w widoku ucznia: wszystkie karty i ekrany. */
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

const MIME = { ".html":"text/html; charset=utf-8", ".js":"application/javascript", ".css":"text/css", ".json":"application/json", ".svg":"image/svg+xml", ".ttf":"font/ttf",".woff2":"font/woff2" };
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
const {createEngine}=await import(pathToFileURL(path.join(root,'js/engine.js')));
const {isPlayable}=await import(pathToFileURL(path.join(root,'js/interactive.js')));

let browser;
const hits=new Map();
const counts={};
const internalKey=/(review|reviewer|editorial|verification|openpoints|openpointsdetail|removed|usuniete|verificationnotes|decisionby|internal|^notes?$|criticalvaluesource)/i;
const normalize=s=>String(s??'').replace(/\s+/g,' ').trim();

function flatten(x,p=[],out=[]) {
 if(typeof x==='string')out.push({path:p.join('.'),text:x});
 else if(Array.isArray(x))x.forEach((v,i)=>flatten(v,[...p,i],out));
 else if(x&&typeof x==='object')for(const [k,v] of Object.entries(x))flatten(v,[...p,k],out);
 return out;
}
try {
 browser=await pw.chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await ctx.newPage();
 const errors=[];
 page.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status()+' '+r.url());});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(BASE);
 await page.evaluate(async base=>{
  localStorage.removeItem('zrm-trener-recenzja');
  const load=f=>import(base+'js/'+f);
  const [scenario,steps,eng,amp,storage,core,tabs,wiedza,alg,obj,bad,jed,ekg,osl]=await Promise.all([
   'screens/scenario.js','screens/steps.js','engine.js','screens/ampularium.js','storage.js','core.js','screens/tabs.js','screens/wiedza.js',
   'screens/algorytmy.js','screens/objawy.js','screens/badania.js','screens/jednostki.js','screens/wiedza-ekg.js','screens/osluchiwanie.js'
  ].map(load));
  await amp.loadGrafika(base+'scenarios/grafika/');
  const pattern=()=>/(?<![\p{L}])(?:recenzent[\p{L}]*|ordynator[\p{L}]*|paw(?:eł|el|ł[\p{L}]*|le|l(?:a|u|em|owi))[\p{L}]*|micha(?:ł[\p{L}]*|l(?:a|u|em|owi)?|le)(?![\p{L}])|od\s+v\d+(?:\.\d+)+(?![\p{L}\d]))|[0-2]?\d:[0-5]\d\s*[-–—]\s*[0-2]?\d:[0-5]\d/giu;

  function scan(el,screen,step='') {
   const res={screen,step,hits:[]};
   if(!el)return {...res,missing:true};
   const add=(text,node,attr)=>{
    const t=String(text||'').replace(/\s+/g,' ').trim();
    if(!t)return;
     // PROPOZYCJA i DO POTWIERDZENIA są znacznikami wewnętrznymi tylko zapisane wielkimi literami.
     const upperPattern=/(?<![\p{L}])(?:PROPOZYCJ[\p{Lu}]*|DO\s+POTWIERDZENIA(?![\p{L}]))/gu;
     const words=[...t.matchAll(pattern()),...t.matchAll(upperPattern)].sort((a,b)=>a.index-b.index).map(m=>m[0]);
    if(!words.length)return;
    const host=node?.nodeType===1?node:node?.parentElement;
    const bannerEl=host?.closest('[data-testid*="banner"],[data-testid*="baner"],.review-banner,.banner');
    res.hits.push({text:t,words,attr:attr||'',banner:Boolean(bannerEl),mandatoryBanner:Boolean(host?.closest('[data-testid=review-banner],[data-testid=src-formula],.src-formula')),testid:host?.closest('[data-testid]')?.dataset.testid||'',credibilityReviewer:Boolean(host?.closest('.cred-reviewers,[data-testid=cred-reviewer],[data-testid=cred-reviewers-empty]'))});
   };
   const elements=[el,...el.querySelectorAll('*')];
   for(const e of elements) {
    if(['SCRIPT','STYLE'].includes(e.tagName))continue;
    // Pomijaj tylko elementy faktycznie ukryte w interfejsie.
    let hidden=false;
    for(let p=e;p;p=p.parentElement) {
     if(p.hidden||p.style?.display==='none'){hidden=true;break;}
    }
    if(hidden)continue;
    // Czytaj cały blok, aby nie zgubić frazy rozbitej na elementy inline.
    const inline=x=>['B','STRONG','I','EM','SPAN','A','SMALL','SUP','SUB','MARK','CODE'].includes(x.tagName)||x.tagName==='BR';
    if(!inline(e)||e===el) {
      let buffer='';
      const walk=x=>{
       for(const c of x.childNodes) {
        if(c.nodeType===3)buffer+=c.textContent;
        else if(c.nodeType===1) {
         if(inline(c))walk(c);
         else {add(buffer,e);buffer='';}
        }
       }
      };
      walk(e);add(buffer,e);
    }
    for(const a of ['aria-label','title','alt','placeholder'])if(e.hasAttribute(a))add(e.getAttribute(a),e,a);
   }
   return res;
  }
  const dispose=el=>{try{el?._onLeave?.();}catch{}};
  let current=null;
  const mount=el=>{dispose(current);current=el;document.body.replaceChildren(...(el?[el]:[]));return el;};
  const find=(el,id)=>[...el.querySelectorAll('[data-testid]')].find(x=>x.dataset.testid===id);

  window.scanCard=async({m,entries})=>{
   const out=[];
   const capture=async(screen,step,fn)=>{
     try {
       const el=mount(await fn());
       if(!el)throw new Error('brak ekranu');
       out.push(scan(el,screen,step));
       return el;
     }catch(e){out.push({screen,step,error:String(e?.stack||e),hits:[]});return null;}
   };
   await capture('briefing','',()=>scenario.briefingScreen(m.id,new URLSearchParams()));
   await capture('karta wiarygodności','',()=>scenario.credibilityScreen(m.id));
   const sc=await core.loadScenario(m.id);
   for(const entry of entries) {
    const {nid,saved}=entry;
    try {
     const n=sc.nodes[nid];
     const clock={t:100000};
     const e=eng.createEngine(sc,{now:()=>clock.t,variant:nid.endsWith('v')?'B':'A',restore:structuredClone(saved)});
     e.resume();e.pause();
     let view;
     const api={act(fn){fn(e);view?.refresh(e.getSnapshot());},finish(){e.finishStep();view?.refresh(e.getSnapshot());return true;}};
     e.resume();
     // Pełny ekran gry obsługuje także kroki decyzyjne oraz nagłówek i monitor.
     {
       mount(null);
       const game=eng.createEngine(sc,{variant:nid.endsWith('v')?'B':'A',restore:structuredClone(saved)});
       game.resume();
       core.runtime.play={engine:game,scenario:sc,daily:false,runId:'words-'+nid};
       const full=mount(await scenario.playScreen(m.id,new URLSearchParams()));
       const snap=game.getSnapshot();
       if(snap.nodeId!==nid)throw new Error('niezgodny krok pełnego ekranu: '+snap.nodeId);
       if(n.type==='decision') {
         const options=[...full.querySelectorAll('.opt')].map(x=>x.textContent);
         if(options.length!==(n.options||[]).length)throw new Error('brak opcji decyzji');
       }
       out.push(scan(full,'kroki',nid));
       mount(null);
       core.runtime.play=null;
     }
     if(n.type!=='decision') {
       const api={act(fn){fn(e);view?.refresh(e.getSnapshot());},finish(){e.finishStep();view?.refresh(e.getSnapshot());return true;}};
       view=steps.renderStep(n,e.getSnapshot(),api,sc);
       const el=mount(view.el);
       if(n.type==='drugSelection') {
         out.push(scan(el,'torba',nid));
         e.pause();
       } else out.push(scan(el,'kroki',nid));
     }

     if(n.type==='drugSelection') {
       // Każdą pozycję otwórz osobno, także gdy ekran ma limit liczby leków.
       for(const it of n.items||[]) {
        const c={t:100000};
        const d=eng.createEngine(sc,{now:()=>c.t,variant:'A',restore:structuredClone(saved)});
        d.resume();
        let v;
        const a={act(fn){fn(d);v?.refresh(d.getSnapshot());},finish(){}};
        v=steps.renderStep(n,d.getSnapshot(),a,sc);
        mount(v.el);
        d.pickDrug(it.id);v.refresh(d.getSnapshot());
        find(v.el,'drugs-next')?.click();
        v.el.querySelectorAll('details').forEach(x=>x.open=true);
        out.push(scan(v.el,'szczegóły leku',nid+'/'+it.id));
        const dose=!it.doseStepPending&&it.doseStep?.options?.[0];
        if(dose) {
          d.pickDose(it.id,dose.id);v.refresh(d.getSnapshot());
          v.el.querySelectorAll('details').forEach(x=>x.open=true);
          out.push(scan(v.el,'szczegóły leku',nid+'/'+it.id+'/po wyborze'));
        }
        if(dose&&m.file.startsWith('02-')) {
          for(const other of it.doseStep.options.slice(1)) {
            const de=eng.createEngine(sc,{variant:'A',restore:structuredClone(saved)});
            de.resume();de.pause();
            const st=de.serialize();
            const dvEng=eng.createEngine(sc,{variant:'A',restore:st});dvEng.resume();
            dvEng.pickDrug(it.id);dvEng.pickDose(it.id,other.id);
            if(dvEng.getSnapshot().nodeId===nid&&dvEng.serialize().phase==='decision') {
              let dv;
              dv=steps.renderStep(n,dvEng.getSnapshot(),{act(fn){fn(dvEng);},finish(){}},sc);
              mount(dv.el);
              find(dv.el,'drugs-next')?.click();
              out.push(scan(dv.el,'szczegóły leku',nid+'/'+it.id+'/po wyborze/'+other.id));
              dvEng.pause();
            } else dvEng.pause();
            de.pause();
          }
        }
       }
     }
     const state=e.serialize();
     if(state.phase==='decision') {
       if(n.type!=='drugSelection') {
         // Otwórz pomijalne szczegóły początkowego widoku nie zmieni ich treści.
       }
     }
    }catch(e){out.push({screen:'kroki',step:nid,error:String(e?.stack||e),hits:[]});}
   }
   for(const d of entries.filter(x=>x.debrief)) {
     await capture('omówienie',d.nid,async()=>{
       const r=d.debrief;localStorage.removeItem('zrm-trener-results-v1');storage.saveResult(r);
       return await scenario.debriefScreen(r.id);
     });
   }
   mount(null);
   return out;
  };

  window.scanDebriefs=async(entries)=>{
   const out=[];
   for(const d of entries) {
    try {
      localStorage.removeItem('zrm-trener-results-v1');storage.saveResult(d.debrief);
      const el=mount(await scenario.debriefScreen(d.debrief.id));
      out.push(scan(el,'omówienie',d.nid));
    }catch(e){out.push({screen:'omówienie',step:d.nid,error:String(e?.stack||e),hits:[]});}
   }
   mount(null);
   return out;
  };

  window.scanLearning=async()=>{
   const out=[];
   const seen=new Set();
   const queue=[];
   const add=(screen,key,fn)=>{if(!seen.has(key)){seen.add(key);queue.push({screen,key,fn});}};
   const routes=[
    [/^\/nauka$/,()=>tabs.naukaScreen()],
    [/^\/nauka\/osluchiwanie$/,()=>osl.osluchiwanieHomeScreen()],
    [/^\/nauka\/osluchiwanie\/licencje$/,()=>osl.osluchiwanieLicensesScreen()],
    [/^\/nauka\/osluchiwanie\/lekcja\/([\w-]+)$/,m=>osl.osluchiwanieLessonScreen(m[1])],
    [/^\/nauka\/osluchiwanie\/pytania\/([\w-]+)$/,m=>osl.osluchiwanieQuizScreen(m[1])],
    [/^\/nauka\/([\w-]+)$/,m=>tabs.pathScreen(m[1])],
    [/^\/lekcja\/([\w-]+)\/([\w-]+)$/,m=>tabs.lessonScreen(m[1],m[2])],
    [/^\/wiedza$/,()=>tabs.wiedzaScreen()],
    [/^\/wiedza\/(algorytmy|objawy|badania|ekg)$/,m=>{sessionStorage.setItem('zrm-wiedza-seg',m[1]);return tabs.wiedzaScreen();}],
    [/^\/wiedza\/algorytmy\/([\w-]+)$/,m=>alg.algorytmDetailScreen(m[1])],
    [/^\/wiedza\/objawy\/([\w-]+)$/,m=>obj.objawDetailScreen(m[1])],
    [/^\/wiedza\/badania\/([\w-]+)$/,m=>bad.badanieDetailScreen(m[1])],
    [/^\/wiedza\/jednostki-i-stezenia$/,()=>jed.jednostkiScreen()],
    [/^\/wiedza\/ekg\/([\w-]+)$/,m=>ekg.ekgDetailScreen(m[1])],
    [/^\/wiedza\/([\w-]+)$/,m=>tabs.wiedzaItemScreen(m[1])],
   ];
   const follow=href=>{
    if(!href?.startsWith('#/'))return;
    const p=decodeURIComponent(href.slice(1).split('?')[0]);
    if(!/^\/(nauka|lekcja|wiedza)(\/|$)/.test(p))return;
    for(const [re,fn] of routes) {
      const m=p.match(re);
      if(m){add(p.startsWith('/wiedza')?'Wiedza':'Nauka',p,()=>fn(m));break;}
    }
   };
   follow('#/nauka');
   const n=await core.loadJSON(((await import(new URL("js/config.js", document.baseURI).href)).NAUKA_FILE));
   for(const p of [n.highlight,...n.paths]) {
     follow('#/nauka/'+p.id);
     for(const l of p.lessons||[])follow('#/lekcja/'+p.id+'/'+l.id);
   }
   for(let i=1;i<=8;i++){follow('#/nauka/osluchiwanie/lekcja/l'+i);follow('#/nauka/osluchiwanie/pytania/l'+i);}
   for(const seg of ['leki','algorytmy','objawy','badania','ekg','druk']) {
     add('Wiedza','/wiedza?segment='+seg,()=>{sessionStorage.setItem('zrm-wiedza-seg',seg);return tabs.wiedzaScreen();});
   }
   follow('#/wiedza/jednostki-i-stezenia');
   const drugs=await wiedza.loadLeki();
   for(const id of drugs.byId.keys())follow('#/wiedza/'+id);
   const algs=await alg.loadAlgorytmy();
   for(const id of algs.byId.keys())follow('#/wiedza/algorytmy/'+id);
   while(queue.length) {
    const q=queue.shift();
    try {
      const el=mount(await q.fn());
      if(!el)throw new Error('brak ekranu');
      el.querySelectorAll('details').forEach(x=>x.open=true);
      out.push(scan(el,q.screen,q.key));
      for(const a of el.querySelectorAll('a[href]'))follow(a.getAttribute('href'));
    }catch(e){out.push({screen:q.screen,step:q.key,error:String(e?.stack||e),hits:[]});}
   }
   mount(null);
   return out;
  };
 },BASE);

 const content=[];
 const superseded=new Set(["nauka.json", "leki-wiedza.json", "algorytmy-wiedza-v2.json", "badania-wiedza-v1.json", "ekg-wiedza-v1.json", "jednostki-i-stezenia-v1.json"]);
 for(const f of fs.readdirSync(path.join(root,'content')).filter(f=>f.endsWith('.json')&&!superseded.has(f))) {
   try {for(const x of flatten(json('content/'+f)))content.push({...x,path:'content/'+f+':'+x.path});}catch{}
 }
 const normalizedCache=new WeakMap();
 const lookupCache=new WeakMap();
 function sourceCache(sources,word) {
   if(!normalizedCache.has(sources)) {
     normalizedCache.set(sources,sources.map(s=>normalize(s.text).toLowerCase()));
     lookupCache.set(sources,new Map());
   }
   const cache=lookupCache.get(sources);
   if(!cache.has(word)) {
     const arr=[];
     normalizedCache.get(sources).forEach((t,i)=>{if(t.includes(word))arr.push(i);});
     cache.set(word,arr);
   }
   return cache.get(word);
 }
 function fieldOf(p) {
   return p.split('.').filter(x=>!/^\d+$/.test(x));
 }
 function classify(h,sources,card) {
   const ht=normalize(h.text).toLowerCase();
   const word=h.words[0].toLowerCase();
   const matches=[];
   for(const sourceIndex of sourceCache(sources,word)) {
     const s=sources[sourceIndex];
     const st=normalize(s.text).toLowerCase();
     if(st.length<3)continue;
     let ok=st.includes(ht)||(st.length>=12&&ht.includes(st));
     if(!ok) {
       // Dopasuj fragmenty oddzielone nowymi zdaniami lub złożone z kilku pól.
       const i=ht.indexOf(word);
       const around=ht.slice(Math.max(0,i-25),Math.min(ht.length,i+word.length+25));
       ok=around.length>=word.length+8&&st.includes(around);
     }
     if(ok)matches.push(s);
   }
   const bannerText=/DO WERYFIKACJI MEDYCZNEJ|Treść do weryfikacji|ERC i PRC nie zatwierdziły|Opracowanie własne oparte na wytycznych ERC/i.test(h.text);
   // Preferuj dokładne wystąpienia w tym samym kroku.
   const step=(h.step||'').split('/')[0];
   const rank=s=>(internalKey.test(fieldOf(s.path).at(-1)||'')||fieldOf(s.path).some(k=>internalKey.test(k))?10:0)
      +(step&&s.path.startsWith('nodes.'+step+'.')?0:1);
   // Najpierw preferuj pole zawierające cały wyświetlony tekst, potem najdłuższy zgodny fragment.
   const matchQuality=s=>{
     const st=normalize(s.text).toLowerCase();
     if(st===ht)return 0;
     if(st.includes(ht))return 1;
     if(st.length>=12&&ht.includes(st))return 2;
     return 3;
   };
   matches.sort((a,b)=>{
     const ai=rank(a)>=10?1:0,bi=rank(b)>=10?1:0;
     return ai-bi||matchQuality(a)-matchQuality(b)||rank(a)-rank(b)||
       (matchQuality(a)===1?normalize(a.text).length-normalize(b.text).length:normalize(b.text).length-normalize(a.text).length);
   });
   const s=matches[0]||null;
   let category='interfejs';
   const credibility=h.screen==='karta wiarygodności' && h.credibilityReviewer;
   if(credibility && /^(recenzent|paw|micha)/i.test(word))category='wyjątek';
   else if(s)category=rank(s)>=10?'pole wewnętrzne':'treść';
   if(category==='pole wewnętrzne'||category==='interfejs') {
     if(h.mandatoryBanner)category='baner';
   }
   const node=s?.path.match(/^nodes\.([^.]+)/)?.[1]||step||'';
   return {category,card:card||'',node,screen:h.screen,step:h.step||'',field:s?.path||'',words:h.words,text:h.text,attr:h.attr,testid:h.testid};
 }
 function collect(card,results,sources) {
   const errs=[];
   for(const r of results) {
     counts[r.screen]=(counts[r.screen]||0)+1;
     if(r.error||r.missing)errs.push(r.screen+'/'+r.step+': '+(r.error||'brak ekranu'));
     for(const hit of r.hits) {
       for(const word of new Set(hit.words)) {
         const h={...hit,words:[word]};
         const c=classify({...h,step:r.step,screen:r.screen},sources,card);
         const key=(c.category==='treść'
           ?[c.category,c.card,c.node,c.field]
           :[c.category,c.card,c.node,c.field,c.text,...(c.field?[]:[c.screen])]).join('\u0000');
         if(hits.has(key)) {
           const old=hits.get(key);
           if(!old.screens.includes(c.screen))old.screens.push(c.screen);
           if(!old.words.some(w=>w.toLowerCase()===word.toLowerCase()))old.words.push(word);
         } else hits.set(key,{...c,screens:[c.screen]});
       }
     }
   }
   check((card||'Nauka i Wiedza')+': wszystkie ekrany wyrenderowane',errs.length===0,errs.slice(0,8).join('\n'));
 }

 const cards=json('scenarios/index.json').scenarios;
 for(const m of cards) {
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
   const results=await page.evaluate(arg=>window.scanCard(arg),{m,entries:entries.filter(x=>!x.debriefOnly)});
   const extra=entries.filter(x=>x.debriefOnly);
   const debriefs=[];
   for(let i=0;i<extra.length;i+=150) {
     debriefs.push(...await page.evaluate(arg=>window.scanDebriefs(arg),extra.slice(i,i+150)));
   }
   collect(/^\d\d-/.test(m.file)?'K'+m.file.slice(0,2):m.id,[...results,...debriefs],flatten(sc));
 }
 collect('',await page.evaluate(()=>window.scanLearning()),content);
 check('brak błędów JS',errors.length===0,errors.join(' | '));
}catch(e){fail++;console.error('FAIL: wyjątek',e);}
finally{await browser?.close();server.close();}

const all=[...hits.values()].filter(h=>h.category!=='wyjątek');
const internal=all.filter(h=>h.category==='pole wewnętrzne');
const engine=all.filter(h=>h.category==='interfejs');
const contentHits=all.filter(h=>h.category==='treść');
const banners=all.filter(h=>h.category==='baner');
check('brak wycieków z pól wewnętrznych w widoku ucznia',internal.length===0,internal.length+' trafień');
check('brak wycieków w elementach silnika',engine.length===0,engine.length+' trafień');
for(const screen of ['briefing','kroki','torba','szczegóły leku','omówienie','karta wiarygodności','Nauka','Wiedza'])
 check('sprawdzono ekran: '+screen,counts[screen]>0);
for(const [title,list] of [
 ['WYCIEKI: POLA WEWNĘTRZNE',internal],
 ['WYCIEKI: ELEMENTY SILNIKA',engine],
 ['WYCIEKI: TREŚĆ KART, NAUKI I WIEDZY — UWAGI DLA HOUSE’A',contentHits],
 ['OBOWIĄZKOWE BANERY',banners]]) {
 console.log('=== '+title+' ('+list.length+') ===');
 for(const h of list)console.log('TRAFIENIE '+JSON.stringify(h));
}
const out=process.env.OUT;
if(out)fs.writeFileSync(out,JSON.stringify({counts,hits:all,internal,engine,content:contentHits,banners},null,2));
const summary={};for(const h of all)summary[h.category]=(summary[h.category]||0)+1;
console.log('EKRANY: '+JSON.stringify(counts));
console.log('TRAFIENIA: '+JSON.stringify(summary));
if(process.env.STRICT==='1') {
 for(const h of [...contentHits,...banners])check('brak kontrolnych słów: '+[h.card,h.node,h.field||h.screen].join(' '),false,h.text);
}
console.log('TREŚĆ: trafienia są uwagami dla House’a; karty pozostają bez zmian.');
console.log('WYNIK: '+pass+' PASS, '+fail+' FAIL');
process.exitCode=fail?1:0;
