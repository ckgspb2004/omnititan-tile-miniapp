const {chromium,webkit}=require('playwright'), assert=require('node:assert/strict'), crypto=require('node:crypto'), fs=require('node:fs');
const base='http://127.0.0.1:8765/';
const wait=page=>page.waitForFunction(()=>window.mariaApp?.state?.products?.length===193);
(async()=>{
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync('assets/maria-alex-approved-20261227.webp')).digest('hex'),'c2caa2cb40b8929c5ecc645f7850bb55e5f3d0958b4ae0de58edb313cf04b1a4');
 console.log('APPROVED_PORTRAIT_HASH_PASS');
 for(const [engine,name,opts] of [[chromium,'desktop',{viewport:{width:1340,height:900}}],[webkit,'iphone',{viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true}]]){
  const browser=await engine.launch({headless:true}),page=await browser.newPage(opts),errors=[],outside=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>{if(r.request().url().startsWith(base)||r.request().url().startsWith('data:'))return r.continue();outside.push(r.request().url());return r.abort()});
  await page.goto(base+'maria.html');await wait(page);
  assert.equal(await page.evaluate(()=>window.mariaApp.state.products.filter(p=>p.surface_photo).length),150);
  await page.waitForFunction(()=>document.getElementById('mariaPortrait').complete&&document.getElementById('mariaPortrait').naturalWidth===720);
  assert.equal(await page.locator('#playIntro').isVisible(),false);
  await page.locator('#catalogSearch').fill('Livorno');await page.locator('#products .tile-card button').first().click();
  await page.locator('#roomChooseWall').click();await page.locator('#catalogSearch').fill('Carrara AA60902P');
  await page.locator('#products .tile-card button').first().click();
  await page.waitForFunction(()=>window.mariaApp.state.renderVersion>0&&window.mariaApp.state.selected.wall);
  const selection=await page.evaluate(()=>Object.fromEntries(Object.entries(mariaApp.state.selected).map(([k,v])=>[k,v?.name])));
  assert.match(selection.floor,/Livorno/);assert.match(selection.wall,/AA60902P/);
  await page.locator('#roomPreview').scrollIntoViewIfNeeded();
  if(name==='iphone'){
   await page.waitForFunction(()=>!document.getElementById('mariaMobileDock').hidden);
   const bounds=await page.evaluate(()=>({dock:document.querySelector('#mariaMobileDock').getBoundingClientRect().toJSON(),canvas:document.querySelector('#roomPreview').getBoundingClientRect().toJSON(),width:innerWidth,height:innerHeight,scroll:document.documentElement.scrollWidth}));
   assert(bounds.dock.width<=bounds.width+1);assert(bounds.scroll<=bounds.width+2);assert(bounds.dock.height<=100);assert(bounds.dock.bottom<=bounds.height+1);assert(bounds.canvas.bottom<=bounds.dock.top+1);
   await page.screenshot({path:'maria-iphone-room.jpg',quality:80});
   await page.locator('#mariaDockAsk').click();
   assert.equal(await page.locator('#chatQuestion').evaluate(el=>document.activeElement===el),true);
   await page.locator('#chatQuestion').fill('Сколько плитки нужно на пол?');await page.locator('#sendQuestion').click();
   assert.match(await page.locator('#chatLog').innerText(),/расчёт/i);
   await page.locator('#mariaReturn').click();
   await page.waitForFunction(()=>!document.getElementById('mariaMobileDock').hidden);
   assert.deepEqual(await page.evaluate(()=>Object.fromEntries(Object.entries(mariaApp.state.selected).map(([k,v])=>[k,v?.name]))),selection);
   await page.locator('[data-target="calcSection"]').click();await page.locator('#floorArea').scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>document.getElementById('mariaDockContext').textContent.includes('количество'));
   await page.screenshot({path:'maria-iphone-calc.jpg',quality:80});
  }else{await page.screenshot({path:'maria-desktop-room.jpg',quality:80})}
  assert.equal(errors.length,0,errors.join(' | '));assert(!outside.some(x=>x.includes('/api/maria/speech')||x.includes('t.me/')));
  console.log('MARIA_'+name.toUpperCase()+'_PRESENCE_SELECTION_VOICE_PRIVACY_PASS');
  await page.goto(base+'index.html');await page.waitForFunction(()=>products.length===193);
  await page.evaluate(()=>{mariaActivateTile(products.find(p=>p[1]==='Livorno'),'floor');mariaActivateTile(products.find(p=>p[1].includes('AA60902P')),'wall')});
  const before=await page.evaluate(()=>[regionStates.floor.key,regionStates.wall.key]);
  await page.locator('#guideLaunch').click();await page.waitForFunction(()=>document.getElementById('mariaConsultDialog').open);
  const frame=page.frameLocator('#mariaConsultDialog iframe');
  await frame.locator('#floorChosen').filter({hasText:/Livorno/}).waitFor({timeout:20000});
  await frame.locator('#wallChosen').filter({hasText:/AA60902P/}).waitFor({timeout:20000});
  await page.locator('#mariaConsultDialog > button').click();
  assert.deepEqual(await page.evaluate(()=>[regionStates.floor.key,regionStates.wall.key]),before);
  assert.equal(await page.locator('#mariaConsultDialog').evaluate(d=>d.open),false);
  assert.equal(errors.length,0,errors.join(' | '));console.log('INDEX_'+name.toUpperCase()+'_REAL_MARIA_AND_SELECTION_RETURN_PASS');
  await browser.close();
 }
})().catch(e=>{console.error(e);process.exit(1)});
