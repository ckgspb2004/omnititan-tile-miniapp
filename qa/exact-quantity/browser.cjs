const assert=require('node:assert/strict'),cp=require('node:child_process'),{chromium,webkit}=require('playwright');
const kind=process.env.BROWSER==='webkit'?'webkit':'chromium',engine=kind==='webkit'?webkit:chromium,base='http://127.0.0.1:8765/',version='20270101-pack-boundary-r1';
const old=cp.execFileSync('git',['show','55a4e09779139c37e245d9e8c5750edffd430235:maria.js'],{encoding:'utf8'});
const wait=(f,fn,arg=null)=>f.waitForFunction(fn,arg,{timeout:20000});
async function choose(f,surface,brand,name){
 await f.evaluate(({surface,name})=>{const a=window.mariaApp;a.switchSurface(surface);a.switchTo('catalogSection');const el=document.querySelector('#catalogSearch');el.value=name;el.dispatchEvent(new Event('input',{bubbles:true}))},{surface,name});
 await f.getByRole('button',{name:'Примерить '+brand+' '+name+' на '+(surface==='floor'?'пол':'стены'),exact:true}).click();
 await wait(f,({surface,name})=>window.mariaApp.state.selected[surface]?.name===name,{surface,name});
}
async function setup(browser,baseline){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),unexpected=[],api=[],errors=[],nonget=[];
 page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{if(!['GET','HEAD'].includes(r.method()))nonget.push(r.method());if(/\/api\//.test(new URL(r.url()).pathname))api.push(r.url())});
 await page.route('**/*',r=>{const u=r.request().url();if(u.startsWith(base)||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();unexpected.push(u);return r.abort()});
 await page.route('https://telegram.org/js/telegram-web-app.js',r=>r.abort());
 if(baseline)await page.route('**/maria.js*',r=>r.fulfill({status:200,contentType:'text/javascript',body:old}));
 await page.goto(base+'?guide=off',{waitUntil:'domcontentloaded'});await page.locator('#guideLaunch').click();
 const src=new URL(await page.locator('#mariaConsultDialog iframe').getAttribute('src'),base);assert.equal(src.searchParams.get('v'),version);assert.equal(src.searchParams.get('embedded'),'1');
 await page.waitForFunction(()=>document.querySelector('#mariaConsultDialog iframe')?.contentWindow?.location?.pathname?.endsWith('/maria.html'));
 const f=page.frames().find(x=>x.url().includes('maria.html'));assert(f);await wait(f,()=>window.mariaApp?.state.products.length===187);await f.locator('#buyerBedroom').click();
 await choose(f,'floor','AXIMA','Barcelona кофейная');await choose(f,'wall','AXIMA','Livorno');await f.locator('#buyerNext').click();await f.locator('#length').waitFor({state:'visible'});
 return {page,f,unexpected,api,errors,nonget};
}
async function dims(f,l,w,h,o,r){for(const [id,v]of [['length',l],['width',w],['height',h],['openings',o],['reserve',r]])await f.locator('#'+id).fill(String(v))}
async function ask(f,text){const before=await f.evaluate(()=>window.mariaApp.state.lastReply);await f.locator('#chatQuestion').fill(text);await f.locator('#sendQuestion').click();await wait(f,t=>window.mariaApp.state.lastReply!==t,before)}
const read=f=>f.evaluate(()=>{const a=window.mariaApp,c=a.calculate(),s=a.state.selected,e=window.MariaRetail.estimate(s,{floor:c.floor,wall:c.wall}),pick=z=>z?{pieces:z.pieces,packs:z.packages,orderPieces:z.orderPieces,area:z.orderArea}:null;JSON.stringify(c);return {floor:pick(c.floor),wall:pick(c.wall),floorArea:c.dimensions.floor,wallArea:c.dimensions.wall,direct:[c.dimensions.floorDirect,c.dimensions.wallDirect],reserve:c.dimensions.reserve,selected:[s.floor?.name,s.wall?.name],valid:a.buyerDimensionValid(),quoteHidden:document.querySelector('#quoteSection').hidden,approved:Boolean(a.buyerDimensionApproval()),total:e.all?String(e.total):null,lines:e.lines.map(x=>({surface:x.surface,info:x.info?.label||null,base:x.line?String(x.line.base):null}))}});
function pair(c,k,pieces,packs){assert.equal(c[k].pieces,pieces,JSON.stringify(c));assert.equal(c[k].packs,packs,JSON.stringify(c))}
async function finish(x){assert.equal(x.unexpected.length,0);assert.equal(x.nonget.length,0);assert.equal(x.api.length,0);assert.equal(x.errors.length,0);await x.page.close()}
(async()=>{const browser=await engine.launch(kind==='chromium'?{headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']}:{headless:true});try{
 const baseline=await setup(browser,true);await dims(baseline.f,2.4,1.8,2.4,0,0);const oldFloor=await read(baseline.f);pair(oldFloor,'floor',13,4);assert.equal(oldFloor.lines[0].base,'1105920');await dims(baseline.f,1.8,1.8,2.4,0,0);const oldWall=await read(baseline.f);pair(oldWall,'wall',49,13);await finish(baseline);
 const x=await setup(browser,false),f=x.f;
 await dims(f,2.4,1.8,2.4,0,0);const room=await read(f);pair(room,'floor',12,3);pair(room,'wall',56,14);assert.equal(room.lines[0].base,'829440');
 await dims(f,1.8,1.8,2.4,0,0);const roomWall=await read(f);pair(roomWall,'floor',9,3);pair(roomWall,'wall',48,12);
 await ask(f,'Площадь пола 4,32 м²');await ask(f,'Площадь стен 17,28 м²');const direct=await read(f);pair(direct,'floor',12,3);pair(direct,'wall',48,12);assert.deepEqual(direct.direct,[true,true]);assert.equal(direct.total,'4440960');
 await f.locator('#buyerConfirmActual').click();await wait(f,()=>Boolean(window.mariaApp.buyerDimensionApproval()));await f.locator('#prepareQuote').click();await wait(f,()=>!document.querySelector('#quoteSection').hidden);
 const quote=await f.locator('#quoteText').inputValue();assert(/12 шт\.; 3 уп\./.test(quote)&&/48 шт\.; 12 уп\./.test(quote),quote);assert(!/13 шт\.; 4 уп\./.test(quote)&&!/49 шт\.; 13 уп\./.test(quote));
 await ask(f,'Площадь пола 4,320000000000001 м²');const above=await read(f);pair(above,'floor',13,4);assert(!above.approved&&above.quoteHidden);assert.deepEqual(above.selected,direct.selected);
 await ask(f,'Площадь пола 14,4 м²');await f.locator('#reserve').fill('10');const reserved=await read(f);pair(reserved,'floor',44,11);await ask(f,'Площадь пола 14,4001 м²');const realPartial=await read(f);pair(realPartial,'floor',45,12);
 await choose(f,'wall','AGE ART','PC60885 + AA60902P');await f.locator('#buyerNext').click();await f.locator('#reserve').fill('0');await ask(f,'Площадь стен 1,44 м²');const panel=await read(f);pair(panel,'wall',1,1);assert(panel.lines[1].info?.includes('/шт.')&&panel.lines[1].base===null&&panel.total===null);assert.equal(panel.selected[0],'Barcelona кофейная');
 // Existing quantity limits and non-derivable zero wall must reject quote approval.
 await dims(f,1.8,1.8,2.4,17.28,0);const zero=await read(f);pair(zero,'wall',0,0);assert.equal(zero.valid,false);
 await dims(f,1.8,1.8,2.4,0,0);assert((await read(f)).valid);
 for(const [id,bad,good]of [['length','101','1.8'],['width','0','1.8'],['height','20.1','2.4'],['openings','301','0'],['reserve','51','0']]){await f.locator('#'+id).fill(bad);assert.equal((await read(f)).valid,false,id);await f.locator('#'+id).fill(good)}
 assert((await read(f)).valid);await finish(x);
 console.log('MARIA_EXACT_PACK_BOUNDARY_REAL_BROWSER_PASS',JSON.stringify({browser:kind,baseline:{floor:oldFloor.floor,wall:oldWall.wall,minor:oldFloor.lines[0].base},newFloor:room.floor,newWall:roomWall.wall,newMinor:room.lines[0].base,direct:direct.direct,quoteTotal:direct.total,reserve:reserved.floor,realPartial:realPartial.floor,trueAbove:above.floor,panel:{calc:panel.wall,info:panel.lines[1].info,total:panel.total},validLimits:true,zeroWallRejected:true,noBigIntLeak:true,external:0,api:0,nonget:0,pageErrors:0}));
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
