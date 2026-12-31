
// Build 95: K03 dostaje w paramSchema glikemię. Dopóki nie jest zmierzona, stary silnik jej nie miał.
// Porównanie pomija wyłącznie ten dodatkowy, niezmierzony klucz. Zmierzona glikemia nadal musi się zgadzać.
function dropUnmeasuredGlycemia(oldR, newR) {
  for (const side of [oldR, newR]) {
    if (!side || typeof side !== 'object') continue;
  }
  const op = oldR && oldR.params;
  const np = newR && newR.params;
  if (!op || !np || typeof op !== 'object' || typeof np !== 'object') return;
  if (!('glikemia' in op) && np.glikemia && np.glikemia.measured === false) delete np.glikemia;
}
/**
 * Porównanie kar za złe leki: stary silnik -81 ze starymi kartami i nowy silnik z nowymi kartami.
 * OLD_ROOT=/workspace/zrm-trener/pwa-build-testowy-81 node tools/test-porownanie-dawki.mjs [katalog-aplikacji]
 */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const root=path.resolve(process.argv[2]||repo);
const oldRoot=path.resolve(process.env.OLD_ROOT||path.join(root,"..","pwa-build-testowy-81"));
async function engine(r) {
 return {
  root:r,
  ...(await import(pathToFileURL(path.join(r,"js/engine.js")))),
  ix:await import(pathToFileURL(path.join(r,"js/interactive.js"))),
 };
}
const OLD=await engine(oldRoot), NEW=await engine(root);
const read=(r,f)=>JSON.parse(fs.readFileSync(path.join(r,f),"utf8"));
let pass=0,fail=0;
function check(name,ok,detail="") {
 if(ok)pass++;else fail++;
 if(!ok||process.env.VERBOSE)console.log((ok?"PASS: ":"FAIL: ")+name+(ok?"":" -> "+JSON.stringify(detail)));
}
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const good=o=>o&&(o.correct===true||o.grade==="poprawna");
const oldIndex=read(oldRoot,"scenarios/index.json").scenarios;
const newIndex=read(root,"scenarios/index.json").scenarios;

function prepare(E,file,nid,variant) {
 const sc=E.cards[file];
 const n=sc.nodes[nid];
 const clock={t:100000};
 const cacheKey=file+"/"+nid+"/"+variant;
 E.cache[cacheKey]??=(()=>{
   const e=E.createEngine(sc,{now:()=>clock.t,variant});e.start();
   const s=e.serialize();s.nodeId=nid;
   if(s.ext){
    s.ext.stage=0;
    s.ext.patient=Object.fromEntries((sc.paramSchema||[]).map(p=>[p.id,(n.paramsByVariant?.[variant]?.[p.id]||n.params?.[p.id])]).filter(([,v])=>v).map(([k,v])=>[k,typeof v==="object"?{...v}:{value:String(v),trend:"none"}]));
   }
   return s;
 })();
 const e=E.createEngine(sc,{now:()=>clock.t,variant,restore:structuredClone(E.cache[cacheKey])});
 e.resume();
 return {e,clock,n,sc,E};
}
function doseOf(E,it) {
 if(!E.ix.needsDose(it))return null;
 return (it.doseStep.options.find(good)||it.doseStep.options[0]).id;
}
function give(P,it,doseId=undefined) {
 P.e.pickDrug(it.id);
 const d=doseId===undefined?doseOf(P.E,it):doseId;
 if(d!=null)P.e.pickDose(it.id,d);
}
function result(P) {
 const s=P.e.serialize(),v=P.e.getSnapshot();
 const h=s.history.at(-1)||{};
 const debrief={explanation:h.explanation,errors:h.errors,criticalExplain:h.criticalExplain,groups:h.groups};
 if(!["debrief"].includes(v.phase))P.e.abort();
 const d=P.e.getSnapshot();
 return {
  stageDelta:h.stageDelta??null,
  params:v.params,
  criticalOutcome:h.criticalOutcome??null,
  end:{phase:v.phase,nodeId:v.nodeId,arrested:v.arrested,criticalEnded:v.criticalEnded,stage:v.stage},
  points:{points:h.points,timeBonus:h.timeBonus,score:v.score,maxScore:v.maxScore},
  debrief:{...debrief,critical:h.critical,correct:h.correct,passed:d.passed,score:d.score}
 };
}
// Build 86: dopuszczamy wyłącznie zmienione teksty wyjaśnień i źródeł z zatwierdzonych kart.
const approved86=new Map();
{
 const manifest=read(root,'tools/md5-0.8.5-95.json');
 for(const m of manifest.files) {
  const buf=fs.readFileSync(path.join(root,m.new));
  const md5=crypto.createHash('md5').update(buf).digest('hex');
  check('MD5 zatwierdzonej karty '+m.new,md5===m.md5,md5);
  const before=read(root,m.old),after=JSON.parse(buf);
  const map=new Map();
  const walk=(a,b,k='')=>{
   if(typeof a==='string'&&typeof b==='string') {
    if(a!==b&&['source','explanation'].includes(k)){if(!map.has(a))map.set(a,new Set());map.get(a).add(b);}
   } else if(a&&b&&typeof a==='object'&&typeof b==='object') {
    for(const key of new Set([...Object.keys(a),...Object.keys(b)])) {
      if(a[key]===undefined&&k!==''&&key==='explanation'&&typeof b[key]==='string') {
        if(!map.has(''))map.set('',new Set());map.get('').add(b[key]);
      } else walk(a[key],b[key],key);
    }
   }
  };
  walk(before,after);
  for(const [nid,n] of Object.entries(after.nodes)) {
   const old=before.nodes[nid];
   if(old&&typeof old.explanation!=='string'&&typeof n.explanation==='string') {
    if(!map.has(''))map.set('',new Set());map.get('').add(n.explanation);
   }
  }
  approved86.set(m.new.slice('scenarios/'.length),map);
 }
}
const short86='ERC i PRC nie zatwierdziły tego materiału';
const long86='ERC i Polska Rada Resuscytacji (PRC) nie zatwierdziły tego materiału';
function allowApproved86(oldResult,newResult,file) {
 const map=approved86.get(file);
 if(!map)return;
  const allowed=(a,b)=>{
   // Build 87: House dopisał wyjaśnienie braku leku; brak wcześniejszego tekstu traktujemy jak pusty.
   if(a===undefined&&typeof b==='string'&&map.get('')?.has(b))return true;
   if(typeof a!=='string'||typeof b!=='string'||a===b)return false;
   if(map.get(a)?.has(b)||map.get(a.replaceAll(short86,long86))?.has(b))return true;
   const an=a.replaceAll(short86,long86);
   for(const [before,nexts] of map) {
    if(before&&before.replaceAll(short86,long86)===an&&nexts.has(b))return true;
   }
   // Silnik łączy kilka źródeł w jeden tekst. Każda zastąpiona część musi pochodzić z zatwierdzonej zmiany.
   let combined=a.replaceAll(short86,long86);
   for(const [before,nexts] of [...map].sort((x,y)=>y[0].length-x[0].length)) {
    if(!before||nexts.size!==1)continue;
    const after=[...nexts][0];
    const normalizedBefore=before.replaceAll(short86,long86); const candidates=[normalizedBefore];
    // Dwa cytaty połączone przez silnik mogą różnić się końcową kropką.
    if(before.endsWith('.')&&after.endsWith('.'))candidates.push(normalizedBefore.slice(0,-1));
    for(const candidate of candidates) {
     if(combined.includes(candidate)) {
       const replacement=candidate===normalizedBefore?after:after.slice(0,-1);
       const attempt=combined.replaceAll(candidate,replacement);
       if(attempt===b)return true;
       combined=attempt;
     }
    }
    if(combined===b)return true;
   }
   return combined===b;
  };
 const a=oldResult.debrief,b=newResult.debrief;
 if(allowed(a.explanation,b.explanation))a.explanation=b.explanation;
 // Build 89: krytyczne wyjaśnienie może zmienić się tylko na tekst z zatwierdzonej zmiany wyjaśnienia.
 if(Array.isArray(a.criticalExplain)&&Array.isArray(b.criticalExplain)&&a.criticalExplain.length===b.criticalExplain.length)
  a.criticalExplain=a.criticalExplain.map((e,i)=>{
   const next=b.criticalExplain[i];
   if(typeof e==='string'&&typeof next==='string'&&map.get(e)?.has(next))return next;
   return e;
  });
 if(Array.isArray(a.errors)&&Array.isArray(b.errors)&&a.errors.length===b.errors.length)
  a.errors.forEach((e,i)=>{
   for(const k of ['source','explanation'])if(allowed(e[k],b.errors[i][k]))e[k]=b.errors[i][k];
  });
}

const full=new Map();
function details(P){const h=P.e.serialize().history.at(-1)||{};return {optionLabel:h.optionLabel,source:h.source,details:h.details,sourceNode:h.nodeId};}

for(const [E,idx] of [[OLD,oldIndex],[NEW,newIndex]]){
 E.cards={};E.cache={};
 for(const m of idx){
  const sc=read(E.root,"scenarios/"+m.file);
  for(const n of Object.values(sc.nodes))if(n.timeLimitSec==null&&typeof n.timeLimitProposalSec==="number"){n.timeLimitSec=n.timeLimitProposalSec;n.timeLimitMissing=false;}
  E.cards[m.file]=sc;
 }
}

const rows=[],timeouts=[];
const oldFile=f=>oldIndex.find(x=>x.file.slice(0,2)===f.slice(0,2)).file;
for(const m of newIndex){
 const f=m.file,of=oldFile(f),c=f.slice(0,2);
 for(const [nid,n] of Object.entries(NEW.cards[f].nodes)){
  if(n.type!=="drugSelection")continue;
  const on=OLD.cards[of].nodes[nid];
  const variants=nid.endsWith("v")?["B"]:["A"];
  for(const variant of variants){
   for(const it of n.items||[]){
    const oi=on.items.find(i=>i.id===it.id);
    const name=c+"/"+nid+"/"+variant+"/"+it.id;
    if(!oi){check(name+": pozycja istnieje w -81",false);continue;}
    if(!it.correct&&!it.neutral){
      const doses=NEW.ix.needsDose(it)?it.doseStep.options.map(o=>o.id):[null];
      const A=prepare(OLD,of,nid,variant);give(A,oi);A.e.finishStep();
      const ad=details(A),ar=result(A);
      for(const [di,dose] of doses.entries()){
       const B=prepare(NEW,f,nid,variant);
       B.e.pickDrug(it.id);
       let blocked=null;
       if(dose!=null){
        const before=B.e.serialize().history.length;
        B.e.finishStep();
        const s=B.e.serialize();
        blocked=s.history.length===before&&s.phase==="decision"&&s.nodeId===nid;
        if(di===0)check(name+": bez dawki nie można zakończyć",blocked);
        B.e.pickDose(it.id,dose);
       }
       B.e.finishStep();
       const bd=details(B),br=result(B);
       // Build 84: House usunął łacińskie nazwy z etykiet leków. Porównujemy etykiety z odpowiednią kartą.
       for(const [result,item] of [[ar,oi],[br,it]]) {
        for(const error of result.debrief.errors||[]) {
         if(error.kind==='drug'&&error.id===item.id&&error.label===item.label)error.label=it.label;
        }
       }
       // Build 85: House rozwinął nazwę PRC w źródłach. Pozostałe skutki muszą być identyczne.
       const oldErrors=ar.debrief.errors||[], newErrors=br.debrief.errors||[];
       if(oldErrors.length===newErrors.length)oldErrors.forEach((error,i)=>{
        const next=newErrors[i];
        if(typeof error.source==='string'&&typeof next.source==='string'&&
           error.source.replaceAll('ERC i PRC nie zatwierdziły tego materiału','ERC i Polska Rada Resuscytacji (PRC) nie zatwierdziły tego materiału')===next.source)
          error.source=next.source;
       });
       allowApproved86(ar,br,f);
       dropUnmeasuredGlycemia(ar, br);
       const diff=Object.keys(ar).filter(k=>!eq(ar[k],br[k]));
       const textDiff=Object.keys(ad).filter(k=>!eq(ad[k],bd[k]));
       check(name+"/"+(dose||"bez podkroku")+": skutki jak w -81 z dawką",diff.length===0,
         Object.fromEntries(diff.map(k=>[k,{old:ar[k],new:br[k]}])));
       rows.push({card:c,node:nid,variant,id:it.id,name:it.name||it.label,dose,oldDose:doseOf(OLD,oi),blocked,diff,textDiff,
         old:ar,new:br,oldText:ad,newText:bd});
      }
    }

    // Timeout z wybranym lekiem bez dawki: bez zmian względem dotychczasowego zachowania.
    if(NEW.ix.needsDose(it)){
      const T=prepare(NEW,f,nid,variant);
      T.e.pickDrug(it.id);
      if(Number(n.timeLimitSec)>0){
       T.clock.t=100000+Number(n.timeLimitSec)*1000;
       T.e.tick(); // po upływie czasu blokada nie może zatrzymać timeoutu
      }
      const ts=T.e.serialize(),th=ts.history.at(-1)||{};
      check(name+": timeout kończy krok mimo braku dawki",th.timedOut===true&&th.nodeId===nid,{phase:ts.phase,nodeId:ts.nodeId,h:th.optionLabel});

      const N=prepare(NEW,f,nid,variant);N.clock.t=100000+Number(n.timeLimitSec)*1000;N.e.expireTimer();
      const O=prepare(OLD,of,nid,variant);
      if(OLD.ix.needsDose(oi))O.e.pickDrug(oi.id);
      O.clock.t=100000+Number(n.timeLimitSec)*1000;O.e.expireTimer();
      const F=prepare(NEW,f,nid,variant);give(F,it);F.clock.t=100000+Number(n.timeLimitSec)*1000;F.e.expireTimer();
      const tr=result(T),nr=result(N),or=result(O),fr=result(F);
      // Build 85: w limicie czasu część źródeł również rozwija nazwę PRC.
      const oldTimeout=or.debrief.errors||[],newTimeout=tr.debrief.errors||[];
      const short='ERC i PRC nie zatwierdziły tego materiału';
      const long='ERC i Polska Rada Resuscytacji (PRC) nie zatwierdziły tego materiału';
      if(oldTimeout.length===newTimeout.length)oldTimeout.forEach((error,i)=>{
       const next=newTimeout[i];
       if(typeof error.source!=='string'||typeof next.source!=='string'||error.source===next.source)return;
       let variants=[''];
       const parts=error.source.split(short);
       variants=[parts[0]];
       for(let j=1;j<parts.length;j++)variants=variants.flatMap(v=>[v+short+parts[j],v+long+parts[j]]);
       if(variants.includes(next.source))error.source=next.source;
      });
      allowApproved86(or,tr,f);
      dropUnmeasuredGlycemia(or, tr);
      check(name+": timeout przy braku dawki jak w -81",eq(tr,or),Object.keys(tr).filter(k=>!eq(tr[k],or[k])).map(k=>({k,old:or[k],new:tr[k]})));
      timeouts.push({card:c,node:nid,variant,id:it.id,correct:Boolean(it.correct),neutral:Boolean(it.neutral),
       ended:th.timedOut===true,given:(th.details?.given||[]).map(g=>g.itemId||g.id),
       delta:tr.stageDelta,criticalOutcome:tr.criticalOutcome,next:tr.end.nodeId,points:tr.points.points,
       sameAsNoDrug:eq(tr,nr),sameAsOld:eq(tr,or),withDoseDelta:fr.stageDelta,withDoseCritical:fr.criticalOutcome,
       withDoseNext:fr.end.nodeId,sameAsWithDose:eq(tr,fr),errors:(th.errors||[]).map(e=>e.kind)});
    }
   }
  }
 }
}
const cards=[...new Set(rows.map(r=>r.card))];
console.log("Karta | złe leki | porównania dawek | zablokowane przed dawką | bez podkroku | różne skutki | inny opis/źródło");
for(const c of cards){
 const r=rows.filter(x=>x.card===c);
 const unique=new Map(r.map(x=>[x.node+"/"+x.id,x]));
 console.log([c,unique.size,r.length,[...unique.values()].filter(x=>x.blocked).length,[...unique.values()].filter(x=>!x.dose).length,r.filter(x=>x.diff.length).length,r.filter(x=>x.textDiff.length).length].join(" | "));
}
const grouped={};
for(const r of rows)for(const k of r.textDiff)grouped[k]=(grouped[k]||0)+1;
console.log("Różnice opisu:",JSON.stringify(grouped));
console.log("Timeout:",timeouts.length,"zakończone:",timeouts.filter(t=>t.ended).length,"zgodne z -81:",timeouts.filter(t=>t.sameAsOld).length,"jak brak leku:",timeouts.filter(t=>t.sameAsNoDrug).length,"różne od tego samego leku z dawką:",timeouts.filter(t=>!t.sameAsWithDose).length);
if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify({rows,timeouts},null,2));
console.log("WYNIK: "+pass+" PASS, "+fail+" FAIL");
process.exitCode=fail?1:0;
