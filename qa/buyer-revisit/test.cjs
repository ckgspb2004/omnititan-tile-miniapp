const assert=require('node:assert/strict'),{chromium,webkit}=require('playwright');
const engine=process.env.BROWSER==='webkit'?webkit:chromium,base='http://127.0.0.1:8765/',version='20261231-buyer-revisit-r1',sdk='https://telegram.org/js/telegram-web-app.js';
const wait=(f,fn,arg=null)=>f.waitForFunction(fn,arg,{timeout:25000});
const key=p=>p.brand+'|'+p.name;
async function open(page){
 await page.locator('#guideLaunch').click({timeout:25000});
 const src=new URL(await page.locator('#mariaConsultDialog iframe').getAttribute('src'),base);assert.equal(src.searchParams.get('v'),version);assert.equal(src.searchParams.get('embedded'),'1');
 await page.waitForFunction(()=>document.querySelector('#mariaConsultDialog iframe')?.contentWindow?.location?.pathname?.endsWith('/maria.html'),null,{timeout:25000});
 const f=page.frames().find(x=>x.url().includes('maria.html'));assert(f);await f.locator('#chatQuestion').waitFor({state:'visible'});await wait(f,()=>window.mariaApp?.state.products.length>0);
 assert(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile overflow');return f
}
async function close(page){await page.locator('#mariaConsultDialog > button').click();await page.waitForFunction(()=>!document.querySelector('#mariaConsultDialog').open)}
async function ask(f,text){await f.locator('#chatQuestion').fill(text);await f.locator('#sendQuestion').click()}
async function bedroom(f){
 const b=f.locator('#buyerBedroom');await b.waitFor({state:'visible'});await wait(f,()=>!document.querySelector('#buyerBedroom').disabled);
 assert.equal(await f.locator('.buyer-room-options button').count(),6);await b.click();assert.equal(await b.getAttribute('aria-pressed'),'true');
 await wait(f,()=>window.mariaApp.state.roomName==='спальни');
 return f.evaluate(()=>({items:(window.mariaApp.state.buyerOffer?.items||[]).map(x=>({surface:x.surface,key:x.product.brand+'|'+x.product.name,name:x.product.name,finish:x.product.surface,photo:Boolean(x.product.surface_photo),approx:Boolean(x.product.surface_photo_approximate),revisited:Boolean(x.revisited),reason:x.reason})),pref:{...window.mariaApp.state.dialog.preferences.floor},reply:window.mariaApp.state.lastReply,selectedFloor:Boolean(window.mariaApp.state.selected.floor),selectedWall:Boolean(window.mariaApp.state.selected.wall)}))
}
async function chooseAndCalc(f,plan){
 const floor=plan.items.find(x=>x.surface==='floor'),wall=plan.items.find(x=>x.surface==='wall');assert(floor&&wall&&floor.key!==wall.key,'distinct actual pair');
 await f.locator('#buyerSellerPlan .buyer-seller-card[data-surface="floor"] button').click();
 let selected=await f.evaluate(()=>{const s=window.mariaApp.state.selected;return {floor:s.floor&&s.floor.brand+'|'+s.floor.name,wall:s.wall&&s.wall.brand+'|'+s.wall.name}});
 assert.equal(selected.floor,floor.key);assert(!selected.wall,'wall not automatically chosen');
 await f.locator('#buyerPreviewApply').click();
 selected=await f.evaluate(()=>{const s=window.mariaApp.state.selected;return {floor:s.floor&&s.floor.brand+'|'+s.floor.name,wall:s.wall&&s.wall.brand+'|'+s.wall.name}});
 assert.equal(selected.floor,floor.key);assert.equal(selected.wall,wall.key);
 await f.locator('#buyerNext').click();await f.locator('#buyerConfirmPreliminary').waitFor({state:'visible'});await f.locator('#buyerConfirmPreliminary').click();
 const qty=await f.evaluate(()=>{const q=window.mariaApp.calculate(),a=window.mariaApp.buyerDimensionApproval();return {floorPieces:q.floor?.pieces,wallPieces:q.wall?.pieces,area:q.dimensions.floor,provisional:Boolean(a?.provisional),areaText:document.querySelector('#floorArea').textContent}});
 assert(qty.floorPieces>0&&qty.wallPieces>0&&Math.abs(qty.area-15.12)<1e-7&&qty.provisional,'real room dimensions and quantity');
 return {...qty,selected}
}
async function main(){
 const b=await engine.launch({headless:true}),page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 let sdkRequests=0,unexpected=[],nonget=[],api=[],errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))nonget.push(r.method());if(/\/api\/|\/v1\/chat|\/lead(?:\/|$)|\/speech(?:\/|$)/i.test(new URL(r.url()).pathname))api.push(new URL(r.url()).pathname)});
 await page.route('**/*',r=>{const u=r.request().url();if(u.startsWith(base)||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();if(u===sdk){sdkRequests++;return r.abort()}unexpected.push(u);return r.abort()});
 try{
  await page.goto(base+'?guide=off',{waitUntil:'domcontentloaded'});
  const f=await open(page);
  assert.equal(await f.evaluate(()=>window.mariaTelegramViewportDiagnostics.source),'parent-shell','preserved Telegram browser fallback');
  let before=await f.evaluate(()=>window.mariaApp.state.lastReply);
  await ask(f,'Подбери бежевый матовый керамогранит на пол');
  await wait(f,b=>window.mariaApp.state.lastReply!==b&&window.mariaApp.state.shortlist.length>0,before);
  const strict=await f.evaluate(()=>({keys:window.mariaApp.state.shortlist.map(p=>p.brand+'|'+p.name),pref:{...window.mariaApp.state.dialog.preferences.floor},selected:Boolean(window.mariaApp.state.selected.floor),voice:window.mariaApp.state.voiceEnabled}));
  assert(strict.keys.length===4&&!strict.selected&&!strict.voice);assert.equal(strict.pref.tone,'beige');assert.equal(strict.pref.finish,'matte');
  const plan=await bedroom(f),floor=plan.items.find(x=>x.surface==='floor'),wall=plan.items.find(x=>x.surface==='wall');
  assert(floor&&wall&&floor.revisited,'existing strict gap now has explicit prior revisit');assert(strict.keys.includes(floor.key),'only previously shown matching floor');
  assert(floor.photo&&!floor.approx&&/матов/i.test(floor.finish)&&/(беж|крем|песочн|beige|cream|ivory|sand)/i.test(floor.name),'original exact photo/finish/tone retained');
  assert(wall.photo&&!wall.approx&&wall.key!==floor.key,'distinct exact-photo wall');
  assert.deepEqual(plan.pref,strict.pref,'original preference preserved');assert(!plan.selectedFloor&&!plan.selectedWall,'no implicit selection');
  assert(/уже показывала/i.test(floor.reason)&&/ранее рассмотренные/i.test(plan.reply),'explicit revisit disclosure');assert(/Пригодность для пола и противоскольжение подтвердит менеджер/.test(plan.reply),'no invented floor suitability');
  const card=await f.locator('#buyerSellerPlan .buyer-seller-card[data-surface="floor"]').innerText();assert(/уже показывала/i.test(card),'visible revisit label');
  const qty=await chooseAndCalc(f,plan);
  await f.locator('#prepareQuote').click();await f.locator('#quoteSection').waitFor({state:'visible'});const quote=await f.locator('#quoteText').inputValue();const status=await f.locator('#quoteStatus').innerText();
  assert(quote.includes(floor.name)&&quote.includes(wall.name)&&/не отправляется автоматически|ещ[её] не отправлена/i.test(status),'local request no send');
  const blocked=new Set([...strict.keys,floor.key,wall.key]);
  await f.locator('#buyerOtherFloor').click();
  const more=await f.evaluate(()=>({items:(window.mariaApp.state.buyerOffer?.items||[]).map(x=>({key:x.product.brand+'|'+x.product.name,revisited:Boolean(x.revisited)})),selected:{floor:window.mariaApp.state.selected.floor?.brand+'|'+window.mariaApp.state.selected.floor?.name,wall:window.mariaApp.state.selected.wall?.brand+'|'+window.mariaApp.state.selected.wall?.name},pref:{...window.mariaApp.state.dialog.preferences.floor}}));
  assert(more.items.every(x=>!x.revisited&&!blocked.has(x.key)),'other variants never silently repeat prior material');assert.deepEqual(more.selected,qty.selected,'other variants preserve current pair');assert.deepEqual(more.pref,strict.pref);
  console.log('BUYER_STRICT_REVISIT_ACTUAL_PASS',JSON.stringify({browser:process.env.BROWSER||'chromium',prior:strict.keys.length,explicitRevisit:true,exactPhotoAndFinish:true,distinctWall:true,pref:strict.pref,qty,otherVariants:more.items.length,localQuote:true}));
  await close(page);
  const fresh=await open(page),freshPlan=await bedroom(fresh);assert(freshPlan.items.length===2&&freshPlan.items.every(x=>!x.revisited),'fresh room unaffected');
  const freshQty=await chooseAndCalc(fresh,freshPlan);assert.equal(freshQty.floorPieces,70);assert.equal(freshQty.wallPieces,58);
  await close(page);
  assert.equal(sdkRequests,1,'one existing SDK attempt, blocked');assert.deepEqual(unexpected,[]);assert.deepEqual(api,[]);assert.deepEqual(nonget,[]);assert.deepEqual(errors,[]);
  console.log('BUYER_FRESH_ROOM_AND_NO_NETWORK_PASS',JSON.stringify({browser:process.env.BROWSER||'chromium',freshQty,sdkRequests,unexpected:unexpected.length,api:api.length,nonget:nonget.length,pageErrors:errors.length}));
 }finally{await page.close();await b.close()}
}
main().catch(e=>{console.error('BUYER_REVISIT_QA_FAIL',e.stack||e);process.exit(1)});
