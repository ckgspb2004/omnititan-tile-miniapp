const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert'),{chromium}=require('playwright');
const fixed=path.resolve(process.argv[2]),code=__dirname;
const html=`<!doctype html><meta charset="utf-8"><canvas id="rig" width="720" height="1047"></canvas><button id="start">Start</button><script type="module">
import {mountMariaAvatar} from '/live.mjs';
import {validatePicoTiming} from '/client.mjs';
const fixtures=await fetch('/fixtures.json').then(r=>r.json());const canvas=document.getElementById('rig');
let ctx,avatar,id=0,output=[],connections=0,errors=[];
window.ready=true;window.summary=null;
async function phrase(p,mode){
 const data=Uint8Array.from(atob(p.audio),c=>c.charCodeAt(0));let t=await validatePicoTiming(p.timing,p.audio,p.duration);
 if(!t)throw Error('SYNTHETIC_RECEIPT_REJECTED');
 if(!ctx){ctx=new AudioContext();await ctx.resume();avatar=await mountMariaAvatar(canvas,{base:location.href,gentle:true});if(!avatar.canUsePicoDuration())throw Error('ACTUAL_RIG_ALIAS_CONTRACT')}
 if(ctx.state!=='running')throw Error('AUDIO_CONTEXT_LOCKED');
 const s=ctx.createBufferSource();s.buffer=await ctx.decodeAudioData(data.buffer);const req=++id;
 let active=true,start=ctx.currentTime,clockCount=0,clockError=0,lastClock=-1,stale=0;
 const before={...avatar.stats,durationClassHits:{...avatar.stats.durationClassHits}};
 let directSourceConnect=0;
 const old=s.connect.bind(s);s.connect=(...args)=>{directSourceConnect++;return old(...args)};
 const clock=()=>{const time=ctx.currentTime-start;const sample=Math.floor(time*24000);if(time<lastClock)clockError++;lastClock=time;clockCount++;if(id!==req)stale++;return {audibleTime:time,active,contextRunning:ctx.state==='running',voiceRequest:id,expectedVoiceRequest:req}};
 if(mode==='bad'){t=structuredClone(t);t.segments[0][2]='unknown';if(await validatePicoTiming(t,p.audio,p.duration))throw Error('INVALID_TIMING_ACCEPTED')}
 let route=avatar.connectBasic(s,ctx,mode==='legacy'?null:{timing:t,clock});
 if(directSourceConnect!==1)throw Error('AUDIO_DOUBLE_ROUTE');
 start=ctx.currentTime;s.start(start);
 await new Promise((resolve,reject)=>{
  const watchdog=setTimeout(()=>reject(Error('TIMEOUT')),6500);
  s.onended=()=>{clearTimeout(watchdog);resolve()};
  if(mode==='cancel')setTimeout(()=>{id++;setTimeout(()=>{s.stop()},220)},400);
  if(mode==='legacy'||mode==='bad')setTimeout(()=>s.stop(),950);
 });
 const delta={durationFrames:avatar.stats.durationFrames-before.durationFrames,clear:avatar.stats.durationClearFrames-before.durationClearFrames,fallback:avatar.stats.durationFallbackFrames-before.durationFallbackFrames,basicSignalFrames:avatar.stats.basicSignalFrames-before.basicSignalFrames,animatedFrames:avatar.stats.animatedFrames-before.animatedFrames};
 const labels=Object.fromEntries(Object.entries(avatar.stats.durationClassHits).map(([k,v])=>[k,v-(before.durationClassHits[k]||0)]).filter(x=>x[1]>0));
 active=false;route.stop();const stoppedFrames=avatar.stats.frames;await new Promise(r=>setTimeout(r,110));
 if(avatar.stats.frames!==stoppedFrames||canvas.dataset.mode!=='idle')throw Error('STOP_DID_NOT_CLEAR');
 const receipt={label:p.label,mode,...delta,labels,clockCount,clockError,stale,sourceConnects:directSourceConnect,contextState:ctx.state,decodedErrorSamples:Math.abs(s.buffer.duration-p.duration)*24000,glError:avatar.gl().error};
 output.push(receipt);if(receipt.glError!==0)throw Error('WEBGL_RENDER_ERROR');
}
document.getElementById('start').onclick=async()=>{try{
 // User-click audio authorization once, real AudioContext remains running.
 for(const p of fixtures)await phrase(p,'timed');
 await phrase(fixtures[0],'legacy');await phrase(fixtures[0],'bad');await phrase(fixtures[0],'cancel');
 window.summary={output,ready:avatar.stats.rigMounted,actualRtNames:avatar.canUsePicoDuration(),noPrivateAsset:true};
}catch(e){window.summary={error:String(e),output}}};
</script>`;
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end(html)}
 const file=pathname==='/live.mjs'?path.join(code,'live.mjs'):pathname==='/client.mjs'?path.join(code,'client.mjs'):['/rig.json','/rig.bin','/fixtures.json','/approved.webp','/reference-mouth.webp','/reference-eyes.webp'].includes(pathname)?path.join(fixed,pathname.slice(1)):null;
 if(!file){res.writeHead(404);return res.end()}
 const type=pathname.endsWith('.mjs')?'text/javascript':pathname.endsWith('.json')?'application/json':pathname.endsWith('.webp')?'image/png':'application/octet-stream';res.writeHead(200,{'Content-Type':type});fs.createReadStream(file).pipe(res)
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{const page=await browser.newPage({viewport:{width:390,height:844}}),external=[],errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():(external.push(route.request().url()),route.abort()));
await page.goto(url);await page.waitForFunction(()=>window.ready);await page.locator('#start').click();await page.waitForFunction(()=>window.summary,null,{timeout:50000});
const summary=await page.evaluate(()=>window.summary);assert(!summary.error,summary.error);assert(summary.ready&&summary.actualRtNames);assert(!external.length&&!errors.length);assert.equal(summary.output.length,9);
const labels=new Set(),timed=summary.output.filter(x=>x.mode==='timed');let frames=0,maxError=0;
for(const x of timed){assert(x.durationFrames>10&&x.animatedFrames>0&&x.clockCount>=x.durationFrames);assert.equal(x.clockError,0);assert.equal(x.sourceConnects,1);assert.equal(x.contextState,'running');assert(x.decodedErrorSamples<2);frames+=x.durationFrames;maxError=Math.max(maxError,x.decodedErrorSamples);for(const k of Object.keys(x.labels))labels.add(k);console.log('RENDERER_TIMED',JSON.stringify(x))}
for(const c of ['MBP','FV','O_ROUND','U_ROUND','MEASURED_SILENCE','BOUNDARY_AUDIO_ACTIVE_UNRESOLVED'])assert(labels.has(c),c);
const legacy=summary.output.find(x=>x.mode==='legacy'),bad=summary.output.find(x=>x.mode==='bad'),cancel=summary.output.find(x=>x.mode==='cancel');
assert(legacy.durationFrames===0&&legacy.basicSignalFrames>0);
assert(bad.fallback>0&&bad.basicSignalFrames>0);
assert(cancel.clear>0&&cancel.stale>0);
console.log('PICO_RENDERER_SYNTHETIC_REAL_BROWSER_PASS',JSON.stringify({timedFrames:frames,maxDecodedErrorSamples:maxError,labels:[...labels],legacy,bad,cancel,externalRequests:external.length,pageErrors:errors.length,syntheticDummyGeometryOnly:true}));
}finally{await browser.close();server.close()}
})().catch(e=>{console.error('PICO_RENDERER_BROWSER_FAILED',e.message);server.close();process.exit(1)});
