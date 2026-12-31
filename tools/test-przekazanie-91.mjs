let override=null;
/** Build 91: wzorcowe przekazanie w omówieniu kroku przekazania. */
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
  if (override && override.file === rel) {
    res.writeHead(200, { "Content-Type": MIME[".json"], "Cache-Control": "no-store" });
    res.end(JSON.stringify(override.data));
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
let page; const errors=[];

let counter=0;
function makeResult(m,sc,nid,variant) {
 const clock={t:100000};
 const e0=createEngine(sc,{now:()=>clock.t,variant});e0.start();
 const saved=e0.serialize();saved.nodeId=nid;
 if(saved.ext){saved.ext.stage=0;saved.ext.variant=variant;}
 const e=createEngine(sc,{now:()=>clock.t,variant,restore:saved});e.resume();
 e.finishStep();
 e.abort();
 const v=e.getSnapshot();
 return {id:'handover91-'+(++counter),scenarioId:m.id,scenarioVersion:sc.version,scenarioTitle:sc.title||'',totalSteps:v.totalSteps,aborted:true,hadCritical:v.hadCritical,score:v.score,maxScore:v.maxScore,correctCount:0,stepCount:v.history.length,decisionCount:0,avgDecisionMs:0,pauses:[],variant:v.variant,steps:v.history};
}
async function render(result) {
 await page.goto(BASE);
 return await page.evaluate(async ({base,result})=>{
   const load=f=>import(base+'js/'+f);
   const [scenario,storage]=await Promise.all(['screens/scenario.js','storage.js'].map(load));
   const el=document.createElement('div');
   el.style.width='360px';
   localStorage.clear();
   storage.saveResult(result);
   const screen=await scenario.debriefScreen(result.id);
   if(!screen)throw new Error('Brak ekranu omówienia: '+JSON.stringify({id:result.id,scenarioId:result.scenarioId,results:storage.loadResults().length,body:document.body.innerText.slice(0,500),hash:location.hash}));
   el.replaceChildren(screen);document.body.replaceChildren(el);
   screen.querySelectorAll('[hidden]').forEach(x=>x.hidden=false);
   screen.querySelectorAll('details').forEach(d=>d.open=true);
   const sections=[...screen.querySelectorAll('[data-testid^=sample-handover-]')].filter(x=>x.tagName==='SECTION');
   return {sections:sections.map(x=>({visible:x.getClientRects().length>0&&getComputedStyle(x).visibility!=='hidden',text:x.innerText,html:x.outerHTML,lines:[...x.querySelectorAll('[data-testid=sample-handover-line]')].map(l=>l.textContent)})),all:screen.textContent};
 },{base:BASE,result});
}
try {
 browser=await pw.chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:360,height:780},colorScheme:'light',serviceWorkers:'block'});
 page=await ctx.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 const cards=json('scenarios/index.json').scenarios;
 for(const m of cards) {
  const sc=json('scenarios/'+m.file);
  for(const [nid,n] of Object.entries(sc.nodes)) {
   if(n.type!=='handover')continue;
   for(const variant of ['A','B']) {
    override=null;
    const result=makeResult(m,sc,nid,variant);
    const step=result.steps.find(x=>x.nodeId===nid);
    const label=m.file+'/'+nid+'/'+variant;
    check(label+': silnik zapisał wariant kroku',step?.variant===variant,JSON.stringify(step&&{variant:step.variant}));
    const expected=n.sampleReportByVariant?.[variant]??n.sampleReport??'';
    const out=await render(result);
    if(expected) {
     const sec=out.sections[0];
     check(label+': widoczna sekcja Wzorcowe przekazanie',out.sections.length===1&&sec.visible&&sec.text.includes('Wzorcowe przekazanie'),JSON.stringify(out.sections));
     check(label+': treść właściwego wariantu',!!sec&&sec.lines.length>0&&sec.lines.join('\n')===expected,JSON.stringify(out.sections));
     const other=n.sampleReportByVariant?.[variant==='A'?'B':'A'];
     if(other&&other!==expected)check(label+': brak przekazania drugiego wariantu',!!sec&&!sec.text.includes(other));
    } else check(label+': brak danych — sekcja ukryta',out.sections.length===0,JSON.stringify(out.sections));
   }
  }
 }
 const m=cards.find(x=>x.id==='triage-masowe-01');
 const original=json('scenarios/'+m.file);
 const secret='WEWNETRZNE-NIE-POKAZUJ-91';
 const cases=[
  ['brak obu pól',n=>{delete n.sampleReportByVariant;delete n.sampleReport;},[]],
  ['brak wariantu B',n=>{n.sampleReportByVariant={A:'Tylko wariant A'};},[]],
  ['pusty tekst',n=>{n.sampleReportByVariant={A:'A',B:'  \n '};},[]],
  ['null',n=>{n.sampleReportByVariant={A:'A',B:null};},[]],
  ['tylko pola wewnętrzne',n=>{n.sampleReportByVariant={B:{reviewNote:secret,internal:secret}};},[]],
  ['osobne linie tekstu',n=>{n.sampleReportByVariant={B:'A: wiek\nT: czas\nM: mechanizm\nI: obrażenia\nS: objawy\nT: leczenie'};},['A: wiek','T: czas','M: mechanizm','I: obrażenia','S: objawy','T: leczenie']],
  ['osobne linie w tablicy',n=>{n.sampleReportByVariant={B:['A: wiek',{key:'T',text:'czas',reviewNote:secret}]};},['A: wiek','T: czas']],
  ['pola ATMIST',n=>{n.sampleReportByVariant={B:{A:'wiek',T1:'czas',M:'mechanizm',I:'obrażenia',S:'objawy',T2:'leczenie',reviewNote:secret}};},['A: wiek','T: czas','M: mechanizm','I: obrażenia','S: objawy','T: leczenie']],
  ['obiekt tekstowy',n=>{n.sampleReportByVariant={B:{text:'Przekazanie dla ucznia',source:secret,reviewNote:secret}};},['Przekazanie dla ucznia']],
  ['znacznik wewnętrzny',n=>{n.sampleReportByVariant={B:'Przekazanie [PROPOZYCJA '+secret+']'};},['Przekazanie']],
  ['tekst nie jest HTML',n=>{n.sampleReportByVariant={B:'<img src=x onerror=alert(1)>'};},['<img src=x onerror=alert(1)>']],
 ];
 for(const [name,mutate,expected] of cases) {
  const sc=structuredClone(original),n=sc.nodes['krok-6'];
  mutate(n);n.sampleReportNote=secret;n.reviewNote=secret;
  override={file:'scenarios/'+m.file,data:sc};
  const out=await render(makeResult(m,original,'krok-6','B'));
  check('K12 B: '+name,expected.length?out.sections.length===1&&JSON.stringify(out.sections[0].lines)===JSON.stringify(expected):out.sections.length===0,JSON.stringify(out.sections));
  check('K12 B: '+name+' — bez pól wewnętrznych',!out.all.includes(secret)&&!out.sections.some(x=>x.html.includes('<img')),JSON.stringify(out.sections));
 }
 override=null;
 {
  for(const [prefix,errorText] of [['10-','Mimo uczulenia na metamizol podano metamizol (błąd krytyczny:'],['12-','(niezgodnie z zasadą hipotensji permisywnej; błąd krytyczny)']]) {
   const card=cards.find(x=>x.file.startsWith(prefix));
   const data=json('scenarios/'+card.file);
   const reports=data.nodes['krok-6'].sampleReportByVariant;
   for(const variant of ['A','B']) {
    const out=await render(makeResult(card,data,'krok-6',variant));
    const sec=out.sections[0];
    const text=sec?.text||'';
    if(variant==='B' && prefix==='12-') {
     // Build 94: K12 v1.16 przeniosła „błąd krytyczny” i zdanie „Prawidłowo…” z raportu B do sampleReportNote (niewidocznego dla ucznia).
     const note=data.nodes['krok-6'].sampleReportNote||'';
     check(card.file+': B — Wzorcowe przekazanie bez dopisku „błąd krytyczny”, zdanie Prawidłowo w sampleReportNote',
       !!sec&&sec.visible&&text.includes('Wzorcowe przekazanie')&&text.includes('(niezgodnie z zasadą hipotensji permisywnej)')&&!text.includes('błąd krytyczny')&&!text.includes('Prawidłowo:')&&note.includes('Prawidłowo:'),text);
    } else if(variant==='B') {
     const tail=reports.B.slice(reports.B.indexOf('Prawidłowo:'));
     check(card.file+': B — dopisek o błędzie i zdanie Prawidłowo w Wzorcowym przekazaniu',
       !!sec&&sec.visible&&text.includes('Wzorcowe przekazanie')&&text.includes(errorText)&&reports.B.includes('Prawidłowo:')&&text.includes(tail),text);
    } else {
     check(card.file+': A — bez dopisków z wariantu B',!!sec&&!text.includes(errorText)&&text.includes(reports.A),text);
    }
   }
  }
 }
 // Wariant całego wyniku nie może nadpisać wariantu zapisanego przy kroku.
 {
  const result=makeResult(m,original,'krok-6','B');result.variant='A';
  const out=await render(result);
  check('K12: pierwszeństwo wariantu kroku',out.sections[0]?.lines[0]===original.nodes['krok-6'].sampleReportByVariant.B);
  delete result.steps[0].variant;result.variant='A';result.id+='-fallback';
  const out2=await render(result);
  check('K12: wariant wyniku, gdy krok go nie ma',out2.sections[0]?.lines[0]===original.nodes['krok-6'].sampleReportByVariant.A);
 }
 check('brak błędów JS',errors.length===0,errors.join('\n'));
}catch(e){check('wykonanie testu',false,String(e.stack||e));}
finally{await browser?.close();server.close();}
console.log('WYNIK: '+pass+' PASS, '+fail+' FAIL');
process.exitCode=fail?1:0;
