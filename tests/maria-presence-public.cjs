const {webkit,devices}=require("playwright"),crypto=require("crypto"),assert=require("node:assert/strict"),fs=require("fs");
const bases=["https://ageart.com.ru/omnititan-showroom/","https://ckgspb2004.github.io/omnititan-tile-miniapp/"],v="20261227-r3",expected={"index.html":"51a47e527631152b1060019379cb7382d34a8858","maria-presence.js":"73760ff765f326fbb1f0ff9ed8e74b5faf3b83ad","maria-showroom-entry.js":"afa65cc6f33c8000400af7d7d0bba511ce0c32ce","maria.html":"e4566d63ae76298dac582b04ff9f50c56cce7b85"};
const hash=b=>crypto.createHash("sha1").update(Buffer.from("blob "+b.length+"\0")).update(b).digest("hex");
fs.mkdirSync("presence-public-evidence",{recursive:true});
async function setup(browser,base,height){
 const c=await browser.newContext({...devices["iPhone 13 Pro"],viewport:{width:390,height},userAgent:devices["iPhone 13 Pro"].userAgent+" Telegram"}),p=await c.newPage(),errors=[];
 p.on("pageerror",e=>errors.push(String(e)));
 await p.route("**/*",r=>r.request().url().startsWith(base)||r.request().url().startsWith("data:")?r.continue():r.abort());
 return {c,p,errors};
}
(async()=>{
 const browser=await webkit.launch();
 for(let i=0;i<bases.length;i++){
  const base=bases[i],height=i?620:760,label=i?"pages":"ageart";
  let ready=false;for(let n=0;n<6;n++){try{const r=await fetch(base+"maria-presence.js?v="+v,{signal:AbortSignal.timeout(12000)});if(r.ok&&hash(Buffer.from(await r.arrayBuffer()))===expected["maria-presence.js"]){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,10000))}
  assert.ok(ready,"public r3 not ready");
  for(const [file,sha] of Object.entries(expected)){const r=await fetch(base+file+"?v="+v,{signal:AbortSignal.timeout(15000)});assert.ok(r.ok);assert.equal(hash(Buffer.from(await r.arrayBuffer())),sha);console.log("PRESENCE_PUBLIC_BLOB_PASS",base,file)}
  const {c,p,errors}=await setup(browser,base,height);
  await p.goto(base+"maria.html?v="+v,{waitUntil:"domcontentloaded"});
  await p.waitForFunction(()=>window.mariaApp?.state.products.length===193&&document.getElementById("mariaPortrait").complete&&document.getElementById("mariaPortrait").naturalWidth===720);
  const gapY=await p.evaluate(()=>Math.ceil(scrollY+document.querySelector("#mariaPortraitBox").getBoundingClientRect().bottom+8));
  await p.evaluate(y=>scrollTo({top:y,behavior:"instant"}),gapY);
  await p.waitForFunction(()=>!document.querySelector("#mariaMobileDock").hidden);
  const gap=await p.evaluate(()=>{const r=document.querySelector("#mariaPortraitBox").getBoundingClientRect(),d=document.querySelector("#mariaMobileDock").getBoundingClientRect();return {portraitBottom:r.bottom,dockHeight:d.height,dockBottom:d.bottom,view:innerHeight,image:document.querySelector("#mariaMobileDock img").naturalWidth}});
  assert.ok(gap.portraitBottom<=0&&gap.dockHeight<=100&&gap.dockBottom<=gap.view+1&&gap.image===720);
  console.log("PRESENCE_PUBLIC_SCROLL_GAP_PASS",base,JSON.stringify(gap));
  await p.screenshot({path:"presence-public-evidence/"+label+"-gap.jpg",type:"jpeg",quality:72,scale:"css"});
  await p.locator("#mariaDockAsk").tap();await p.waitForFunction(()=>document.activeElement?.id==="chatQuestion"&&document.querySelector("#mariaMobileDock").hidden);
  await p.locator("#mariaReturn").tap();await p.waitForFunction(()=>!document.querySelector("#mariaMobileDock").hidden);
  assert.ok(Math.abs(await p.evaluate(()=>scrollY)-gapY)<3);console.log("PRESENCE_PUBLIC_ASK_RETURN_PASS",base);
  await p.locator("#catalogSearch").fill("Alicante коричневый");await p.locator("#products .tile-card img").first().tap();
  await p.waitForFunction(()=>mariaApp.state.selected.floor?.name==="Alicante коричневый"&&document.querySelector("#roomPreviewStatus").textContent.includes("Примерка готова"),null,{timeout:30000});
  await p.locator("#roomPreview").scrollIntoViewIfNeeded();await p.waitForFunction(()=>!document.querySelector("#mariaMobileDock").hidden);
  console.log("PRESENCE_PUBLIC_TILE_TOUCH_UNOBSTRUCTED_PASS",base);
  await p.screenshot({path:"presence-public-evidence/"+label+"-room.jpg",type:"jpeg",quality:72,scale:"css"});
  await p.goto(base+"?guide=off&v="+v,{waitUntil:"domcontentloaded"});
  await p.waitForFunction(()=>typeof products!=="undefined"&&products.length===193&&document.querySelector("#guideLaunch img")?.naturalWidth===720);
  assert.ok(await p.locator("#guideLaunch").isVisible());await p.locator("#guideLaunch").tap();
  await p.waitForFunction(()=>document.querySelector("#mariaConsultDialog")?.open);
  const f=p.frameLocator("#mariaConsultDialog iframe");await f.locator("#mariaPortrait").evaluate(im=>im.decode());
  assert.equal(await f.locator("#mariaPortrait").evaluate(im=>im.naturalWidth),720);
  assert.ok(await p.locator("#mariaConsultDialog iframe").getAttribute("src").then(x=>x.includes(v)));
  await p.locator("#mariaConsultDialog > button").tap();
  console.log("PRESENCE_PUBLIC_INDEX_IFRAME_PASS",base);assert.deepEqual(errors,[]);await c.close();
 }
 await browser.close();console.log("PRESENCE_PUBLIC_RECOVERY_PASS");
})().catch(e=>{console.error(e);process.exit(1)});