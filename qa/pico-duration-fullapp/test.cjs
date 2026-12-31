const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const fixture=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),base='http://127.0.0.1:8765/',version='20261231-pico-duration-r1';
const wait=(frame,fn,arg=null,timeout=25000)=>frame.waitForFunction(fn,arg,{timeout});
const voice=f=>f.locator('#toggleVoice:visible,#mariaHeadVoice:visible,#mariaQuickVoice:visible,#mariaWalkVoice:visible').first();
const stats=f=>f.evaluate(()=>{const a=window.mariaLiveDiagnostics,d=window.mariaAudioPlaybackDiagnostics;return {frames:a?.stats.frames||0,duration:a?.stats.durationFrames||0,signal:a?.stats.basicSignalFrames||0,basic:a?.stats.basicAudioFrames||0,mode:a?.stats.mode,labels:{...a?.stats.durationClassHits},route:d?.route,timing:Boolean(d?.durationTimingEligible),status:d?.status,engine:d?.engine}});
const ask=async(f,text)=>{await f.locator('#chatQuestion').fill(text);await f.locator('#sendQuestion').click()};
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 let mode='valid',calls=[],external=[],errors=[],assets=[];
 async function configure(page){
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('request',r=>{if(/maria-live\/(?:live\.js|rig\.json|rig\.bin|approved\.webp)|maria-pico-server\.mjs|maria-showroom-entry\.js|\/maria\.js/.test(r.url()))assets.push(r.url().split('?')[0])});
  await page.addInitScript(()=>{
   const original=AudioNode.prototype.connect,ids=new WeakMap();let seq=0;
   window.__sourceEdges={};
   AudioNode.prototype.connect=function(dest,...args){
    if(typeof AudioBufferSourceNode==='function'&&this instanceof AudioBufferSourceNode){
     if(!ids.has(this))ids.set(this,++seq);const id=ids.get(this);
     (window.__sourceEdges[id]??=[]).push(dest?.constructor?.name||'unknown')
    }
    return original.call(this,dest,...args)
   }
  });
  await page.route('**/*',r=>{
   const u=r.request().url();
   if(u.startsWith(base)||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();
   external.push(new URL(u).origin);return r.abort()
  });
  // Existing local voice is optional; force the legacy server fallback only in this isolated smoke.
  await page.route('**/assets/maria-voice/voice-local.js*',r=>r.abort());
  await page.route('**/api/maria/speech',async r=>{
   const body=r.request().postDataJSON()||{};calls.push({mode,engine:body.engine||null});
   let f=structuredClone(fixture);
   if(mode==='bad'){f.durationCues.wavSha256='0'.repeat(64)}
   if(mode==='old'||!body.engine)delete f.durationCues;
   if(!body.engine)delete f.engine;
   return r.fulfill({status:200,contentType:'application/json',json:f,headers:{'Access-Control-Allow-Origin':'*'}})
  });
 }
 try{
  const page=await context.newPage();await configure(page);
  await page.goto(base+'?guide=off',{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('#guideLaunch').click({timeout:25000});
  const src=await page.locator('#mariaConsultDialog iframe').getAttribute('src');
  const u=new URL(src,base);assert.equal(u.searchParams.get('v'),version);assert.equal(u.searchParams.get('embedded'),'1');
  await page.waitForFunction(()=>{const f=document.querySelector('#mariaConsultDialog iframe');return f?.contentWindow?.location?.pathname?.endsWith('/maria.html')},null,{timeout:25000});
  const frame=page.frames().find(f=>f.url().includes('maria.html'));
  assert(frame,'actual nested Maria frame missing');
  await frame.locator('#chatQuestion').waitFor({state:'visible',timeout:25000});
  assert.equal(calls.length,0,'autoplay');
  assert(await frame.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'mobile overflow');
  await voice(frame).click();
  await wait(frame,()=>['playing','ended'].includes(window.mariaAudioPlaybackDiagnostics?.status));
  await wait(frame,()=>window.mariaLiveDiagnostics?.isUsable(),null,30000);
  await wait(frame,()=>window.mariaAudioPlaybackDiagnostics?.status==='ended',null,20000);
  assert(calls.length===1&&calls[0].engine==='pico-experimental','initial explicit Pico request');
  assert(await frame.evaluate(()=>window.mariaLiveDiagnostics.canUsePicoDuration()),'actual published rig alias contract');
  let before=await stats(frame),prev=calls.length;
  await ask(frame,'Подбери бежевый матовый керамогранит на пол');
  await wait(frame,b=>window.mariaLiveDiagnostics.stats.durationFrames>b.duration+8&&window.mariaAudioPlaybackDiagnostics?.durationTimingEligible===true,before,25000);
  await wait(frame,b=>Object.entries(window.mariaLiveDiagnostics.stats.durationClassHits).some(([k,v])=>k!=='MEASURED_SILENCE'&&k!=='BOUNDARY_AUDIO_ACTIVE_UNRESOLVED'&&v>(b.labels[k]||0)),before,12000);
  let timed=await stats(frame);const timedDelta=timed.duration-before.duration;assert.equal(timed.engine,'kitten-pico-olga-native');assert(timed.timing&&timed.duration>before.duration);assert(calls.length>prev);
  const edges=await frame.evaluate(()=>Object.values(window.__sourceEdges));assert.deepEqual(edges.at(-1),['AnalyserNode'],'same one audible source route');
  assert.equal(await frame.evaluate(()=>window.mariaLiveDiagnostics.gl().error),0);
  await voice(frame).click();await wait(frame,()=>window.mariaAudioPlaybackDiagnostics?.status==='stopped');
  const stopped=await stats(frame);assert.equal(stopped.mode,'idle');await frame.waitForTimeout(200);assert.equal((await stats(frame)).frames,stopped.frames,'no stale rendering after stop');
  prev=calls.length;await ask(frame,'Покажи белую плитку на стену');
  assert.equal(calls.length,prev,'voice off has no request');
  mode='bad';before=await stats(frame);await voice(frame).click();
  await wait(frame,b=>window.mariaLiveDiagnostics.stats.basicAudioFrames>b.basic+8&&window.mariaAudioPlaybackDiagnostics?.status==='playing',before,25000);
  const bad=await stats(frame);assert(!bad.timing&&bad.duration===before.duration,'bad sidecar must be discarded and audio retained');assert(calls.length>prev);
  await wait(frame,()=>window.mariaAudioPlaybackDiagnostics?.status==='ended',null,20000);
  mode='old';prev=calls.length;before=await stats(frame);
  await ask(frame,'Сколько плитки нужно на 8 квадратных метров?');
  await wait(frame,b=>window.mariaLiveDiagnostics.stats.basicAudioFrames>b.basic+8&&window.mariaAudioPlaybackDiagnostics?.status==='playing',before,25000);
  const old=await stats(frame);assert(!old.timing&&old.duration===before.duration,'missing sidecar must preserve RMS');assert(calls.length>prev);
  await wait(frame,()=>window.mariaAudioPlaybackDiagnostics?.status==='ended',null,20000);
  assert(await frame.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'mobile overflow after speech');
  assert.equal(await frame.locator('#mariaBodyCanvas').count(),0,'no pretend phone body deformation');
  assert(assets.some(x=>x.endsWith('/rig.bin'))&&assets.some(x=>x.endsWith('/approved.webp')),'actual published rig assets requested');
  await page.close();
  mode='old';const legacy=await context.newPage();await configure(legacy);
  await legacy.goto(base+'maria.html?voice=legacy',{waitUntil:'domcontentloaded',timeout:30000});
  await legacy.locator('#chatQuestion').waitFor({state:'visible',timeout:25000});
  prev=calls.length;await voice(legacy).click();
  await wait(legacy,()=>['playing','ended'].includes(window.mariaAudioPlaybackDiagnostics?.status),null,25000);
  assert(calls.length===prev+1&&calls.at(-1).engine===null,'legacy override sends no Pico engine');
  assert.equal(await legacy.evaluate(()=>Boolean(window.mariaAudioPlaybackDiagnostics?.durationTimingEligible)),false);
  await legacy.close();
  assert.equal(errors.length,0,errors.join(';'));
  assert.equal(external.length,0,'unexpected blocked external requests: '+external.join(','));
  console.log('PICO_FULLAPP_MOBILE_SMOKE_PASS',JSON.stringify({version,nested:true,noAutoplay:true,timedFrames:timedDelta,validDurationFrames:timed.duration,validLabels:timed.labels,singleSource:edges.at(-1),stoppedIdle:stopped.mode,badFallback:bad.basic,oldFallback:old.basic,legacyOverride:true,voiceCalls:calls,actualRigAssets:true,mobileNoOverflow:true,externalRequests:external.length,pageErrors:errors.length}));
 }finally{await context.close();await browser.close()}
})().catch(e=>{console.error('PICO_FULLAPP_SMOKE_FAILED',e.stack||e);process.exit(1)});
