const {chromium,webkit}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 const engine=process.argv[2];const browser=await ({chromium,webkit})[engine].launch({headless:true});
 try{
 for(const viewport of [{width:320,height:568},{width:390,height:844},{width:430,height:932}]){
  const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const audioCalls=[],errs=[];page.on("pageerror",e=>errs.push(String(e)));
  await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.pathname.includes("/api/maria/speech"))audioCalls.push(r.request().url());if(u.origin!=="http://127.0.0.1:8080")return r.abort();return r.continue()});
  await page.goto("http://127.0.0.1:8080/maria.html?voice=pico-server",{waitUntil:"domcontentloaded"});
  const button=page.locator("#mariaMobileFullHeight"),note=page.locator("#mariaMobileFullHeightNote"),stage=page.locator("#portraitStage");
  await button.waitFor({state:"visible"});
  await page.locator("#mariaPortrait").evaluate(el=>el.decode());
  const before=await stage.boundingBox();assert.equal(before.width,96);assert.equal(before.height,128);
  assert.equal(await button.getAttribute("aria-expanded"),"false");assert.equal(await note.isVisible(),false);
  await button.click();assert.equal(await button.getAttribute("aria-expanded"),"true");
  assert.equal(await note.isVisible(),true);
  assert.match(await note.textContent(),/Фото в полный рост/);
  const after=await stage.boundingBox();assert(after.width>=270&&after.height>=280,"expanded figure too small");
  assert.equal(await page.locator("#mariaPortrait").evaluate(e=>getComputedStyle(e).objectFit),"contain");
  await page.waitForTimeout(500);const stable=await stage.boundingBox();assert.equal(stable.height,after.height);assert.equal(stable.width,after.width);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"horizontal overflow");
  assert.equal(await page.locator("#mariaHeadVoice").getAttribute("aria-pressed"),"false");
  assert.equal(audioCalls.length,0,"unexpected speech request");
  await page.screenshot({path:"proof-"+engine+"-"+viewport.width+".png"});
  await button.click();assert.equal(await button.getAttribute("aria-expanded"),"false");assert.equal(await note.isVisible(),false);
  const collapsed=await stage.boundingBox();assert.equal(collapsed.width,before.width);assert.equal(collapsed.height,before.height);
  assert.equal(audioCalls.length,0);assert.deepEqual(errs,[]);
  console.log(JSON.stringify({engine,viewport,before,after,stable,collapsed,audioCalls:audioCalls.length}));
  await page.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
