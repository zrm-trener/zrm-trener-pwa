/**
 * 2 i 3 kolejne błędy DALEJ w każdej karcie: wybór, timeout i przebieg mieszany.
 * Każdy przebieg zaczyna się od początku karty.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const root=path.resolve(process.argv[2]||repo);
const {createEngine,isAlsNode}=await import(pathToFileURL(path.join(root,"js/engine.js")));
const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),"utf8"));
let pass=0,fail=0;
function check(name,ok,detail="") {
 if(ok)pass++;else fail++;
 if(!ok||process.env.VERBOSE)console.log((ok?"PASS: ":"FAIL: ")+name+(ok?"":" -> "+JSON.stringify(detail)));
}
const critical=o=>Boolean(o?.critical===true || (/krytyczn/i.test(String(o?.grade??o?.errorSeverity??""))&&!/niekrytyczn/i.test(String(o?.grade??o?.errorSeverity??""))));
const isNzk=(sc,s)=>Boolean(s.arrested || String(s.nodeId).startsWith("nzk-") || isAlsNode(sc.nodes[s.nodeId]));

function grade(o,v) {
 const g=o?.gradeByVariant?.[v];
 return g&&typeof g==="object"?{...o,...g}:o;
}
const good=o=>o && (o.correct===true || o.grade==="poprawna");

function make(sc,variant) {
 const clock={t:100000};
 const e=createEngine(sc,{now:()=>clock.t,variant});
 e.start();
 return {sc,e,clock,variant};
}
function clone(st) {
 const clock={t:st.clock.t};
 const e=createEngine(st.sc,{now:()=>clock.t,restore:structuredClone(st.e.serialize())});
 e.resume();
 return {...st,e,clock};
}
function same(a,b){return a.phase===b.phase&&a.nodeId===b.nodeId&&a.history.length===b.history.length;}

function actions(st,mode) {
 const s=st.e.getSnapshot(),n=st.sc.nodes[s.nodeId],v=s.variant||st.variant;
 if(!n)return [];
 if(mode==="timeout") {
   if(n.timeLimitSec==null)return [];
   if(["nzk","end"].includes(n.timeout?.criticalOutcome))return [];
   return [{type:"timeout",desired:-1}];
 }
 if(mode==="broad") {
   const out=actions(st,"error");
   if(n.type==="decision") {
     for(const raw of n.options||[]) {
       const o=grade(raw,v);
       if(o.correct===false && !critical(o) && !["nzk","end"].includes(o.criticalOutcome))
         out.push({type:"decision",id:o.id,broad:true});
     }
   } else out.push({type:"empty",broad:true});
   return out;
 }
 if(mode==="error") {
   if(n.type==="decision")return (n.options||[]).map(o=>grade(o,v))
     .filter(o=>critical(o)&&(o.criticalOutcome||"continue")==="continue")
     .map(o=>({type:"decision",id:o.id,desired:-2}));
   if(n.type==="drugSelection") {
     const out=[];
     for(const it of n.items||[]) {
       if(it.neutral||it.correct===true)continue;
       if(critical(it)&&(it.criticalOutcome||"continue")==="continue")out.push({type:"badDrug",id:it.id,desired:-2});
       if(out.length>=3)break;
     }
     out.push({type:"empty",desired:-2});
     return out;
   }
   if(n.type==="oxygenTherapy")return (n.devices||[]).slice(0,3).map(d=>({type:"badOxygen",id:d.id,desired:-2}));
   return [{type:"empty",desired:-2}];
 }
 if(n.type==="decision") {
   const opts=(n.options||[]).map(o=>grade(o,v));
   const correct=opts.filter(o=>good(o)||n.options.find(x=>x.id===o.id)?.gradeByVariant?.[v]==="poprawna");
   return correct.slice(0,2).map(o=>({type:"decision",id:o.id}));
 }
 return [{type:"good"}];
}

function apply(st0,a) {
 const st=clone(st0),{e,clock,sc}=st;
 const before=e.getSnapshot(),n=sc.nodes[before.nodeId];
 const active=()=>same(before,e.getSnapshot());
 clock.t+=10;
 try {
  if(a.type==="decision")e.choose(a.id);
  else if(a.type==="timeout"){clock.t+=Number(n.timeLimitSec)*1000+1000;e.expireTimer();}
  else {
   if(a.type==="badDrug")e.pickDrug(a.id);
   if(a.type==="badOxygen") {
     e.setDevice(a.id);
     const d=n.devices.find(x=>x.id===a.id);
     const band=(d.flowBands||[]).find(b=>!b.correct&&b.grade!=="poprawna")||(d.flowBands||[])[0];
     e.setFlow(band?.min ?? band?.values?.[0] ?? 0);
   }
   if(a.type==="good") {
     const v=before.variant||st.variant;
     if(n.type==="checklist") {
       for(const id of n.requiredItemIds||(n.items||[]).filter(i=>i.required).map(i=>i.id))if(active())e.toggleItem(id);
     } else if(n.type==="assessment") {
       const grouped=new Set((n.groups||[]).flatMap(g=>g.items||g.actions||g.ids||[]));
       for(const x of (n.actions||[]).filter(x=>x.required||grouped.has(x.id)))if(active())e.startAction(x.id);
       const duration=(n.actions||[]).reduce((sum,x)=>sum+Number(x.delaySec||0)*1000,0);
       clock.t+=Math.min(Math.max(5000,duration+1000),n.timeLimitSec?Number(n.timeLimitSec)*1000-100:100000);
     } else if(n.type==="auscultation") {
       for(const p of n.points||[]) {
          const id=typeof p==="string"?p:p.id;
          if(active()&&id)try{e.clickPoint(id);}catch{}
       }
     } else if(n.type==="oxygenTherapy") {
       const d=(n.devices||[]).find(d=>(d.deviceGradeByVariant?.[v]??d.deviceGrade)==="poprawna");
       if(!d)return null;
       e.setDevice(d.id);
       const b=(d.flowBands||[]).find(b=>b.correct)||(d.flowBands||[])[0];
       e.setFlow(b?.values?.[0]??b?.min??0);
     } else if(n.type==="drugSelection") {
       const ids=(n.items||[]).filter(x=>x.correct===true||x.grade==="poprawna");
       for(const it of ids) {
         if(!active())break;
         e.pickDrug(it.id);
         const dose=it.doseStep?.options?.find(good);
         if(dose&&active())e.pickDose(it.id,dose.id);
       }
     } else if(n.type==="handover") {
       const so=(n.schemaOptions||[])[0];
       try{e.setSchema(typeof so==="string"?so:so?.id||"atmist");}catch{}
       for(const x of (n.elements||[]).filter(x=>x.required))if(active())e.toggleItem(x.id);
     }
   }
   if(active())e.finishStep();
  }
  const after=e.getSnapshot();
  if(after.history.length<=before.history.length)return null;
  return st;
 }catch{return null;}
}

function runCard(m,variant) {
 const sc=read("scenarios/"+m.file);
 // Limity czasu wielu kart są zapisane tylko jako propozycje. Włącz je w pamięci,
 // tak jak tryb deweloperski aplikacji; pliki kart pozostają bez zmian.
 let proposed=0;
 for(const n of Object.values(sc.nodes)) {
   if(n.timeLimitSec==null && typeof n.timeLimitProposalSec==="number") {
     n.timeLimitSec=n.timeLimitProposalSec;
     n.timeLimitMissing=false;
     proposed++;
   }
 }
 if(proposed)console.log("INFO "+m.file+" / "+variant+": użyto proponowanych limitów czasu w pamięci ("+proposed+")");
 const initial=make(sc,variant);
 const queue=[initial],seen=new Set([sc.startNodeId]);
 for(let i=0;i<queue.length;i++) {
   const st=queue[i],s=st.e.getSnapshot();
   if(s.phase!=="decision")continue;
   let candidates=[...actions(st,"good"),...actions(st,"error"),...actions(st,"timeout")];
   // Przejście przez istniejący odcinek NZK na początku kart resuscytacyjnych.
   const current=sc.nodes[s.nodeId];
   if(current.type==="decision")for(const o of current.options||[])candidates.push({type:"decision",id:o.id});
   for(const a of candidates) {
     const nx=apply(st,a);
     if(!nx)continue;
     const x=nx.e.getSnapshot();
     if(x.phase!=="decision"||seen.has(x.nodeId))continue;
     seen.add(x.nodeId);queue.push(nx);
   }
 }
 for(const count of [2,3])for(const mode of ["error","timeout","mixed"]) {
   let found=null;
   for(const start of queue) {
     found=find(sc,start,count,mode,0,[]);
     if(found)break;
   }
   const name=m.file+" / "+variant+" / "+count+" / "+mode;
   if(!found && mode==="error") {
     for(const start of queue) {
       found=find(sc,start,count,"broad",0,[]);
       if(found)break;
     }
     if(found)console.log("INFO "+name+": brak tylu kolejnych błędów krytycznych DALEJ; sekwencja zawiera także błędy niekrytyczne DALEJ");
   }
   if(!found) {
     // Odtwórz późniejszy stan, jeśli ścieżka od początku nie została osiągnięta przez uproszczony sterownik.
     for(const [nid,n] of Object.entries(sc.nodes)) {
       if(n.type==="end"||nid.startsWith("nzk-")||isAlsNode(n))continue;
       const clock={t:100000};
       const saved=make(sc,variant).e.serialize();
       saved.nodeId=nid;
       const e=createEngine(sc,{now:()=>clock.t,restore:saved});
       e.resume();
       const st={sc,e,clock,variant};
       found=find(sc,st,count,mode,0,[]);
       if(!found&&mode==="error")found=find(sc,st,count,"broad",0,[]);
       if(found){console.log("INFO "+name+": rozpoczęcie od odtworzonego węzła "+nid);break;}
     }
   }
   if(!found){check(name,false,"brak osiągalnej sekwencji DALEJ");continue;}
   let st=found.st;
   const problems=[];
   for(const p of found.path) {
     if(p.nzk)problems.push("przejście do NZK: "+JSON.stringify(p));
     if(p.stage>2)problems.push("etap > 2: "+JSON.stringify(p));
   }
   // Zakończ scenariusz dalszymi poprawnymi działaniami, bez przerywania.
   let end=st.e.getSnapshot();
   for(let i=0;i<100&&end.phase!=="debrief";i++) {
     let nx=null;
     for(const a of [...actions(st,"good"),...actions(st,"timeout"),...actions(st,"error")]) {
       const candidate=apply(st,a);
       if(candidate&&!isNzk(sc,candidate.e.getSnapshot())){nx=candidate;break;}
     }
     if(!nx)break;
     st=nx;end=st.e.getSnapshot();
     if(isNzk(sc,end))problems.push("późniejsze przejście do NZK");
   }
   if(end.phase!=="debrief")problems.push("nie zakończono scenariusza w "+end.nodeId);
   else if(end.passed!==false)problems.push("wynik nie jest Nie zaliczono");
   check(name,problems.length===0,problems);
   console.log((problems.length?"FAIL":"PASS")+" "+name+": "+found.path.map(p=>p.from+"("+p.type+","+p.delta+",etap "+p.stage+")").join(" → ")+" → "+end.nodeId+"; passed="+end.passed);
 }
}
function find(sc,st,count,mode,depth,trail) {
 if(depth===count) {
   if(mode==="mixed") {
     const types=new Set(trail.map(x=>x.type==="timeout"?"timeout":"error"));
     if(types.size<2)return null;
   }
   return {st,path:trail};
 }
 const s=st.e.getSnapshot();
 if(s.phase!=="decision"||isNzk(sc,s))return null;
 const n=sc.nodes[s.nodeId];
 const acts=mode==="timeout"?actions(st,"timeout"):mode==="error"?actions(st,"error"):
   mode==="broad"?actions(st,"broad"):[...actions(st,"error"),...actions(st,"timeout")];
 acts.sort((a,b)=>Number(b.preferred||0)-Number(a.preferred||0));
 for(const a of acts) {
   const timeout=a.type==="timeout";
   const nx=apply(st,a);
   if(!nx)continue;
   const x=nx.e.getSnapshot(),h=x.history.at(-1);
   if(h.correct)continue;
   if(timeout&&!h.timedOut)continue;
   if(!timeout&&!h.critical&&!a.broad)continue;
   // Pomijamy przypadki, w których same dane karty wskazują NZK albo KONIEC.
   if(["nzk","end"].includes(h.criticalOutcome))continue;
   if(a.type==="decision") {
     const o=grade(n.options.find(o=>o.id===a.id),s.variant);
     if(["nzk","end"].includes(o?.criticalOutcome)||String(o?.next||"").startsWith("nzk-"))continue;
   }
   if(timeout&&String(n.timeoutNext||"").startsWith("nzk-"))continue;
   // Preferuj dokładne ujednolicone wartości; inne wartości ograniczeń są dopuszczalne
   // tylko wtedy, gdy wcześniejsze ograniczenia lub interaktywne pominięcia je zmieniają.
   if(h.stageDelta>=0)continue;
   const step={from:s.nodeId,to:x.nodeId,type:a.type,delta:h.stageDelta,stage:x.stage,nzk:isNzk(sc,x)};
   // Jeśli błąd DALEJ spowodował NZK, zachowaj ten przebieg, aby test go zgłosił.
   if(step.nzk)return {st:nx,path:[...trail,step]};
   const res=find(sc,nx,count,mode,depth+1,[...trail,step]);
   if(res)return res;
 }
 return null;
}

for(const m of read("scenarios/index.json").scenarios) {
 if(!/^(0[1-9]|1[0-2])-/.test(m.file))continue;
 const sc=read("scenarios/"+m.file);
 for(const v of (sc.courseVariants || ["10-","11-","12-"].includes(m.file.slice(0,3)))?["A","B"]:["A"])runCard(m,v);
}
console.log("WYNIK: "+pass+" PASS, "+fail+" FAIL");
process.exitCode=fail?1:0;
