const {webkit,devices}=require("playwright"),fs=require("fs"),path=require("path"),assert=require("node:assert/strict");
const root=process.cwd(),local="https://presence-candidate.test/",bases=["https://ageart.com.ru/omnititan-showroom/","https://ckgspb2004.github.io/omnititan-tile-miniapp/"];
const types={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp",".jpg":"image/jpeg",".png":"image/png",".svg":"image/svg+xml",".mp4":"video/mp4"};
fs.mkdirSync("presence-evidence",{recursive:true});
async function setup(browser,base,height,isLocal=false){
 const c=await browser.newContext({...devices["iPhone 13 Pro"],viewport:{width:390,height},userAgent:devices["iPhone 13 Pro"].userAgent+" Telegram"}),p=await c.newPage(),errors=[];
 p.on("pageerror",e=>errors.push(String(e)));
 await p.route("**/*",async r=>{
  const u=new URL(r.request().url());if(u.protocol==="data:"||u.protocol==="blob:")return r.continue();
  if(!u.href.startsWith(base))return r.abort();
  if(!isLocal)return r.continue();
  const f=path.join(root,u.pathname.replace(/^\//,"")||"index.html");if(!fs.existsSync(f)||!fs.statSync(f).isFile())return r.fulfill({status:404,body:"not found"});
  return r.fulfill({body:fs.readFileSync(f),contentType:types[path.extname(f)]||"application/octet-stream"});
 });
 return {c,p,errors};
}
async function snapshot(p){
 return p.evaluate(()=>{
  const portrait=document.querySelector("#mariaPortraitBox"),img=document.querySelector("#mariaPortrait"),assistant=document.querySelector("#mariaAssistant"),dock=document.querySelector("#mariaMobileDock"),face=dock?.querySelector("img");
  const r=portrait.getBoundingClientRect(),a=assistant.getBoundingClientRect(),d=dock.getBoundingClientRect(),visible=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));
  return {h:innerHeight,scroll:scrollY,portrait:{top:r.top,bottom:r.bottom,width:r.width,height:r.height,visible,natural:img.naturalWidth},assistant:{top:a.top,bottom:a.bottom},dock:{hidden:dock.hidden,w:d.width,h:d.height,top:d.top,bottom:d.bottom,imageNatural:face.naturalWidth}};
 });
}
async function direct(browser,base,height,candidate,label){
 const {c,p,errors}=await setup(browser,base,height,candidate);
 await p.goto(base+"maria.html?v="+(candidate?"20261227-r3":"20261227-r2"),{waitUntil:"domcontentloaded"});
 await p.waitForFunction(()=>window.mariaApp?.state.products.length===193&&document.getElementById("mariaPortrait").complete&&document.getElementById("mariaPortrait").naturalWidth>0,{timeout:30000});
 const initial=await snapshot(p);console.log("PRESENCE_INITIAL",label,JSON.stringify(initial));
 await p.screenshot({path:"presence-evidence/"+label+"-initial.jpg",type:"jpeg",quality:72});
 // Real viewport where whole portrait is above fold but the lower chat remains visible.
 const gapY=await p.evaluate(()=>Math.ceil(scrollY+document.querySelector("#mariaPortraitBox").getBoundingClientRect().bottom+8));
 await p.evaluate(y=>scrollTo({top:y,behavior:"instant"}),gapY);await p.waitForTimeout(300);
 const gap=await snapshot(p);console.log("PRESENCE_SCROLL_GAP",label,JSON.stringify(gap));
 assert.ok(gap.portrait.bottom<=0&&gap.assistant.bottom>110,"fixture must place portrait above fold with visible chat");
 if(candidate){assert.equal(gap.dock.hidden,false);assert.ok(gap.dock.imageNatural>0&&gap.dock.h<=100&&gap.dock.bottom<=gap.h+1);}
 else{assert.equal(gap.dock.hidden,true);console.log("REPRODUCED_NO_VISIBLE_MARIA",label);}
 await p.screenshot({path:"presence-evidence/"+label+"-gap.jpg",type:"jpeg",quality:74});
 if(candidate){
  await p.locator("#mariaDockAsk").tap();await p.waitForFunction(()=>document.activeElement?.id==="chatQuestion"&&document.querySelector("#mariaMobileDock").hidden);
  await p.locator("#mariaReturn").tap();await p.waitForFunction(()=>!document.querySelector("#mariaMobileDock").hidden);
  assert.ok(Math.abs(await p.evaluate(()=>scrollY)-gapY)<3,"return must restore scroll");
  console.log("CANDIDATE_VISIBLE_DOCK_ASK_RETURN_PASS",label);
 }
 assert.deepEqual(errors,[]);await c.close();
}
async function index(browser,base,candidate,label){
 const {c,p,errors}=await setup(browser,base,760,candidate);
 await p.goto(base+"?guide=off&v="+(candidate?"20261227-r3":"20261227-r2"),{waitUntil:"domcontentloaded"});
 await p.waitForFunction(()=>typeof products!=="undefined"&&products.length===193,{timeout:30000});
 await p.waitForFunction(()=>document.querySelector("#guideLaunch img")?.complete&&document.querySelector("#guideLaunch img")?.naturalWidth>0,null,{timeout:20000}).catch(async e=>{console.error("LAUNCHER_IMAGE_DIAGNOSTIC",await p.locator("#guideLaunch img").evaluate(im=>({src:im.currentSrc,complete:im.complete,natural:im.naturalWidth})));throw e;});
 const launcher=await p.locator("#guideLaunch").evaluate(b=>{const r=b.getBoundingClientRect(),im=b.querySelector("img");return {label:b.getAttribute("aria-label"),visible:!b.hidden&&r.width>0&&r.height>0,imageNatural:im?.naturalWidth||0,width:r.width,height:r.height}});
 console.log("PRESENCE_INDEX_LAUNCHER",label,JSON.stringify(launcher));assert.ok(launcher.visible&&launcher.imageNatural>0);
 await p.locator("#guideLaunch").tap();await p.waitForFunction(()=>document.querySelector("#mariaConsultDialog")?.open);
 const fr=p.frameLocator("#mariaConsultDialog iframe");
 await fr.locator("#mariaPortrait").evaluate(im=>im.decode());
 const frame=await fr.locator("#mariaPortraitBox").evaluate(box=>{const r=box.getBoundingClientRect(),im=box.querySelector("img");return {natural:im.naturalWidth,visible:Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0)),height:r.height,viewport:innerHeight}});
 console.log("PRESENCE_INDEX_FRAME",label,JSON.stringify(frame));assert.ok(frame.natural>0);
 await p.screenshot({path:"presence-evidence/"+label+"-iframe.jpg",type:"jpeg",quality:72});
 await p.locator("#mariaConsultDialog > button").tap();assert.deepEqual(errors,[]);await c.close();
}
(async()=>{
 const b=await webkit.launch();
 for(let n=0;n<bases.length;n++){await direct(b,bases[n],n?620:760,false,n?"pages":"ageart");await index(b,bases[n],false,n?"pages":"ageart");}
 await direct(b,local,760,true,"candidate");await direct(b,local,620,true,"candidate-short");await index(b,local,true,"candidate");
 await b.close();console.log("PRESENCE_GAP_REPRODUCTION_AND_CANDIDATE_PASS");
})().catch(e=>{console.error(e);process.exit(1)});