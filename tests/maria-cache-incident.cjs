const {webkit,devices}=require("playwright"),fs=require("fs"),crypto=require("crypto"),assert=require("node:assert/strict");
const oldHtml=fs.readFileSync("/tmp/old-maria.html");
const bases=["https://ageart.com.ru/omnititan-showroom/","https://ckgspb2004.github.io/omnititan-tile-miniapp/"];
const sha=b=>crypto.createHash("sha1").update(Buffer.from("blob "+b.length+"\0")).update(b).digest("hex");
(async()=>{
 const browser=await webkit.launch();
 for(const base of bases){
  for(const file of ["maria.html","maria.js","room-renderer.js","maria-presence.js"]){
   const r=await fetch(base+file,{signal:AbortSignal.timeout(15000)});const b=Buffer.from(await r.arrayBuffer());
   console.log("CANONICAL_HEADER",base,file,r.status,sha(b),JSON.stringify({cache:r.headers.get("cache-control"),age:r.headers.get("age"),etag:r.headers.get("etag")}));
  }
  for(const mixed of [false,true]){
   const context=await browser.newContext({...devices["iPhone 13 Pro"],viewport:{width:390,height:760},userAgent:devices["iPhone 13 Pro"].userAgent+" Telegram"});
   const p=await context.newPage(),errors=[],outside=[];
   p.on("pageerror",e=>errors.push(String(e)));
   await p.route("**/*",async r=>{
    const url=r.request().url();
    if(url.startsWith("data:")||url.startsWith("blob:"))return r.continue();
    if(!url.startsWith(base)){outside.push(new URL(url).origin);return r.abort();}
    if(mixed&&new URL(url).pathname.endsWith("/maria.html")&&r.request().resourceType()==="document")return r.fulfill({status:200,contentType:"text/html",body:oldHtml});
    return r.continue();
   });
   await p.goto(base+"maria.html",{waitUntil:"domcontentloaded"});
   await p.waitForFunction(()=>window.mariaApp?.state.products.length===193,{timeout:25000});
   const info=await p.evaluate(()=>({renderer:!!window.OmniRoomRenderer,renderVersion:mariaApp.state.renderVersion||0,scripts:[...document.scripts].map(x=>x.getAttribute("src")),width:innerWidth,height:innerHeight,dock:!!document.querySelector("#mariaMobileDock")}));
   await p.locator("#catalogSearch").fill("Alicante коричневый");
   const card=p.locator("#products .tile-card").first(),btn=card.locator("button");
   await card.locator("img").tap();const afterImageTap=await p.evaluate(()=>mariaApp.state.selected.floor?.name||null);
   await btn.tap();
   await p.waitForFunction(()=>mariaApp.state.selected.floor?.name==="Alicante коричневый");
   await p.waitForTimeout(400);
   const result=await p.evaluate(()=>({selected:mariaApp.state.selected.floor?.name,tab:document.querySelector(".workspace-section.active")?.id,chosen:document.querySelector("#floorChosen")?.textContent,renderVersion:mariaApp.state.renderVersion||0,texture:!!mariaApp.state.selected.floor?.surface_photo,canvas:document.querySelector("#roomPreview")?.toDataURL().length}));
   console.log("TOUCH_SELECTION",base,mixed?"old-html-new-js":"fresh",JSON.stringify({info,result,afterImageTap,errors,outside}));
   assert.equal(result.selected,"Alicante коричневый");assert.equal(result.tab,"roomSection");
   if(mixed){assert.equal(info.renderer,false);assert.equal(result.renderVersion,0);console.log("REPRODUCED_MIXED_CACHE_BLANK_PREVIEW",base);}
   else{assert.ok(info.renderer&&result.renderVersion>0&&result.canvas>1000);assert.deepEqual(errors,[]);console.log("FRESH_PUBLIC_WEBKIT_TOUCH_PASS",base);}
   // Test chat on the same path without turning voice on: actual UI answer must respond.
   await p.locator("#chatQuestion").fill("Что выбрано?");await p.locator("#sendQuestion").tap();
   await p.waitForFunction(()=>!!mariaApp.state.lastReply);
   console.log("CHAT_PUBLIC",base,mixed?"mixed":"fresh",await p.evaluate(()=>mariaApp.state.lastReply.slice(0,180)));
   await context.close();
  }
  // Actual miniapp index launcher: touch, choose new SKU in visible same-origin iframe.
  const c=await browser.newContext({...devices["iPhone 13 Pro"],viewport:{width:390,height:760},userAgent:devices["iPhone 13 Pro"].userAgent+" Telegram"});
  const page=await c.newPage(),errors=[];page.on("pageerror",e=>errors.push(String(e)));
  await page.route("**/*",r=>r.request().url().startsWith(base)||r.request().url().startsWith("data:")?r.continue():r.abort());
  await page.goto(base+"?guide=off",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>typeof products!=="undefined"&&products.length===193,{timeout:25000});
  await page.locator("#guideLaunch").tap();await page.waitForFunction(()=>document.querySelector("#mariaConsultDialog")?.open);
  const frame=page.frameLocator("#mariaConsultDialog iframe");
  await frame.locator("#catalogSearch").fill("Alicante коричневый");
  await frame.getByRole("button",{name:"Примерить AXIMA Alicante коричневый на пол"}).tap();
  await frame.locator("#floorChosen").filter({hasText:"Alicante коричневый"}).waitFor();
  console.log("PUBLIC_IFRAME_ACTUAL_TOUCH_PASS",base,await frame.locator("#floorChosen").textContent(),errors);
  await page.locator("#mariaConsultDialog > button").tap();await c.close();
 }
 await browser.close();console.log("PUBLIC_INCIDENT_DIAGNOSIS_COMPLETE");
})().catch(e=>{console.error(e);process.exit(1)});