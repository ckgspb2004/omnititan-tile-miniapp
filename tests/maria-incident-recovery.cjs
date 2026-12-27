const {webkit,devices}=require("playwright"),fs=require("fs"),path=require("path"),assert=require("node:assert/strict");
const root=process.cwd(),oldHtml=fs.readFileSync("/tmp/old-maria.html"),oldJs=fs.readFileSync("/tmp/old-maria.js");
const bases=["https://ageart.com.ru/omnititan-showroom/","https://ckgspb2004.github.io/omnititan-tile-miniapp/"];
const candidate="https://incident-candidate.test/";
const opts={...devices["iPhone 13 Pro"],viewport:{width:390,height:760},userAgent:devices["iPhone 13 Pro"].userAgent+" Telegram"};
const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp",".jpg":"image/jpeg",".png":"image/png",".mp4":"video/mp4",".svg":"image/svg+xml"};
async function setup(browser,base,{oldHTML=false,oldJS=false,local=false,delay=false}={}){
 const context=await browser.newContext(opts),p=await context.newPage(),errors=[],outside=[];
 p.on("pageerror",e=>errors.push(String(e)));
 await p.route("**/*",async r=>{
  const u=new URL(r.request().url());
  if(u.protocol==="data:"||u.protocol==="blob:")return r.continue();
  if(!u.href.startsWith(base)){outside.push(u.origin);return r.abort();}
  if(oldHTML&&u.pathname.endsWith("/maria.html")&&r.request().resourceType()==="document")return r.fulfill({status:200,contentType:"text/html",body:oldHtml});
  if(oldJS&&u.pathname.endsWith("/maria.js"))return r.fulfill({status:200,contentType:"text/javascript",body:oldJs});
  if(!local)return r.continue();
  const f=path.join(root,u.pathname.replace(/^\//,"")||"index.html");if(!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:"not found"});
  if(delay&&/bathroom-preview\.webp|hero-interior\.webp|d0bf4693fbe5b284\.jpg/.test(u.pathname))await new Promise(r=>setTimeout(r,1800));
  return r.fulfill({status:200,contentType:mime[path.extname(f)]||"application/octet-stream",body:fs.readFileSync(f)});
 });
 return {context,p,errors,outside};
}
async function init(p,url){
 await p.goto(url,{waitUntil:"domcontentloaded"});
 await p.waitForFunction(()=>window.mariaApp?.state.products.length===193,{timeout:25000});
}
async function choose(p,useImage){
 const before=await p.evaluate(()=>mariaApp.state.renderVersion||0);
 await p.locator("#catalogSearch").fill("Alicante коричневый");
 const card=p.locator("#products .tile-card").first();
 if(useImage)await card.locator("img").tap();else await card.locator("button").tap();
 await p.waitForFunction(()=>mariaApp.state.selected.floor?.name==="Alicante коричневый"&&document.querySelector(".workspace-section.active").id==="roomSection");
 return before;
}
(async()=>{
 const browser=await webkit.launch({headless:true});
 for(const base of bases){
  const {context,p,errors,outside}=await setup(browser,base);
  await init(p,base+"maria.html");
  const t=Date.now();const before=await choose(p,false);
  await p.waitForFunction(n=>(mariaApp.state.renderVersion||0)>n,before,{timeout:30000});
  const fresh=await p.evaluate(()=>({selected:mariaApp.state.selected.floor.name,canvas:document.querySelector("#roomPreview").toDataURL().length,render:mariaApp.state.renderVersion,renderer:!!window.OmniRoomRenderer}));
  console.log("ACTUAL_PUBLIC_FRESH_TOUCH_RENDER_PASS",base,Date.now()-t,JSON.stringify(fresh),JSON.stringify(errors));assert.ok(fresh.canvas>10000&&fresh.renderer);assert.deepEqual(errors,[]);
  await context.close();
 }
 // Actual currently published JS combined with exact previous cached HTML.
 {
  const {context,p,errors}=await setup(browser,bases[0],{oldHTML:true});await init(p,bases[0]+"maria.html");
  await choose(p,false);await p.waitForTimeout(3500);
  const x=await p.evaluate(()=>({renderer:!!window.OmniRoomRenderer,render:mariaApp.state.renderVersion||0,chosen:document.querySelector("#floorChosen").textContent}));
  console.log("ACTUAL_MIXED_OLD_HTML_NEW_JS_REPRODUCED",JSON.stringify(x),JSON.stringify(errors));assert.equal(x.renderer,false);assert.equal(x.render,0);
  await context.close();
 }
 // Exact prior cached JS with current published HTML: new UI controls cannot bind.
 {
  const {context,p,errors}=await setup(browser,bases[0],{oldJS:true});await init(p,bases[0]+"maria.html");
  const before=await choose(p,false);await p.waitForFunction(n=>(mariaApp.state.renderVersion||0)>n,before,{timeout:30000});
  await p.locator("#roomZoom").tap();const zoom=await p.locator("#roomZoom").getAttribute("aria-pressed");
  console.log("ACTUAL_MIXED_NEW_HTML_OLD_JS_REPRODUCED",zoom,JSON.stringify(errors));assert.equal(zoom,"false");
  await context.close();
 }
 // Candidate: same actual source, real WebKit touch, deliberately delayed image transport.
 for(const oldHTML of [false,true]){
  const {context,p,errors,outside}=await setup(browser,candidate,{oldHTML,local:true,delay:true});
  await init(p,candidate+"maria.html");
  const t=Date.now();const before=await choose(p,true);
  const immediate=await p.locator("#roomPreviewStatus").textContent();
  assert.match(immediate,/Alicante коричневый/);
  await p.waitForFunction(n=>(mariaApp.state.renderVersion||0)>n&&document.querySelector("#roomPreviewStatus")?.textContent.includes("Примерка готова"),before,{timeout:30000});
  const selected=await p.evaluate(()=>({renderer:!!window.OmniRoomRenderer,renderVersion:mariaApp.state.renderVersion,chosen:mariaApp.state.selected.floor.name,canvas:document.querySelector("#roomPreview").toDataURL().length}));
  assert.ok(selected.renderer&&selected.canvas>10000);
  console.log("CANDIDATE_TOUCH_IMAGE_AND_RENDER_PASS",oldHTML?"old HTML fallback":"coherent",Date.now()-t,JSON.stringify(selected));
  if(oldHTML)assert.ok(await p.getByRole("link",{name:"Обновить интерфейс Марии"}).count());
  else{
   assert.ok(await p.evaluate(()=>[...document.scripts].filter(s=>/maria|room-renderer/.test(s.src)).every(s=>s.src.includes("v=20261227-r2"))));
   await p.locator("#roomChooseWall").tap();await p.locator("#catalogSearch").fill("Bari Белый");
   const button=p.getByRole("button",{name:"Примерить AXIMA Bari Белый на стены"});await button.press("Enter");
   await p.waitForFunction(()=>mariaApp.state.selected.wall?.name==="Bari Белый"&&mariaApp.state.selected.floor?.name==="Alicante коричневый");
   await p.waitForFunction(()=>document.querySelector("#roomPreviewStatus")?.textContent.includes("Примерка готова"));
   console.log("CANDIDATE_INDEPENDENT_WALL_FLOOR_KEYBOARD_PASS");
   await p.locator("#roomChooseFloor").tap();await p.locator("#chooseWall").tap();
   assert.ok(await p.locator("#products .tile-card button").first().innerText().then(x=>x.includes("стены")));
   const priorReply=await p.evaluate(()=>mariaApp.state.lastReply);
   await p.locator("#chatQuestion").fill("Что мы выбрали?");await p.locator("#sendQuestion").tap();
   await p.waitForFunction(prev=>mariaApp.state.lastReply!==prev&&mariaApp.state.lastReply?.includes("Alicante")&&mariaApp.state.lastReply?.includes("Bari"),priorReply);
   console.log("CANDIDATE_CHAT_SELECTION_CONTEXT_PASS");
  }
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  await context.close();
 }
 // Real user tap through actual candidate entry and its same-origin versioned iframe.
 {
  const {context,p,errors}=await setup(browser,candidate,{local:true});
  await p.goto(candidate+"?guide=off",{waitUntil:"domcontentloaded"});
  await p.waitForFunction(()=>typeof products!=="undefined"&&products.length===193,{timeout:25000});
  await p.locator("#guideLaunch").tap();await p.waitForFunction(()=>document.querySelector("#mariaConsultDialog")?.open);
  const frame=p.frameLocator("#mariaConsultDialog iframe");
  await frame.locator("#catalogSearch").fill("Alicante коричневый");
  await frame.locator("#products .tile-card img").first().tap();
  await frame.locator("#floorChosen").filter({hasText:"Alicante коричневый"}).waitFor();
  assert.ok(await p.locator("#mariaConsultDialog iframe").getAttribute("src").then(x=>x.includes("v=20261227-r2")));
  await p.locator("#mariaConsultDialog > button").tap();assert.deepEqual(errors,[]);
  console.log("CANDIDATE_VERSIONED_IFRAME_TOUCH_PASS");await context.close();
 }
 await browser.close();console.log("INCIDENT_REPRODUCTION_AND_CANDIDATE_PASS");
})().catch(e=>{console.error(e);process.exit(1)});