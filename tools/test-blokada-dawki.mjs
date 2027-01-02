/** Blokada leku bez dawki: wszystkie podkroki w przeglądarce. */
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
import {pathToFileURL as toUrl} from 'node:url';
const {createEngine}=await import(toUrl(path.join(root,'js/engine.js')));
const {needsDose}=await import(toUrl(path.join(root,'js/interactive.js')));

function initial(sc,nid){
 const clock={t:100000};
 const n=sc.nodes[nid];
 if(n.timeLimitSec==null&&typeof n.timeLimitProposalSec==='number'){n.timeLimitSec=n.timeLimitProposalSec;n.timeLimitMissing=false;}
 let e=createEngine(sc,{now:()=>clock.t,variant:'A'});e.start();
 const saved=e.serialize();saved.nodeId=nid;
 if(saved.ext)saved.ext.stage=0;
 return {saved,clock};
}
const good=o=>o&&(o.correct===true||o.grade==='poprawna');
const exceptions=new Set(['09/krok-3/lp-06','09/krok-3/lp-24','10/krok-2/lp-24','10/krok-2/lp-30']);
let browser;
let total=0, incorrect=0;
try{
 browser=await pw.chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 const page=await ctx.newPage();
 const errors=[];
 page.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status()+' '+r.url());});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(BASE);
 await page.evaluate(async base=>{
   const [amp,eng,steps]=await Promise.all([
     import(base+'js/screens/ampularium.js'),import(base+'js/engine.js'),import(base+'js/screens/steps.js')
   ]);
   await amp.loadGrafika(base+'scenarios/grafika/');
   const cache=new Map();
   window.mountDrug=async function({file,nid,saved,fallback=false}){
     if(!cache.has(file))cache.set(file,await(await fetch(base+'scenarios/'+file)).json());
     const sc=cache.get(file),node=sc.nodes[nid];
     const clock={t:100000};
     const e=eng.createEngine(sc,{now:()=>clock.t,variant:'A',restore:structuredClone(saved)});
     e.resume();
     let view;
     const api={
       act(fn){fn(e);view?.refresh(e.getSnapshot());},
       finish(){e.finishStep();view?.refresh(e.getSnapshot());return true;}
     };
     view=(fallback?steps.renderBagFallback:null);
     view=fallback?window.renderFallback?.():null;
     view=steps.renderStep(node,e.getSnapshot(),api,sc);
     document.body.replaceChildren(view.el);
     document.body.style.cssText='margin:0;padding:0 12px;background:var(--surface);color:var(--on-surface)';
     const find=id=>[...view.el.querySelectorAll('[data-testid]')].find(x=>x.dataset.testid===id);
     window.currentDrug={e,view,find,node};
     return true;
   };
 },BASE);

 const cards=json('scenarios/index.json').scenarios.slice(0,12);
 for(const m of cards){
   const sc=json('scenarios/'+m.file),c=m.file.slice(0,2);
   for(const [nid,n] of Object.entries(sc.nodes)){
     if(n.type!=='drugSelection')continue;
     const {saved}=initial(sc,nid);
     const results=await page.evaluate(async({file,nid,saved})=>{
       const out=[],k02=[];
       await window.mountDrug({file,nid,saved});
       const items=window.currentDrug.node.items||[];
       for(const it of items){
         await window.mountDrug({file,nid,saved});
         const t=window.currentDrug,{e,find}=t;
         const problems=[];
         const ok=(v,msg)=>{if(!v)problems.push(msg);};
         const click=id=>{const x=find(id);if(!x){problems.push('brak elementu '+id);return false;}x.click();return true;};
         const finish=()=>[...t.view.el.querySelectorAll('[data-testid=finish-step]')].at(-1);
         const note=()=>find('dose-pending');
         const work=()=>e.serialize().ext.work.drugs;
         const visibleDrug=Boolean(find('drug-'+it.id));
         if(!visibleDrug&&it.neutral){e.pickDrug(it.id);t.view.refresh(e.getSnapshot());}
         else click('drug-'+it.id);
         const hasDose=!it.doseStepPending&&Boolean(it.doseStep?.options?.length);
         let finished=e.serialize();
         if(!hasDose&&it.setsVariant){
           ok(finished.history.length===0,'lek zmieniający wariant zakończył krok przed zatwierdzeniem');
           click('drugs-next');
           finish()?.click();
           finished=e.serialize();
           ok(finished.history.length===1,'lek zmieniający wariant: zatwierdzenie nie zakończyło kroku');
           ok(finished.history[0]?.details?.given?.some(g=>g.id===it.id),'lek zmieniający wariant nie został podany');
           out.push({id:it.id,hasDose,problems});continue;
         }
         click('drugs-next');
         if(hasDose){
           const f=finish(),nt=note();
           const nd=f?.getAttribute('aria-describedby'),desc=nd?document.getElementById(nd):null;
           ok(f?.getAttribute('aria-disabled')==='true','przycisk nie ma aria-disabled');
           ok(nt&&!nt.hidden,'brak komunikatu');
           ok(desc&&desc.textContent.includes(it.name||it.label),'komunikat lub opis nie zawiera nazwy leku');
           ok(Boolean(desc?.getAttribute('role')==='status'||desc?.closest('[role=status]')),'komunikat nie jest obszarem statusu');
           f?.click();
           ok(e.serialize().history.length===0,'zablokowany przycisk zakończył krok');
           e.finishStep();
           ok(e.serialize().history.length===0,'silnik pozwolił zakończyć krok bez dawki');
           const box=find('dose-'+it.id);
           if(file.startsWith('02-')&&nid==='krok-3'){
             const shape=x=>{
               const children=[];
               for(const y of x.children){
                 const option=y.classList.contains('ix-btn');
                 if(!option)children.push(shape(y));
                 else if(children.at(-1)!=='option')children.push('option');
               }
               return x.tagName.toLowerCase()+'['+x.className+']('+children.join(',')+')';
             };
             ok(box?.querySelectorAll('.ix-btn').length===it.doseStep.options.length,'liczba wyświetlonych opcji różni się od karty');
             k02.push({id:it.id,box:box?shape(box):null,attrs:[...(box?.attributes||[])].map(a=>a.name).sort().join(','),message:nt?[...nt.children].map(x=>x.tagName).join(','):null});
           }
           click('drug-undo-'+it.id);
           ok(!work().some(d=>d.itemId===it.id),'cofnięcie nie usunęło leku');
           ok(finish()?.getAttribute('aria-disabled')==='false'&&note()?.hidden,'po cofnięciu blokada pozostała');
           click('drugs-back');
           if(visibleDrug)click('drug-'+it.id);else{e.pickDrug(it.id);t.view.refresh(e.getSnapshot());}
           click('drugs-next');
           const dose=it.doseStep.options.find(o=>o.correct===true||o.grade==='poprawna')||it.doseStep.options[0];
           click('dose-'+it.id+'-'+dose.id);
           ok(work().find(d=>d.itemId===it.id)?.doseId===dose.id,'dawka nie została wybrana');
           ok(finish()?.getAttribute('aria-disabled')==='false'&&note()?.hidden,'po wyborze dawki blokada pozostała');
           finish()?.click();
           const end=e.serialize(),step=end.history[0];
           ok(end.history.length===1,'krok nie zakończył się po wyborze dawki');
           ok(step?.details?.given?.some(g=>g.id===it.id&&g.dose===dose.label),'wybrana dawka nie została zapisana');
           out.push({id:it.id,hasDose,correct:Boolean(it.correct),problems});
         }else{
           ok(work().some(d=>d.itemId===it.id),'lek bez podkroku nie został wybrany');
           ok(finish()?.getAttribute('aria-disabled')==='false'&&note()?.hidden,'lek bez podkroku blokuje zakończenie');
           finish()?.click();
           const end=e.serialize();
           ok(end.history.length===1,'krok bez podkroku nie zakończył się');
           ok(end.history[0]?.details?.given?.some(g=>g.id===it.id),'lek bez podkroku nie liczy się jako podany');
           out.push({id:it.id,hasDose,problems});
         }
       }
       return {out,k02};
     },{file:m.file,nid,saved});
     for(const r of results.out){
       const key=c+'/'+nid+'/'+r.id;
       if(r.hasDose){total++;if(!r.correct)incorrect++;}
       else check(key+': oczekiwana pozycja bez podkroku',exceptions.has(key));
       check(key+(r.hasDose?': blokada, cofnięcie, wybór dawki i zakończenie':': lek bez podkroku podany'),r.problems.length===0,r.problems.join('; '));
     }
     if(c==='02'&&nid==='krok-3'){
       for(const k of ['box','attrs','message']){
         check('K02 krok 3: jednakowa struktura podkroków '+k,results.k02.length===6&&new Set(results.k02.map(x=>JSON.stringify(x[k]))).size===1,JSON.stringify(results.k02));
       }
     }
     const two=n.items.filter(it=>needsDose(it)&&!it.neutral).slice(0,2);
     // Build 94: K07 krok-7 ma selection.maxItems 1, więc dwóch leków nie da się wybrać naraz.
     if(two.length===2 && n.selection?.maxItems !== 1){
       const multi=await page.evaluate(async({file,nid,saved,ids})=>{
         await window.mountDrug({file,nid,saved});
         const {e,view,find,node}=window.currentDrug;
         for(const id of ids)e.pickDrug(id);
         view.refresh(e.getSnapshot());find('drugs-next').click();
         const f=[...view.el.querySelectorAll('[data-testid=finish-step]')].at(-1);
         const names=ids.map(id=>{const it=node.items.find(i=>i.id===id);return it.name||it.label;});
         const both=names.every(n=>find('dose-pending').textContent.includes(n));
         const first=node.items.find(i=>i.id===ids[0]);
         find('dose-'+first.id+'-'+first.doseStep.options[0].id).click();
         const one=f.getAttribute('aria-disabled')==='true'&&find('dose-pending').querySelectorAll('li').length===1;
         find('drug-undo-'+ids[1]).click();
         return {both,one,done:f.getAttribute('aria-disabled')==='false'};
       },{file:m.file,nid,saved,ids:two.map(i=>i.id)});
       check(c+'/'+nid+': kilka leków bez dawki',multi.both&&multi.one&&multi.done,JSON.stringify(multi));
     }
   }
 }
 // Build 94: K09 lp-06 ma podkrok dawki od v5.22 (pozycja poprawna), więc podkroków jest 251.
 check('liczba podkroków: 203 pozycje nieoznaczone jako poprawne i 48 poprawnych',total===251&&incorrect===203,total+' / '+incorrect);
 check('brak błędów JS',errors.length===0,errors.join(' | '));
}catch(e){fail++;console.error('FAIL: wyjątek',e);}
finally{await browser?.close();server.close();}
console.log('Podkroki dawki sprawdzone w E2E: '+total+', w tym pozycje nieoznaczone jako poprawne: '+incorrect+'.');
console.log('WYNIK: '+pass+' PASS, '+fail+' FAIL');
process.exitCode=fail?1:0;
