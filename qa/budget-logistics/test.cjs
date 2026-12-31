const assert=require('node:assert/strict'),{chromium,webkit}=require('playwright');
const engine=process.env.BROWSER==='webkit'?webkit:chromium,base='http://127.0.0.1:8765/',version='20270101-logistics-budget-r2',sdk='https://telegram.org/js/telegram-web-app.js';
const wait=(f,fn,arg=null)=>f.waitForFunction(fn,arg,{timeout:25000});
const key=p=>p.brand+'|'+p.name;
async function open(page){
 await page.locator('#guideLaunch').click({timeout:25000});
 const src=new URL(await page.locator('#mariaConsultDialog iframe').getAttribute('src'),base);assert.equal(src.searchParams.get('v'),version);assert.equal(src.searchParams.get('embedded'),'1');
 await page.waitForFunction(()=>document.querySelector('#mariaConsultDialog iframe')?.contentWindow?.location?.pathname?.endsWith('/maria.html'),null,{timeout:25000});
 const f=page.frames().find(x=>x.url().includes('maria.html'));assert(f);await f.locator('#chatQuestion').waitFor({state:'visible'});await wait(f,()=>window.mariaApp?.state.products.length>0);
 assert(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile overflow');return f
}

async function ask(f,text){
 await f.locator('#chatQuestion').fill(text);await f.locator('#sendQuestion').click();
 await wait(f,q=>{const a=document.querySelector('#chatLog').children,n=a.length;return n>=2&&a[n-2].classList.contains('from-user')&&a[n-2].textContent===q&&a[n-1].classList.contains('from-maria')},text);
 return f.evaluate(()=>window.mariaApp.state.lastReply)
}
async function snapshot(f){
 return f.evaluate(()=>{const a=window.mariaApp,s=a.state,d=s.dialog,p=s.selected;
   return {room:s.roomName,scene:s.sceneSrc,active:d.activeSurface,next:d.nextAction,
     floor:p.floor&&p.floor.brand+'|'+p.floor.name,wall:p.wall&&p.wall.brand+'|'+p.wall.name,
     prefs:JSON.stringify(d.preferences),shortlist:s.shortlist.map(x=>x.brand+'|'+x.name),
     floorPieces:a.calculate().floor?.pieces,wallPieces:a.calculate().wall?.pieces,area:a.calculate().dimensions.floor,
     quote:document.querySelector('#quoteText')?.value||'',voice:s.voiceEnabled}
 })
}
async function setup(f){
 const b=f.locator('#buyerBedroom');await b.waitFor({state:'visible'});await wait(f,()=>!document.querySelector('#buyerBedroom').disabled);
 await b.click();await wait(f,()=>window.mariaApp.state.roomName==='спальни');
 const card=f.locator('#buyerSellerPlan .buyer-seller-card[data-surface="floor"] button');await card.click();
 await wait(f,()=>Boolean(window.mariaApp.state.selected.floor&&window.mariaApp.state.dialog.lastProduct&&window.MariaRetailUI?.priceSentence(window.mariaApp.state.dialog.lastProduct)));
 return f.evaluate(()=>({price:window.MariaRetailUI.priceSentence(window.mariaApp.state.dialog.lastProduct),name:window.mariaApp.state.dialog.lastProduct.name}))
}

async function offers(f){
 return f.evaluate(()=>{const s=window.mariaApp.state,r=window.MariaRetail;return {items:s.shortlist.map(p=>({key:p.brand+'|'+p.name,name:p.name,format:p.format,unit:r.unitPriceMinor(p)?.toString()||null,label:r.priceInfo(p)?.label||null})),reply:s.lastReply,budgets:structuredClone(s.dialog.budgets||{}),pref:structuredClone(s.dialog.preferences),where:s.dialog.activeSurface}})
}
function valid(x,cap,where){
 assert(x.items.length>0&&x.items.length<=5,'actual bounded shortlist');
 assert.equal(x.where,where);assert(x.items.every(p=>p.unit!==null&&BigInt(p.unit)<=cap&&p.label&&x.reply.includes(p.label)),'exact price and visible label');
 assert(/30\.12\.2026|более доступные варианты/.test(x.reply)&&/Наличие и окончательную цену подтвердит менеджер/.test(x.reply),'dated retailer not inventory/firm quote');
 assert.equal(new Set(x.items.map(p=>p.key)).size,x.items.length);
}
async function visit(browser,strict){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 let sdkRequests=0,unexpected=[],nonget=[],api=[],errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))nonget.push(r.method());if(/\/api\/|\/v1\/chat|\/lead(?:\/|$)|\/speech(?:\/|$)/i.test(new URL(r.url()).pathname))api.push(new URL(r.url()).pathname)});
 await page.route('**/*',r=>{const u=r.request().url();if(u.startsWith(base)||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();if(u===sdk){sdkRequests++;return r.abort()}unexpected.push(u);return r.abort()});
 try{
  await page.goto(base+'?guide=off',{waitUntil:'domcontentloaded'});
  const f=await open(page);assert.equal(await f.evaluate(()=>window.mariaTelegramViewportDiagnostics.source),'parent-shell');
  const item=await setup(f),before=await snapshot(f);
  const coverage=await f.evaluate(()=>{const all=window.mariaApp.state.products,r=window.MariaRetail;return {all:all.length,known:all.filter(p=>r.priceInfo(p)).length,m2:all.filter(p=>r.unitPriceMinor(p)!==null).length,under2000:all.filter(p=>{const u=r.unitPriceMinor(p);return u!==null&&u<=200000n}).length,conflicts:all.filter(p=>/Brisbane серый|Delhi бежевый/i.test(p.name)).map(p=>({name:p.name,price:r.priceInfo(p)}))}});
  assert.equal(coverage.known,185);assert.equal(coverage.m2,178);assert.equal(coverage.under2000,34);assert(coverage.conflicts.every(x=>x.price===null));
  assert(before.floor&&!before.wall&&!before.voice);
  if(!strict){
   await ask(f,'На стены до 1500 рублей за квадратный метр');
   const wall=await offers(f);valid(wall,150000n,'wall');assert.equal(wall.budgets.wall.amount,1500);assert.equal(wall.budgets.wall.unit,'area');
   const after=await snapshot(f);assert.equal(after.floor,before.floor);assert.equal(after.wall,before.wall);assert.equal(after.room,before.room);
   // Pick a genuine known wall option priced above the minimum, then ask cheaper.
   const max=wall.items.reduce((a,b)=>BigInt(a.unit)>BigInt(b.unit)?a:b),idx=wall.items.indexOf(max);
   const ordinal=['первый','второй','третий','четвёртый','пятый'][idx];assert(ordinal);
   await ask(f,ordinal+' на стены');
   const selected=await snapshot(f);assert.equal(selected.wall,max.key);assert.equal(selected.floor,before.floor);
   await ask(f,'Есть подешевле на стены?');
   const cheaper=await offers(f);valid(cheaper,BigInt(max.unit)-1n,'wall');
   assert(cheaper.items.every(p=>p.key!==selected.wall&&p.key!==selected.floor&&!wall.items.some(old=>old.key===p.key)),'no duplicate old shortlist');
   const selectedAfter=await snapshot(f);assert.equal(selectedAfter.floor,selected.floor);assert.equal(selectedAfter.wall,selected.wall);
   const oldShort=selectedAfter.shortlist;
   const no=await ask(f,'На пол до 100 рублей за квадратный метр');assert(/новых вариантов.*не нашла/.test(no));const absent=await snapshot(f);
   assert.deepEqual(absent.shortlist,oldShort);assert.equal(absent.floor,selected.floor);assert.equal(absent.wall,selected.wall);
   await ask(f,'Общий бюджет до 15000 рублей на всё');const total=await offers(f);assert.equal(total.budgets.general.unit,'total');assert.equal(total.budgets.general.amount,15000);assert.deepEqual(total.items.map(p=>p.key),oldShort);
   const unclear=await ask(f,'Бюджет до 1700 рублей');assert(/Это за квадратный метр или за весь заказ/.test(unclear));
   const unknown=await offers(f);assert.equal(unknown.budgets.general.unit,null);
   const lr=await ask(f,'Сколько стоит доставка?');assert(/Стоимость и срок доставки пока не подтверждены/.test(lr));assert(!lr.includes(item.price));
   const afterLog=await offers(f);assert.deepEqual(afterLog.budgets,unknown.budgets);assert.deepEqual(afterLog.items,unknown.items);
   console.log('BUDGET_ACTUAL_RECOMMENDATION_AND_LOGISTICS_PASS',JSON.stringify({browser:process.env.BROWSER,coverage,wallOptions:wall.items.length,cheaperOptions:cheaper.items.length,strictCheaper:true,noMatchHonest:true,totalNotConverted:true,unknownAsked:true,logisticsPreserved:true,selected}));
  }else{
   await ask(f,'На стены до 2000 рублей за квадратный метр, формат 600 × 600');
   const x=await offers(f);valid(x,200000n,'wall');assert.equal(x.pref.wall.format,'600x600');
   assert(x.items.every(p=>p.format==='600 × 600 мм'),'exact size constraint retained');
   const after=await snapshot(f);assert.equal(after.floor,before.floor);assert.equal(after.wall,before.wall);
   // A low budget must not leak into an unbounded subsequent request.
   const n=await ask(f,'На стены до 100 рублей за квадратный метр');assert(/новых вариантов.*не нашла/.test(n));
   await ask(f,'Подбери другой вариант на стены');
   const y=await offers(f);
   assert(y.items.length===0||y.items.every(p=>p.unit!==null&&BigInt(p.unit)<=10000n),'subsequent recommendations obey current cap');
   assert.deepEqual(y.items,[],'guided new alternatives empty under cap');
   const guidedAfter=await snapshot(f);assert.equal(guidedAfter.floor,before.floor);assert.equal(guidedAfter.wall,before.wall);
   await f.locator('#buyerOtherWall').click();
   await wait(f,()=>window.mariaApp.state.buyerOffer?.kind==='alternatives'&&window.mariaApp.state.shortlist.length===0);
   const button=await f.evaluate(()=>({items:(window.mariaApp.state.buyerOffer?.items||[]).filter(x=>x.surface==='wall').length,reply:window.mariaApp.state.lastReply}));
   assert.equal(button.items,0);assert(/Новых точных вариантов/.test(button.reply));const buttonAfter=await snapshot(f);assert.equal(buttonAfter.floor,before.floor);assert.equal(buttonAfter.wall,before.wall);
   console.log('BUDGET_ACTUAL_STRICT_FORMAT_AND_CAP_PASS',JSON.stringify({browser:process.env.BROWSER,format:x.pref.wall.format,options:x.items.length,guidedCount:y.items.length,buyerButtonCount:button.items,floorPreserved:true}));
  }
  assert.equal(sdkRequests,1);assert.deepEqual(unexpected,[]);assert.deepEqual(api,[]);assert.deepEqual(nonget,[]);assert.deepEqual(errors,[]);
  console.log('BUDGET_NETWORK_GUARDS_PASS',JSON.stringify({strict,sdkRequests,unexpected:unexpected.length,api:api.length,nonget:nonget.length,pageErrors:errors.length}))
 }finally{await page.close()}
}
async function standalone(browser){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 let unexpected=[],nonget=[],api=[],errors=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))nonget.push(r.method());if(/\/api\/|\/v1\/chat|\/lead(?:\/|$)|\/speech(?:\/|$)/i.test(new URL(r.url()).pathname))api.push(new URL(r.url()).pathname)});
 await page.route('**/*',r=>{const u=r.request().url();if(u.startsWith(base)||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();if(u===sdk)return r.abort();unexpected.push(u);return r.abort()});
 try{
  await page.goto(base+'maria.html?v='+version,{waitUntil:'domcontentloaded'});const f=page.mainFrame();await f.locator('#chatQuestion').waitFor({state:'visible'});await wait(f,()=>window.mariaApp?.state.products.length>0);
  assert(!(await f.evaluate(()=>window.mariaApp.state.buyerJourney)),'standalone independent non-guided route');
  await ask(f,'На стены до 2000 рублей за квадратный метр');const x=await offers(f);valid(x,200000n,'wall');
  await ask(f,'На стены до 100 рублей за квадратный метр');const y=await ask(f,'Другие варианты на стены');
  const after=await offers(f);assert.equal(after.items.length,0);assert(/Нов[а-я]* точн[а-я]* вариант/.test(y));
  // Explicit requested SKU remains selectable above cap, never treated as an automatic offer.
  await ask(f,'Выбираю AXIMA Barcelona кофейная на стены');
  const z=await snapshot(f);assert.equal(z.wall,'AXIMA|Barcelona кофейная');assert.equal((await offers(f)).budgets.wall.amount,100);
  assert.deepEqual(unexpected,[]);assert.deepEqual(api,[]);assert.deepEqual(nonget,[]);assert.deepEqual(errors,[]);
  console.log('BUDGET_STANDALONE_ALTERNATIVE_AND_EXPLICIT_SKU_PASS',JSON.stringify({browser:process.env.BROWSER,standalone:true,autoCount:after.items.length,explicitSku:z.wall,capStill100:true,unexpected:0,api:0,nonget:0,pageErrors:0}));
 }finally{await page.close()}
}
async function main(){const b=await engine.launch({headless:true});try{await visit(b,false);await visit(b,true);await standalone(b)}finally{await b.close()}}
main().catch(e=>{console.error('BUDGET_QA_FAIL',e.stack||e);process.exit(1)});
