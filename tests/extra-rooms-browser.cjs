const { chromium,webkit }=require('playwright');
const assert=require('node:assert/strict');const fs=require('node:fs');
const rooms=[
['Bedroom','bedroom','спальни',4.2,3.6,2.6,3,[600,470],[660,250],[200,350],[480,30]],
['Nursery','nursery','детской',3.6,3.4,2.6,2.8,[390,430],[690,200],[685,365],[390,30]],
['Kitchen','kitchen','кухни',3.3,3,2.6,2.8,[390,450],[680,250],[150,350],[430,28]],
['Hallway','hallway','прихожей',3,2.1,2.6,2,[370,470],[100,220],[390,200],[390,25]]];
(async()=>{fs.mkdirSync('room-test-evidence',{recursive:true});for(const [name,engine] of Object.entries({chromium,webkit})){
 const browser=await engine.launch({headless:true});
 for(const [cap,id,gen,L,W,H,O,f,w,protectedP,ceiling] of rooms){
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:8765/maria.html', {waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.mariaApp?.state.products.length===187,null,{timeout:30000}).catch(async e=>{console.error("CATALOG_DIAGNOSTIC",await page.evaluate(()=>({count:window.mariaApp?.state?.products?.length,status:document.getElementById("catalogCountTop")?.textContent})),errors);throw e});
 assert.match(await page.locator("#catalogCountTop").textContent(),/187 товаров · 6 коллекций BOBO/);
 assert.equal(await page.locator('.buyer-room-options button').count(),6);
 await page.locator('#buyer'+cap).click();
 await page.waitForFunction(id=>window.mariaApp.state.sceneSrc==='assets/demo-'+id+'.webp'&&window.mariaApp.state.scene?.naturalWidth===768,id,{timeout:30000});
 assert.equal(await page.locator('#buyer'+cap).getAttribute('aria-pressed'),'true');
 const actual=await page.evaluate(()=>({d:window.mariaApp.calculate().dimensions,room:window.mariaApp.state.roomName,overflow:document.documentElement.scrollWidth>innerWidth}));assert.equal(actual.room,gen);assert.equal(actual.overflow,false);assert.ok(Math.abs(actual.d.floor-L*W)<1e-8);assert.ok(Math.abs(actual.d.wall-(2*(L+W)*H-O))<1e-8);
 const pixels=await page.evaluate(async({id,f,w,protectedP,ceiling})=>{
  const im=new Image();im.src='assets/demo-'+id+'.webp';await im.decode();const engine=window.OmniRoomRenderer;const g=engine.preset(im.getAttribute('src'));
  const c=document.createElement('canvas');c.width=768;c.height=512;const ctx=c.getContext('2d',{willReadFrequently:true});const col=(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data);
  const all=[f,w,protectedP,ceiling];ctx.drawImage(im,0,0);const base=all.map(([x,y])=>col(x,y));
  const texture=(hex)=>{const t=document.createElement('canvas');t.width=60;t.height=60;const a=t.getContext('2d');a.fillStyle=hex;a.fillRect(0,0,60,60);return {image:t,format:{a:600,b:600},faces:[],sku:hex}};
  engine.draw(c,im,{floor:texture('#e82e38'),wall:{}},g);const floor=all.map(([x,y])=>col(x,y));
  engine.draw(c,im,{floor:{},wall:texture('#244dff')},g);const wall=all.map(([x,y])=>col(x,y));
  engine.draw(c,im,{floor:texture('#e82e38'),wall:texture('#244dff')},g);const both=all.map(([x,y])=>col(x,y));
  return {base,floor,wall,both,valid:[...g.floor,...g.wall].every(p=>engine.validQuad(p.quad))};
 },{id,f,w,protectedP,ceiling});
 assert.ok(pixels.valid);const dist=(a,b)=>a.slice(0,3).reduce((v,x,i)=>v+Math.abs(x-b[i]),0);
 assert.ok(dist(pixels.base[0],pixels.floor[0])>50,JSON.stringify({id,pixels}));
 assert.ok(dist(pixels.base[1],pixels.wall[1])>50,JSON.stringify({id,pixels}));
 assert.deepEqual(pixels.floor[1],pixels.base[1]);assert.deepEqual(pixels.wall[0],pixels.base[0]);assert.deepEqual(pixels.both[2],pixels.base[2]);assert.deepEqual(pixels.both[3],pixels.base[3]);
 const cards=page.locator('.buyer-seller-card');assert.equal(await cards.count(),2);await cards.filter({has:page.locator('button[aria-label$="на пол"]')}).getByRole('button').click();
 await page.waitForFunction(()=>window.mariaApp.state.selected.floor&&window.mariaApp.state.faceUsage?.floor?.available>0,{timeout:30000});const floorKey=await page.evaluate(()=>window.mariaApp.state.selected.floor.name);
 await page.locator('#buyerPreviewApply').click();await page.waitForFunction(()=>window.mariaApp.state.selected.wall&&window.mariaApp.state.faceUsage?.wall?.available>0,{timeout:30000});
 assert.equal(await page.evaluate(()=>window.mariaApp.state.selected.floor.name),floorKey);const qty=await page.evaluate(()=>window.mariaApp.calculate());assert.ok(qty.floor.pieces>0&&qty.wall.pieces>0);
 await page.locator('#roomPreview').screenshot({path:'room-test-evidence/'+name+'-'+id+'.png'});
 assert.deepEqual(errors,[],JSON.stringify(errors));console.log(name,id,'PASS',actual.d.floor,actual.d.wall,qty.floor.pieces,qty.wall.pieces);
 await context.close();
 }await browser.close();
 }})().catch(e=>{console.error(e);process.exit(1)});
