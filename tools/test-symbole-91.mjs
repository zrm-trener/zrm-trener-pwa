/** Build 91: strzałki i znak = w widoku ucznia, z wąskimi, nazwanymi wyjątkami. */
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
  const pattern=()=>/[=→←↑↓⇒⇐↔↔⟶➜➝➔↗↘↙↖➡⬅]|->|=>/gu;

  function scan(el,screen,step='') {
   const res={screen,step,hits:[]};
   if(!el)return {...res,missing:true};
   const add=(text,node,attr)=>{
    const t=String(text||'').replace(/\s+/g,' ').trim();
    if(!t)return;
     // PROPOZYCJA i DO POTWIERDZENIA są znacznikami wewnętrznymi tylko zapisane wielkimi literami.
     const upperPattern=/(?!)x/gu;
     const words=[...t.matchAll(pattern()),...t.matchAll(upperPattern)].sort((a,b)=>a.index-b.index).map(m=>m[0]);
    if(!words.length)return;
    const host=node?.nodeType===1?node:node?.parentElement;
    const bannerEl=host?.closest('[data-testid*="banner"],[data-testid*="baner"],.review-banner,.banner');
    const diagram=screen==='Wiedza'&&String(step).startsWith('/wiedza/algorytmy/')&&Boolean(host?.closest('[data-testid=alg-svg-canvas],[data-testid=alg-tree-host]'));
    const navNodes=[];
    if(!attr&&node) {
      const inlineEl=x=>['B','STRONG','I','EM','SPAN','A','SMALL','SUP','SUB','MARK','CODE'].includes(x.tagName)||x.tagName==='BR';
      const walkAll=x=>{for(const c of x.childNodes){
        if(c.nodeType===3) {
          const parent=c.parentElement;
          const control=parent?.closest('a,button,[role=button],[role=tab]');
          if(!control)continue;
          const own=c.textContent.trim(),ct=(control.textContent||'').trim();
          for(const m of own.matchAll(pattern())) {
            if(m[0]==='=')continue;
            if(own===m[0]||(ct.endsWith(m[0])&&own.endsWith(m[0]))||(ct.startsWith(m[0])&&own.startsWith(m[0])))
              navNodes.push({own,symbol:m[0]});
          }
        } else if(c.nodeType===1&&inlineEl(c))walkAll(c);
      }};
      walkAll(node);
    }
    const occurrences=[...t.matchAll(pattern())].map(m=>({index:m.index,symbol:m[0],navigation:false}));
    for(const n of navNodes) {
      for(let j=occurrences.length-1;j>=0;j--) {
        const o=occurrences[j];
        if(o.navigation||o.symbol!==n.symbol)continue;
        if(n.own===n.symbol||t.slice(0,o.index+o.symbol.length).endsWith(n.own)||t.slice(o.index).startsWith(n.own)){o.navigation=true;break;}
      }
    }
    res.hits.push({text:t,words,occurrences,diagram,monitor:Boolean(host?.closest('.trend')),attr:attr||'',banner:Boolean(bannerEl),mandatoryBanner:Boolean(host?.closest('[data-testid=review-banner],[data-testid=src-formula],.src-formula')),testid:host?.closest('[data-testid]')?.dataset.testid||'',credibilityReviewer:Boolean(host?.closest('.cred-reviewers,[data-testid=cred-reviewer],[data-testid=cred-reviewers-empty]'))});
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
 // Build 100: karty HT I–IV i opis schematu ECLS pochodzą z MD i SVG Projektanta, nie z JSON w content/.
 for (const f of ['js/lesson-diagrams.js']) {
   const src=fs.readFileSync(path.join(root,f),'utf8');
   for (const m of src.matchAll(/"((?:[^"\\]|\\.)*)"/g)) if (m[1].includes('→')) content.push({path:f+':tekst',text:JSON.parse('"'+m[1]+'"')});
 }
 for (const f of ['ilustracje/schemat-ecls-hipotermia-jasny-v1.1.svg','ilustracje/schemat-ecls-hipotermia-ciemny-v1.1.svg']) {
   const src=fs.readFileSync(path.join(root,f),'utf8').replace(/<[^>]+>/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
   content.push({path:f+':tekst',text:src});
 }

 // Nazwane wyjątki, każdy ograniczony do konkretnego rodzaju zapisu.
 const num=String.raw`[0-9]+(?:[.,][0-9]+)?(?:\s*[–-]\s*[0-9]+(?:[.,][0-9]+)?)?`;
 const unit=String.raw`(?:mmol|µmol|mol|mcg|µg|μg|mg|kg|g|ml|l|mEq|Eq|J|IU|j\.m\.|jm|%|mmHg|kPa|cm|mm|ms|min|s|h|godz\.|amp\.?|ampułk(?:a|i|ę|ach)?|ampułek|tabletk(?:a|i|ę)|tabletek|tabl\.|kropl(?:a|e|i|ami)|kropel|dawk(?:a|i|ę)|dawek|wdech(?:y|ów)?|inhalacj(?:a|e|i))`;
 const quantity=num+String.raw`\s*`+unit+String.raw`(?:\s*/\s*(?:[0-9]+(?:[.,][0-9]+)?\s*)?`+unit+String.raw`(?:\s+mc\.)?)?`;
 const leftQuantity=new RegExp(String.raw`(?:^|[^\p{L}\p{N}])`+quantity+String.raw`\s*$`,'u');
 const rightQuantity=new RegExp(String.raw`^\s*(?:(?:ok\.|około)\s*)?`+quantity+String.raw`(?![\p{L}\p{N}])`,'u');
 const params=String.raw`(?:RR|NIBP|BP|HR|NRS|SpO₂|SpO2|EtCO₂|EtCO2|CRT|GCS|tętno|tętna|ciśnienie|ciśnienia|saturacja|saturacji|oddech|oddechów|częstość oddechów|glikemia|temperatura|temp\.|ból|bólu)`;
 const val=String.raw`[0-9]+(?:[.,][0-9]+)?(?:\s*[/–-]\s*[0-9]+(?:[.,][0-9]+)?)?\s*(?:%|mmHg|mg/dl|mmol/l|°C|/min)?`;
 const paramChain=new RegExp(params+'[\\s:]*(?:' + val + ')(?:(?:\\s*(?:po|przed)\\s+[^.;:!?→]{1,100}?)?\\s*→\\s*(?:' + val + '))*\\s*$','iu');
 const exceptionNames={
  przeliczenie_dawek_i_stężeń:'wyjątek: przeliczenie dawek i stężeń (liczba z jednostką po obu stronach)',
  trend_parametrów:'wyjątek: strzałka trendu parametrów',
  schemat_algorytmu_wiedza:'wyjątek: strzałka w schemacie algorytmu w Wiedzy',
  k12_krok_m3_transport:'wyjątek: kierunki transportu w K12 krok-m3',
  działania_matematyczne:'wyjątek: działania matematyczne i wzory',
  zapis_skal:'wyjątek: zapis skal',
  wzajemna_komunikacja_tytuł_kroku:'wyjątek: ↔ w tytule kroku',
  wzajemna_komunikacja_źródło:'wyjątek: ↔ w nazwie źródła',ścieżka_nawigacji_wiedza:'wyjątek: ścieżka nawigacji w Wiedzy'
 };
 const mathOperator=/(?:[×÷+*−–]|\s[-x]\s|\s*\/\s*)/u;
 // Odcinek po jednej stronie danego znaku równości: do innego „=”, końca zdania lub ;.
 function eqClause(text,index) {
   const before=text.slice(0,index),after=text.slice(index+1);
   const left=before.split(/[=;!?\n]|[.]\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ])|\s[—–]\s/).pop();
   const right=after.split(/[=;!?\n]|[.]\s|[.]$|\s[—–]\s/).shift();
   return {left,right};
 }
 const trimEndParens=x=>x.replace(/[)\s]+$/u,'');
 const numericEnd=/(?:^|[^\p{L}\p{N}])(?:[0-9]+(?:[.,][0-9]+)?|[XYZ])(?:\s*(?:%|mmol|µmol|mcg|µg|μg|mg|kg|g|ml|l|mEq|IU|j\.m\.|mmHg|min|s|h|kropli|krople|kropel)(?:\s*\/\s*(?:[0-9]+\s*)?(?:mcg|µg|mg|kg|g|ml|l|min|h|godz\.?))?)*\s*[)]?\s*$/u;
 const quantityWords=/(?:objętość|objętości|zawartość|stężenie|stężenia|ilość|ilości|masa|masy|dawk[aęiy]|liczba|liczb[ayę]|kropl|czas|iloraz|suma|wynik|niedobór|niedoboru|prędkość|szybkość|przepływ|stężeni|BMI|MAP|QTc|Ciśnienie|SpO)/iu;
 function arithmeticSide(side,which) {
   // Rozważ końcówkę lewej strony / początek prawej, ograniczone przecinkami i dwukropkami.
   let part=which==='left'?side.split(/[:,](?![0-9])|\(/u).pop():side.split(/[:,](?![0-9])/u)[0];
   part=part.replace(/^[\s)]+|[\s.]+$/gu,'').trim();
   if(!part)return false;
   if(which==='left') {
     // Usuń wprowadzenie słowne przed działaniem liczbowym.
     const first=part.search(/(?:^|\s|\()(?:[0-9]|[XYZ](?:%|\s|\/|[×÷+*−-]))/u);
     if(first>0&&!quantityWords.test(part.slice(0,first)))part=part.slice(first).trim();
   }
   // Operator musi mieć argumenty po obu stronach.
   const tokens=part.split(/\s+/u);
   const op=/(?:[×÷+*−])|\s[-x]\s|\s\/\s|\S\s*\/\s*\S/u;
   if(!op.test(part))return false;
   if(/(?:^|\s)(?:błąd|błędem|niekrytyczny|krytyczny|oznacza|jest)(?:\s|$)/iu.test(part))return false;
   const hasNumber=/(?:^|[^\p{L}])(?:[0-9]+|[XYZ])(?:[^\p{L}]|$)/u.test(part);
   const writtenDivision=/\d[\d.,]*\s*[/×÷+*−-]\s*\d/.test(part)||part.includes('×')||part.includes('÷');
   if(writtenDivision)return hasNumber||quantityWords.test(part);
   if(/[0-9]\s*[+−*]\s*[0-9(]/u.test(part))return true;
   if(/\s[-+]\s/.test(part)&&hasNumber)return true;
   // Wzory słowne: wielkości fizyczne połączone operatorem.
   if(quantityWords.test(part)&&/\s[/]\s/.test(part))return true;
   return false;
 }
 const Lformula=l=>/(?:wzór|wzoru|:)\s*(?:\p{L}|\p{N}|[₀-₉])+\s*\((?:mmol|mg|ml|µg|g|%)\)\s*$/iu.test(l);
 function valueSide(side,which) {
   if(which==='left') {
     const l=trimEndParens(side);
     if(numericEnd.test(l))return true;
     const formula=Lformula(side.trim());
     if(formula)return true;
     const tail=l.split(/[:,](?![0-9])|\(/u).pop().trim();
     return tail.length>0&&tail.length<=45&&quantityWords.test(tail)&&tail.split(/\s+/).length<=5;
   }
   const r=side.trim();
   return /^(?:(?:ok\.|około)\s*)?(?:[−-]?\d|[XYZ](?![\p{L}]))/u.test(r)||quantityWords.test(r.split(/\s+/u).slice(0,2).join(' '));
 }
 const scaleName=/(?:GCS|Glasgow|NRS|VAS|AVPU|RASS|APGAR|Apgar|NIHSS|AIS|RTS|mRS|Rankin|NYHA|Borg|skal(?:a|i|ę|e|ą|ach|om|y))/iu;

 function exceptionFor(h) {
  const left=h.text.slice(0,h.index),right=h.text.slice(h.index+h.symbol.length);
  if(h.symbol==='='){

    const {left:L,right:R}=eqClause(h.text,h.index);
    const rightTrim=R.trim();
    // Skale: składowe GCS albo ocena punktowa w kontekście nazwanej skali.
    if(/(?:^|[^\p{L}])E\s*[1-4]\s*[+,]?\s*V\s*[1-5T]\s*[+,]?\s*M\s*[1-6]\s*$/iu.test(L)&&/^[\d]/u.test(rightTrim))return 'zapis_skal';
    const context=h.text.slice(Math.max(0,h.index-160),h.index);
    if(scaleName.test(context)) {
      const score=/(?:^|[\s(,:;])(?:(?:GCS|NRS|VAS|RASS|AVPU|APGAR|Apgar)\s*:?\s*)?(?:[0-9]{1,2}(?:\s*[–-]\s*[0-9]{1,2})?\s*(?:pkt|punkt(?:y|ów)?)?|[AVPU])\s*$/u.test(L);
      const leftEnd=L.trim();
      const singleLetter=/[AVPU]$/u.test(leftEnd)&&/\bAVPU\b/iu.test(context);
      const numericScore=/(?:^|[\s(,:;])[0-9]{1,2}(?:\s*[–-]\s*[0-9]{1,2})?\s*(?:pkt\.?|punkt(?:y|ów)?)?\s*$/u.test(L);
      const namedScore=/(?:GCS|NRS|VAS|RASS|APGAR|Apgar|AVPU)\s*:?\s*(?:[0-9]{1,2}|[AVPU])?\s*$/u.test(L);
      if((score&&(numericScore||namedScore||singleLetter))&&rightTrim&&!/błąd|błędem/iu.test(rightTrim))return 'zapis_skal';
    }
    // Działania matematyczne i wzory: co najmniej jedna strona zawiera operator arytmetyczny,
    // a druga jest liczbą, wielkością, zmienną albo kolejnym działaniem.
    if((arithmeticSide(L,'left')&&(arithmeticSide(R,'right')||valueSide(R,'right')))||
       (arithmeticSide(R,'right')&&(arithmeticSide(L,'left')||valueSide(L,'left'))))return 'działania_matematyczne';

    // Rozszerzone przeliczenia stężeń i rozcieńczeń.
    const ratio=/(?:^|[^\p{L}\p{N}])[0-9]+\s*:\s*[0-9]+(?:[  ][0-9]{3})?\s*$/u;
    const mixture=/[0-9]+(?:[.,][0-9]+)?\s*(?:mg|g|µg|mcg|mmol|ml|j\.m\.|IU)\s+(?:w|na|do)\s+[0-9]/iu;
    const lastL=L.split(/[;(]|,(?![0-9])/u).pop();
    const lastChain=lastL.includes('=')?lastL:lastL;
    const rightQuantityOrRatio=rightQuantity.test(R)||rightQuantity.test(R.replace(/^\s*[0-9]+(?:[.,][0-9]+)?\s*[–-]\s*(?=[0-9])/u,''))||/^\s*[0-9]+\s*:\s*[0-9]+/u.test(R);
    if(rightQuantityOrRatio&&ratio.test(L))return 'przeliczenie_dawek_i_stężeń';
    if(rightQuantityOrRatio&&mixture.test(lastChain)&&lastChain.length<=140&&!/błąd/iu.test(lastChain))return 'przeliczenie_dawek_i_stężeń';
    if(/^\s*[0-9]+(?:[.,][0-9]+)?\s*(?:mg|g|µg|mcg|mmol|ml)\s+(?:w|na)\s+[0-9]/iu.test(R)&&leftQuantity.test(L))return 'przeliczenie_dawek_i_stężeń';
 return leftQuantity.test(left)&&rightQuantity.test(right)?'przeliczenie_dawek_i_stężeń':'';
 }
  if(h.symbol==='→') {
   if(h.card==='K12'&&/^nodes\.krok-m3\.options\.[0-9]+\.label$/.test(h.field)&&h.sourceMatches)return 'k12_krok_m3_transport';
   if(h.diagram)return 'schemat_algorytmu_wiedza';
   const next=new RegExp('^\\s*'+val.replace('[0-9]','[0-9]'),'u');
   if(next.test(right)&&!/^\s*[0-9]+(?:[.,][0-9]+)?\s*(?:mg|µg|mcg|g|ml)(?=$|[^\p{L}])/u.test(right)&&paramChain.test(left)&&!/(?:mg|µg|mcg|\bg|\bml)\s*$/u.test(left))return 'trend_parametrów';
   if(/AVPU[\s:]*(?:[AVPU]\s*→\s*)*[AVPU]?\s*$/u.test(left)&&/^\s*[AVPU]\b/u.test(right))return 'trend_parametrów';
  }
  if(h.symbol==='↔'&&h.sourceMatches) {
   const field=(h.sourceField||h.field||'');
   const parts=field.split('.');
   const last=parts.filter(x=>!/^[0-9]+$/.test(x)).pop()||'';
   if(/^nodes\.[^.]+\.stepTitle$/.test(field))return 'wzajemna_komunikacja_tytuł_kroku';
   if(/^(?:source|sources|sourceName|sourceTitle|citation)$/.test(last)||(parts.length>=3&&parts.includes('sources')&&parts[-3]==='sources'&&['title','name','label'].includes(last)))return 'wzajemna_komunikacja_źródło';
  }
  if(h.symbol==='→'&&h.sourceMatches) {
   const parts=(h.sourceField||h.field||'').split('.');
   const n=parts.length;
   const citation=n>=3&&parts[n-3]==='sources'&&/^[0-9]+$/.test(parts[n-2])&&parts[n-1]==='citation';
   const module=parts[n-1]==='module';
   const similar=(n>=2&&parts[n-2]==='schemaNotes'&&parts[n-1]==='similarSymptoms')||(n>=3&&/^[0-9]+$/.test(parts[n-1])&&parts[n-3]==='schemaNotes'&&parts[n-2]==='similarSymptoms');
   const allowedFile=/^content[/](badania-wiedza|ekg-wiedza)(-v[0-9]+([.][0-9]+)*)?[.]json$/.test(h.file||'');
   const navigationPath=/(?:^|[^\p{L}\p{N}])Wiedza\s*$/u.test(h.text.slice(0,h.index))&&/^\s+\p{Lu}/u.test(h.text.slice(h.index+1));
   if(allowedFile&&(citation||module||similar)&&navigationPath)return 'ścieżka_nawigacji_wiedza';
  }
  if((h.symbol==='↑'||h.symbol==='↓')&&h.monitor)return 'trend_parametrów';
  return '';
 }
 const sourceCache=new WeakMap();
 const commonEnd=(a,b)=>{let n=0;while(n<a.length&&n<b.length&&a[a.length-1-n]===b[b.length-1-n])n++;return n;};
 const commonStart=(a,b)=>{let n=0;while(n<a.length&&n<b.length&&a[n]===b[n])n++;return n;};
 const symbolRe=/[=→←↑↓⇒⇐↔⟶➜➝➔↗↘↙↖➡⬅]|->|=>/g;
 const jsonIndex=json('scenarios/index.json').scenarios;
 content.push(...jsonIndex.map((entry,i)=>({path:'scenarios/index.json:scenarios.'+i+'.title',text:entry.title})));
 function classifyOccurrence(h,sources,card) {
  const sym=h.symbol;
  if(!sourceCache.has(sources))sourceCache.set(sources,sources.map(s=>({...s,text:normalize(s.text)})).filter(s=>/[ =→←↑↓⇒⇐↔⟶➜➝➔↗↘↙↖➡⬅-]/u.test(s.text)&&/[=→←↑↓⇒⇐↔⟶➜➝➔↗↘↙↖➡⬅]|->|=>/u.test(s.text)));
  const left=h.text.slice(Math.max(0,h.index-60),h.index);
  const right=h.text.slice(h.index+sym.length,h.index+sym.length+60);
  const step=(h.step||'').split('/')[0];
  let best=null,bestScore=-1;
  for(const s of sourceCache.get(sources)) {
   let from=0,i;
   while((i=s.text.indexOf(sym,from))!==-1) {
    from=i+sym.length;
    const l=commonEnd(left,s.text.slice(Math.max(0,i-60),i));
    const rr=commonStart(right,s.text.slice(i+sym.length,i+sym.length+60));
    if(l+rr<5&&s.text!==h.text)continue;
    const parts=s.path.split('.').filter(k=>!/^[0-9]+$/.test(k));
    const internal=parts.some(k=>internalKey.test(k));
    const sameStep=step&&s.path.startsWith('nodes.'+step+'.');
    const score=l+rr+(s.text===h.text?8:0)+(sameStep?4:0)-(internal?30:0);
    if(score>bestScore){bestScore=score;best={s,i};}
   }
  }
  const sourceText=best?best.s.text:h.text;
  const sourceIndex=best?best.i:h.index;
  const field=best?best.s.path:'';
  const m=jsonIndex.find(entry=>(/^[0-9][0-9]-/.test(entry.file)?'K'+entry.file.slice(0,2):entry.id)===card);
  let file=card&&m?'scenarios/'+m.file:'';
  let localField=field;
  if(!card&&field){const ci=field.indexOf(':');file=field.slice(0,ci);localField=field.slice(ci+1);}
  const start=Math.max(0,sourceIndex-90),end=Math.min(sourceText.length,sourceIndex+sym.length+90);
  const fragment=(start?'…':'')+sourceText.slice(start,end)+(end<sourceText.length?'…':'');
  const c={...h,card:card||file||'interfejs',file,node:field.match(/^nodes\.([^.]+)/)?.[1]||(card?step:(h.step||'')),field:localField,sourceMatches:Boolean(best),fragment,sourceIndex};
  c.exception=exceptionFor(c);
  return c;
 }
 function collect(card,results,sources) {
  const errs=[];
  for(const r of results) {
   counts[r.screen]=(counts[r.screen]||0)+1;
   if(r.error||r.missing)errs.push(r.screen+'/'+r.step+': '+(r.error||'brak ekranu'));
   for(const hit of r.hits)for(const o of hit.occurrences||[]) {
    const c=classifyOccurrence({...hit,...o,step:r.step,screen:r.screen},sources,card);
    let category='dla House’a';
    if(c.exception)category='wyjątek';
    else if(c.navigation&&!c.sourceMatches)category='nawigacja';
    else if(c.symbol!=='='&&c.symbol!=='→'&&c.symbol!=='->'&&c.symbol!=='=>')category='inne strzałki';
    const key=JSON.stringify([category,c.card,c.file,c.field||c.fragment,c.sourceMatches?c.sourceIndex:c.symbol,c.symbol]);
    if(hits.has(key)) {
      const old=hits.get(key);
      if(!old.screens.includes(r.screen))old.screens.push(r.screen);
    } else hits.set(key,{category,exception:c.exception,card:c.card,file:c.file,step:c.node,field:c.field||'(interfejs'+(c.testid?': '+c.testid:'')+')',symbol:c.symbol,fragment:c.fragment,screens:[r.screen]});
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
const probe=(text,extra={})=>{const m=[...text.matchAll(/[=→]/gu)][0];return exceptionFor({text,index:m.index,symbol:m[0],...extra});};
const probes=[
 ['1 ml = 1 mmol',{},'przeliczenie_dawek_i_stężeń'],
 ['NRS 9→3',{},'trend_parametrów'],
 ['RR 84/52 → 88/54 mmHg',{},'trend_parametrów'],
 ['RR 84/52 → 88/54 po pierwszym bolusie → 100/64 mmHg',{},'trend_parametrów'],
 ['AVPU = P',{},''],
 ['brak oddechu = błąd',{},''],
 ['brak oddechu → Czarny',{},''],
 ['6 mg → 12 mg',{},''],
 ['dzieci → Centrum Urazowe',{card:'K12',field:'nodes.krok-m3.options.0.label',sourceMatches:true},'k12_krok_m3_transport'],
 ['dzieci → Centrum Urazowe',{card:'K12',field:'nodes.krok-m2.options.0.label',sourceMatches:true},''],
 ['dzieci → Centrum Urazowe',{diagram:true},'schemat_algorytmu_wiedza'],
 ['dzieci = Centrum Urazowe',{diagram:true},''],
 ['16 / 0,2 = 80 ml',{},'działania_matematyczne'],
 ['X% = X × 10 mg/ml',{},'działania_matematyczne'],
 ['Zawartość opakowania = stężenie × objętość opakowania.',{},'działania_matematyczne'],
 ['E2 V2 M4 = 8',{},'zapis_skal'],
 ['NRS (0 = brak bólu)',{},'zapis_skal'],
 ['1:1000 = 1 g w 1000 ml',{},'przeliczenie_dawek_i_stężeń'],
 ['X = błąd krytyczny',{},''],
 ['Brak tętna = błąd krytyczny',{},''],
 ['Pominięcie dawki 1 mg = błąd krytyczny',{},''],
 ['Czerwony = natychmiastowy transport',{},''],
];
for(const [field,want] of [
 ['nodes.krok-m2.stepTitle','wzajemna_komunikacja_tytuł_kroku'],
 ['nodes.krok-m2.options.3.source','wzajemna_komunikacja_źródło'],
 ['sources.8.citation','wzajemna_komunikacja_źródło'],
 ['nodes.krok-m2.explanation',''],
 ['nodes.krok-m2.options.0.label','']
]) {
 const text='KAM ↔ Dyspozytor Medyczny';
 const got=exceptionFor({text,index:text.indexOf('↔'),symbol:'↔',field,sourceMatches:true});
 check('reguła wyjątku ↔: '+field,got===want,JSON.stringify({got,want}));
}
{
 const B='content/badania-wiedza-v1.1.json',E='content/ekg-wiedza-v1.1.json',Y='ścieżka_nawigacji_wiedza';
 for(const [file,field,text,want] of [
 [B,'sources.8.citation','ZRM Trener — Wiedza → Objawy kliniczne',Y],
 [E,'sources.6.citation','ZRM Trener — Wiedza → Objawy kliniczne',Y],
 [B,'module','Wiedza → Badania',Y],
 [E,'module','Wiedza → EKG',Y],
 [B,'schemaNotes.similarSymptoms','Wiedza → Objawy',Y],
 [E,'schemaNotes.similarSymptoms','Wiedza → Objawy',Y],
 [B,'description','Wiedza → Objawy',''],
 [E,'sources.6.citationNote','Wiedza → Objawy',''],
 [B,'sources.8.title','Wiedza → Objawy',''],
 [fs.readFileSync(root + "/js/config.js", "utf8").match(/export const NAUKA_FILE = "[.][/]([^"]+)"/)[1],'sources.8.citation','Wiedza → Objawy',''],
 ['content/jednostki-i-stezenia-v1.1.json','module','Wiedza → Leki',''],
 [B,'module','brak oddechu → Czarny',''],
 [B,'module','Wiedza -> Badania',''],
 [B,'module','Wiedza → 6 mg',''],
 [B,'module','Wiedza = Badania','']
 ]) {
  const m=[...text.matchAll(/→|->|=/gu)][0];
  const got=exceptionFor({text,index:m.index,symbol:m[0],file,field,sourceMatches:true});
  check('reguła ścieżki nawigacji: '+file+' '+field+' '+text,got===want,JSON.stringify({got,want}));
 }
 const text='Wiedza → Badania';
 check('reguła ścieżki nawigacji: wymagane dopasowanie do źródła',exceptionFor({text,index:text.indexOf('→'),symbol:'→',file:B,field:'module',sourceMatches:false})==='');
}
for(const [text,extra,want] of probes){const got=probe(text,extra);check('reguła wyjątku: '+text,got===want,JSON.stringify({got,want}));}

 check('brak błędów JS',errors.length===0,errors.join(' | '));
}catch(e){fail++;console.error('FAIL: wyjątek',e);}
finally{await browser?.close();server.close();}

const all=[...hits.values()];
const cards=json("scenarios/index.json").scenarios;
const house=all.filter(h=>h.category==='dla House’a');
const allowed=all.filter(h=>h.category==='wyjątek');
const navigation=all.filter(h=>h.category==='nawigacja');
const other=all.filter(h=>h.category==='inne strzałki');
for(const h of house)console.log('DLA HOUSE’A: '+JSON.stringify({card:h.card,file:h.file,step:h.step,field:h.field,symbol:h.symbol,fragment:h.fragment}));
const exceptionCounts=Object.fromEntries(['przeliczenie_dawek_i_stężeń','trend_parametrów','schemat_algorytmu_wiedza','k12_krok_m3_transport','działania_matematyczne','zapis_skal','wzajemna_komunikacja_tytuł_kroku','wzajemna_komunikacja_źródło','ścieżka_nawigacji_wiedza'].map(k=>[k,allowed.filter(h=>h.exception===k).length]));
console.log('WYJĄTKI: '+JSON.stringify(exceptionCounts));
console.log('NAWIGACJA: '+navigation.length+'; INNE STRZAŁKI: '+other.length);
for(const m of cards) {
 const c=/^[0-9][0-9]-/.test(m.file)?'K'+m.file.slice(0,2):m.id;
 const list=house.filter(h=>h.file==='scenarios/'+m.file||h.card===c);
 check(c+': treść widoczna dla ucznia bez niedozwolonych strzałek i znaku =',list.length===0,list.length+' miejsc');
}
const learning=house.filter(h=>h.file.startsWith('content/')||h.file==='scenarios/index.json');
check('Nauka i Wiedza: treść widoczna dla ucznia bez niedozwolonych strzałek i znaku =',learning.length===0,learning.length+' miejsc');
const ui=house.filter(h=>!h.file);
check('UI: komunikaty interfejsu bez niedozwolonych strzałek i znaku =',ui.length===0,ui.length+' miejsc');

for(const screen of ['briefing','kroki','torba','szczegóły leku','omówienie','karta wiarygodności'])
 check('sprawdzono ekran: '+screen,counts[screen]>0);
if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify({counts,exceptionCounts,house,allowed,navigation,other},null,2));
if(process.env.HOUSE_OUT) {
 const cell=v=>String(v??'').split('|').join('/').split('\n').join(' ')||'—';
 fs.writeFileSync(process.env.HOUSE_OUT,[
 '# Lista dla House’a — pozostałe „=” i „→” (0.8.5-92)','',
 'Liczba pozycji: '+house.length+'. Każdy wiersz to jedno wystąpienie znaku.','',
 '| Nr | Karta albo plik | Krok | Pole | Fragment tekstu |',
 '|---:|---|---|---|---|',
 ...house.map((h,i)=>'| '+(i+1)+' | '+cell(h.card)+' | '+cell(h.step)+' | '+cell(h.field)+' | '+cell(h.fragment)+' |'),''
 ].join('\n'));
}
console.log('EKRANY: '+JSON.stringify(counts));
console.log('DLA HOUSE’A RAZEM: '+house.length);
console.log('WYNIK: '+pass+' PASS, '+fail+' FAIL');
process.exitCode=fail?1:0;
