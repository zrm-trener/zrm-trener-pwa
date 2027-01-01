/**
 * Regresja: brak powtórzeń pytań we wszystkich trybach quizu.
 * Użycie: node tools/test-quiz-powtorzenia-97.mjs [katalog-aplikacji]
 * Opcjonalnie: PLAYWRIGHT_MODULE, CHROME_PATH, SCREENSHOT_DIR.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(process.argv[2] || repo);
const modulePath = process.env.PLAYWRIGHT_MODULE || "playwright";
let pw;
try {
  pw = await import(modulePath);
} catch (e) {
  if (process.env.PLAYWRIGHT_MODULE) throw e;
  pw = await import("/usr/local/lib/pnpm/5/.pnpm/playwright@1.63.0-alpha-2026-08-31/node_modules/playwright/index.mjs");
}
const quiz = JSON.parse(fs.readFileSync(path.join(root, "content/quiz-przypomnienia.json"), "utf8"));
const cfg = fs.readFileSync(path.join(root, "js/config.js"), "utf8");
const ver = cfg.match(/APP_VERSION = "([^"]+)"/)[1] + "-" + cfg.match(/APP_BUILD = "([^"]+)"/)[1];
const MIME = { ".html":"text/html; charset=utf-8", ".js":"application/javascript", ".css":"text/css", ".json":"application/json", ".svg":"image/svg+xml", ".png":"image/png", ".webp":"image/webp", ".webmanifest":"application/manifest+json", ".ttf":"font/ttf", ".m4a":"audio/mp4", ".txt":"text/plain" };

const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://localhost");
  const prefix = "/zrm-trener-pwa/";
  if (!u.pathname.startsWith(prefix)) { res.writeHead(404); return res.end(); }
  const file = path.resolve(root, decodeURIComponent(u.pathname.slice(prefix.length)) || "index.html");
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(data);
  });
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + server.address().port + "/zrm-trener-pwa/";

const mode=process.env.QUIZ_TEST_MODE||"fixed";
const SESSIONS=Number(process.env.QUIZ_SESSIONS||300);
let pass=0,fail=0;
const check=(name,ok,detail="")=>{
 if(ok)pass++;else fail++;
 console.log((ok?"PASS: ":"FAIL: ")+name+(ok?"":" -> "+JSON.stringify(detail)));
};
const launchOpts=fs.existsSync(process.env.CHROME_PATH||"/usr/bin/google-chrome")?{executablePath:process.env.CHROME_PATH||"/usr/bin/google-chrome",args:["--no-sandbox"]}:{};
const browser=await pw.chromium.launch(launchOpts);
let result;
try{
 const ctx=await browser.newContext({...pw.devices["Pixel 7"],locale:"pl-PL",timezoneId:"Europe/Warsaw",serviceWorkers:"block"});
 await ctx.addInitScript(()=>{
  if(!location.protocol.startsWith("http"))return;
  const Real=Date;
  window.__offset=0;
  class FakeDate extends Real{
   constructor(...a){super(...(a.length?a:[Real.now()+window.__offset]));}
   static now(){return Real.now()+window.__offset;}
  }
  window.Date=FakeDate;
  if(!localStorage.getItem("zrm-trener-state-v2"))localStorage.setItem("zrm-trener-state-v2",JSON.stringify({onboarded:true,purchased:true,consents:{stats:false},profile:{name:"Tester"}}));
 });
 const page=await ctx.newPage();
 page.setDefaultTimeout(180000);
 const errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto(BASE+"#/testy");
 await page.waitForSelector('[data-screen="testy"]');
 result=await page.evaluate(async ({SESSIONS,mode})=>{
  const imports=JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports;
  const mod=p=>import(new URL(imports["./js/"+p],document.baseURI).href);
  const [st,core,daily,tabs,rev,osl]=await Promise.all(["storage.js","core.js","screens/daily-quiz.js","screens/tabs.js","screens/review.js","screens/osluchiwanie.js"].map(mod));
  const get=async p=>(await fetch("./"+p)).json();
  const [dq,nauka,osld,legacy,idx]=await Promise.all(["content/quiz-przypomnienia.json",((await import(new URL("js/config.js", document.baseURI).href)).NAUKA_FILE.slice(2)),"content/osluchiwanie/nauka-osluchiwanie-v1.json","content/quiz.json","scenarios/index.json"].map(get));
  const norm=s=>String(s??"").normalize("NFKC").toLocaleLowerCase("pl-PL").replace(/[^\p{L}\p{N}]+/gu," ").trim();
  window.scrollTo=()=>{};
  Element.prototype.scrollIntoView=function(){};
  const host=document.createElement("div");host.id="quiz-simulation";document.body.append(host);
  let current=null;
  const mount=async promise=>{
   if(current?._onLeave)current._onLeave();
   current=await promise;host.replaceChildren(current);return current;
  };
  const q=id=>current.querySelector('[data-testid="'+id+'"]');
  const click=el=>{if(!el)throw new Error("Brak elementu: "+current?.querySelector(".osl-options")?.outerHTML+" "+current?.textContent.slice(0,300));el.click();};
  const reset=()=>{st.wipeAll();st.updateState(s=>{s.onboarded=true;s.purchased=true;});};
  const setDay=d=>{const target=Date.UTC(2027,0,1+d,12,0,0);window.__offset+=target-Date.now();};
  const stats={};
  const repeated=a=>new Set(a.map(norm)).size<a.length;
  const record=(m,items,extra={})=>{
   const s=stats[m]||(stats[m]={sessions:0,withRepeats:0,withIdRepeats:0,withPreviousRepeats:0,with7DayRepeats:0,questions:0,scoringErrors:0});
   s.sessions++;s.questions+=items.length;
   if(repeated(items.map(x=>x.text)))s.withRepeats++;
   if(new Set(items.map(x=>x.id)).size<items.length)s.withIdRepeats++;
   if(extra.previous)s.withPreviousRepeats++;
   if(extra.day7)s.with7DayRepeats++;
   if(extra.scoring)s.scoringErrors+=extra.scoring;
  };
  const dqMap=new Map(dq.questions.map(x=>[norm(x.question),x]));
  const exclusionFile=mode==="baseline"?{excluded:[],avoidTogetherInSameSession:[]}:await get("config/nauka-wykluczenia-daily-v1.json");
  const excludedKeys=new Set(exclusionFile.excluded.map(x=>x.pathId+"/"+x.lessonId+"/"+x.quizIndex));
  if(mode!=="baseline"){excludedKeys.add("urazy/l10/2");for(let i=0;i<6;i++)excludedKeys.add("als/l13/"+i);}
  const audioTexts=new Set(osld.lessons.flatMap(l=>l.quizzes.map(x=>norm(x.question))));
  const violations={excluded:[],audio:[],groups:[],dailyExcluded:[],banners:[],areaLabels:[]};
  const bannerCounts={bank:0,newBank:0,nauka:0};
  if(mode!=="baseline"){
   for(const path of [nauka.highlight,...nauka.paths])for(const l of path.lessons){
    const list=Array.isArray(l.quizzes)&&l.quizzes.length?l.quizzes:[l.quiz];
    list.forEach((x,i)=>{
     const key=path.id+"/"+l.id+"/"+i;
     const correctIndex=x.options.findIndex(o=>o.key===x.correct);
     if(!excludedKeys.has(key)&&!dqMap.has(norm(x.question)))dqMap.set(norm(x.question),{id:"nauka-"+path.id+"-"+l.id+"-"+i,key,area:({torba:"leki",pulapki:"kompetencje"})[path.id]||path.id,question:x.question,options:x.options,correctIndex});
     else if(excludedKeys.has(key)&&!dqMap.has(norm(x.question)))dqMap.set(norm(x.question),{id:"excluded:"+key,key,area:path.id,question:x.question,options:x.options,correctIndex});
    });
   }
  }
  async function playDaily(area="all",n=5,wrongEvery=0,session=0){
   await mount(daily.dailyQuizScreen(null,new URLSearchParams(n===3?"n=3":"")));
   if(area!=="all")click(q("dq-area-"+area));
   click(q("dq-start"));
   const items=[];let scoring=0,correct=0;
   for(let i=0;!q("dq-summary");i++){
    if(i>100)throw new Error("Pętla quizu");
    const text=q("dq-question").textContent.trim();
    const item=dqMap.get(norm(text));
    if(!item)throw new Error("Nieznane pytanie "+text);
    items.push({id:item.id,text,area:item.area,key:item.key||item.id});
    if(excludedKeys.has(item.key))violations.excluded.push(item.key);
    if(mode!=="baseline"){
     const banner=q("dq-review-label");
     const rect=banner?.getBoundingClientRect(),style=banner?getComputedStyle(banner):null;
     if(!banner||!banner.textContent.includes("Treść do weryfikacji")||!rect.width||!rect.height||style.display==="none"||style.visibility!=="visible"||Number(style.opacity)===0)violations.banners.push(item.id);
     if(item.id.startsWith("nauka-"))bannerCounts.nauka++;
     else {bannerCounts.bank++;if(Number(item.id.slice(3))>60)bannerCounts.newBank++;}
     const declaredArea=dq.areas.find(a=>a.id===item.area);
     if(!q("dq-from-review")&&q("dq-area-label")?.textContent!==declaredArea?.label)violations.areaLabels.push({id:item.id,shown:q("dq-area-label")?.textContent});
    }
    if(item.id==="qp-105"||item.active===false)violations.dailyExcluded.push(item.id);
    if(audioTexts.has(norm(text)))violations.audio.push(text);
    const wrong=Boolean(wrongEvery&&((i+session)%wrongEvery===0));
    const a=wrong?(item.correctIndex+1)%item.options.length:item.correctIndex;
    click(q("dq-opt-"+a));
    const ok=q("dq-verdict").classList.contains("ok-box");
    if(ok===wrong)scoring++;
    if(!wrong)correct++;
    click(q("dq-next"));
   }
   const keys=new Set(items.map(x=>x.key));
   for(const g of exclusionFile.avoidTogetherInSameSession||[])if(g.ids.filter(id=>keys.has(id)).length>1)violations.groups.push(g.ids);
   const saved=st.getState().dailyQuiz.lastSession;
   if(saved.map(x=>x.id).join()!==items.slice(0,10).map(x=>x.id).join())scoring++;
   if(q("dq-score").textContent.trim()!==correct+" z "+items.length)scoring++;
   items.scoring=scoring;
   return items;
  }
  async function sequence(m,sessions,daysPer,play,area="all"){
   const days=[],runs=[];
   for(let i=0;i<sessions;i++){
    if(i%daysPer===0){reset();days.length=0;runs.push([]);}
    setDay(i%daysPer);
    const items=await play(area,i);
    const recent=new Set(days.slice(-7).flat().map(x=>norm(x.text)));
    const prev=new Set((days.at(-1)||[]).map(x=>norm(x.text)));
    record(m,items,{day7:items.some(x=>recent.has(norm(x.text))),previous:items.some(x=>prev.has(norm(x.text))),scoring:items.scoring||0});
    days.push(items);runs.at(-1).push({day:st.warsawTodayKey(),ids:items.map(x=>x.id)});
   }
   return runs;
  }

  const dailyRuns=await sequence("daily",SESSIONS,30,(a,i)=>playDaily(a,5,0,i));
  const mixedRuns=await sequence("dailyMixed",SESSIONS,30,(a,i)=>playDaily(a,5,4,i));
  const areas=dq.areas.map(a=>a.id);
  // Testy otwierają ten sam quiz; tutaj wybierane są kolejno obszary i długości 3/5.
  const testRuns=[];
  for(let a=0;a<areas.length;a++){
   const count=Math.floor(SESSIONS/areas.length)+(a<SESSIONS%areas.length?1:0);
   testRuns.push(...await sequence("tests",count,30,(ar,i)=>playDaily(ar,3,0,i),areas[a]));
  }

  const lessons=[];
  for(const p of [nauka.highlight,...nauka.paths])for(const l of p.lessons||[]){
   const list=l.quizzes?.length?l.quizzes:l.questions?.length?l.questions:l.quiz?[l.quiz]:l.question?[l.question]:[];
   if(list.length)lessons.push({p,l,list});
  }
  const lessonOrders=new Set();
  for(let i=0;i<SESSIONS;i++){
   reset();
   let items=[],scoring=0;
   if(i%2===0){
    // Preferuj lekcje wielopytaniowe, ale uwzględniaj też pojedyncze.
    const {p,l,list}=lessons[(i/2)%lessons.length];
    await mount(tabs.lessonScreen(p.id,l.id));
    click(q("lesson-next"));
    for(let k=0;k<100;k++){
     const text=q("lesson-question").textContent.trim();
     const index=list.findIndex(x=>norm(x.text??x.question??x.prompt)===norm(text));
     const item=list[index];
     if(!item)throw new Error("Nieznane pytanie lekcji "+text);
     items.push({id:p.id+"/"+l.id+"/p"+(index+1),text});
     const opts=[...current.querySelectorAll(".qopt")];
     const wrong=k===0;
     const correct=item.correct??item.correctId??(item.options?.[item.correctIndex]?.key);
     const btn=wrong?opts.find(b=>b.dataset.optId!==correct):opts.find(b=>b.dataset.optId===correct);
     click(btn);
     if(q("lesson-verdict").classList.contains("bad-box")!==wrong)scoring++;
     const saved=st.getState().reviews;
     const expected=list.length>1?"lekcja-"+p.id+"-"+l.id+"-p"+(index+1):"lekcja-"+p.id+"-"+l.id;
     if(wrong&&!saved.some(r=>r.id===expected&&r.question===text))scoring++;
     if(!q("lesson-quiz-next"))break;
     click(q("lesson-quiz-next"));
    }
    if(items.length!==list.length)throw new Error("Niepełna lekcja "+p.id+"/"+l.id);
   }else{
    const l=osld.lessons[Math.floor(i/2)%osld.lessons.length];
    await mount(osl.osluchiwanieQuizScreen(l.id));
    let correct=0;
    for(let k=0;!q("osl-summary-card");k++){
     if(k>100)throw new Error("Pętla osłuchiwania");
     const text=q("osl-question-text").textContent.trim();
     const index=l.quizzes.findIndex(x=>norm(x.question)===norm(text));
     const item=l.quizzes[index];
     if(!item)throw new Error("Nieznane pytanie osłuchiwania "+text);
     items.push({id:"osluchiwanie/"+l.id+"/p"+(index+1),text});
     const wrong=k===0;
     const btn=[...current.querySelectorAll(".osl-opt")].find(b=>wrong?b.dataset.optKey!==item.correct:b.dataset.optKey===item.correct);
     click(btn);click(q("osl-check-btn"));
     if(q("osl-feedback").classList.contains("is-err")!==wrong)scoring++;
     if(!wrong)correct++;
     click(q("osl-next-btn"));
    }
    if(q("osl-summary-score").textContent.trim()!==correct+" / "+items.length)scoring++;
   }
   lessonOrders.add(items.map(x=>x.id).join(","));
   record("lessons",items,{scoring});
  }

  const reviewBank=[
   ...dq.questions.filter(x=>mode==="baseline"||(x.id!=="qp-105"&&x.active!==false)).map(x=>({id:"qp-"+x.id,kind:"fiszka",category:"als",title:x.areaLabel||"Quiz",question:x.question,answer:x.options[x.correctIndex],source:x.source||"",reason:"Błąd"})),
   ...lessons.flatMap(({p,l,list})=>list.map((x,i)=>({id:list.length>1?"lekcja-"+p.id+"-"+l.id+"-p"+(i+1):"lekcja-"+p.id+"-"+l.id,kind:"fiszka",category:p.category||"torba",title:l.title,question:x.text??x.question??x.prompt,answer:"",source:"",reason:"Błąd"})))
  ];
  for(let i=0;i<SESSIONS;i++){
   reset();
   const n=1+(i%6);
   const chosen=Array.from({length:n},(_,k)=>reviewBank[(i*7+k*13)%reviewBank.length]);
   st.updateState(s=>{s.reviews=chosen.map(x=>({...x,streak:0}));});
   await mount(rev.reviewSessionScreen());
   const items=[];
   for(let k=0;k<200;k++){
    if(!q("rev-show")||!q("rev-show").isConnected)break;
    const text=current.querySelector(".flash .question")?.textContent.trim();
    if(!text)break;
    const item=chosen.find(x=>x.question===text);
    items.push({id:item?.id||text,text});
    click(q("rev-show"));
    click(q(i%3===0&&k===0?"rev-no":"rev-yes"));
    if(!st.getState().reviews.length)break;
   }
   record("reviews",items,{scoring:st.getState().reviews.length?1:0});
  }

  // Stary ekran quizu (nieaktywna trasa) — dodatkowa kontrola.
  for(let i=0;i<SESSIONS;i++){
   reset();
   await mount(rev.quizScreen());
   const items=[];let scoring=0;
   for(let k=0;!q("quiz-summary");k++){
    if(k>100)throw new Error("Pętla starego quizu");
    const text=current.querySelector(".question").textContent.trim();
    const item=legacy.questions.find(x=>x.prompt===text);
    items.push({id:item.id,text});
    click(q("qopt-"+item.correct));click(q("quiz-next"));
   }
   if(current.querySelector(".big-circle")?.textContent.trim()!==items.length+"/"+items.length)scoring++;
   record("legacyTests",items,{scoring});
  }
  if(current?._onLeave)current._onLeave();

  const extra={};
  if(mode!=="baseline"){
   const selection=await mod("quiz-selection.js");
   const data=daily.normalizeQuizPool(dq).pool;
   const base=data[0];
   const synthetic=[
    ...data,
    {...base},
    {...base,id:"inny-id",question:"  "+base.question.toUpperCase().replace(/ /g,"   ")+" ! "},
   ];
   let syntheticBad=0;
   for(let i=0;i<300;i++){
    const picked=daily.pickDailyQuestions(synthetic,[],[],1000,"all");
    if(picked.length!==data.length||new Set(picked.map(x=>x.id)).size!==data.length||repeated(picked.map(x=>x.question)))syntheticBad++;
   }
   extra.syntheticBad=syntheticBad;

   // Duplikaty w Powtórkach: jedna karta reprezentuje kilka identyfikatorów o tym samym tekście.
   reset();
   st.updateState(s=>{s.reviews=[
    {...reviewBank[0],streak:0},
    {...reviewBank[0],streak:0},
    {...reviewBank[0],id:"lekcja-duplikat",question:reviewBank[0].question.toUpperCase(),streak:0},
    {...reviewBank[1],streak:0}
   ];});
   await mount(rev.reviewSessionScreen());
   const dupSeen=[];
   for(let k=0;k<20&&st.getState().reviews.length;k++){
    dupSeen.push(current.querySelector(".flash .question").textContent);
    click(q("rev-show"));click(q("rev-yes"));
   }
   extra.reviewDedup={seen:dupSeen,remaining:st.getState().reviews.length};

   // Kolejna seria tego samego dnia i historia po przeładowaniu modułu.
   reset();setDay(0);
   const a=await playDaily("all",5);
   const b=await playDaily("all",5);
   extra.sameDayOverlap=b.filter(x=>a.some(y=>y.id===x.id)).length;
   extra.historyKey=Object.keys(localStorage).filter(k=>k.includes("quiz-history"));

   // Błędne odpowiedzi: zapis w Powtórkach i brak powrotu tego samego dnia, nawet po wyczerpaniu puli.
   reset();setDay(0);
   const wrong=await playDaily("als",5,1,0);
   let sameDayWrong=0,daysNext=0;
   const savedReviews=st.getState().reviews.length;
   for(let i=0;i<30;i++){
    const items=await playDaily("als",5,0,i);
    sameDayWrong+=items.filter(x=>wrong.some(y=>y.id===x.id)).length;
   }
   setDay(1);
   // Następnego dnia blokada dzienna wygasa; decyduje kolejność najdawniej widzianych.
   for(let i=0;i<12;i++){
    const items=await playDaily("als",5,0,i);
    daysNext+=items.filter(x=>wrong.some(y=>y.id===x.id)).length;
   }
   extra.wrong={sameDayWrong,savedReviews,daysNext};

   // Przerwana sesja: pokazane pytanie też trafia do historii.
   reset();setDay(0);
   await mount(daily.dailyQuizScreen(null,new URLSearchParams()));
   click(q("dq-start"));
   const abandoned=q("dq-question").textContent.trim();
   setDay(1);
   const next=await playDaily("all",5);
   extra.abandonedRepeated=next.some(x=>norm(x.text)===norm(abandoned));

   // Uszkodzona historia nie blokuje quizu.
   reset();setDay(0);
   localStorage.setItem(selection.QUIZ_HISTORY_KEY,"{uszkodzone");
   extra.corruptSession=(await playDaily("all",5)).length;

   // Pełne wyczerpanie puli oraz rozmiar historii.
   reset();setDay(0);
   const poolSize=dqMap.size-excludedKeys.size-1;
   let exhaustedBad=0,all=[];
   const full=Math.floor(poolSize/5);
   for(let i=0;i<full+2;i++){
    setDay(i);
    const items=await playDaily("all",5);
    if(repeated(items.map(x=>x.text))||items.length!==5)exhaustedBad++;
    all.push(...items.map(x=>x.id));
   }
   const boundary=full*5;
   const remainder=poolSize-boundary;
   const boundaryItems=all.slice(boundary,boundary+5);
   const prefix=new Set(all.slice(0,boundary));
   const newAtBoundary=boundaryItems.filter(id=>!prefix.has(id));
   // Pierwsze nawroty muszą być najstarszymi pytaniami.
   const repeatedBoundary=boundaryItems.filter(id=>prefix.has(id));
   const oldestMatches=remainder===0
     ? JSON.stringify([...boundaryItems].sort())===JSON.stringify(all.slice(0,5).sort())
     : repeatedBoundary.every(id=>all.slice(0,5-remainder).includes(id));
   const stored=localStorage.getItem(selection.QUIZ_HISTORY_KEY)||"";
   extra.exhausted={poolSize,bad:exhaustedBad,uniqueFirst:prefix.size,expectedFirst:boundary,
     uniqueTotalThroughBoundary:new Set(all.slice(0,boundary+5)).size,newAtBoundary:newAtBoundary.length,
     oldestMatches,answered:st.getState().dailyQuiz.answeredIds.length,
     historyChars:stored.length,historyEntries:JSON.parse(stored).entries.length};

   // Konfiguracja: domyślnie włączona, możliwość wyłączenia i blokada bez listy wykluczeń.
   const cfg=(await mod("quiz-config.js")).QUIZ_ENGINE_CONFIG;
   const load=async file=>{const r=await fetch(file);if(!r.ok)throw new Error("HTTP "+r.status);return r.json();};
   const enabled=await selection.loadSupplementaryNauka(load);
   const disabled=await selection.loadSupplementaryNauka(load,{...cfg,includeNauka:false});
   let reads=0;
   await selection.loadSupplementaryNauka(async()=>{reads++;throw new Error("nie powinno czytać");},{...cfg,includeNauka:false});
   const missing=await selection.loadSupplementaryNauka(async file=>{if(file===cfg.naukaExclusionsFile)throw new Error("brak listy");return load(file);});
   const additional=await selection.loadSupplementaryNauka(load,{...cfg,excludeNaukaIds:[...cfg.excludeNaukaIds,enabled[0].id]});
   const allLessons=selection.naukaQuizQuestions(nauka);
   reset();
   await mount(daily.dailyQuizScreen(null,new URLSearchParams()));
   const shownPool=q("dq-pool-count").textContent;
   cfg.includeNauka=false;
   await mount(daily.dailyQuizScreen(null,new URLSearchParams()));
   const disabledPool=q("dq-pool-count").textContent;
   cfg.includeNauka=true;
   extra.supplement={
    enabled:cfg.includeNauka,allLessons:allLessons.length,enabledCount:enabled.length,disabled:disabled.length,reads,
    missing:missing.length,additional:additional.length,shownPool,disabledPool,
    excluded:enabled.filter(x=>exclusionFile.excluded.some(e=>x.id==="nauka-"+e.pathId+"-"+e.lessonId+"-"+e.quizIndex)).length,
    audio:enabled.filter(x=>audioTexts.has(norm(x.question))).length,
    correctMapping:enabled.every(x=>x.options.find(o=>o.idx===x.correctIndex)?.key===x.correctKey)
   };

   // Wszystkie chipy obszarów i zgodność z dostępną pulą.
   reset();
   await mount(daily.dailyQuizScreen(null,new URLSearchParams()));
   const readChips=()=>[...current.querySelectorAll('.dq-area-chip')].map(b=>({id:b.dataset.testid.replace('dq-area-',''),text:b.textContent.trim()}));
   const combinedChips=readChips();
   const expectedCombined={};
   for(const x of dq.questions.filter(x=>x.id!=="qp-105"&&x.active!==false))expectedCombined[x.area]=(expectedCombined[x.area]||0)+1;
   for(const x of enabled)expectedCombined[x.area]=(expectedCombined[x.area]||0)+1;
   cfg.includeNauka=false;
   await mount(daily.dailyQuizScreen(null,new URLSearchParams()));
   const bankChips=readChips();
   cfg.includeNauka=true;

   const hes=dq.questions.find(x=>x.id==="qp-105");
   st.addReview({id:"qp-qp-105",kind:"fiszka",category:"torba",title:"Leki",question:hes.question,answer:hes.options[hes.correctIndex],source:hes.source,reason:"Błąd w szybkim quizie dnia"});
   const blockedReview=st.getState().reviews.length===0;
   let hesSeen=0;
   const lekiSeen=new Set();
   cfg.includeNauka=false;
   for(let i=0;i<10;i++){
    const items=await playDaily("leki",5,0,i);
    for(const x of items){lekiSeen.add(x.id);if(x.id==="qp-105")hesSeen++;}
   }
   cfg.includeNauka=true;
   st.updateState(state=>{state.reviews.push({id:"qp-qp-105",kind:"fiszka",category:"torba",title:"Leki",question:hes.question,answer:hes.options[hes.correctIndex],source:hes.source,reason:"Błąd",streak:0});});
   await mount(rev.reviewsScreen());
   const hiddenFromReviews=!current.textContent.includes(hes.question)&&!!q("reviews-empty");
   extra.bank={
    version:dq.version,questions:dq.questions.length,areas:dq.areas.length,combinedChips,bankChips,expectedCombined,
    declared:Object.fromEntries(dq.areas.map(a=>[a.id,a.count])),
    declaredLabels:Object.fromEntries(dq.areas.map(a=>[a.id,a.label])),
    blockedReview,hesSeen,lekiSeen:lekiSeen.size,hiddenFromReviews,
    reviewStored:st.getState().reviews.some(r=>r.id==="qp-qp-105")
   };
   reset();

   // Wykluczone pytanie z kolejki Powtórek nie wraca do quizu dnia.
   const ex=exclusionFile.excluded[0];
   const exPath=[nauka.highlight,...nauka.paths].find(x=>x.id===ex.pathId);
   const exLesson=exPath.lessons.find(x=>x.id===ex.lessonId);
   const exQ=(exLesson.quizzes?.length?exLesson.quizzes:[exLesson.quiz])[ex.quizIndex];
   // Zapis wykluczonej fiszki.
   st.addReview({id:"lekcja-"+ex.pathId+"-"+ex.lessonId+(exLesson.quizzes?.length?"-p"+(ex.quizIndex+1):""),
    kind:"fiszka",category:"als",title:"Lekcja",question:exQ.question,answer:exQ.options.find(o=>o.key===exQ.correct).text,source:"",reason:"Błąd"});
   void exQ;
   let excludedReviewSeen=0;
   for(let i=0;i<65;i++){
    const items=await playDaily("all",5);
    excludedReviewSeen+=items.filter(x=>x.id.startsWith("excluded:")).length;
   }
   extra.excludedReviewSeen=excludedReviewSeen;
   extra.excludedReviewRetained=st.getState().reviews.length>0;

   // Przyszły bank: 160 i 300 pytań, nowe działy, bez zmiany silnika.
   extra.future=[];
   for(const size of [160,300]){
    reset();setDay(0);
    const tags=["als","bls","neurologia","oddech","poloznictwo","triage"];
    const raw=Array.from({length:size},(_,i)=>({
     id:"qp-"+(i<60?String(i+1).padStart(2,"0"):String(i+1).padStart(3,"0")),
     ...(i%2?{tag:tags[i%tags.length]}:{dzial:tags[i%tags.length]}),
     question:"Pytanie testowe banku "+i,
     options:i%2?["A","B","C","D"]:["A","B","C","D"].map((key)=>({key,text:key})),
     ...(i%2?{correctIndex:1}:{correct:"B"})
    }));
    const bank=daily.normalizeQuizPool({questions:raw}).pool;
    const seen=new Map(),distribution={};
    let bad=0,mixedBad=0;
    const order=[];
    for(let i=0;i<Math.floor(size/5)+1;i++){
     setDay(i);
     const picked=daily.pickDailyQuestions(bank,st.getState().reviews,st.getState().dailyQuiz.answeredIds,5,"all",Math.random,selection.readQuizHistory());
     if(new Set(picked.map(x=>x.id)).size!==5)bad++;
     // Niewidziane mają pierwszeństwo. Gdy pozostaną niewidziane pytania z mniej niż 5 działów,
     // sesja obejmuje wszystkie pozostałe działy i rozkłada między nie pytania równomiernie.
     const remaining=new Set(bank.filter(x=>!seen.has(x.id)).map(x=>x.tag));
     if(i<Math.floor(size/5)){
      const actual=new Set(picked.map(x=>x.tag)).size;
      const per={};for(const x of picked)per[x.tag]=(per[x.tag]||0)+1;
      if(actual!==Math.min(5,remaining.size)||Math.max(...Object.values(per))-Math.min(...Object.values(per))>1)mixedBad++;
     }
     if(i<Math.floor(size/5)&&picked.some(x=>seen.has(x.id)))bad++;
     if(i===Math.floor(size/5)&&JSON.stringify(picked.map(x=>x.id).sort())!==JSON.stringify(order.slice(0,5).sort()))bad++;
     for(const x of picked){
      selection.recordQuizShown(x);
      if(i<Math.floor(size/5)){seen.set(x.id,i);order.push(x.id);distribution[x.tag]=(distribution[x.tag]||0)+1;}
     }
     st.recordDailyQuizCompletion({score:5,total:5,answeredIds:picked.map(x=>x.id),sessionLog:[],dateKey:st.warsawTodayKey()});
    }
    extra.future.push({size,normalized:bank.length,bad,mixedBad,distribution,
      answered:st.getState().dailyQuiz.answeredIds.length,
      chars:(localStorage.getItem(selection.QUIZ_HISTORY_KEY)||"").length});
   }

   // Migracja ze starego stanu -96 bez osobnego klucza historii.
   reset();setDay(2);
   const oldIds=dq.questions.slice(0,20).map(x=>x.id);
   st.updateState(state=>{
    state.dailyQuiz.answeredIds=[...oldIds];
    state.dailyQuiz.lastCompletedDay=st.warsawTodayKey();
    state.dailyQuiz.lastSession=[{id:oldIds[0],question:dq.questions[0].question,ok:false}];
   });
   localStorage.removeItem(selection.QUIZ_HISTORY_KEY);
   const migrated=selection.readQuizHistory();
   const migratedPick=daily.pickDailyQuestions(data,[],st.getState().dailyQuiz.answeredIds,5,"all",Math.random,migrated);
   selection.recordQuizShown(migratedPick[0]);
   st.recordDailyQuizCompletion({score:1,total:1,answeredIds:[migratedPick[0].id],sessionLog:[],dateKey:st.warsawTodayKey()});
   extra.migration={
    entries:migrated.entries.length,
    repeated:migratedPick.filter(x=>oldIds.includes(x.id)).length,
    preserved:oldIds.every(id=>st.getState().dailyQuiz.answeredIds.includes(id)),
    stored:!!localStorage.getItem(selection.QUIZ_HISTORY_KEY)
   };

   // Ogólny filtr active === false, niezależny od identyfikatora qp-105.
   reset();setDay(0);
   {
    const bankData=await core.loadJSON("./content/quiz-przypomnienia.json");
    const naukaData=await core.loadJSON(((await import(new URL("js/config.js", document.baseURI).href)).NAUKA_FILE));
    const bankCopy=structuredClone(bankData),naukaCopy=structuredClone(naukaData);
    const restore=(target,source)=>{for(const k of Object.keys(target))delete target[k];Object.assign(target,structuredClone(source));};
    try{
     const neuro=bankData.questions.filter(x=>x.area==="neurologia");
     const disabled=neuro.slice(0,5);
     disabled.forEach((x,i)=>{x.active=false;});
     neuro[5].active=true;
     const area=bankData.areas.find(a=>a.id==="neurologia");
     area.count=3;
     area.label="Dział testowy z obszarów: pełna nazwa";
     const selectedNauka=enabled.find(x=>x.id.startsWith("nauka-bls-"));
     const match=selectedNauka.aliases.find(x=>x.startsWith("nauka:["));
     const [npId,nlId,nIndex]=JSON.parse(match.slice(6));
     const nPath=[naukaData.highlight,...naukaData.paths].find(x=>x.id===npId);
     const nLesson=nPath.lessons.find(x=>x.id===nlId);
     const nList=nLesson.quizzes?.length?nLesson.quizzes:[nLesson.quiz];
     nList[nIndex].active=false;
     st.registerQuizContent("./content/quiz-przypomnienia.json",bankData);
     st.registerQuizContent(((await import(new URL("js/config.js", document.baseURI).href)).NAUKA_FILE),naukaData);

     cfg.includeNauka=false;
     await mount(daily.dailyQuizScreen(null,new URLSearchParams()));
     const chip=q("dq-area-neurologia").textContent.trim();
     const poolText=q("dq-pool-count").textContent;
     const shown=[];
     let labelsOk=true;
     for(let i=0;i<4;i++){
      setDay(i);
      st.updateState(state=>{state.reviews=[];});
      localStorage.removeItem(selection.QUIZ_HISTORY_KEY);
      await mount(daily.dailyQuizScreen(null,new URLSearchParams("n=3")));
      click(q("dq-area-neurologia"));click(q("dq-start"));
      for(let k=0;!q("dq-summary");k++){
       if(k>10||!q("dq-question"))throw new Error("Nieprawidłowa sesja z filtrem active");
       shown.push(q("dq-question").textContent.trim());
       if(q("dq-area-label")?.textContent!==area.label)labelsOk=false;
       click(current.querySelector(".qopt"));click(q("dq-next"));
      }
     }
     const card=(id,x)=>({id,kind:"fiszka",category:"als",title:"Test",question:x.question??x.prompt,answer:"",source:"",reason:"Błąd",streak:0});
     reset();
     for(const x of disabled)st.addReview(card("qp-"+x.id,x));
     const nReviewId=nList.length>1?"lekcja-"+npId+"-"+nlId+"-p"+(nIndex+1):"lekcja-"+npId+"-"+nlId;
     st.addReview(card(nReviewId,nList[nIndex]));
     const added=st.getState().reviews.length;
     st.updateState(state=>{state.reviews=[
      ...disabled.map(x=>card("qp-"+x.id,x)),
      card(nReviewId,nList[nIndex]),
      card("qp-qp-105",hes),
      card("qp-"+neuro[5].id,neuro[5]),
      {...card("custom-inactive",{question:"Nieaktywna zapisana fiszka"}),active:false}
     ];});
     await mount(rev.reviewsScreen());
     const listOk=!!q("rev-state")&&!disabled.some(x=>current.textContent.includes(x.question));
     const visibleCount=st.visibleReviews().length;
     await mount(tabs.testyScreen());
     const testBadge=q("mode-powtorki")?.querySelector(".badge")?.textContent;
     await mount(rev.reviewSessionScreen());
     const reviewShown=current.querySelector(".flash .question")?.textContent.trim();
     const reviewBanner=q("rev-review-label")?.textContent||"";

     cfg.includeNauka=true;
     const supp=await selection.loadSupplementaryNauka(core.loadJSON);
     const normalized=daily.normalizeQuizPool(bankData).pool;
     const direct=[{id:"off",question:"Wyłączone",active:false},{id:"on",question:"Aktywne",active:true},{id:"legacy",question:"Bez pola"}];
     const drawn=selection.drawQuestions(direct,10).map(x=>x.id).sort();
     const selected=daily.pickDailyQuestions(direct,[],[],5,"all").map(x=>x.id).sort();

     const alsPath=naukaData.paths.find(x=>x.id==="als");
     const alsLesson=alsPath.lessons.find(x=>x.id==="l1");
     const alsFirst=alsLesson.quizzes[0];
     alsFirst.active=false;
     st.registerQuizContent(((await import(new URL("js/config.js", document.baseURI).href)).NAUKA_FILE),naukaData);
     reset();
     await mount(tabs.lessonScreen("als","l1"));
     const lessonButton=q("lesson-next").textContent;
     click(q("lesson-next"));
     const lessonTexts=[];
     for(let k=0;q("lesson-question");k++){
      if(k>10)throw new Error("Pętla lekcji active");
      lessonTexts.push(q("lesson-question").textContent.trim());
      const raw=alsLesson.quizzes.find(x=>norm(x.text??x.question??x.prompt)===norm(lessonTexts.at(-1)));
      const correct=raw.correct??raw.correctId??raw.options?.[raw.correctIndex]?.key;
      click([...current.querySelectorAll(".qopt")].find(b=>b.dataset.optId!==correct));
      if(!q("lesson-quiz-next"))break;
      click(q("lesson-quiz-next"));
     }
     const lessonReviewIds=st.getState().reviews.map(x=>x.id).sort();

     // Dowolna wartość w areas[].count i etykieta są odczytywane z metadanych.
     area.count=2;
     cfg.includeNauka=false;
     await mount(daily.dailyQuizScreen(null,new URLSearchParams()));
     const metadataChip=q("dq-area-neurologia").textContent.trim();
     extra.activeFilter={
      config:cfg.excludeDailyIds.length,chip,metadataChip,poolText,
      hiddenNeverShown:!shown.some(t=>disabled.some(x=>norm(x.question)===norm(t))),
      shownUnique:new Set(shown).size,labelsOk,added,listOk,visibleCount,testBadge,
      reviewOk:reviewShown===neuro[5].question,reviewBanner,
      normalized:normalized.length,supplement:supp.length,
      naukaHidden:!supp.some(x=>x.id===selectedNauka.id),drawn,selected,
      lessonButton,lessonCount:lessonTexts.length,
      lessonHidden:!lessonTexts.includes(alsFirst.text??alsFirst.question??alsFirst.prompt),
      lessonReviewIds
     };
    }finally{
     cfg.includeNauka=true;
     restore(bankData,bankCopy);restore(naukaData,naukaCopy);
     st.registerQuizContent("./content/quiz-przypomnienia.json",bankData);
     st.registerQuizContent(((await import(new URL("js/config.js", document.baseURI).href)).NAUKA_FILE),naukaData);
     reset();
    }
   }

   // Decyzja House'a: urazy/l10/2 zostaje w lekcji, ale nie w quizie dnia.
   reset();setDay(0);
   {
    const targetPath=nauka.paths.find(x=>x.id==="urazy");
    const targetLesson=targetPath.lessons.find(x=>x.id==="l10");
    const target=targetLesson.quizzes[2];
    st.updateState(state=>{state.reviews=[{id:"lekcja-urazy-l10-p3",kind:"fiszka",category:"urazy",title:"Lekcja",question:target.question,answer:target.options.find(o=>o.key===target.correct).text,source:"",reason:"Błąd",streak:0}];});
    const trauma=[];
    for(let i=0;i<12;i++){setDay(i);trauma.push(...(await playDaily("urazy",5)).map(x=>x.id));}
    reset();
    await mount(tabs.lessonScreen("urazy","l10"));
    click(q("lesson-next"));
    const inLesson=[];
    for(let k=0;q("lesson-question");k++){
     if(k>10)throw new Error("Pętla lekcji urazy/l10");
     inLesson.push(q("lesson-question").textContent.trim());
     click(current.querySelector(".qopt"));
     if(!q("lesson-quiz-next"))break;
     click(q("lesson-quiz-next"));
    }
    extra.traumaExclusion={
     configured:cfg.excludeNaukaIds.includes("nauka-urazy-l10-2"),
     daily:trauma.includes("nauka-urazy-l10-2")||trauma.includes("excluded:urazy/l10/2")||violations.excluded.includes("urazy/l10/2"),
     qp135:trauma.includes("qp-135"),
     lesson:inLesson.includes(target.question),lessonCount:inLesson.length
    };
   }

   // Fiszkę zapisano w brzmieniu v1.0; wyświetlamy treść z v1.2.
   reset();
   {
    const saved={"id": "qp-qp-05", "kind": "fiszka", "category": "als", "title": "ALS i RKO dorosłych", "question": "U dorosłego utrzymuje się oporne VF po 3 kolejnych wyładowaniach mimo prawidłowo przyklejonych elektrod. Co zalecają opracowania oparte na ERC 2025?", "answer": "Rozważenie zmiany położenia elektrod, na przykład na przednio-tylne, bez rutynowego stosowania podwójnej defibrylacji poza badaniami", "source": "ERC 2025 ALS. Oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału.", "reason": "Błąd w szybkim quizie dnia", "streak": 0};
    const currentQ=dq.questions.find(x=>"qp-"+x.id===saved.id);
    const hesQ=dq.questions.find(x=>x.id==="qp-105");
    const readCard=async card=>{
     st.updateState(state=>{state.reviews=[
      card,
      {id:"qp-"+hesQ.id,kind:"fiszka",category:"torba",title:"Nieaktywna",question:hesQ.question,answer:hesQ.options[hesQ.correctIndex],source:"",reason:"Błąd",streak:0}
     ];});
     await mount(rev.reviewSessionScreen());
     if(q("rev-show"))click(q("rev-show"));
     return {
      question:current.querySelector(".flash .question")?.textContent.trim(),
      text:current.querySelector(".flash")?.textContent||"",
      hidden:!current.textContent.includes(hesQ.question),
      count:current.querySelector("h1")?.textContent.trim()
     };
    };
    const shown=await readCard(saved);
    const storageUnchanged=st.getState().reviews.find(x=>x.id===saved.id)?.answer===saved.answer;
    const missing=await readCard({...saved,id:"qp-usuniete-pytanie",question:"Zapisane pytanie usunięte z puli",answer:"Zapisana odpowiedź usunięta z puli"});
    const lessonCard=nauka.paths.find(x=>x.id==="urazy").lessons.find(x=>x.id==="l10").quizzes[2];
    const lesson=await readCard({...saved,id:"lekcja-urazy-l10-p3",category:"urazy",question:"Stara treść pytania z lekcji",answer:"Stara odpowiedź z lekcji"});
    const cached=await core.loadJSON("./content/quiz-przypomnienia.json");
    const cq=cached.questions.find(x=>x.id===currentQ.id);
    const originalQuestion=cq.question;
    let changedQuestion;
    try{
     cq.question="Aktualne brzmienie pytania testowego";
     changedQuestion=await readCard(saved);
    }finally{cq.question=originalQuestion;}
    const expectedAnswer=currentQ.options[currentQ.correctIndex];
    extra.currentReviews={
     differs:saved.answer!==expectedAnswer,
     current:shown.question===currentQ.question&&shown.text.includes(expectedAnswer)&&!shown.text.includes(saved.answer),
     storageUnchanged,
     fallback:missing.question==="Zapisane pytanie usunięte z puli"&&missing.text.includes("Zapisana odpowiedź usunięta z puli"),
     lesson:lesson.question===lessonCard.question&&lesson.text.includes(lessonCard.options.find(o=>o.key===lessonCard.correct).text),
     changedQuestion:changedQuestion.question==="Aktualne brzmienie pytania testowego",
     inactiveHidden:[shown,missing,lesson,changedQuestion].every(x=>x.hidden&&x.count==="Powtórka 1 z 1"),
     shown
    };
   }
   reset();

   extra.numericDistinction=selection.normalizeQuestionText("Dawka 1,5 mg?")!==selection.normalizeQuestionText("Dawka 15 mg?");

   // Mała pula filtrów sprawdza pełną dostępną długość.
   extra.small=daily.pickDailyQuestions(data.slice(0,2),[],[],5,"all").length;
   extra.empty=daily.pickDailyQuestions([],[],[],5,"all").length;

   if(current?._onLeave)current._onLeave();
   reset();setDay(0);
   await playDaily("all",5);
   extra.persisted=st.getState().dailyQuiz.lastSession.map(x=>x.id);
  }
  host.remove();

  let scenarioNodes=0,scenarioQuestions=0;
  for(const s of idx.scenarios.filter(x=>!x.hidden)){
   const sc=await get("scenarios/"+s.file);
   scenarioNodes+=Object.keys(sc.nodes||{}).length;
   for(const n of Object.values(sc.nodes||{}))if(n&&(n.question||n.prompt||n.pytanie))scenarioQuestions++;
  }
  const unique=a=>new Set(a.map(norm)).size;
  extra.bannerCounts=bannerCounts;
  return {
   stats,extra,
   pools:{
    daily:dq.questions.length,
    dailyUnique:unique(dq.questions.map(x=>x.question)),
    areas:Object.fromEntries(areas.map(a=>[a,dq.questions.filter(x=>x.area===a).length])),
    lessons:lessons.reduce((n,x)=>n+x.list.length,0),
    lessonCount:lessons.length,
    auscultation:osld.lessons.reduce((n,l)=>n+(l.quizzes||[]).length,0),
    auscultationCount:osld.lessons.length,
    legacy:legacy.questions.length,
    scenarios:idx.scenarios.filter(x=>!x.hidden).length,
    scenarioNodes,scenarioQuestions,
    reviewsKnown:reviewBank.length,
    reviewsUnique:unique(reviewBank.map(x=>x.question))
   },
   daily30:dailyRuns[0],mixed30:mixedRuns[0],dailyRuns,mixedRuns,violations,
   lessonOrders:lessonOrders.size
  };
 },{SESSIONS,mode});

 const combined=quiz.questions.map(x=>({id:x.id,area:x.area,question:x.question}));
 if(mode!=="baseline"){
  const n=JSON.parse(fs.readFileSync(path.join(root,fs.readFileSync(root + "/js/config.js", "utf8").match(/export const NAUKA_FILE = "[.][/]([^"]+)"/)[1]),"utf8"));
  for(const p of [n.highlight,...n.paths])for(const l of p.lessons){
   const list=l.quizzes?.length?l.quizzes:[l.quiz];
   list.forEach((x,i)=>combined.push({id:"nauka-"+p.id+"-"+l.id+"-"+i,area:({torba:"leki",pulapki:"kompetencje"})[p.id]||p.id,question:x.question}));
  }
 }
 for(const [name,s] of Object.entries(result.stats)){
  console.log("STAT: "+name+" "+JSON.stringify(s));
 }
 console.log("PULA: "+JSON.stringify(result.pools));
 console.log("30 DNI: "+JSON.stringify(result.daily30));
 if(mode==="baseline"){
  check("symulacja bazowa bez błędów JS",errors.length===0,errors);
 }else{
  for(const [name,s] of Object.entries(result.stats)){
   check(name+": co najmniej 300 sesji",s.sessions>=SESSIONS,s);
   check(name+": ocenianie bez błędów",s.scoringErrors===0,s);
   if(name!=="reviews"){
    check(name+": brak powtórzeń tekstu w sesji",s.withRepeats===0,s);
    check(name+": brak powtórzeń id w sesji",s.withIdRepeats===0,s);
   }
  }
  for(const [name,runs] of [["daily",result.dailyRuns],["dailyMixed",result.mixedRuns]]){
   const bad=runs.filter(run=>{const ids=run.flatMap(x=>x.ids);return new Set(ids).size!==ids.length||run.length!==30||new Set(run.map(x=>x.day)).size!==30;});
   check(name+": 30 kolejnych dni bez powtórzeń, gdy pula wystarcza",bad.length===0,bad.slice(0,1));
   const areaOf=new Map(combined.map(x=>[x.id,x.area]));
   const mixed=runs.flat().filter(x=>new Set(x.ids.map(id=>areaOf.get(id))).size!==Math.min(5,6));
   check(name+": każde 5 pytań pochodzi z 5 różnych działów",mixed.length===0,mixed.slice(0,2));
   const counts={};
   for(const id of runs.flat().flatMap(x=>x.ids)){const a=areaOf.get(id);counts[a]=(counts[a]||0)+1;}
   console.log("DZIAŁY: "+name+" "+JSON.stringify(counts));
   // 150 pytań w 30 dniach na 13 działów wyczerpuje najmniejsze działy.
   const vals=Object.values(counts);
   check(name+": losowanie obejmuje wszystkie 13 działów i rozkłada pytania równomiernie",Object.keys(counts).length===13&&!Object.keys(counts).includes("undefined")&&Math.max(...vals)-Math.min(...vals)<=Math.max(80,Math.max(...vals)*0.25),counts);
  }
  {
   const b=result.extra.bank;
   const number=c=>Number((c?.text.match(/\((\d+)\)\s*$/)||[])[1]);
   const ids=Object.keys(b.declared);
   const combined=b.combinedChips.filter(c=>c.id!=="all");
   const bank=b.bankChips.filter(c=>c.id!=="all");
   check("bank v1.3: 160 pytań i 13 chipów obszarów z poprawnymi liczbami",
    b.version==="1.3.0"&&b.questions===160&&b.areas===13&&combined.length===13&&bank.length===13&&
    number(b.combinedChips.find(c=>c.id==="all"))===310&&combined.reduce((sum,c)=>sum+number(c),0)===310&&number(combined.find(c=>c.id==="urazy"))===51&&number(combined.find(c=>c.id==="als"))===46&&number(bank.find(c=>c.id==="als"))===12&&number(bank.find(c=>c.id==="urazy"))===8&&number(b.bankChips.find(c=>c.id==="all"))===159&&
    ids.every(id=>number(combined.find(c=>c.id===id))===b.expectedCombined[id]&&number(bank.find(c=>c.id===id))===b.declared[id]),b);
   check("chipy obszarów używają pełnych etykiet z areas",ids.every(id=>
     combined.find(c=>c.id===id)?.text===b.declaredLabels[id]+" ("+b.expectedCombined[id]+")"&&
     bank.find(c=>c.id===id)?.text===b.declaredLabels[id]+" ("+b.declared[id]+")"),b);
   check("qp-105 nigdy nie pada w quizie dnia i nie trafia do Powtórek",
    result.violations.dailyExcluded.length===0&&b.hesSeen===0&&b.blockedReview&&b.hiddenFromReviews&&b.lekiSeen===24,b);
  }
  if(mode!=="baseline"){
   const a=result.extra.activeFilter,bc=result.extra.bannerCounts;
   check("baner Treść do weryfikacji przy każdym pytaniu quizu dnia, także nowym i z Nauki",
    result.violations.banners.length===0&&bc.newBank>0&&bc.nauka>0,result.violations.banners.slice(0,5));
   check("etykieta działu przy pytaniu pochodzi z areas",result.violations.areaLabels.length===0,result.violations.areaLabels.slice(0,5));
   check("ogólny filtr active === false: losowanie, Nauka, lekcje, Powtórki i liczniki",
    !!a&&a.config===0&&a.chip==="Dział testowy z obszarów: pełna nazwa (3)"&&
    a.metadataChip==="Dział testowy z obszarów: pełna nazwa (2)"&&a.poolText.includes("154")&&
    a.hiddenNeverShown&&a.shownUnique===3&&a.labelsOk&&a.added===0&&a.listOk&&
    a.visibleCount===1&&a.testBadge==="1"&&a.reviewOk&&a.reviewBanner.includes("Treść do weryfikacji")&&
    a.normalized===154&&a.supplement===150&&a.naukaHidden&&
    a.drawn.join()==="legacy,on"&&a.selected.join()==="legacy,on"&&
    a.lessonButton.includes("(4)")&&a.lessonCount===4&&a.lessonHidden&&
    a.lessonReviewIds.join()===[2,3,4,5].map(i=>"lekcja-als-l1-p"+i).join(),a);
  }
  {
   const t=result.extra.traumaExclusion,c=result.extra.currentReviews;
   check("urazy/l10/2 nigdy nie pada w quizie dnia, ale dalej jest w lekcji Nauki",
    !!t&&t.configured&&!t.daily&&t.lesson&&t.lessonCount===5&&!result.violations.excluded.includes("urazy/l10/2"),t);
   check("Powtórki: fiszka z v1.0 wyświetla treść v1.2, fallback tylko dla brakującego id, nieaktywne ukryte",
    !!c&&c.differs&&c.current&&c.storageUnchanged&&c.fallback&&c.lesson&&c.changedQuestion&&c.inactiveHidden,c);
  }
  check("quiz dnia: żadne wykluczone pytanie nie pada",result.violations.excluded.length===0,result.violations.excluded);
  check("quiz dnia: brak pytań z osłuchiwania",result.violations.audio.length===0,result.violations.audio);
  check("quiz dnia: pytania z grup House'a nie padają razem",result.violations.groups.length===0,result.violations.groups);
  check("Testy: 3 pytania z obszaru bez powtórzeń z poprzedniego dnia",result.stats.tests.withPreviousRepeats===0,result.stats.tests);
  check("Powtórki: świadome powtarzanie do opanowania",result.stats.reviews.withIdRepeats===result.stats.reviews.sessions,result.stats.reviews);
  const e=result.extra;
  console.log("DODATKOWE: "+JSON.stringify(e));
  check("deduplikacja po id i znormalizowanym tekście w 300 losowaniach",e.syntheticBad===0,e.syntheticBad);
  check("Powtórki: zdublowane karty pokazane tylko jako jedna, opanowane wszystkie id",e.reviewDedup.seen.length===4&&e.reviewDedup.remaining===0,e.reviewDedup);
  check("kolejna seria tego samego dnia bez wcześniejszych pytań",e.sameDayOverlap===0,e.sameDayOverlap);
  check("historia zapisana w localStorage",e.historyKey.length===1,e.historyKey);
  check("błędne odpowiedzi zapisane w Powtórkach i nie wracają tego samego dnia",e.wrong.sameDayWrong===0&&e.wrong.savedReviews===5,e.wrong);
  check("następnego dnia błędne pytania mogą wrócić zgodnie z historią",e.wrong.daysNext>0,e.wrong);
  check("przerwana sesja zapisuje pokazane pytanie",!e.abandonedRepeated,e);
  check("uszkodzona historia nie blokuje quizu",e.corruptSession===5,e);
  check("wyczerpanie puli: pełna rotacja i najstarsze pytania",e.exhausted.bad===0&&e.exhausted.uniqueFirst===e.exhausted.expectedFirst&&e.exhausted.uniqueTotalThroughBoundary===310&&e.exhausted.oldestMatches,e.exhausted);
  check("historia: jeden wpis na pytanie, pełne answeredIds, mniej niż 256 KiB",e.exhausted.answered===310&&e.exhausted.historyEntries===310&&e.exhausted.historyChars*2<256*1024,e.exhausted);
  check("Nauka: 226 pytań, 151 dołączone, pula (160 - 1) + 151 = 310",e.supplement.enabled&&e.supplement.allLessons===226&&e.supplement.enabledCount===151&&e.supplement.shownPool.includes("310"),e.supplement);
  check("Nauka: brak wykluczeń i osłuchiwania, poprawne mapowanie odpowiedzi",e.supplement.excluded===0&&e.supplement.audio===0&&e.supplement.correctMapping,e.supplement);
  check("Nauka: przełącznik wyłącza dolosowanie i dodatkowe wykluczenia działają",e.supplement.disabled===0&&e.supplement.reads===0&&e.supplement.disabledPool.includes("159")&&e.supplement.missing===0&&e.supplement.additional===150,e.supplement);
  check("Nauka: wykluczona fiszka zostaje w Powtórkach, ale nie wchodzi do quizu dnia",e.excludedReviewSeen===0&&e.excludedReviewRetained,e);
  for(const f of e.future)check("przyszły bank "+f.size+": pełna historia i mieszanie działów",f.normalized===f.size&&f.bad===0&&f.mixedBad===0&&f.answered===f.size&&f.chars*2<256*1024&&Math.max(...Object.values(f.distribution))-Math.min(...Object.values(f.distribution))<=2,f);
  check("migracja historii z -96",e.migration.entries===20&&e.migration.repeated===0&&e.migration.preserved&&e.migration.stored,e.migration);
  check("normalizacja rozróżnia wartości liczbowe",e.numericDistinction,e.numericDistinction);
  check("mała i pusta pula",e.small===2&&e.empty===0,e);

  const before=result.extra.persisted;
  await page.goto("about:blank");
  await page.goto(BASE+"#/testy");
  await page.waitForSelector('[data-screen="testy"]');
  const afterReload=await page.evaluate(async(previous)=>{
   const imports=JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports;
   const m=await import(new URL(imports["./js/screens/daily-quiz.js"],document.baseURI).href);
   const st=await import(new URL(imports["./js/storage.js"],document.baseURI).href);
   const el=await m.dailyQuizScreen(null,new URLSearchParams());
   document.body.append(el);
   window.scrollTo=()=>{};
   el.querySelector('[data-testid="dq-start"]').click();
   for(let i=0;!el.querySelector('[data-testid="dq-summary"]');i++){
    if(i>=10)throw new Error("Pętla po przeładowaniu: "+el.textContent.slice(0,300));
    const option=el.querySelector('.qopt'), next=()=>el.querySelector('[data-testid="dq-next"]');
    if(!option)throw new Error("Brak pytania po przeładowaniu: "+el.textContent.slice(0,300));
    option.click();
    if(!next())throw new Error("Brak przejścia po przeładowaniu");
    next().click();
   }
   el.remove();return st.getState().dailyQuiz.lastSession.map(x=>x.id);
  },before);
  check("historia przetrwa przeładowanie aplikacji",afterReload.length===5&&!afterReload.some(id=>before.includes(id)),{before,afterReload});
  // Zapisane wcześniej powtórki są filtrowane już przy starcie aplikacji.
  await page.evaluate(async()=>{
   const imports=JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports;
   const st=await import(new URL(imports["./js/storage.js"],document.baseURI).href);
   const d=await (await fetch("./content/quiz-przypomnienia.json")).json();
   st.updateState(s=>{s.reviews=d.questions.filter(x=>x.active===false).map(x=>({
    id:"qp-"+x.id,kind:"fiszka",category:"torba",title:"Wyłączona fiszka testowa",
    question:x.question,answer:x.options[x.correctIndex],source:"",reason:"Błąd",streak:0
   }));});
  });
  await page.goto("about:blank");
  await page.goto(BASE+"?recenzja=0#/powtorki");
  await page.waitForSelector('[data-testid="reviews-empty"]');
  check("po ponownym uruchomieniu zapisane nieaktywne pytania są ukryte w Powtórkach",
   !(await page.locator("body").innerText()).includes("Wyłączona fiszka testowa"));
  let startupBanners=true,startupCount=0;
  await page.goto(BASE+"?recenzja=0#/szybki-quiz");
  await page.waitForSelector('[data-testid="dq-start"]');
  const reviewModeOff=await page.evaluate(()=>![...document.querySelectorAll('[data-testid="dq-review-label"]')].length);
  await page.locator('[data-testid="dq-start"]').click();
  for(let i=0;i<5;i++){
   await page.waitForSelector('[data-testid="dq-question"]');
   const b=page.locator('[data-testid="dq-review-label"]');
   startupBanners=startupBanners&&await b.isVisible()&&(await b.innerText()).includes("Treść do weryfikacji");
   startupCount++;
   await page.locator('.qopt').first().click();
   await page.locator('[data-testid="dq-next"]').click();
  }
  check("baner widoczny przy wyłączonym trybie recenzji",startupBanners&&startupCount===5&&!reviewModeOff,{startupBanners,startupCount,reviewModeOff});
  check("brak błędów JS",errors.length===0,errors);
 }
}catch(e){check("przebieg testu",false,String(e.stack||e));}
finally{
 await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));
}
if(process.env.QUIZ_RESULT&&result)fs.writeFileSync(process.env.QUIZ_RESULT,JSON.stringify(result,null,2));
console.log("WYNIK: "+pass+" PASS, "+fail+" FAIL");
process.exitCode=fail?1:0;
