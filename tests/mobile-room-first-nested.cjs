const {chromium,webkit}=require("playwright");
const assert=require("node:assert/strict"),fs=require("node:fs");
(async()=>{
 fs.mkdirSync("mobile-room-evidence",{recursive:true});
 for(const [engine,kind] of [[chromium,"chromium"],[webkit,"webkit"]]){if(process.env.BROWSER&&process.env.BROWSER!==kind)continue;
 const browser=await engine.launch();
 for(const [width,height] of [[320,568],[390,844],[393,659]]){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(String(e)));
  await page.goto("http://127.0.0.1:8766/index.html#home",{waitUntil:"domcontentloaded"});
  await page.locator("#guideLaunch").click();
  const modal=page.locator("#mariaConsultDialog");await modal.waitFor({state:"visible"});
  const frame=page.frameLocator("#mariaConsultDialog iframe");
  await frame.locator("#buyerBedroom").waitFor({state:"visible"});
  await frame.locator("#buyerBedroom").evaluate(e=>new Promise((resolve,reject)=>{const end=performance.now()+30000;function t(){if(!e.disabled)resolve();else if(performance.now()>end)reject(Error("catalog not ready"));else setTimeout(t,25)}t()}));
  const summary=()=>frame.locator("#buyerSteps").evaluate(el=>{
   const r=el.getBoundingClientRect(),head=document.querySelector(".assistant-head").getBoundingClientRect(),p=document.querySelector("#portraitStage").getBoundingClientRect();
   const btn=[...el.querySelectorAll(".buyer-room-options button")].map(b=>{const q=b.getBoundingClientRect();return {id:b.id,top:q.top,bottom:q.bottom,left:q.left,right:q.right,height:q.height}});
   const parentFrame=window.frameElement?.getBoundingClientRect();
   return {viewport:[innerWidth,innerHeight],scrollY,docWidth:document.documentElement.scrollWidth,blockTop:r.top,portraitTop:head.top,portraitHeight:p.height,expanded:document.querySelector("#mariaMobileFullHeight").getAttribute("aria-expanded"),btn,parentFrame:parentFrame?{top:parentFrame.top,bottom:parentFrame.bottom}:null};
  });
  const assertRooms=x=>{assert.equal(x.btn.length,6);assert.ok(x.blockTop<x.portraitTop);assert.ok(x.docWidth<=x.viewport[0],JSON.stringify(x));for(const b of x.btn)assert.ok(b.top>=0&&b.bottom<=x.viewport[1]&&b.left>=0&&b.right<=x.viewport[0]&&b.height>=44,JSON.stringify(x))};
  const initial=await summary();assertRooms(initial);assert.equal(initial.expanded,"false");assert.ok(initial.portraitHeight<=145,JSON.stringify(initial));
  await page.screenshot({path:`mobile-room-evidence/${kind}-${width}x${height}-initial.png`});
  await frame.locator("#mariaMobileFullHeight").click();
  await frame.locator("#buyerSteps").evaluate(e=>e.ownerDocument.defaultView.scrollTo(0,0));
  const expanded=await summary();assertRooms(expanded);assert.equal(expanded.expanded,"true");
  await page.screenshot({path:`mobile-room-evidence/${kind}-${width}x${height}-expanded.png`});
  await frame.locator("#buyerBedroom").click();
  const selected=await summary();assert.equal(selected.expanded,"false");assert.ok(selected.portraitHeight<=145);
  assert.equal(await frame.locator("#buyerBedroom").getAttribute("aria-pressed"),"true");
  const plan=frame.locator("#buyerSellerPlan");
  await plan.locator('.buyer-seller-card button[aria-label$="на пол"]').click();
  await frame.locator("#buyerPreviewApply").click();
  const qty=await frame.locator("#buyerSteps").evaluate(()=>window.mariaApp.calculate());assert.ok(qty.floor?.pieces>0&&qty.wall?.pieces>0);assert.ok(Math.abs(qty.dimensions.floor-15.12)<1e-7);
  await frame.locator("#roomPreview").screenshot({path:`mobile-room-evidence/${kind}-${width}x${height}-preview.png`});
  assert.equal(errors.length,0,JSON.stringify(errors));
  await modal.locator("button").first().click();await modal.waitFor({state:"hidden"});
  console.log(kind,width,height,"PASS all six room controls in frame viewport",initial.btn.map(b=>[b.id,b.top,b.bottom]),"compact",initial.portraitHeight,"expanded",expanded.portraitHeight,"qty",qty.floor.pieces,qty.wall.pieces);
  await context.close();
 }await browser.close();
 }
})().catch(e=>{console.error(e);process.exit(1)});
