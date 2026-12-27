// Production readback only: no TTS, leads, model or payment.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const targetBlob="e9bd260c8768a745d80a851edfeb7d5f62275175";
const oldBlob="d238502882ddd4d87a3082879b6cda88b74d8591";
const bases=["https://ckgspb2004.github.io/omnititan-tile-miniapp","https://ageart.com.ru/omnititan-showroom"];
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const blob=b=>crypto.createHash("sha1").update(Buffer.from("blob "+b.length+"\0")).update(b).digest("hex");
async function deployed(base){
 const deadline=Date.now()+180000;
 while(Date.now()<deadline){
  const r=await fetch(base+"/maria.js",{redirect:"error",signal:AbortSignal.timeout(18000)});
  if(!r.ok)throw Error("Public script HTTP "+r.status+" at "+base+"; no bypass");
  const digest=blob(Buffer.from(await r.arrayBuffer()));
  if(digest===targetBlob){console.log("MARIA_PUBLIC_EXACT_JS_PASS",base,digest);return}
  if(digest!==oldBlob)throw Error("Unexpected public JS blob "+digest+" at "+base);
  await wait(5000);
 }
 throw Error("Old JS still served after bounded Pages wait: "+base)
}
async function inspect(browser,base){
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const jsErr=[],unexpected=[],actual=[];
 page.on("pageerror",e=>jsErr.push(String(e)));
 page.on("response",r=>{if(r.url()===base+"/maria.js")actual.push(r)});
 await page.route("**/*",async route=>{
  const req=route.request(),u=req.url();
  if(req.method()==="GET"&&u.startsWith(base+"/"))await route.continue();
  else{unexpected.push(req.method()+" "+new URL(u).origin);await route.abort()}
 });
 const r=await page.goto(base+"/maria.html",{waitUntil:"domcontentloaded",timeout:35000});
 assert.equal(r.status(),200);
 await page.waitForFunction(()=>window.mariaApp?.state.products.length===193,{timeout:25000});
 assert.equal(actual.length,1);assert.equal(blob(await actual[0].body()),targetBlob);
 const read=()=>page.evaluate(()=>{let s=window.mariaApp.state;return{last:s.lastReply, short:s.shortlist.map(p=>({name:p.name,format:p.format,thickness:p.thickness_mm})),floor:s.selected.floor?.name||null,wall:s.selected.wall?.name||null,voice:s.voiceEnabled,quote:document.querySelector("#quoteText").value,textureCount:s.products.filter(x=>x.surface_photo).length}});
 const ask=async text=>{await page.locator("#chatQuestion").fill(text);await page.locator("#sendQuestion").click();return read()};
 let v=await read();assert.equal(v.textureCount,150);assert.equal(v.voice,false);assert.equal(v.quote,"");
 v=await ask("Хочу светлую плитку на пол AXIMA");assert(v.short.length>=2,v.last);const [first,second]=v.short;
 v=await ask("Чем отличаются первый и второй?");assert(v.last.includes(first.name)&&v.last.includes(second.name),v.last);assert.equal(v.floor,null);assert.equal(v.wall,null);
 v=await ask("Какая толщина у второго?");assert(v.last.includes(second.name)&&v.last.includes(String(second.thickness)),v.last);
 v=await ask("А у первого?");assert(v.last.includes(first.name)&&v.last.includes(String(first.thickness)),v.last);assert.equal(v.floor,null);
 v=await ask("Второй на пол");assert.equal(v.floor,second.name);assert.equal(v.wall,null);
 v=await ask("Комната 4 на 3 высота 2,5 проемы 2");
 const calc=await page.evaluate(()=>window.mariaApp.calculate());assert.equal(calc.dimensions.floor,12);assert.equal(calc.dimensions.wall,33);
 v=await ask("Почему на пол столько?");assert(v.last.includes(calc.floor.pieces+" шт.")&&v.last.includes("10%"),v.last);
 v=await ask("Заявку уже отправил?");assert.match(v.last,/Получение менеджером не подтверждено/);assert.equal(v.quote,"");assert.equal(v.voice,false);
 assert.deepEqual(jsErr,[]);assert.deepEqual(unexpected,[]);console.log("MARIA_PUBLIC_GROUNDED_BROWSER_PASS",base,"193/150","no TTS or lead");
 await page.close();
}
(async()=>{await Promise.all(bases.map(deployed));const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
 try{for(const base of bases)await inspect(browser,base)}finally{await browser.close()}
 console.log("MARIA_PUBLIC_EXACT_LIVE_CANDIDATE_PASS");
})().catch(e=>{console.error(e);process.exit(1)});