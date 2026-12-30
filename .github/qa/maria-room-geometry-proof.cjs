const fs=require("fs"),path=require("path"),{chromium,webkit}=require("playwright");
const assert=(b,m)=>{if(!b)throw Error(m)},base="https://ckgspb2004.github.io/omnititan-tile-miniapp/";
const types={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".jpg":"image/jpeg",".jpeg":"image/jpeg",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2"};
const expected={living:{floor:[.45,.8,.62,.9],wall:[.24,.22,.36,.32],protected:[[.43,.51,.53,.57],[.76,.23,.82,.42],[.43,.05,.55,.11]]},bath:{floor:[.46,.81,.63,.93],wall:[.51,.25,.61,.36],protected:[[.26,.50,.43,.55],[.31,.26,.42,.36],[.65,.52,.76,.59],[.055,.2,.1,.4],[.45,.05,.55,.08]]}};
async function snap(page,id,key){
 await page.evaluate(({id,key})=>{const c=document.getElementById(id);window.__roomPixels??={};window.__roomPixels[key]={w:c.width,h:c.height,data:c.getContext("2d").getImageData(0,0,c.width,c.height).data}},{id,key});
}
async function changed(page,a,b,box){return page.evaluate(({a,b,box})=>{const A=window.__roomPixels[a],B=window.__roomPixels[b];if(!A||!B||A.w!==B.w||A.h!==B.h)throw Error("snapshot mismatch");let yes=0,n=0;for(let y=Math.ceil(A.h*box[1]);y<Math.floor(A.h*box[3]);y++)for(let x=Math.ceil(A.w*box[0]);x<Math.floor(A.w*box[2]);x++){const i=(y*A.w+x)*4,d=Math.abs(A.data[i]-B.data[i])+Math.abs(A.data[i+1]-B.data[i+1])+Math.abs(A.data[i+2]-B.data[i+2]);if(d>14)yes++;n++;}return yes/n;},{a,b,box});}
async function proof(page,id,tag){
 await page.locator("#"+id).scrollIntoViewIfNeeded();
 await page.locator("#"+id).screenshot({path:"screens/"+tag+".jpg",type:"jpeg",quality:85,animations:"disabled"});
 const data=await page.evaluate(id=>{const c=document.getElementById(id),s=document.createElement("canvas");s.width=480;s.height=Math.round(480*c.height/c.width);s.getContext("2d").drawImage(c,0,0,s.width,s.height);return s.toDataURL("image/jpeg",.66).split(",")[1]},id);
 for(let i=0;i<data.length;i+=3500)console.log("SHOT "+tag+" "+(i/3500)+" "+data.slice(i,i+3500));
}
async function run(browserType,mobile){
 const browser=await browserType.launch({headless:true,...(!mobile?{args:["--no-sandbox","--disable-dev-shm-usage","--disable-background-networking"]}:{})});
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1365,height:920},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile,reducedMotion:"reduce"});
 const errors=[],network=[],page=await ctx.newPage();page.setDefaultTimeout(12000);page.on("pageerror",e=>errors.push(e.stack||e.message));
 await ctx.route("**/*",async r=>{const u=new URL(r.request().url());network.push({host:u.host,method:r.request().method()});if(u.origin!==new URL(base).origin||!u.pathname.startsWith("/omnititan-tile-miniapp/")||r.request().method()!=="GET")return r.abort();const rel=u.pathname.slice("/omnititan-tile-miniapp/".length)||"index.html";const ext=path.extname(rel);if(rel.includes("..")||!fs.existsSync(rel)||!fs.statSync(rel).isFile())return r.abort();return r.fulfill({contentType:types[ext]||({".mjs":"application/javascript",".wasm":"application/wasm",".mp4":"video/mp4",".wav":"audio/wav"}[ext]||"application/octet-stream"),body:fs.readFileSync(rel)});});
 const variant=mobile?"mobile-webkit":"desktop-chromium";
 try{
  // HOME: actual public entry and actual product-detail floor & wall buttons.
  await page.goto(base+"#home");await page.waitForFunction(()=>typeof products!=="undefined"&&products.length===193&&tileSurfaceImages.size===150);
  const pickHome=async(name,where)=>{
   const label="Открыть товар AGE ART "+name;
   await page.locator("#catalogueSearch").fill(name);
   await page.locator('.product[aria-label="'+label+'"]').click();
   await page.locator(where==="floor"?"#tileDetailFloor":"#tileDetailWall").click();
   await page.waitForFunction(({where})=>regionStates[where].image?.naturalWidth>0&&regionStates[where].enabled,{where});
  };
  await page.locator("#demoButton").click();await page.waitForFunction(()=>demoRoomSource.endsWith("demo-living.svg")&&image?.naturalWidth===1536);
  await snap(page,"preview","h0");await pickHome("Concrete Dark Grey AA60772L","floor");await snap(page,"preview","h1");
  await pickHome("Carrara AA60902P","wall");await snap(page,"preview","h2");
  let f=await changed(page,"h0","h1",expected.living.floor),w0=await changed(page,"h0","h1",expected.living.wall),w=await changed(page,"h1","h2",expected.living.wall),f0=await changed(page,"h1","h2",expected.living.floor),holes=[];
  for (const box of expected.living.protected)holes.push(await changed(page,"h0","h2",box));
  assert(f>.8&&w>.8&&w0<.01&&f0<.01&&holes.every(x=>x<.01),"HOME independence "+JSON.stringify({f,w,w0,f0,holes}));
  assert(await page.evaluate(()=>regionStates.floor.key==="AGE ART|Concrete Dark Grey AA60772L"&&regionStates.wall.key==="AGE ART|Carrara AA60902P"),"HOME distinct SKUs");
  assert(await page.locator("#scale").isDisabled()&&await page.locator("#maskBrush").isDisabled(),"demo fixed mask controls");
  console.log(JSON.stringify({variant,entry:"HOME",room:"living",f,w,w0,f0,holes,products:193,verified:150}));
  await proof(page,"preview",variant+"-home-living");
  // Switching to bath keeps selected exact tile images and changes independent scene.
  await page.locator("#demoBathroom").click();await page.waitForFunction(()=>demoRoomSource.endsWith("demo-bathroom.svg")&&image?.naturalWidth===1536);
  await proof(page,"preview",variant+"-home-bath");
  // Real custom photo still supports manual controls, not automated unverified geometry.
  await page.locator("#photo").setInputFiles({name:"qa-room.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=","base64")});
  await page.waitForFunction(()=>demoRoomSource===""&&image?.naturalWidth===1);
  assert(await page.locator("#maskBrush").isEnabled()&&await page.locator("#scale").isEnabled(),"custom controls");
  // Dedicated consultant: actual public page loads exact 193/150 and distinct floor/wall buttons.
  await page.goto(base+"maria.html?v=20261230-room-geometry-r1");
  await page.waitForFunction(()=>window.mariaApp?.state.products.length===193&&Object.keys(window.mariaApp.state.tileSurfaceStatus).length===150&&window.mariaApp.state.renderVersion>0);
  await page.evaluate(()=>{window.mariaApp.state.voiceOptedOut=true;window.mariaApp.state.voiceEnabled=false;window.mariaApp.switchTo("roomSection")});
  const pickMaria=async(name,surface)=>{
   await page.locator(surface==="floor"?"#roomChooseFloor":"#roomChooseWall").click();
   await page.locator("#catalogSearch").fill(name);
   const prev=await page.evaluate(()=>window.mariaApp.state.renderVersion||0);
   await page.getByRole("button",{name:"Примерить AGE ART "+name+" на "+(surface==="floor"?"пол":"стены"),exact:true}).click();
   await page.waitForFunction(({prev,surface,name})=>window.mariaApp.state.renderVersion>prev&&window.mariaApp.state.selected[surface]?.name===name&&document.getElementById("roomPreviewStatus").textContent.includes("Примерка готова"),{prev,surface,name});
  };
  assert(await page.evaluate(()=>window.mariaApp.state.sceneSrc.endsWith("demo-bathroom.svg")),"bathroom default");
  await snap(page,"roomPreview","m0");await pickMaria("Concrete Dark Grey AA60772L","floor");await snap(page,"roomPreview","m1");await pickMaria("Carrara AA60902P","wall");await snap(page,"roomPreview","m2");
  f=await changed(page,"m0","m1",expected.bath.floor);w0=await changed(page,"m0","m1",expected.bath.wall);w=await changed(page,"m1","m2",expected.bath.wall);f0=await changed(page,"m1","m2",expected.bath.floor);holes=[];
  for(const box of expected.bath.protected)holes.push(await changed(page,"m0","m2",box));
  assert(f>.8&&w>.8&&w0<.01&&f0<.01&&holes.every(x=>x<.01),"MARIA independence "+JSON.stringify({f,w,w0,f0,holes}));
  console.log(JSON.stringify({variant,entry:"MARIA",room:"bath",f,w,w0,f0,holes,products:193,verified:150}));
  await proof(page,"roomPreview",variant+"-maria-bath");
  const ver=await page.evaluate(()=>window.mariaApp.state.renderVersion);
  await page.locator("#demoLiving").click();await page.waitForFunction(v=>window.mariaApp.state.renderVersion>v&&window.mariaApp.state.sceneSrc.endsWith("demo-living.svg")&&document.getElementById("roomPreviewStatus").textContent.includes("Примерка готова"),ver);
  await proof(page,"roomPreview",variant+"-maria-living");
  assert(errors.length===0,"PAGE ERRORS "+errors.join(";"));assert(network.every(e=>e.method==="GET"),"unexpected method");
  console.log(JSON.stringify({variant,status:"ROOM_REAL_BROWSER_PASS",pageErrors:errors.length,externalRequestsFulfilled:0,protectedRegions:true,sourceImages:"original generated room backgrounds",selected:"two distinct verified gallery tile images"}));
 }finally{await browser.close();}
}
(async()=>{fs.mkdirSync("screens",{recursive:true});await run(chromium,false);await run(webkit,true)})().catch(e=>{console.error(e);process.exit(1)});
