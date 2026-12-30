/**
 * Timeout i bezczynność: jedna kara, gorsza z dwóch.
 * Użycie: node tools/test-timeout-kara.mjs [katalog-aplikacji]
 * RECORD_BASE=1 zapisuje wyniki starego silnika bez sprawdzania nowych reguł.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const root=path.resolve(process.argv[2]||repo);
const load=f=>import(pathToFileURL(path.join(root,f)));
const {createEngine}=await load("js/engine.js");
const {evaluateInteractive,transitionsOf,needsDose}=await load("js/interactive.js");
const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),"utf8"));
let pass=0,fail=0;
function check(name,ok,detail="") {
 if(ok)pass++;else fail++;
 if(!ok||process.env.VERBOSE)console.log((ok?"PASS: ":"FAIL: ")+name+(ok?"":" -> "+JSON.stringify(detail)));
}
const targets={"02":["1"],"03":["1"],"05":["1"],"08":["1"],"09":["1","1b","2","3"],"10":["1","1b","2"]};
const compact=p=>Object.fromEntries(Object.entries(p||{}).map(([k,v])=>[k,v&&typeof v==="object"?String(v.value):String(v)]));
const goodDose=o=>o&&(o.correct===true||o.grade==="poprawna");

function give(e,it) {
 e.pickDrug(it.id);
 if(needsDose(it)) {
   const d=it.doseStep.options.find(goodDose);
   if(d)e.pickDose(it.id,d.id);
 }
}
function perform(e,n,mode) {
 const groups=(n.groups||[]).filter(g=>g.required);
 let selected=[];
 if(["assessment","auscultation"].includes(n.type)) {
   if(mode==="none")return;
   if(mode==="partial") {
     selected=groups.filter(g=>g.missingCritical);
     if(!selected.length)selected=groups.slice(0,Math.max(1,groups.length-1));
     if(selected.length===groups.length)selected=groups.slice(0,-1);
   } else {
     selected=groups.filter(g=>!g.missingCritical);
   }
   if(n.type==="assessment") {
     for(const g of selected) {
       const a=(n.actions||[]).find(a=>(a.group||a.id)===g.id);
       if(a)e.startAction(a.id);
     }
   } else {
     for(const p of n.points||[])if(selected.some(g=>g.id===p.group))e.clickPoint(p.id);
   }
 } else if(n.type==="drugSelection") {
   if(mode==="none")return;
   if(mode==="partial") {
     selected=groups.filter(g=>g.missingCritical);
     if(!selected.length)selected=groups.slice(0,Math.max(0,groups.length-1));
     if(selected.length===groups.length)selected=groups.slice(0,-1);
     if(!selected.length) {
       const neutral=(n.items||[]).find(i=>i.neutral&&!i.setsVariant);
       if(neutral){give(e,neutral);return;}
     }
   } else selected=groups.filter(g=>!g.missingCritical);
   for(const g of selected) {
     const it=(n.items||[]).find(i=>i.correct&&i.group===g.id&&!i.setsVariant&&(!needsDose(i)||i.doseStep.options.some(goodDose)));
     if(it)give(e,it);
   }
   if(mode==="critical"&&!selected.length) {
     const neutral=(n.items||[]).find(i=>i.neutral&&!i.setsVariant);
     if(neutral)give(e,neutral);
   }
 } else if(n.type==="oxygenTherapy") {
   if(mode==="none")return;
   const devices=n.devices||[];
   const correct=devices.find(d=>(d.deviceGrade)==="poprawna"&&(d.flowBands||[]).some(b=>b.correct||b.severity==="poprawna"));
   if(mode==="partial") {
     const d=correct||devices[0];
     e.setDevice(d.id); // wybrano urządzenie, nie ustawiono przepływu
   } else {
     // Karta nie definiuje krytycznego pominięcia w tlenoterapii.
     // Używamy rzeczywistego ustawienia krytycznego z karty.
     for(const d of devices)for(const b of d.flowBands||[]) {
       if(b.severity==="krytyczny") {
         const f=b.values?.[0]??b.min;
         if(f!=null){e.setDevice(d.id);e.setFlow(f);return;}
       }
     }
     const d=correct||devices[0];
     e.setDevice(d.id);
   }
 }
}

/** Gdy karta nie definiuje krytycznego pominięcia, tylko kopia w pamięci testu otrzymuje taki przypadek. */
function simulateCritical(n) {
 const groups=(n.groups||[]).filter(g=>g.required);
 if(groups.length) {
   if(groups.some(g=>g.missingCritical))return null;
   const g=groups.at(-1);
   g.missingCritical=true;
   return g.id;
 }
 return null;
}

function performAllBut(e,n,missingId) {
 const groups=(n.groups||[]).filter(g=>g.required&&g.id!==missingId);
 for(const g of groups) {
   if(n.type==="assessment") {
     const a=(n.actions||[]).find(a=>(a.group||a.id)===g.id);
     if(a)e.startAction(a.id);
   } else if(n.type==="auscultation") {
     for(const p of n.points||[])if(p.group===g.id)e.clickPoint(p.id);
   } else if(n.type==="drugSelection") {
     const it=(n.items||[]).find(i=>i.correct&&i.group===g.id&&!i.setsVariant&&(!needsDose(i)||i.doseStep.options.some(goodDose)));
     if(it)give(e,it);
   }
 }
}

const results=[];
for(const m of read("scenarios/index.json").scenarios) {
 const c=m.file.slice(0,2);
 if(!targets[c])continue;
 for(const suffix of targets[c])for(const mode of ["none","partial","critical"]) {
   const sc=read("scenarios/"+m.file);
   const nid="krok-"+suffix,n=sc.nodes[nid];
   if(n.timeLimitSec==null&&typeof n.timeLimitProposalSec==="number"){n.timeLimitSec=n.timeLimitProposalSec;n.timeLimitMissing=false;}
   const simulated=mode==="critical"?simulateCritical(n):null;
   const clock={t:100000};
   let e=createEngine(sc,{now:()=>clock.t,variant:"A"});
   e.start();
   const saved=e.serialize();
   saved.nodeId=nid;
   if(saved.ext) {
     saved.ext.stage=0;
     saved.ext.patient=Object.fromEntries((sc.paramSchema||[]).map(p=>[p.id,(n.params?.[p.id]||n.paramsByVariant?.A?.[p.id])]).filter(([,v])=>v).map(([k,v])=>[k,typeof v==="object"?{...v}:{value:String(v),trend:"none"}]));
   }
   e=createEngine(sc,{now:()=>clock.t,variant:"A",restore:saved});
   e.resume();
   // Krytyczne pominięcie oraz przypadek bez czynności zaczynają się z bezczynnością.
   clock.t+=mode==="critical" ? Math.ceil(Number(n.timeLimitSec)*1000*0.5) : 10;
   if(simulated&&n.type==="oxygenTherapy") {
     // Nie podano wymaganego tlenu.
   } else {
     const beforePerform=simulated&&n.type!=="oxygenTherapy";
     if(beforePerform)performAllBut(e,n,simulated);
     else perform(e,n,mode);
   }
   clock.t=100000+Number(n.timeLimitSec)*1000;
   const before=e.serialize();
   const tr=transitionsOf(sc);
   const ev=evaluateInteractive(n,before.ext.work,{variant:before.ext.variant||"A",el:Number(n.timeLimitSec)*1000,transitions:tr,timedOut:true,schema:[...(sc.paramSchema||[]),...(sc.assessmentSchema||[])],engineRules:sc.engineRules});
   e.expireTimer();
   const after=e.serialize();
   const h=after.history.at(-1);
   const t=Number.isFinite(n.timeout?.stageDelta)?n.timeout.stageDelta:tr.timeout;
   const criticalMissing=(ev.errors||[]).some(x=>x.severity==="krytyczny"&&["skip","group","missing"].includes(x.kind));
   let expected=Math.min(Number(t)||0,Number(ev.stageDelta)||0);
   if(criticalMissing)expected=Math.max(-2,expected);
   const rec={
     card:"K"+c,node:nid,type:n.type,mode,simulated,
     timeoutDelta:t,actionDelta:ev.stageDelta,
     delta:h?.stageDelta,stage:after.ext?.stage,
     points:h?.points,totalScore:after.history.reduce((a,x)=>a+(x.points||0),0),
     critical:Boolean(h?.critical),criticalMissing,
     nonCriticalErrors:h?.nonCriticalErrors,
     errors:(h?.errors||[]).map(x=>x.kind+":"+x.severity),
     driftTicks:h?.driftTicks,
     patient:compact(after.ext?.patient),
     next:after.nodeId,expected,
     performed:n.type==="assessment"?Object.keys(before.ext.work.started||{}):
       n.type==="auscultation"?before.ext.work.clicked:
       n.type==="drugSelection"?(before.ext.work.drugs||[]).map(d=>d.itemId):
       n.type==="oxygenTherapy"?[before.ext.work.device,before.ext.work.flow].filter(x=>x!=null):[]
   };
   results.push(rec);
   if(!process.env.RECORD_BASE) {
     const name=rec.card+"/"+nid+"/"+mode;
     check(name+": zapisano timeout",Boolean(h?.timedOut&&h.nodeId===nid),rec);
     check(name+": stageDelta",h?.stageDelta===expected,rec);
     check(name+": brak dodatkowej kary za zwłokę",h?.driftTicks===0,rec);
     check(name+": punkty",h?.points===0&&h?.timeBonus===0,rec);
     check(name+": licznik błędów niekrytycznych",Number(h?.nonCriticalErrors||0)<=1&&(!h?.critical||Number(h?.nonCriticalErrors||0)===0),rec);
     if(mode==="none")check(name+": brak czynności",rec.performed.length===0,rec);
     if(mode==="partial")check(name+": częściowe czynności",rec.performed.length>0,rec);
     if(mode==="critical")check(name+": zapisano przypadek krytyczny",criticalMissing||(n.type==="oxygenTherapy"&&h?.critical),rec);
     if(criticalMissing)check(name+": nie więcej niż -2",h.stageDelta>=-2,rec);
     if(mode==="none") {
       // Ta sama sytuacja bez zdefiniowanego pogorszenia za bezczynność ma dawać ten sam wynik.
       const clean=structuredClone(sc),cn=clean.nodes[nid];
       delete cn.deterioration;delete cn.backgroundDrift;
       const ck={t:100000};
       let ce=createEngine(clean,{now:()=>ck.t,variant:"A"});ce.start();
       const cs=ce.serialize();cs.nodeId=nid;
       cs.ext.stage=0;
       cs.ext.patient=structuredClone(before.ext.patient);
       ce=createEngine(clean,{now:()=>ck.t,variant:"A",restore:cs});ce.resume();
       ck.t+=Number(cn.timeLimitSec)*1000;ce.expireTimer();
       const ca=ce.serialize(),ch=ca.history.at(-1);
       check(name+": zwłoka nie zmienia pogorszenia",JSON.stringify(compact(ca.ext.patient))===JSON.stringify(compact(after.ext.patient)),{a:compact(ca.ext.patient),b:compact(after.ext.patient)});
       check(name+": zwłoka nie zmienia kary",ch?.stageDelta===h?.stageDelta,{a:ch?.stageDelta,b:h?.stageDelta});
     }
   }
 }
}
if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(results,null,2));
for(const r of results)console.log([r.card,r.node,r.mode,"timeout="+r.timeoutDelta,"czynności="+r.actionDelta,"wynik="+r.delta,"oczekiwane="+r.expected,"etap="+r.stage,"punkty="+r.points,"kryt="+r.critical,"dryf="+r.driftTicks,"wykonane="+r.performed.join(","),"błędy="+r.errors.join(",")].join(" | "));
console.log("WYNIK: "+pass+" PASS, "+fail+" FAIL");
process.exitCode=fail?1:0;
