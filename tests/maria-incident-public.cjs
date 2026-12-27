const {webkit,devices}=require("playwright"),fs=require("fs"),crypto=require("crypto"),assert=require("node:assert/strict");
const oldHtml=fs.readFileSync("/tmp/old-maria.html");
const bases=["https://ageart.com.ru/omnititan-showroom/","https://ckgspb2004.github.io/omnititan-tile-miniapp/"];
const build="20261227-r2",expected={"index.html":"ff27b845bdc2f5fb9aa2ce89a942dd95aad48b5c","maria-showroom-entry.js":"e57c0e12e61026e0826c36f2295fec41e0f7edd7","maria.html":"7793e643847cf051af5f7d78c576018477f4d9f7","maria.js":"f77891604276c11fd8e6600d08b70fc7ea3eca00"};
const hash=b=>crypto.createHash("sha1").update(Buffer.from("blob "+b.length+"\0")).update(b).digest("hex");
async function versionReady(base){
 for(let i=0;i<6;i++){
  try{const r=await fetch(base+"maria.js?v="+build,{signal:AbortSignal.timeout(12000)});if(r.ok&&hash(Buffer.from(await r.arrayBuffer()))===expected["maria.js"])return;}catch{}
  await new Promise(r=>setTimeout(r,10000));
 }
 throw Error("New public build not ready "+base);
}
async function context(browser,base,old=false){
 const c=await browser.newContext({...devices["iPhone 13 Pro"],viewport:{width:390,height:760},userAgent:devices["iPhone 13 Pro"].userAgent+" Telegram"}),p=await c.newPage(),errors=[],outside=[];
 p.on("pageerror",e=>errors.push(String(e)));
 await p.route("**/*",async r=>{
  const u=new URL(r.request().url());
  if(u.protocol==="data:"||u.protocol==="blob:")return r.continue();
  if(!u.href.startsWith(base)){outside.push(u.origin);return r.abort();}
  if(old&&u.pathname.endsWith("/maria.html")&&r.request().resourceType()==="document")return r.fulfill({status:200,contentType:"text/html",body:oldHtml});
  if(old&&u.pathname.endsWith("/maria.js")&&!u.searchParams.has("v"))return r.continue({url:base+"maria.js?v="+build});
  return r.continue();
 });
 return {c,p,errors,outside};
}
(async()=>{
 const browser=await webkit.launch({headless:true});
 for(const base of bases){
  await versionReady(base);
  for(const [file,sha] of Object.entries(expected)){
   const r=await fetch(base+file+"?v="+build,{signal:AbortSignal.timeout(15000)}),b=Buffer.from(await r.arrayBuffer());assert.ok(r.ok);assert.equal(hash(b),sha);
   console.log("PUBLIC_RUNTIME_BLOB_PASS",base,file,sha);
  }
  const {c,p,errors,outside}=await context(browser,base);
  await p.goto(base+"maria.html?v="+build,{waitUntil:"domcontentloaded"});
  await p.waitForFunction(()=>window.mariaApp?.state.products.length===193,{timeout:25000});
  await p.locator("#catalogSearch").fill("Alicante коричневый");const t=Date.now();
  await p.locator("#products .tile-card img").first().tap();
  await p.waitForFunction(()=>mariaApp.state.selected.floor?.name==="Alicante коричневый");
  assert.match(await p.locator("#roomPreviewStatus").textContent(),/Alicante коричневый/);
  await p.waitForFunction(()=>document.querySelector("#roomPreviewStatus").textContent.includes("Примерка готова"),null,{timeout:30000});
  assert.ok(await p.locator("#roomPreview").evaluate(c=>c.toDataURL().length>10000));
  console.log("PUBLIC_VERSIONED_IMAGE_TOUCH_RENDER_PASS",base,Date.now()-t);
  await p.locator("#roomChooseWall").tap();await p.locator("#catalogSearch").fill("Bari Белый");await p.getByRole("button",{name:"Примерить AXIMA Bari Белый на стены"}).tap();
  await p.waitForFunction(()=>mariaApp.state.selected.wall?.name==="Bari Белый"&&mariaApp.state.selected.floor?.name==="Alicante коричневый"&&document.querySelector("#roomPreviewStatus").textContent.includes("Примерка готова"),null,{timeout:30000});
  const prior=await p.evaluate(()=>mariaApp.state.lastReply);
  await p.locator("#chatQuestion").fill("Что мы выбрали?");await p.locator("#sendQuestion").tap();
  await p.waitForFunction(x=>mariaApp.state.lastReply!==x&&mariaApp.state.lastReply.includes("Alicante")&&mariaApp.state.lastReply.includes("Bari"),prior);
  console.log("PUBLIC_REAL_CHAT_BOTH_SURFACES_PASS",base);assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  await p.goto(base+"?v="+build+"&guide=off",{waitUntil:"domcontentloaded"});
  await p.waitForFunction(()=>typeof products!=="undefined"&&products.length===193,{timeout:25000});
  await p.locator("#guideLaunch").tap();await p.waitForFunction(()=>document.querySelector("#mariaConsultDialog")?.open);
  const frame=p.frameLocator("#mariaConsultDialog iframe");
  await frame.locator("#catalogSearch").fill("Alicante коричневый");await frame.locator("#products .tile-card img").first().tap();
  await frame.locator("#floorChosen").filter({hasText:"Alicante коричневый"}).waitFor();
  await frame.locator("#roomPreviewStatus").filter({hasText:"Примерка готова"}).waitFor({timeout:30000});
  await p.locator("#mariaConsultDialog > button").tap();console.log("PUBLIC_VERSIONED_IFRAME_TOUCH_RETURN_PASS",base);assert.deepEqual(errors,[]);
  await c.close();
  // Same real public assets with exact previous cached HTML, not a synthetic renderer.
  const mix=await context(browser,base,true);await mix.p.goto(base+"maria.html?v="+build,{waitUntil:"domcontentloaded"});
  await mix.p.waitForFunction(()=>window.mariaApp?.state.products.length===193,{timeout:25000});
  await mix.p.locator("#catalogSearch").fill("Alicante коричневый");await mix.p.locator("#products .tile-card img").first().tap();
  await mix.p.waitForFunction(()=>window.OmniRoomRenderer&&mariaApp.state.selected.floor?.name==="Alicante коричневый"&&document.querySelector("#roomPreviewStatus").textContent.includes("Примерка готова"),null,{timeout:30000});
  assert.ok(await mix.p.getByRole("link",{name:"Обновить интерфейс Марии"}).count());assert.deepEqual(mix.errors,[]);assert.deepEqual(mix.outside,[]);
  console.log("PUBLIC_REAL_ASSETS_OLD_HTML_FALLBACK_PASS",base);await mix.c.close();
 }
 await browser.close();console.log("PUBLIC_TELEGRAM_INCIDENT_RECOVERY_PASS");
})().catch(e=>{console.error(e);process.exit(1)});