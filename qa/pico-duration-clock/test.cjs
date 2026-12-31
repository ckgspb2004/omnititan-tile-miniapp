
const fs=require('fs'),path=require('path'),{chromium}=require('playwright'),assert=require('assert');
(async()=>{
const html=path.resolve(process.argv[2]);const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:{width:820,height:650}});let external=[],errors=[];
page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())});page.on('pageerror',e=>errors.push(String(e)));
await page.route('**/*',route=>/^https?:/.test(route.request().url())?route.abort():route.continue());
try{
await page.goto('file://'+html);await page.waitForFunction(()=>typeof window.staticCue==='function');
const data=await page.evaluate(()=>JSON.parse(document.getElementById('data').textContent).phrases.map(p=>({label:p.label,samples:p.samples,cues:p.cues,windows:p.windows})));
assert.equal(data.length,6);const by=Object.fromEntries(data.map(p=>[p.label,p]));let staticProof={};
for(const [cls,label] of Object.entries({MBP:'mbp_stops_nasal',FV:'fv_fricatives',O_ROUND:'ou_rounding',U_ROUND:'ou_rounding'})){
 const p=by[label],g=p.cues.find(x=>x.cue_class===cls),s=Math.floor((g.start_sample+g.end_sample)/2);
 const r=await page.evaluate(([l,s])=>window.staticCue(l,s),[label,s]);assert.equal(r.label,cls);assert(Object.values(r.weights).some(x=>x>0));staticProof[cls]={sample:s,pixel:r.pixel,weights:r.weights};
}
const p=by.pause_question,w=p.windows.find(x=>x.below_0005_rms&&x.start_sample>p.samples*.8),s=Math.floor((w.start_sample+w.end_sample)/2);
const silent=await page.evaluate(([l,s])=>window.staticCue(l,s),[p.label,s]);assert.equal(silent.label,'MEASURED_SILENCE');assert(!Object.values(silent.weights).some(x=>x>0));staticProof.MEASURED_SILENCE={sample:s,pixel:silent.pixel,weights:silent.weights};
assert.equal(new Set(Object.values(staticProof).map(x=>x.pixel)).size,5);
for(const p of data){await page.locator('#select').selectOption(p.label);await page.locator('#play').click();await page.waitForFunction(l=>!!window.results[l],p.label,{timeout:10000});}
const res=await page.evaluate(()=>window.results);assert(!external.length&&!errors.length,{external,errors});
let labels=new Set(),all=0,maxErr=0,maxGap=0;
for(const p of data){const r=res[p.label],f=r.frames;assert(f.length>20&&r.contextState==='running');assert(f.every((x,i)=>i===0||x.sample>=f[i-1].sample));assert(r.finalSample>=p.samples-600);
 const drift=Math.max(...f.map(x=>Math.abs(x.sample-Math.max(0,Math.min(p.samples-1,Math.floor(x.clock*24000))))));assert(drift<=1);
 const err=Math.abs(r.decodedDuration-r.expectedDuration)*24000;assert(err<=600);
 const gap=Math.max(...f.slice(1).map((x,i)=>(x.sample-f[i].sample)*1000/24000));maxGap=Math.max(maxGap,gap);maxErr=Math.max(maxErr,err);all+=f.length;
 Object.keys(r.labelSamples).forEach(x=>labels.add(x));console.log('PICO_HOSTED_CLOCK_PHRASE_PASS',p.label,'frames',f.length,'rate',r.contextRate,'duration_error_samples',err,'clock_arithmetic_max',drift,'max_observed_frame_gap_ms',gap)
}
for(const c of ['MBP','FV','O_ROUND','U_ROUND','MEASURED_SILENCE','BOUNDARY_AUDIO_ACTIVE_UNRESOLVED'])assert(labels.has(c),c);
console.log('PICO_HOSTED_CLOCK_STATIC_DIAGRAMS_PASS',JSON.stringify(staticProof));
console.log('PICO_HOSTED_SYNTHETIC_AUDIO_CLOCK_PASS',JSON.stringify({phrases:data.length,actualFrames:all,maxDecodedErrorSourceSamples:maxErr,maxObservedFrameGapMs:maxGap,observedLabels:[...labels].sort(),externalRequests:external.length,pageErrors:errors.length,syntheticRegeneratedOnly:true,noPrivatePayload:true,noArtifactUpload:true}));
}finally{await browser.close()}
})().catch(e=>{console.error('PICO_HOSTED_CLOCK_FAILED',e.message);process.exit(1)});
