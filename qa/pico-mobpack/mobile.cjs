const assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process'),{chromium,webkit}=require('playwright');
const browserName=process.env.BROWSER==='webkit'?'webkit':'chromium',engine=browserName==='webkit'?webkit:chromium,base='http://127.0.0.1:8765/',version='20270101-pico-mobpack-r1';
const old=cp.execFileSync('git',['show','828c4140d9260b510254c201c2ff4609d89766f8:maria.js'],{encoding:'utf8'});
function fixture(){const n=12000,w=Buffer.alloc(44+n*2);w.write('RIFF');w.writeUInt32LE(w.length-8,4);w.write('WAVEfmt ',8);w.writeUInt32LE(16,16);w.writeUInt16LE(1,20);w.writeUInt16LE(1,22);w.writeUInt32LE(24000,24);w.writeUInt32LE(48000,28);w.writeUInt16LE(2,32);w.writeUInt16LE(16,34);w.write('data',36);w.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)w.writeInt16LE(Math.round(1800*Math.sin(i*2*Math.PI*190/24000)),44+i*2);return {audio:w.toString('base64'),cues:Array.from({length:13},()=>({open:.3})),engine:'tiny-voca-ru',sampleRate:24000,samples:n}}
const wav=fixture(),mockModule=`const data=${JSON.stringify(wav)};export async function synthesizeMariaVoice(text,{signal,onStatus}){const m=window.__voiceMock??={calls:0,aborted:0,late:0,fast:false};m.calls++;signal.addEventListener('abort',()=>m.aborted++,{once:true});if(!m.fast){await new Promise(r=>m.release=r);m.late++;onStatus('OLD_LATE_WORKER_STATUS')}return data}`;
const wait=(f,p,a=null,t=20000)=>f.waitForFunction(p,a,{timeout:t});
const voice=f=>f.locator('#toggleVoice:visible,#mariaHeadVoice:visible,#mariaQuickVoice:visible,#mariaWalkVoice:visible').first();
const snapshot=f=>f.evaluate(()=>{const s=window.mariaApp.state;return {reply:s.lastReply,shortlist:s.shortlist.map(p=>p.brand+'|'+p.name),floor:{...s.dialog.preferences.floor},selected:{floor:s.selected.floor?.name||null,wall:s.selected.wall?.name||null}}});
async function setup(browser,{baseline=false,mobile=true}={}){
 const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:900},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
 const calls=[],unexpected=[],errors=[],nonGet=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('request',r=>{if(!['GET','HEAD'].includes(r.method())&&!r.url().endsWith('/api/maria/speech'))nonGet.push(r.method())});
 await page.addInitScript(ep=>{window.MARIA_SPEECH_ENDPOINT=ep;Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[],cancel(){}}})},base+'mock');
 await page.route('**/*',r=>{const u=r.request().url();if(u.startsWith(base)||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();unexpected.push(u);return r.abort()});
 await page.route('https://telegram.org/js/telegram-web-app.js',r=>r.abort());
 if(baseline)await page.route('**/maria.js*',r=>r.fulfill({status:200,contentType:'text/javascript',body:old}));
 await page.route('**/assets/maria-voice/voice-local.js*',r=>r.fulfill({status:200,contentType:'text/javascript',body:mockModule}));
 await page.route('**/api/maria/speech',r=>{calls.push({engine:r.request().postDataJSON()?.engine||null,method:r.request().method()});return r.fulfill({status:503,contentType:'application/json',body:'{}'})});
 await page.goto(base+'?guide=off',{waitUntil:'domcontentloaded'});await page.locator('#guideLaunch').click();
 const src=new URL(await page.locator('#mariaConsultDialog iframe').getAttribute('src'),base);assert.equal(src.searchParams.get('v'),version);assert.equal(src.searchParams.get('embedded'),'1');
 await page.waitForFunction(()=>document.querySelector('#mariaConsultDialog iframe')?.contentWindow?.location?.pathname?.endsWith('/maria.html'));
 const f=page.frames().find(x=>x.url().includes('maria.html'));assert(f);await wait(f,()=>window.mariaApp?.state.products.length>0);
 assert(await f.evaluate(()=>window.speechSynthesis.getVoices().length===0));
 const oldReply=await f.evaluate(()=>window.mariaApp.state.lastReply);await f.locator('#chatQuestion').fill('Подбери бежевый матовый керамогранит на пол');await f.locator('#sendQuestion').click();
 await wait(f,x=>window.mariaApp.state.lastReply!==x&&window.mariaApp.state.shortlist.length>0,oldReply);
 const before=await snapshot(f);assert.equal(before.shortlist.length,4);assert.deepEqual(before.floor,{tone:'beige',finish:'matte'});assert.equal(calls.length,0);
 await voice(f).click();await wait(f,()=>window.__voiceMock?.calls===1);
 return {page,f,calls,unexpected,errors,nonGet,before};
}
async function finish(x){assert.deepEqual(await snapshot(x.f),x.before);assert.equal(x.unexpected.length,0);assert.equal(x.nonGet.length,0);assert.equal(x.errors.length,0);await x.page.close()}
(async()=>{const browser=await engine.launch(browserName==='chromium'?{headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']}:{headless:true});try{
 const baseline=await setup(browser,{baseline:true});
 await wait(baseline.f,()=>performance.now()-window.mariaVoiceTiming.requestAt>=8700);
 const oldState=await baseline.f.evaluate(()=>({elapsed:Math.round(performance.now()-window.mariaVoiceTiming.requestAt),ready:Boolean(window.mariaApp.state.readySpeech),aborted:window.__voiceMock.aborted,blocked:window.mariaAudioPlaybackDiagnostics?.status==='blocked',retry:!document.querySelector('#retryVoice').hidden}));
 assert(oldState.elapsed>=8700&&!oldState.ready&&!oldState.blocked&&!oldState.retry&&oldState.aborted===0);await finish(baseline);
 const x=await setup(browser);
 await wait(x.f,()=>window.mariaVoiceFailure?.backup==='MOBILE_PREPARATION_TIMEOUT'&&window.mariaAudioPlaybackDiagnostics?.status==='blocked');
 const timed=await x.f.evaluate(()=>({elapsed:Math.round(performance.now()-window.mariaVoiceTiming.requestAt),abort:window.__voiceMock.aborted,retry:!document.querySelector('#retryVoice').hidden,ready:Boolean(window.mariaApp.state.readySpeech),status:document.querySelector('#voiceStatus').textContent}));
 assert(timed.elapsed>=7900&&timed.elapsed<10500&&timed.abort===1&&timed.retry&&!timed.ready&&/Ответ уже на экране/.test(timed.status));assert.deepEqual(x.calls,[{engine:'pico-experimental',method:'POST'}]);
 await x.f.evaluate(()=>window.__voiceMock.release());await wait(x.f,()=>window.__voiceMock.late===1);await x.page.waitForTimeout(300);
 const late=await x.f.evaluate(()=>({ready:Boolean(window.mariaApp.state.readySpeech),blocked:window.mariaAudioPlaybackDiagnostics?.status,voiceStatus:document.querySelector('#voiceStatus').textContent}));assert.equal(late.ready,false);assert.equal(late.blocked,'blocked');assert.equal(late.voiceStatus,timed.status);
 await x.f.evaluate(()=>{window.__voiceMock.fast=true});await x.f.locator('#retryVoice').click();
 await wait(x.f,()=>['playing','ended'].includes(window.mariaAudioPlaybackDiagnostics?.status)&&window.mariaAudioPlaybackDiagnostics?.engine==='tiny-voca-ru',null,20000);
 const recovered=await x.f.evaluate(()=>({engine:window.mariaAudioPlaybackDiagnostics.engine,startedMs:window.mariaVoiceTiming.startedMs,local:window.__voiceMock.calls,retryHidden:document.querySelector('#retryVoice').hidden}));
 assert.equal(recovered.local,2);assert(recovered.retryHidden&&Number.isFinite(recovered.startedMs));assert.equal(x.calls.length,1);await finish(x);
 const cancel=await setup(browser);await voice(cancel.f).click();await wait(cancel.f,()=>window.__voiceMock.aborted===1);await cancel.f.evaluate(()=>window.__voiceMock.release());await wait(cancel.f,()=>window.__voiceMock.late===1);await cancel.page.waitForTimeout(8300);
 const stopped=await cancel.f.evaluate(()=>({status:window.mariaAudioPlaybackDiagnostics?.status,enabled:window.mariaApp.state.voiceEnabled,retry:!document.querySelector('#retryVoice').hidden,ready:Boolean(window.mariaApp.state.readySpeech)}));assert.deepEqual(stopped,{status:'stopped',enabled:false,retry:false,ready:false});await finish(cancel);
 const desktop=await setup(browser,{mobile:false});await wait(desktop.f,()=>performance.now()-window.mariaVoiceTiming.requestAt>=8700);const desk=await desktop.f.evaluate(()=>({elapsed:Math.round(performance.now()-window.mariaVoiceTiming.requestAt),aborted:window.__voiceMock.aborted,retry:!document.querySelector('#retryVoice').hidden,mobile:window.mariaVoiceTiming.mobile}));assert(desk.elapsed>=8700&&desk.aborted===0&&!desk.retry&&!desk.mobile);await finish(desktop);
 console.log('MARIA_MOBILE_WAIT_REAL_BROWSER_PASS',JSON.stringify({browser:browserName,baseline:oldState,timed,late,recovered,cancelled:stopped,desktop:desk,syntheticWav:true,external:0,lead:0,model:0,pageErrors:0}));
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
