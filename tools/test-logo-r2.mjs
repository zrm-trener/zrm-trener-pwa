import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root=path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname),".."));
let pass=0,fail=0;
function check(name,ok,detail=""){
 if(ok){pass++;console.log("PASS: "+name);}
 else{fail++;console.log("FAIL: "+name+(detail?" -> "+detail:""));}
}
const read=p=>fs.readFileSync(path.join(root,p));
const exists=p=>fs.existsSync(path.join(root,p));
const clean=p=>p.replace(/^(?:\.\/|\/)/,"").split("?")[0];
function png(p){
 if(!exists(p))return null;
 const b=read(p);
 if(b.subarray(0,8).toString("hex")!=="89504e470d0a1a0a")return null;
 return b.readUInt32BE(16)+"x"+b.readUInt32BE(20);
}
const manifests=fs.readdirSync(root).filter(f=>/^(manifest\.webmanifest|manifest\.json)$/.test(f));
check("jeden manifest",manifests.length===1&&manifests[0]==="manifest.webmanifest",manifests.join(","));
const m=JSON.parse(read("manifest.webmanifest"));
check("theme_color #1F2A6B",m.theme_color?.toUpperCase()==="#1F2A6B",m.theme_color);
check("background_color #121316",m.background_color?.toUpperCase()==="#121316",m.background_color);
const expected=[
 ["./icons/icon-192.png","192x192","any"],
 ["./icons/icon-512.png","512x512","any"],
 ["./icons/icon-maskable-192.png","192x192","maskable"],
 ["./icons/icon-maskable-512.png","512x512","maskable"],
 ["./icons/monochrome-512.png","512x512","monochrome"]
];
check("manifest zawiera pięć ikon ze specyfikacji",m.icons.length===expected.length);
for(const [src,sizes,purpose] of expected){
 const i=m.icons.find(x=>x.src===src);
 check(src+" "+sizes+" "+purpose,!!i&&i.sizes===sizes&&i.purpose===purpose&&i.type==="image/png"&&png(clean(src))===sizes);
}
for(const s of m.shortcuts||[])for(const i of s.icons||[])
 check("skrót "+s.name+": "+i.src,png(clean(i.src))===i.sizes&&i.purpose==="any");

const html=read("index.html").toString();
const links=[...html.matchAll(/<link\b[^>]*>/g)].map(x=>Object.fromEntries([...x[0].matchAll(/([\w-]+)="([^"]*)"/g)].map(a=>[a[1],a[2]])));
for(const n of [16,32,48]){
 const src="./icons/favicon-"+n+".png";
 check("favicon "+n,links.some(l=>l.rel==="icon"&&l.href===src&&l.sizes===n+"x"+n&&l.type==="image/png")&&png(clean(src))===n+"x"+n);
}
check("favicon SVG",links.some(l=>l.rel==="icon"&&l.href==="./icons/favicon.svg"&&l.type==="image/svg+xml")&&exists("icons/favicon.svg"));
check("apple-touch-icon 180",links.some(l=>l.rel==="apple-touch-icon"&&l.href==="./icons/apple-touch-icon-180.png"&&l.sizes==="180x180")&&png("icons/apple-touch-icon-180.png")==="180x180");
check("ikony ICO 16, 32, 48",(()=>{
 if(!exists("favicon.ico"))return false;
 const b=read("favicon.ico");
 if(b.readUInt16LE(2)!==1)return false;
 const sizes=[];
 for(let i=0;i<b.readUInt16LE(4);i++)sizes.push((b[6+i*16]||256)+"x"+(b[7+i*16]||256));
 return [16,32,48].every(n=>sizes.includes(n+"x"+n));
})());

const sw=read("sw.js").toString();
const assets=[...sw.match(/const ASSETS\s*=\s*(\[[\s\S]*?\]);/)[1].matchAll(/^\s*"([^"]+)"/gm)].map(x=>x[1]);
const needed=["favicon.ico","icons/favicon.svg","icons/favicon-16.png","icons/favicon-32.png","icons/favicon-48.png","icons/apple-touch-icon-180.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-192.png","icons/icon-maskable-512.png","icons/monochrome-512.png","icons/logo-poziome-jasny-v13.svg","icons/logo-poziome-ciemny-v13.svg","js/logo.js"];
for(const f of needed)check("precache "+f,assets.includes("./"+f)&&exists(f));
// MD5 of the supplied v13 files used by the PWA.
const hashes={
"icons/icon-192.png":"24e25ec3a9cc0a25587cdc58a5453654",
"icons/icon-512.png":"5af417496c17aff684ef2bf71de3d335",
"icons/icon-maskable-192.png":"49f481f4e64957d1a84462bee2d5cbad",
"icons/icon-maskable-512.png":"2b22d245bdfb45789cd12e86c4a6ad56",
"icons/favicon-16.png":"da7abf2ea56feeb9f1da31c16df6dea8",
"icons/favicon-32.png":"eec9f42a361650f2cb4b22acc479987d",
"icons/favicon-48.png":"225804800fed671e1b015ae03550b6b6",
"icons/apple-touch-icon-180.png":"108ff1a9d599ebb8ceb11b8240151fc0",
"icons/logo-poziome-jasny-v13.svg":"950aaeacb4a5979e2ec04cf6a77a13e6",
"icons/logo-poziome-ciemny-v13.svg":"6e5f906786caf4ce59fa1076246273ee"
};
for(const [f,h] of Object.entries(hashes))check("MD5 "+f,exists(f)&&crypto.createHash("md5").update(read(f)).digest("hex")===h);

const old=/apple-splash|apple-touch-startup-image|adaptive-(?:background|foreground|monochrome)-432|play-512|icon-512\.svg|LOGO_SVG|100\.90 46\.71|logo-k1|k1-sekunda|--logo-dot|znak k1/i;
check("brak starych grafik w precache",!assets.some(a=>old.test(a)),assets.filter(a=>old.test(a)).join(","));
const files=["index.html","manifest.webmanifest","sw.js"];
function walk(d){for(const e of fs.readdirSync(path.join(root,d),{withFileTypes:true})){const p=d+"/"+e.name;if(e.isDirectory())walk(p);else files.push(p);}}
for(const d of ["js","css","templates"])walk(d);
const leftovers=files.filter(f=>old.test(read(f).toString()));
check("index.html i kod bez odwołań do starego logo",leftovers.length===0,leftovers.join(","));
console.log("WYNIK: "+pass+" PASS, "+fail+" FAIL");
process.exitCode=fail?1:0;
