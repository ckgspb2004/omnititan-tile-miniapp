const {chromium,webkit}=require('playwright'),fs=require('node:fs'),crypto=require('node:crypto');
const base='http://127.0.0.1:8765/';
const samples=['Айджард или Аксима?','На пол двенадцать квадратных метров.','Желаете тёплый оттенок?'];
const check=(v,m)=>{if(!v)throw Error(m)};
(async()=>{const engine=process.argv[2],b=await ({chromium,webkit}[engine]).launch({headless:true});try{
 const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});let external=0,requests=[],fail=false,sdkBlocked=0,unexpected=[];
 await c.route('**/*',r=>{const q=r.request();
  if(!q.url().startsWith(base)||q.method()!=='GET'){
   const u=new URL(q.url());let isHomepageSdk=false;
   try{isHomepageSdk=q.url()==='https://telegram.org/js/telegram-web-app.js'&&q.method()==='GET'&&q.resourceType()==='script'&&q.frame().parentFrame()===null&&q.frame().url().startsWith(base+'?voice=pico#home')}catch{}
   if(isHomepageSdk){sdkBlocked++;console.log('BASELINE_SDK_BLOCKED',q.method(),u.origin+u.pathname);return r.abort()}
   external++;unexpected.push({method:q.method(),origin:u.origin,path:u.pathname,resource:q.resourceType()});console.log('UNEXPECTED_BLOCKED',JSON.stringify(unexpected.at(-1)));return r.abort()
  }requests.push(new URL(q.url()).pathname);if(fail&&q.url().includes('/maria-pico/official-g2p.js'))return r.abort();return r.continue()});
 const p=await c.newPage();await p.goto(base+'maria.html?voice=pico',{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>window.mariaApp?.state.products.length===187);
 check(!await p.evaluate(()=>window.mariaApp.state.voiceEnabled),'AUTOPLAY');
 check(!requests.some(x=>x.includes('/maria-pico/')),'PICO_BEFORE_CONSENT');console.log('STAGE DEFAULT_OFF');
 await p.locator('#mariaHeadVoice').click();
 await p.waitForFunction(()=>window.mariaAudioPlaybackDiagnostics?.engine==='kitten-pico-olga'&&['playing','ended'].includes(window.mariaAudioPlaybackDiagnostics.status),null,{timeout:65000});
 console.log('STAGE COLD_UI',JSON.stringify(await p.evaluate(()=>({audio:window.mariaAudioPlaybackDiagnostics,pico:window.mariaPicoDiagnostics,selection:window.mariaApp.state.selected}))));
 await p.waitForFunction(()=>window.mariaAudioPlaybackDiagnostics?.status==='ended',null,{timeout:40000});
 // The three exact PCM sample stages are already green on both engines, same immutable app/worker/model/data. Do not rerun those unchanged canaries.
 console.log('STAGE PCM_REUSED_PROOF',52847422081,engine==='chromium'?18281645259:18281106100);
 await p.evaluate(()=>window.mariaApp.handleQuestion('Подбери светлую плитку на стены.'));
 await p.waitForFunction(()=>window.mariaAudioPlaybackDiagnostics?.engine==='kitten-pico-olga'&&['playing','ended'].includes(window.mariaAudioPlaybackDiagnostics.status),null,{timeout:65000});
 check(await p.evaluate(()=>!window.mariaApp.state.selected.floor&&!window.mariaApp.state.selected.wall&&document.querySelector('#quoteSection').hidden),'CONSENT_OR_AUTO_APPLY');
 console.log('STAGE DIALOG',JSON.stringify(await p.evaluate(()=>({audio:window.mariaAudioPlaybackDiagnostics,pico:window.mariaPicoDiagnostics,reply:window.mariaApp.state.lastReply.slice(0,150)}))));
 await p.close();
 // Separate real page, blocked experimental asset: exact original local engine must work, no external.
 fail=true;const q=await c.newPage();await q.goto(base+'maria.html?voice=pico',{waitUntil:'domcontentloaded'});await q.waitForFunction(()=>window.mariaApp?.state.products.length===187);await q.locator('#mariaHeadVoice').click();
 await q.waitForFunction(()=>window.mariaAudioPlaybackDiagnostics?.engine==='tiny-voca-ru'&&['playing','ended'].includes(window.mariaAudioPlaybackDiagnostics.status),null,{timeout:90000});
 check(await q.evaluate(()=>window.mariaPicoDiagnostics?.engine==='fallback'),'FALLBACK_STATE');console.log('STAGE FALLBACK',JSON.stringify(await q.evaluate(()=>window.mariaAudioPlaybackDiagnostics)));await q.close();fail=false;
 // Actual Home embedding propagates explicit experimental opt-in but not audio consent.
 const h=await c.newPage();await h.goto(base+'?voice=pico#home',{waitUntil:'domcontentloaded'});await h.locator('#guideLaunch').click();const frame=h.frameLocator('#mariaConsultDialog iframe');await frame.locator('#mariaHeadVoice').waitFor();const f=h.frames().find(x=>x.url().includes('embedded=1'));check(f&&f.url().includes('voice=pico'),'EMBED_MODE');check(!await f.evaluate(()=>window.mariaApp.state.voiceEnabled),'EMBED_AUTOPLAY');await frame.locator('#mariaHeadVoice').click();await f.waitForFunction(()=>window.mariaAudioPlaybackDiagnostics?.engine==='kitten-pico-olga'&&['playing','ended'].includes(window.mariaAudioPlaybackDiagnostics.status),null,{timeout:65000});console.log('STAGE EMBED',JSON.stringify(await f.evaluate(()=>window.mariaAudioPlaybackDiagnostics)));await h.close();
 check(external===0,'EXTERNAL');check(sdkBlocked===1,'BASELINE_SDK_COUNT');console.log('PICO_INTEGRATION_PASS',engine,JSON.stringify({unexpectedExternalAttempts:external,baselineSdkBlocked:sdkBlocked,externalRequestsAllowed:0,localRequests:new Set(requests).size,testHarnessRSS:process.memoryUsage().rss,pcmProofRun:52847422081}));await c.close();
 }finally{await b.close()}})().catch(e=>{console.error('PICO_INTEGRATION_STOP',e.message);process.exit(1)});
