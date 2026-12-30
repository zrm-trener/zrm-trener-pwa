/**
 * 93 pozycje z raportu rozbieżności 2026-12-30 oraz pole reviewNote.
 * Użycie: node tools/test-ampularium-93.mjs [katalog-aplikacji]
 */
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
const show = (v) => v == null || v === "" ? "(brak)" : Array.isArray(v) ? v.join(" / ") : String(v);
const txtReview = (v) => v == null ? "" : String(v).trim();
const norm = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

// Oczekiwana nazwa wyprowadzona niezależnie z danych karty.
function expectedName(it) {
  let name = norm(it.name);
  const label = norm(it.label);
  if (!name || (/\d$/.test(name) && label.startsWith(name) && /^,\d/.test(label.slice(name.length)))) {
    name = label.split(/\s*\(|,(?!\d)|\s+[–—]\s+|\s+\d+(?:,\d+)?\s*(?:mg|µg|mcg|g|ml|j\.)(?![\p{L}])/iu)[0].trim();
  }
  name = name.replace(/\s*\(po teletransmisji EKG i konsultacji\)/giu, "").trim();
  const allowed = ["Glukoza 20%", "Magnezu siarczan 20%, 2 g/10 ml", "Glukoza 5%", "Sodu wodorowęglan 8,4%", "Sodu chlorek 0,9%", "NaCl 0,9%", "Chlorek sodu 0,9%"];
  if (name && it.concentrationConfirmed !== true && !allowed.includes(name)) name = name.replace(/\s+\d+(?:,\d+)?\s*%(?:\s*,\s*[^,]+)?\s*$/u, "").trim() || name;
  return name || "Brak nazwy w karcie";
}

const cards = json("scenarios/index.json").scenarios.filter((m) => /^(0[1-9]|1[0-2])-/.test(m.file)).sort((a, b) => a.file.localeCompare(b.file));
check("12 aktywnych kart", cards.length === 12, String(cards.length));
const manifest = json("scenarios/grafika/ampularium/manifest.json");
const amp = new Map(json("scenarios/grafika/ampularium/" + manifest.substancje).substancje.map((s) => [s.id, s]));

const fixturePath = path.join(repo, "tools/fixtures/ampularium-93-2026-12-30.json");
const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
check("93 unikalne pozycje z raportu", fixture.items.length === 93 && new Set(fixture.items.map(x => [x.card,x.node,x.id].join("/"))).size === 93);
const sourceDoc = process.env.AMP_REPORT;
if (sourceDoc) {
  const md5 = (await import("node:crypto")).createHash("md5").update(fs.readFileSync(sourceDoc)).digest("hex");
  check("MD5 raportu rozbieżności", md5 === fixture.md5 && md5 === "e86da8aaa6a81c38c08dec5ab3a29165", md5);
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
let browser;
try {
  browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("response", (r) => { if (r.status() >= 400) errors.push("HTTP " + r.status() + " " + r.url()); });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(BASE);
  const loaded = await page.evaluate(async (base) => {
    const mod = await import(base + "js/screens/ampularium.js");
    window.ampTest = mod;
    return mod.loadGrafika(base + "scenarios/grafika/");
  }, BASE);
  check("wczytanie ampularium", loaded);


  async function renderCompare(node, scenarioId = null, width = null) {
    if (width) await page.setViewportSize({width, height:844});
    return page.evaluate(async ({node, scenarioId}) => {
      const mod=window.ampTest;
      const el=()=>document.createElement("div");
      const state={startedAt:1,interactive:{work:{drugs:node.items.filter(i=>!i.neutral).map(i=>({itemId:i.id}))}}};
      const view=mod.renderBag(node,state,{act(){}},{questionBlock:el,stickyFoot: (...xs) => { const e=document.createElement("div"); e.append(...xs.filter(Boolean)); return e; },finishBtn:el,seeded:l=>[...l],order:(_k,l)=>[...l],scenarioId});
      document.body.replaceChildren(view.el);
      view.el.querySelector('[data-testid="drugs-next"]').click();
      for(const d of view.el.querySelectorAll(".ap-details"))d.open=true;
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const shape=(e)=> e.tagName.toLowerCase()+"["+e.className+"]("+[...e.children].map(shape).join(",")+")";
      return node.items.filter(i=>!i.neutral).map(it=>{
        const cell=[...view.el.querySelectorAll("[data-id]")].find(c=>c.dataset.id===it.id);
        const det=[...view.el.querySelectorAll(".ap-details")].find(d=>d.dataset.testid==="details-"+it.id);
        const box=det?.closest(".ix-dose");
        const dl=det?.querySelector("dl");
        const rows=[...(dl?.querySelectorAll("dt")||[])].map(dt=>({label:dt.textContent,value:dt.nextElementSibling?.textContent||"",field:dt.nextElementSibling?.dataset.field||"",height:Math.round(dt.nextElementSibling?.getBoundingClientRect().height||0)}));
        const cr=cell?.getBoundingClientRect();
        const svgShape=e=>e.tagName.toLowerCase()+"["+(e.getAttribute("class")||"")+"]"+(e.tagName.toLowerCase()==="text"?"":"("+[...e.children].map(svgShape).join(",")+")");
        const svg=cell?.querySelector("svg");
        return {
          id:it.id,
          rows,
          structure:det?shape(det):null,
          fields:rows.map(r=>r.label+"="+r.field),
          detailsHeight:Math.round(det?.getBoundingClientRect().height||0),
          titleHeight:Math.round(box?.querySelector(":scope > p")?.getBoundingClientRect().height||0),
          titleStructure:box?.querySelector(":scope > p")?shape(box.querySelector(":scope > p")):null,
          cellClass:cell?.className,
          cellChildren:cell?[...cell.children].map(c=>c.tagName.toLowerCase()+"."+(c.getAttribute("class")||"")).join("|"):null,
          cellAttrs:cell?[...cell.attributes].map(a=>a.name).sort().join("|"):null,
          cellSize:cr?[Math.round(cr.width),Math.round(cr.height)].join("x"):null,
          svgShape:svg?svgShape(svg).replace(/(?:text\[op-nazwa\],?)+/g,"text[op-nazwa]"):null,
          svgAttrs:svg?[...svg.attributes].filter(a=>a.name.startsWith("data-")||a.name==="style").map(a=>a.name+"="+a.value).sort().join("|"):null,
          section:cell?.closest("[data-testid=bag-rest], [role=tabpanel]")?.id || ""
        };
      });
    },{node,scenarioId});
  }

  let checkedNodes=0, checkedItems=0;
  try {
    for(const review of [false,true]) {
      await page.evaluate(review=>{
        if(review)localStorage.setItem("zrm-trener-recenzja","1");
        else localStorage.removeItem("zrm-trener-recenzja");
      },review);
      for(const m of cards) {
        const sc=json("scenarios/"+m.file);
        for(const [nid,node] of Object.entries(sc.nodes)) {
          if(node.type!=="drugSelection")continue;
          const rows=await renderCompare(node,m.id);
          const uniform=!review && m.id==="anafilaksja-01" && nid==="krok-3";
          const problems=[];
          if(!review)checkedNodes++;
          for(const r of rows) {
            if(!review)checkedItems++;
            const it=node.items.find(i=>i.id===r.id);
            const get=l=>r.rows.find(x=>x.label===l);
            const prefix=it.id+": ";
            if(uniform) {
              if(r.fields.join("|")!=="Nazwa=name|Stężenie=concentration|Opis z karty=description")problems.push(prefix+"niejednakowe pola "+r.fields.join("|"));
              continue;
            }
            const dose=norm(it.dose||it.dawka), route=norm(it.route||it.droga);
            const chooses=Boolean(it.doseStep?.options?.length)&&!it.doseStepPending;
            if(chooses) {
              if(!dose&&!route) {
                if(get("Dawka i droga podania")?.value!=="do wyboru poniżej")problems.push(prefix+"brak informacji o wyborze dawki i drogi");
              } else {
                if(!dose&&get("Dawka")?.value!=="do wyboru poniżej")problems.push(prefix+"brak informacji o wyborze dawki");
                if(!route&&get("Droga podania")?.value!=="do wyboru poniżej")problems.push(prefix+"brak informacji o wyborze drogi");
              }
            } else {
              for(const [label,value] of [["Dawka",dose],["Droga podania",route]]) {
                const row=get(label);
                if(!value) {
                  if(review ? row?.value!=="brak danych w karcie" : Boolean(row))problems.push(prefix+"nieprawidłowe puste pole "+label);
                } else if(!row)problems.push(prefix+"ukryto istniejące pole "+label);
              }
            }
            const conc=get("Stężenie");
            if(!norm(it.concentration)) {
              if(review ? conc?.value!=="brak danych w karcie" : Boolean(conc))problems.push(prefix+"nieprawidłowe puste stężenie");
            } else if(!conc)problems.push(prefix+"ukryto istniejące stężenie");
            if(!review && r.rows.some(x=>!norm(x.value)||x.value.includes("brak danych w karcie")))problems.push(prefix+"pusty element lub komunikat o braku");
          }
          check((review?"recenzja ":"uczeń ")+m.file+"/"+nid,problems.length===0,problems.join("; "));
        }
      }

      const synthetic=[
        {id:"s1",name:"Lek A",dose:"1 mg",route:"dożylnie"},
        {id:"s2",name:"Lek B",dose:"",route:null,concentration:"   "},
        {id:"s3",name:"Lek C",dose:"2 mg",route:"",doseStep:{question:"Wybierz",options:[{id:"a",label:"2 mg doustnie"},{id:"b",label:"2 mg dożylnie"}]}},
        {id:"s4",name:"Lek D",dose:"",route:"domięśniowo",doseStep:{question:"Wybierz",options:[{id:"a",label:"1 mg domięśniowo"}]}},
        {id:"s5",name:"Lek E",dose:"1 mg",routeOptions:[{id:"a",label:"doustnie"}]}
      ];
      const sr=await renderCompare({id:"syntetyczny",type:"drugSelection",items:synthetic});
      const val=(n,l)=>sr[n].rows.find(r=>r.label===l)?.value;
      check("syntetyczne wybory dawki i drogi, recenzja="+review,
        val(1,"Dawka")===(review?"brak danych w karcie":undefined) &&
        val(1,"Droga podania")===(review?"brak danych w karcie":undefined) &&
        val(1,"Stężenie")===(review?"brak danych w karcie":undefined) &&
        val(4,"Droga podania")==="do wyboru poniżej" &&
        (review ? val(2,"Dawka i droga podania")==="do wyboru poniżej" :
          val(2,"Dawka")==="2 mg" && val(2,"Droga podania")==="do wyboru poniżej" &&
          val(3,"Dawka")==="do wyboru poniżej" && val(3,"Droga podania")==="domięśniowo"),
        JSON.stringify(sr.map(r=>({id:r.id,rows:r.rows}))));
    }

    await page.evaluate(()=>localStorage.removeItem("zrm-trener-recenzja"));
    const m=cards.find(c=>c.id==="anafilaksja-01");
    const node=json("scenarios/"+m.file).nodes["krok-3"];
    for(const width of [320,360,390,1280]) {
      const rows=await renderCompare(node,m.id,width);
      check("K02 krok 3 "+width+": wszystkie pozycje",rows.length===node.items.filter(i=>!i.neutral).length && rows.length>1);
      for(const key of ["structure","fields","cellClass","cellChildren","cellAttrs","cellSize","svgShape","svgAttrs","section"]) {
        const values=[...new Set(rows.map(r=>JSON.stringify(r[key])))];
        check("K02 krok 3 "+width+": jednakowe "+key,values.length===1,JSON.stringify(rows.map(r=>[r.id,r[key]])).slice(0,2500));
      }
      for(const key of ["detailsHeight","titleHeight"]) {
        const heights=rows.map(r=>r[key]);
        check("K02 krok 3 "+width+": jednakowa wysokość "+key,heights.every(h=>h>0&&Math.abs(h-heights[0])<=1),JSON.stringify(rows.map(r=>[r.id,r[key]])));
      }
      check("K02 krok 3 "+width+": jednakowy nagłówek",new Set(rows.map(r=>r.titleStructure)).size===1);
      check("K02 krok 3 "+width+": brak oznaczeń braku",rows.every(r=>!r.rows.some(x=>x.value.includes("brak danych"))));
    }
    await page.setViewportSize({width:390,height:844});
    const single=[];
    for(const it of node.items.filter(i=>!i.neutral)) {
      single.push(await page.evaluate(async ({node,id,scenarioId})=>{
        const el=()=>document.createElement("div");
        const state={startedAt:1,interactive:{work:{drugs:[{itemId:id}]}}};
        const view=window.ampTest.renderBag(node,state,{act(){}},{questionBlock:el,stickyFoot: (...xs) => { const e=document.createElement("div"); e.append(...xs.filter(Boolean)); return e; },finishBtn:el,seeded:l=>[...l],scenarioId});
        document.body.replaceChildren(view.el);
        view.el.querySelector('[data-testid="drugs-next"]').click();
        const d=view.el.querySelector(".ap-details");d.open=true;
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        return {id,height:Math.round(d.getBoundingClientRect().height),labels:[...d.querySelectorAll("dt")].map(x=>x.textContent).join("|")};
      },{node,id:it.id,scenarioId:m.id}));
    }
    check("K02 krok 3: pojedynczy wybór każdej pozycji ma tę samą strukturę i wysokość",
      new Set(single.map(x=>x.labels)).size===1 && single.every(x=>x.height>0&&Math.abs(x.height-single[0].height)<=1),JSON.stringify(single));
    check("sprawdzono wszystkie kroki leków",checkedNodes>0,String(checkedNodes));
    check("brak błędów JS",errors.length===0,errors.join(" | "));
  } catch(e) {fail++;console.error("FAIL: wyjątek",e);}
  finally {await browser?.close();server.close();}
  console.log("Sprawdzono kroków drugSelection: "+checkedNodes+", pozycji: "+checkedItems);
  console.log("WYNIK: "+pass+" PASS, "+fail+" FAIL");
  process.exitCode=fail?1:0;
} catch(e) {throw e;}
