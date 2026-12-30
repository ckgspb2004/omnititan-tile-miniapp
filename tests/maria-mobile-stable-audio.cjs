const {webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const MODE=process.env.MARIA_MODE||'direct';
const base='http://127.0.0.1:8765/';
const waitAudio=(f)=>f.waitForFunction(()=>window.mariaAudioPlaybackDiagnostics?.engine==='tiny-voca-ru'&&window.__receiverAudio?.peak>.002&&window.__receiverAudio?.samples>2048,null,{timeout:130000});
(async()=>{
 const browser=await webkit.launch({headless:true});
 const context=await browser.newContext({...devices['iPhone 13'],viewport:{width:390,height:844}});
 await context.addInitScript(()=>{window.__receiverAudio={peak:0,samples:0,connections:0}; const original=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(target,...args){const result=original.call(this,target,...args);if(target===this.context?.destination&&!this.__qaTap&&typeof this.context.createScriptProcessor==='function'){try{this.__qaTap=true;const processor=this.context.createScriptProcessor(1024,1,1),mute=this.context.createGain();mute.gain.value=0;processor.onaudioprocess=e=>{const a=e.inputBuffer.getChannelData(0);window.__receiverAudio.samples+=a.length;for(const n of a)window.__receiverAudio.peak=Math.max(window.__receiverAudio.peak,Math.abs(n));};original.call(this,processor);original.call(processor,mute);original.call(mute,target);window.__receiverAudio.connections++;}catch(e){window.__receiverAudio.tapError=String(e)}}return result;};
  const handlers={};window.Telegram={WebApp:{viewportHeight:844,viewportStableHeight:844,ready(){},expand(){},setHeaderColor(){},setBackgroundColor(){},onEvent(name,fn){handlers[name]=fn;}}};window.__tgHeight=n=>{window.Telegram.WebApp.viewportHeight=n;handlers.viewportChanged?.({isStateStable:true})};
 });
 const page=await context.newPage(),errors=[],network=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await context.route('**/*',async route=>{const u=route.request().url();if(!u.startsWith(base)&&!u.startsWith('data:')&&!u.startsWith('blob:')){network.push(new URL(u).hostname);return route.abort();}if(u.endsWith('/data/official-axima-catalog.json'))await new Promise(r=>setTimeout(r,1500));return route.continue()});
 let f;
 if(MODE==='embedded'){
  await page.goto(base+'index.html#home',{waitUntil:'domcontentloaded'});
  await page.locator('#guideLaunch').click();
  const element=await page.locator('#mariaConsultDialog iframe').elementHandle();f=await element.contentFrame();await f.waitForLoadState('domcontentloaded');
 }else{await page.goto(base+'maria.html',{waitUntil:'domcontentloaded'});f=page.mainFrame();}
 // FrameLocator may not have evaluate; resolve to actual frame after loading.
 if(!f.evaluate){await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(x=>x.src.includes('maria.html')));f=page.frame({url:/maria\.html/});}
 assert(f,'actual frame');
 await f.waitForFunction(()=>window.mariaApp?.state&&document.getElementById('mariaHeadVoice'),null,{timeout:20000});
 const sizes=()=>f.evaluate(()=>{const el=document.getElementById('portraitStage'),r=el.getBoundingClientRect(),v=visualViewport;return {w:r.width,h:r.height,pip:document.getElementById('mariaPortraitBox').classList.contains('is-pip'),scale:v?.scale||1,scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth,font:parseFloat(getComputedStyle(document.getElementById('chatQuestion')).fontSize),mode:document.getElementById('portraitMode').getAttribute('aria-pressed')}});
 const before=await sizes();assert.equal(before.pip,false);assert(before.font>=16,'input zoom font');assert(before.scrollWidth<=before.clientWidth+2,'horizontal overflow');
 assert.equal(await f.evaluate(()=>window.mariaApp.state.voiceEnabled),false);
 await f.locator('#mariaHeadVoice').click();
 await f.waitForFunction(()=>window.mariaApp.state.activeSpeechText?.includes('Здравствуйте'),null,{timeout:3000});
 const id=await f.evaluate(()=>window.mariaApp.state.voiceRequest);
 await waitAudio(f);
 const a=await f.evaluate(()=>({audio:window.mariaAudioPlaybackDiagnostics,receiver:window.__receiverAudio,model:window.mariaLocalVoiceDiagnostics,voiceRequest:window.mariaApp.state.voiceRequest}));
 assert.equal(a.voiceRequest,id,'catalog cancelled greeting');assert(a.receiver.peak>.002);
 console.log('MOBILE_GENUINE_GREETING_PCM',MODE,JSON.stringify(a));
 await f.waitForFunction(()=>window.mariaAudioPlaybackDiagnostics?.status==='ended',null,{timeout:45000});
 const after=await sizes();assert(Math.abs(after.w-before.w)<=2&&Math.abs(after.h-before.h)<=2,'speech changed portrait size');assert.equal(after.pip,false);assert.equal(after.mode,before.mode);
 // Simulated Telegram viewport contraction plus keyboard focus. No accessibility zoom prohibition.
 await f.locator('#chatQuestion').focus();
 await f.evaluate(()=>window.__tgHeight(420));await page.setViewportSize({width:390,height:470});
 const kb=await sizes();assert(Math.abs(kb.h-before.h)<=2,'keyboard changed portrait height');assert(Math.abs(kb.w-before.w)<=2,'keyboard changed portrait width');assert.equal(kb.pip,false);assert(kb.font>=16);assert(Math.abs(kb.scale-before.scale)<.02,'viewport scale changed');assert(kb.scrollWidth<=kb.clientWidth+2);
 console.log('MOBILE_STABLE_VIEWPORT',MODE,JSON.stringify({before,after,kb}));
 await page.setViewportSize({width:390,height:844});await f.evaluate(()=>window.__tgHeight(844));
 await f.locator('#chatQuestion').fill('Подбери бежевую плитку на пол');
 await f.evaluate(()=>{window.__receiverAudio.peak=0;window.__receiverAudio.samples=0});
 await f.locator('#sendQuestion').click();
 await f.waitForFunction(()=>window.mariaApp.state.activeSpeechText&&window.mariaApp.state.voiceRequest>1,null,{timeout:10000});
 await waitAudio(f);
 await f.waitForFunction(()=>window.mariaAudioPlaybackDiagnostics?.status==='playing'&&window.__receiverAudio?.peak>=.05&&window.__receiverAudio.samples>2048,null,{timeout:13000});
 const b=await f.evaluate(()=>({audio:window.mariaAudioPlaybackDiagnostics,receiver:window.__receiverAudio,model:window.mariaLocalVoiceDiagnostics,skuCount:window.mariaApp.state.shortlist.length,activeSurface:window.mariaApp.state.dialog.activeSurface,prepared:window.mariaApp.state.readySpeech?.data?.audio?.length||0,voiceRequest:window.mariaApp.state.voiceRequest}));
 assert(b.receiver.peak>=.05);assert(b.skuCount>=1);assert(b.prepared>4096);
 console.log('MOBILE_GENUINE_QUESTION_PCM',MODE,JSON.stringify(b));
 const wav=await f.evaluate(()=>window.mariaApp.state.readySpeech?.data?.audio||null);if(typeof wav==='string'&&wav.length<20000000){const bytes=Buffer.from(wav.replace(/^data:audio\/[^;]+;base64,/,''),'base64');if(bytes.length>44&&bytes.subarray(0,4).toString()==='RIFF'){fs.mkdirSync('mobile-proof',{recursive:true});fs.writeFileSync('mobile-proof/'+MODE+'-synthetic-question.wav',bytes);console.log('MOBILE_SYNTHETIC_QUESTION_WAV_SAVED',MODE,bytes.length)}}

 await f.locator('#mariaHeadVoice').click();await f.waitForFunction(()=>window.mariaAudioPlaybackDiagnostics?.status==='stopped'&&!window.mariaApp.state.voiceEnabled,null,{timeout:3000});
 await f.waitForTimeout(1000);
 assert.equal(await f.evaluate(()=>window.mariaAudioPlaybackDiagnostics?.status),'stopped');
 const final=await sizes();assert.equal(final.pip,false);assert(final.font>=16);
 // A typed question without voice consent must not turn speech on.
 await f.locator('#chatQuestion').fill('Спасибо');await f.locator('#sendQuestion').click();
 assert.equal(await f.evaluate(()=>window.mariaApp.state.voiceEnabled),false);
 assert.equal(await f.evaluate(()=>window.mariaAudioPlaybackDiagnostics?.status),'stopped');
 assert.deepEqual(errors,[]);assert(network.every(h=>h==='telegram.org'),'non-local route involved '+JSON.stringify(network));
 fs.mkdirSync('mobile-proof',{recursive:true});await page.screenshot({path:'mobile-proof/'+MODE+'.png'});
 console.log('MOBILE_AUDIO_LAYOUT_PASS',MODE,JSON.stringify({errors,blockedExternal:network,final}));
 await browser.close()
})().catch(e=>{console.error(e);process.exit(1)});
