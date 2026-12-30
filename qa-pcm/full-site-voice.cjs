const {chromium,webkit,devices}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const name=process.env.ENGINE,local='https://ckgspb2004.github.io/omnititan-tile-miniapp';
const wav=fs.readFileSync('qa-pcm/real.wav').toString('base64'),fixture={engine:'tiny-voca-ru',audio:wav,cues:[{open:0}],testOnly:true};
(async()=>{
 const engine=name==='chromium'?chromium:webkit;
 const browser=await engine.launch({headless:true,...(name==='chromium'?{args:['--enable-unsafe-swiftshader']}: {})});
 const page=await browser.newPage(name==='webkit'?devices['iPhone 13']:{viewport:{width:1340,height:940}});
 const errors=[],blocked=[];let fixtures=0;page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(!u.href.startsWith(local+'/')){blocked.push(u.origin+u.pathname);return route.abort()}
  if(u.pathname.endsWith('/assets/maria-voice/voice-local.js')){fixtures++;return route.fulfill({status:200,contentType:'application/javascript',body:'export async function synthesizeMariaVoice(){return '+JSON.stringify(fixture)+'}'})}
  return route.continue()
 });
 await page.goto(local+'/maria.html?v=20261230-faces-r17-pcm-seller-r1',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.mariaApp?.state?.products?.length===193,{},{timeout:30000});
 const skip=page.locator('#mariaWalkSkip');if(await skip.isVisible().catch(()=>false))await skip.click();
 const portrait=page.locator('#portraitMode');
 // Mobile intentionally hides this duplicate control; initial full-height layout is already selected.
 if(await portrait.isVisible()){if((await portrait.getAttribute('aria-pressed'))==='true')await portrait.click();await portrait.click();await page.waitForFunction(()=>window.mariaBodyDiagnostics?.avatar?.triangles===2546,{},{timeout:30000});}
 assert.equal(await page.locator('#mariaPortraitBox').evaluate(e=>e.classList.contains('show-full')),true);
 await page.locator('#portraitStage').scrollIntoViewIfNeeded();
 const before=await page.locator('#mariaPortraitBox').boundingBox();
 await page.locator('#mariaHeadVoice').click();await page.locator('#portraitStage').scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>window.mariaBodyDiagnostics?.avatar?.stats?.signalFrames>4&&window.mariaAudioPlaybackDiagnostics?.status==='playing',{},{timeout:30000}).catch(async e=>{console.log('SITE_DIAGNOSTICS',await page.evaluate(()=>({body:window.mariaBodyDiagnostics?.avatar?.stats,audio:window.mariaAudioPlaybackDiagnostics,bodyStatus:document.querySelector('#bodyStatus')?.textContent,headStatus:document.querySelector('#mariaHeadStatus')?.textContent,voice:mariaApp.state.voiceEnabled})),errors,blocked);throw e});
 const mid=await page.evaluate(()=>({stats:{...mariaBodyDiagnostics.avatar.stats},audio:{...mariaAudioPlaybackDiagnostics},voice:mariaApp.state.voiceEnabled,body:document.querySelector('#bodyStatus').innerText}));
 const during=await page.locator('#mariaBodyCanvas').boundingBox();
 assert.equal(mid.voice,true);assert.ok(mid.stats.maxPose>.05);assert.ok(mid.audio.samples>300000);assert.ok(mid.body.includes('реагирует на звук'));assert.equal(during.width,before.width);assert.equal(during.height,before.height);
 assert.equal(fixtures,1);assert.deepEqual(blocked,[]);assert.deepEqual(errors,[]);
 await page.locator('#mariaHeadVoice').click();await page.waitForFunction(()=>!mariaApp.state.voiceEnabled&&mariaAudioPlaybackDiagnostics.status==='stopped');
 const stop=await page.evaluate(()=>({...mariaBodyDiagnostics.avatar.stats}));await page.waitForTimeout(220);const later=await page.evaluate(()=>({...mariaBodyDiagnostics.avatar.stats}));assert.deepEqual(later,stop);
 fs.mkdirSync('qa-pcm/proof',{recursive:true});fs.writeFileSync('qa-pcm/proof/integrated-site.json',JSON.stringify({name,before,during,mid,stop,fixtures,blocked,errors,priorRealWavFixture:true},null,2));
 console.log('PCM_ACTUAL_SITE_INTEGRATION_PASS',name,JSON.stringify({stats:mid.stats,audio:mid.audio,body:mid.body,before,during,fixtures,stop:true,external:blocked.length}));
 await browser.close()
})().catch(e=>{console.error(e);process.exit(1)});