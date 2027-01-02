/** Nowe karty, Nauka i Wiedza 0.8.5-86: MD5, indeks, precache i wyświetlanie. */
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
const manifest=json('tools/md5-0.8.5-95.json');
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const md5=b=>crypto.createHash('md5').update(b).digest('hex');
const idx=json('scenarios/index.json');
check('minEngineBuild 101',String(idx.minEngineBuild)==="101",idx.minEngineBuild);
for(const m of [...manifest.files,...(manifest.content||[])]) {
 const buf=fs.existsSync(path.join(root,m.new))?fs.readFileSync(path.join(root,m.new)):Buffer.from('');
 check('MD5 '+m.new,md5(buf)===m.md5,md5(buf));
 check('precache '+m.new,sw.includes('"./'+m.new+'"'));
 check('stary plik zachowany '+m.old,fs.existsSync(path.join(root,m.old)));
 if(m.new.startsWith('scenarios/')) {
  check('indeks '+m.new,idx.scenarios.some(x=>'scenarios/'+x.file===m.new));
  check('stara karta poza indeksem '+m.old,!idx.scenarios.some(x=>'scenarios/'+x.file===m.old));
 }
}
let browser;
try {
 browser=await pw.chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:360,height:780},colorScheme:'light',serviceWorkers:'block'});
 const page=await ctx.newPage();
 const errors=[],requests=[];
 page.on('response',r=>{if(r.status()>=400)errors.push('HTTP '+r.status()+' '+r.url());});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 page.on('request',r=>requests.push(new URL(r.url()).pathname.replace(/^[/]/,'')));
 await page.goto(BASE);
 const results=await page.evaluate(async base=>{
  localStorage.removeItem('zrm-trener-recenzja');
  const load=f=>import(base+'js/'+f);
  const [scenario,amp,core,tabs,wiedza,alg,bad,jed,ekg]=await Promise.all([
   'screens/scenario.js','screens/ampularium.js','core.js','screens/tabs.js','screens/wiedza.js',
   'screens/algorytmy.js','screens/badania.js','screens/jednostki.js','screens/wiedza-ekg.js'].map(load));
  await amp.loadGrafika(base+'scenarios/grafika/');
  const get=async f=>(await fetch(base+f)).json();
  const out=[];
  const norm=s=>String(s??'').replace(new RegExp(String.fromCharCode(92)+'s+','g'),' ').trim();
  async function render(name,fn,expected='',banner=null) {
   try {
    const el=await fn();
    if(!el)throw new Error('brak ekranu');
    document.body.replaceChildren(el);
    el.querySelectorAll('details').forEach(d=>d.open=true);
    const text=norm(el.textContent);
    const missing=[];
    if(expected&&!text.includes(norm(expected)))missing.push(expected);
    if(banner&&!text.includes(norm(banner)))missing.push(banner);
    const removed=['Rysunek poglądowy · wersja robocza','(propozycja roli, do zatwierdzenia)','dawka do ustalenia — bez podkroku','[Treść opracowania — po recenzji klinicznej]'].filter(x=>text.includes(x));
    out.push({name,ok:!missing.length&&!removed.length&&!text.includes('Nie udało się wczytać treści'),detail:{missing,removed,text:missing.length?text.slice(0,300):''}});
   }catch(e){out.push({name,ok:false,detail:String(e?.stack||e)});}
  }
  const n=await get(((await import(new URL("js/config.js", document.baseURI).href)).NAUKA_FILE.slice(2)));
  await render('Nauka',()=>tabs.naukaScreen());
  for(const p of [n.highlight,...n.paths]) {
   await render('Nauka/'+p.id,()=>tabs.pathScreen(p.id),p.title);
   for(const l of p.lessons||[])await render('Lekcja/'+p.id+'/'+l.id,()=>tabs.lessonScreen(p.id,l.id),l.title);
  }
  const drugs=await get('content/leki-wiedza-v4.2.json');
  await render('Wiedza/leki',()=>wiedza.lekiPanel(),'','Treść do weryfikacji');
  for(const d of drugs.drugs)await render('Lek/'+d.id,()=>wiedza.lekCardScreen(d.id),wiedza.displayName(d),'Treść do weryfikacji');
  const algs=await get('content/algorytmy-wiedza-v3.json');
  await render('Wiedza/algorytmy',()=>alg.algorytmyPanel(),'','Treść do weryfikacji');
  for(const a of algs.algorithms)await render('Algorytm/'+a.id,()=>alg.algorytmDetailScreen(a.id),a.shortTitle,'Treść do weryfikacji');
  const b=await get('content/badania-wiedza-v1.1.json');
  await render('Wiedza/badania',()=>bad.badaniaPanel(),'','Treść do weryfikacji');
  for(const a of b.examinations)await render('Badanie/'+a.id,()=>bad.badanieDetailScreen(a.id),a.name,'Treść do weryfikacji');
  const e=await get('content/ekg-wiedza-v1.1.json');
  await render('Wiedza/ekg',()=>ekg.ekgPanel(),'','Treść do weryfikacji');
  for(const a of e.cards)await render('EKG/'+a.id,()=>ekg.ekgDetailScreen(a.id),a.name,'Treść do weryfikacji');
  const u=await get('content/jednostki-i-stezenia-v1.1.json');
  await render('Jednostki',()=>jed.jednostkiScreen(),u.tytul,'Treść do weryfikacji');
  const index=await get('scenarios/index.json');
  for(const m of index.scenarios.filter(x=>/^(0[1-9]|1[0-2])-/.test(x.file))) {
   const sc=await get('scenarios/'+m.file);
   await render('Briefing/'+m.file,()=>scenario.briefingScreen(sc.id,new URLSearchParams()));
  }
  const w=await get('content/wiedza.json');
  for(const i of w.items)await render('Do druku/'+i.id,()=>tabs.wiedzaItemScreen(i.id),'ERC i PRC nie zatwierdziły tego materiału.','ERC');
  return out;
 },BASE);
 for(const r of results)check(r.name,r.ok,JSON.stringify(r.detail));
 check('wyświetlono ekrany',results.length>100,results.length);
 for(const m of manifest.files) {
  check('aplikacja pobiera nowy plik '+m.new,requests.includes(m.new));
  check('aplikacja nie pobiera starego pliku '+m.old,!requests.includes(m.old));
 }
 await page.emulateMedia({media:'print'});
 const printed=await page.evaluate(async base=>{
  const tabs=await import(base+'js/screens/tabs.js');
  const w=await (await fetch(base+'content/wiedza.json')).json();
  const out=[];
  for(const i of w.items) {
   document.body.replaceChildren(await tabs.wiedzaItemScreen(i.id));
   out.push({title:i.title,text:document.body.innerText});
  }
  return out;
 },BASE);
 for(const p of printed)check('druk '+p.title,!p.text.includes('[Treść opracowania — po recenzji klinicznej]')&&p.text.includes('ERC i PRC nie zatwierdziły')&&/makieta|Materiał edukacyjny|Treść do weryfikacji|DO WERYFIKACJI/i.test(p.text),p.text);
 check('brak błędów JS, konsoli i HTTP',errors.length===0,errors.join(' | '));
}catch(e){fail++;console.error('FAIL: wyjątek',e);}
finally{await browser?.close();server.close();}
console.log('WYNIK: '+pass+' PASS, '+fail+' FAIL');
process.exitCode=fail?1:0;
