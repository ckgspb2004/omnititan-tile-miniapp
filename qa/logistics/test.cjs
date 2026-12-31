const assert=require('node:assert/strict'),{chromium,webkit}=require('playwright');
const engine=process.env.BROWSER==='webkit'?webkit:chromium,base='http://127.0.0.1:8765/',version='20261231-logistics-r1',sdk='https://telegram.org/js/telegram-web-app.js';
const wait=(f,fn,arg=null)=>f.waitForFunction(fn,arg,{timeout:25000});
const key=p=>p.brand+'|'+p.name;
async function open(page){
 await page.locator('#guideLaunch').click({timeout:25000});
 const src=new URL(await page.locator('#mariaConsultDialog iframe').getAttribute('src'),base);assert.equal(src.searchParams.get('v'),version);assert.equal(src.searchParams.get('embedded'),'1');
 await page.waitForFunction(()=>document.querySelector('#mariaConsultDialog iframe')?.contentWindow?.location?.pathname?.endsWith('/maria.html'),null,{timeout:25000});
 const f=page.frames().find(x=>x.url().includes('maria.html'));assert(f);await f.locator('#chatQuestion').waitFor({state:'visible'});await wait(f,()=>window.mariaApp?.state.products.length>0);
 assert(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile overflow');return f
}

const fs=require('node:fs'),baselineSource=fs.readFileSync(process.env.BASELINE_PATH,'utf8');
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
async function visit(browser,baseline){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 let sdkRequests=0,unexpected=[],nonget=[],api=[],errors=[],oldLoads=0;
 page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))nonget.push(r.method());if(/\/api\/|\/v1\/chat|\/lead(?:\/|$)|\/speech(?:\/|$)/i.test(new URL(r.url()).pathname))api.push(new URL(r.url()).pathname)});
 await page.route('**/*',r=>{const u=r.request().url();if(u.startsWith(base)&&baseline&&new URL(u).pathname==='/maria.js'){oldLoads++;return r.fulfill({status:200,contentType:'application/javascript',body:baselineSource})}if(u.startsWith(base)||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();if(u===sdk){sdkRequests++;return r.abort()}unexpected.push(u);return r.abort()});
 try{
  await page.goto(base+'?guide=off',{waitUntil:'domcontentloaded'});
  const f=await open(page);assert.equal(await f.evaluate(()=>window.mariaTelegramViewportDiagnostics.source),'parent-shell');
  const item=await setup(f),before=await snapshot(f);assert(before.floor&&!before.wall&&!before.voice&&item.price,'actual known selected product and price');
  if(baseline){
   const delivery=await ask(f,'Сколько стоит доставка?'),stock=await ask(f,'Есть ли в наличии?');
   assert(delivery.includes(item.price)&&stock.includes(item.price),'baseline must reproduce actual wrong retail price for both logistics questions');
   assert.equal(oldLoads,1);
   console.log('LOGISTICS_BASELINE_WRONG_PRICE_REPRODUCED',JSON.stringify({browser:process.env.BROWSER,knownTile:item.name,deliveryWrongPrice:true,stockWrongPrice:true}));
  }else{
   const questions=[
    ['Сколько стоит доставка?',/Стоимость и срок доставки пока не подтверждены/,/город или район/],
    ['Есть ли в наличии?',/Актуальных складских остатков у меня нет/,/артикула.*тон и калибр/],
    ['Самовывоз есть?',/Возможность самовывоза/,/адрес склада/],
    ['Когда привезёте?',/Стоимость и срок доставки пока не подтверждены/,/требования к разгрузке/],
    ['Сколько стоит доставка для кухни?',/Стоимость и срок доставки пока не подтверждены/,/выбор не меняю/],
    ['Первый вариант есть в наличии?',/Актуальных складских остатков у меня нет/,/артикула/],
    ['Есть ли в наличии и доставка?',/Актуальных складских остатков у меня нет/,/Стоимость и срок доставки пока не подтверждены/],
   ];
   let n=0;
   for(const [q,a,b] of questions){
     const reply=await ask(f,q);
     assert(a.test(reply)&&b.test(reply),q+' wrong reply: '+reply);
     assert(!reply.includes(item.price)&&!/\d[\d\s.,]*\s*(?:₽|рубл)/i.test(reply),q+' no freight/stock price claim');
     assert.deepEqual(await snapshot(f),before,q+' preserve actual selections/room/calculation/shortlist/next action');
     n++;
   }
   const price=await ask(f,'Сколько стоит плитка?');assert(price.includes(item.price),'ordinary material price preserved');
   assert.equal(oldLoads,0);
   const afterPrice=await snapshot(f);assert.equal(afterPrice.floor,before.floor);assert.equal(afterPrice.wall,before.wall);
   console.log('LOGISTICS_ACTUAL_MOBILE_READONLY_PASS',JSON.stringify({browser:process.env.BROWSER,questions:n,knownTile:item.name,materialPricePreserved:true,selectionRoomEstimatePreserved:true,quoteUnchanged:true}));
  }
  assert.equal(sdkRequests,1);assert.deepEqual(unexpected,[]);assert.deepEqual(api,[]);assert.deepEqual(nonget,[]);assert.deepEqual(errors,[]);
  console.log('LOGISTICS_NETWORK_GUARDS_PASS',JSON.stringify({baseline,sdkRequests,unexpected:unexpected.length,api:api.length,nonget:nonget.length,pageErrors:errors.length}));
 }finally{await page.close()}
}
async function main(){const b=await engine.launch({headless:true});try{await visit(b,true);await visit(b,false)}finally{await b.close()}}
main().catch(e=>{console.error('LOGISTICS_QA_FAIL',e.stack||e);process.exit(1)});
