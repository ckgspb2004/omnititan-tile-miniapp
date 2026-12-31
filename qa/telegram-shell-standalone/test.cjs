const assert=require('node:assert/strict'),{chromium,webkit}=require('playwright');
const engine=process.env.BROWSER==='webkit'?webkit:chromium;
const base='http://127.0.0.1:8765/',sdkURL='https://telegram.org/js/telegram-web-app.js',version='20261231-telegram-shell-r1';
const mock=`(()=>{
 const calls={ready:0,expand:0,header:0,background:0,on:0,off:0,send:0,open:0,privateReads:0};
 const handlers=new Set();
 const app={viewportHeight:844,ready(){calls.ready++},expand(){calls.expand++},setHeaderColor(v){calls.header++;if(v!=='#070d17')throw Error('color')},setBackgroundColor(v){calls.background++;if(v!=='#080d17')throw Error('color')},onEvent(n,fn){if(n!=='viewportChanged')throw Error('unexpected event');calls.on++;handlers.add(fn)},offEvent(n,fn){calls.off++;handlers.delete(fn)},sendData(){calls.send++},openLink(){calls.open++},openTelegramLink(){calls.open++}};
 Object.defineProperty(app,'initData',{get(){calls.privateReads++;return 'SYNTHETIC_NOT_REAL_INITDATA'}});
 Object.defineProperty(app,'initDataUnsafe',{get(){calls.privateReads++;return {synthetic:true}}});
 window.Telegram={WebApp:app};window.__tgMock={calls,emit(h){app.viewportHeight=h;for(const fn of [...handlers])fn({isStateStable:true})},count(){return handlers.size}};
})();`;
const wait=(frame,fn,arg=null)=>frame.waitForFunction(fn,arg,{timeout:25000});
async function open(page){
 await page.locator('#guideLaunch').click({timeout:25000});
 const actual=new URL(await page.locator('#mariaConsultDialog iframe').getAttribute('src'),base);
 assert.equal(actual.searchParams.get('v'),version);assert.equal(actual.searchParams.get('embedded'),'1');
 await page.waitForFunction(()=>document.querySelector('#mariaConsultDialog iframe')?.contentWindow?.location?.pathname?.endsWith('/maria.html'),null,{timeout:25000});
 const frame=page.frames().find(f=>f.url().includes('maria.html'));assert(frame);
 await frame.locator('#chatQuestion').waitFor({state:'visible',timeout:25000});
 await wait(frame,()=>Boolean(window.mariaApp&&window.mariaTelegramViewportDiagnostics&&window.mariaApp.state.products.length));
 assert(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'nested no overflow');
 return frame
}
async function consult(frame){
 const before=await frame.evaluate(()=>window.mariaApp.state.lastReply);
 await frame.locator('#chatQuestion').fill('Подбери бежевый матовый керамогранит на пол');
 await frame.locator('#sendQuestion').click();
 await wait(frame,b=>window.mariaApp.state.lastReply!==b&&(window.mariaApp.state.shortlist.length>0||(window.mariaApp.state.buyerOffer?.items?.length||0)>0),before);
 const result=await frame.evaluate(()=>({shortlist:Math.max(window.mariaApp.state.shortlist.length,window.mariaApp.state.buyerOffer?.items?.length||0),voice:window.mariaApp.state.voiceEnabled}));
 assert(result.shortlist>0&&!result.voice,'actual text-only local consultation');
 return result.shortlist
}
async function roomFloorWallCalc(frame){
 const bedroom=frame.locator('#buyerBedroom');await bedroom.waitFor({state:'visible',timeout:20000});
 await wait(frame,()=>!document.querySelector('#buyerBedroom').disabled);
 assert.equal(await frame.locator('.buyer-room-options button').count(),6);
 await bedroom.click();assert.equal(await bedroom.getAttribute('aria-pressed'),'true');
 const availability=await frame.evaluate(()=>({surfaces:(window.mariaApp.state.buyerOffer?.items||[]).map(x=>x.surface),cards:document.querySelectorAll('#buyerSellerPlan .buyer-seller-card').length,selectedFloor:Boolean(window.mariaApp.state.selected.floor),selectedWall:Boolean(window.mariaApp.state.selected.wall)}));
 assert(availability.surfaces.includes('floor')&&availability.surfaces.includes('wall'),'fresh actual room pair required: '+JSON.stringify(availability));
 const plan=frame.locator('#buyerSellerPlan');
 await plan.locator('.buyer-seller-card button[aria-label$="на пол"]').click();
 const first=await frame.evaluate(()=>{const s=window.mariaApp.state.selected;return {floor:s.floor&&s.floor.brand+'|'+s.floor.name,wall:Boolean(s.wall)}});
 assert(first.floor&&!first.wall,'floor selected separately');
 await frame.locator('#buyerPreviewApply').click();
 const selected=await frame.evaluate(()=>{const s=window.mariaApp.state.selected;return {floor:s.floor&&s.floor.brand+'|'+s.floor.name,wall:s.wall&&s.wall.brand+'|'+s.wall.name}});
 assert(selected.floor===first.floor&&selected.wall&&selected.floor!==selected.wall,'actual separate wall and retained floor');
 await frame.locator('#buyerNext').click();
 await frame.locator('#buyerConfirmPreliminary').waitFor({state:'visible'});
 await frame.locator('#buyerConfirmPreliminary').click();
 const result=await frame.evaluate(()=>{
  const q=window.mariaApp.calculate(),a=window.mariaApp.buyerDimensionApproval();
  return {floorPieces:q.floor?.pieces,wallPieces:q.wall?.pieces,floorArea:q.dimensions.floor,confirmedPreliminary:Boolean(a?.provisional),floorAreaText:document.querySelector('#floorArea').textContent}
 });
 assert(result.floorPieces>0&&result.wallPieces>0&&Math.abs(result.floorArea-15.12)<1e-7&&result.confirmedPreliminary,'actual confirmed preliminary quantity and bedroom area');
 return {...result,selectedFloor:true,selectedWall:true,distinct:true}
}
async function priorPreferenceGap(frame){
 const b=frame.locator('#buyerBedroom');await b.click();await wait(frame,()=>window.mariaApp.state.roomName==='спальни');
 const gap=await frame.evaluate(()=>({surfaces:(window.mariaApp.state.buyerOffer?.items||[]).map(x=>x.surface),floorCard:document.querySelectorAll('#buyerSellerPlan .buyer-seller-card button[aria-label$="на пол"]').length,stillNoFloorSelected:!window.mariaApp.state.selected.floor,preferenceKeys:Object.keys(window.mariaApp.state.dialog.preferences.floor||{}).sort()}));
 assert(gap.stillNoFloorSelected,'consultation must not select a material without consent');
 return gap
}
async function closeModal(page){
 await page.locator('#mariaConsultDialog > button').click();
 await page.waitForFunction(()=>!document.querySelector('#mariaConsultDialog').open)
}
async function manualLead(page){
 await page.locator('.product-cart:visible').first().click({timeout:25000});
 await page.locator('.order:visible').first().click({timeout:25000});
 await page.locator('#inquiryDialog').waitFor({state:'visible',timeout:10000});
 await page.locator('#leadName').fill('SYNTHETIC_TEST');
 await page.locator('#leadPhone').fill('+7 000 000 00 00');
 await page.locator('#copyInquiry').click();
 await page.waitForFunction(()=>window.__localClipboard?.includes('SYNTHETIC_TEST'),null,{timeout:10000});
 const status=await page.locator('#copyStatus').innerText();
 assert(/скопирован/i.test(status),'manual copy confirmation only');
 assert(!/отправлена|получена менеджером/i.test(status),'no actual manager delivery claim');
 await page.locator('#closeInquiry').click();
 return true
}
async function pageFor(browser,mode){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 let sdkRequests=0,unexpected=[],nonget=[],api=[],pageErrors=[],releaseSdk;
 const gate=new Promise(r=>releaseSdk=r);
 page.on('pageerror',e=>pageErrors.push(String(e)));
 page.on('request',r=>{
  if(!['GET','HEAD'].includes(r.method()))nonget.push(r.method());
  if(/\/api\/|\/v1\/chat|\/v1\/completion|\/lead(?:\/|$)|\/speech(?:\/|$)/i.test(new URL(r.url()).pathname))api.push(new URL(r.url()).pathname)
 });
 await page.addInitScript(()=>{
  const clip={writeText:async v=>{window.__localClipboard=String(v)}};try{Object.defineProperty(navigator,'clipboard',{configurable:true,value:clip})}catch{Object.defineProperty(Navigator.prototype,'clipboard',{configurable:true,get:()=>clip})}
 });
 await page.route('**/*',r=>{
  const u=r.request().url();
  if(u.startsWith(base)||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();
  unexpected.push(u);return r.abort()
 });
 await page.route(sdkURL,async r=>{
  sdkRequests++;
  if(mode==='blocked')return r.abort();
  await gate;return r.fulfill({status:200,contentType:'text/javascript',body:mock})
 });
 try{
  await page.goto(base+'?guide=off',{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(()=>Boolean(window.omniTitanTelegramViewport),null,{timeout:20000});
  assert.equal(await page.evaluate(()=>window.omniTitanTelegramViewport.getHeight()),null,'initial fallback');
  assert.deepEqual(await page.evaluate(()=>Object.keys(window.omniTitanTelegramViewport).sort()),['getHeight','subscribe']);
  const frame=await open(page);
  const initial=await frame.evaluate(()=>({source:window.mariaTelegramViewportDiagnostics.source,height:window.mariaTelegramViewportDiagnostics.height,events:window.mariaTelegramViewportDiagnostics.events,localSDK:Boolean(window.Telegram?.WebApp)}));
  assert.equal(initial.source,'parent-shell');assert.equal(initial.height,null);assert.equal(initial.localSDK,false);
  const modalBefore=await page.locator('#mariaConsultDialog').evaluate(el=>el.getBoundingClientRect().height);
  let final=null;
  if(mode==='mock-late'){
   assert.equal(await page.evaluate(()=>Boolean(window.Telegram?.WebApp)),false,'SDK really late');
   releaseSdk();await page.waitForFunction(()=>window.__tgMock?.calls.ready===1,null,{timeout:20000});
   assert.deepEqual(await page.evaluate(()=>window.__tgMock.calls),{ready:1,expand:1,header:1,background:1,on:1,off:0,send:0,open:0,privateReads:0});
   await page.evaluate(()=>window.__tgMock.emit(360));
   await wait(frame,()=>window.mariaTelegramViewportDiagnostics.height!==null&&window.mariaTelegramViewportDiagnostics.events>0);
   const viewport=await page.evaluate(()=>{const m=document.querySelector('#mariaConsultDialog'),f=m.querySelector('iframe');return {modal:m.getBoundingClientRect().height,iframe:f.getBoundingClientRect().height,root:window.omniTitanTelegramViewport.getHeight()}});
   const child=await frame.evaluate(()=>({height:window.mariaTelegramViewportDiagnostics.height,events:window.mariaTelegramViewportDiagnostics.events,source:window.mariaTelegramViewportDiagnostics.source}));
   assert.equal(viewport.root,360);assert(Math.abs(viewport.modal-360)<=2,'actual modal keyboard shrink');assert(Math.abs(child.height-viewport.iframe)<=2,'child numeric viewport matches actual iframe');
   await page.evaluate(()=>window.__tgMock.emit(NaN));await wait(frame,()=>window.mariaTelegramViewportDiagnostics.height===null);
   assert(Math.abs(await page.locator('#mariaConsultDialog').evaluate(el=>el.getBoundingClientRect().height)-modalBefore)<=2,'invalid SDK value restores browser height');
   await page.evaluate(()=>window.__tgMock.emit(844));await wait(frame,()=>window.mariaTelegramViewportDiagnostics.height>300);
   final={initial,viewport,child}
  }else{
   assert.equal(await page.evaluate(()=>window.Telegram),undefined,'blocked SDK unavailable');
   assert(modalBefore>500,'browser fallback modal height')
  }
  // Actual room first in fresh frame; a separate reopened consultation avoids
  // exhausting the strict beige/matte offer history before the room pair.
  const room=await roomFloorWallCalc(frame);
  await closeModal(page);
  let shortlist=0,gap=null;
  if(mode==='mock-late'){
   await page.evaluate(()=>window.__tgMock.emit(500));
   const reopened=await open(page);
   assert.equal(await reopened.evaluate(()=>window.mariaTelegramViewportDiagnostics.source),'parent-shell');
   assert(Math.abs(await page.locator('#mariaConsultDialog').evaluate(el=>el.getBoundingClientRect().height)-500)<=2,'reopened actual modal uses current SDK');
   await page.evaluate(()=>window.__tgMock.emit(844));
   shortlist=await consult(reopened);gap=await priorPreferenceGap(reopened);
   await closeModal(page);
   assert.deepEqual(await page.evaluate(()=>window.__tgMock.calls),{ready:1,expand:1,header:1,background:1,on:1,off:0,send:0,open:0,privateReads:0});
   assert.equal(await page.evaluate(()=>window.__tgMock.count()),1,'only one SDK subscription');
  }else{const reopened=await open(page);shortlist=await consult(reopened);gap=await priorPreferenceGap(reopened);await closeModal(page)}
  const copied=await manualLead(page);
  assert.equal(sdkRequests,1,'only exact inherited SDK request (blocked or locally mocked)');
  assert.deepEqual(unexpected,[],'no unexpected external requests');
  assert.deepEqual(api,[],'no model/speech/lead API requests');
  assert.deepEqual(nonget,[],'no network submission');
  assert.deepEqual(pageErrors,[],'no page errors');
  assert(gap&&gap.floorCard===0&&!gap.surfaces.includes('floor'),'previous preference-gap reproduction changed; review instead of suppressing');
  console.log('TELEGRAM_SHELL_MODE_PASS',JSON.stringify({priorPreferenceGap:gap,browser:process.env.BROWSER||'chromium',mode,sdkRequests,actualNestedEntry:true,shortlist,room,localLeadCopy:copied,final,noModelLeadNetwork:true,unexpected:unexpected.length,nonget:nonget.length,pageErrors:pageErrors.length}));return gap;
 }finally{releaseSdk();await page.close()}
}
async function baselineRepro(browser){
 const baseline='http://127.0.0.1:8767/',page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});let api=[],unexpected=[],nonget=[];
 page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))nonget.push(r.method());if(/\/api\/|\/v1\/chat|\/lead(?:\/|$)|\/speech(?:\/|$)/i.test(new URL(r.url()).pathname))api.push(new URL(r.url()).pathname)});
 await page.route('**/*',r=>{const u=r.request().url();if(u.startsWith(baseline)||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();if(u!==sdkURL)unexpected.push(u);return r.abort()});
 try{
  await page.goto(baseline+'?guide=off',{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('#guideLaunch').click({timeout:25000});
  const src=new URL(await page.locator('#mariaConsultDialog iframe').getAttribute('src'),baseline);assert.equal(src.searchParams.get('v'),'20261231-room-first-r1');
  await page.waitForFunction(()=>document.querySelector('#mariaConsultDialog iframe')?.contentWindow?.location?.pathname?.endsWith('/maria.html'),null,{timeout:25000});
  const frame=page.frames().find(f=>f.url().includes('maria.html'));assert(frame);
  await frame.locator('#chatQuestion').waitFor({state:'visible',timeout:25000});await wait(frame,()=>Boolean(window.mariaApp?.state.products.length));
  const shortlist=await consult(frame),gap=await priorPreferenceGap(frame);
  assert(shortlist>0&&gap.floorCard===0&&!gap.surfaces.includes('floor'),'baseline exact gap must be demonstrated');
  assert.deepEqual(api,[]);assert.deepEqual(nonget,[]);assert.deepEqual(unexpected,[]);
  console.log('TELEGRAM_BASELINE_EXISTING_PREFERENCE_GAP',JSON.stringify({browser:process.env.BROWSER||'chromium',baseline:'f4600628fa7495aeda0aa7240d9521e9271de91b',shortlist,gap,modelLeadNetwork:0}));
  return gap
 }finally{await page.close()}
}
(async()=>{const b=await engine.launch({headless:true});try{const a=await pageFor(b,'blocked'),c=await pageFor(b,'mock-late'),original=await baselineRepro(b);assert.deepEqual(a,original);assert.deepEqual(c,original);console.log('TELEGRAM_SHELL_BOTH_PASS_BASELINE_GAP_REPRODUCED_NO_ACTUAL_PHONE_NO_NETWORK')}finally{await b.close()}})().catch(e=>{console.error('TELEGRAM_SHELL_FAIL',e.stack||e);process.exit(1)});
