// Maria isolated browser voice: original tiny-voca worker, locally hosted assets.
// Audio is made on this device; no network synthesis or user text sent to third parties.
const MODEL_REVISION="406538817cc365e55b6571c12b81ca74e4cb878c";
const WORKER_URL=new URL("./worker.js?v=20261227-local-r1",import.meta.url);
let active=null, tail=Promise.resolve(), nextId=0;
const passthrough=()=>{};
function abortError(){return new DOMException("Voice request cancelled","AbortError")}
function checkAbort(signal){if(signal?.aborted)throw abortError()}
function waitAbort(p,signal){
 if(!signal)return p;
 if(signal.aborted)return Promise.reject(abortError());
 return new Promise((resolve,reject)=>{
  const aborted=()=>{cleanup();reject(abortError())};
  const cleanup=()=>signal.removeEventListener("abort",aborted);
  signal.addEventListener("abort",aborted,{once:true});
  p.then(v=>{cleanup();resolve(v)},e=>{cleanup();reject(e)});
 })
}
function discard(s,error){
 if(active===s)active=null;
 try{s.worker.terminate()}catch{}
 if(s.readyReject)s.readyReject(error);
 if(s.job)s.job.reject(error);
 s.readyResolve=s.readyReject=null;s.job=null;
 for(const key of ["startupTimer","jobTimer"])if(s[key]){clearTimeout(s[key]);s[key]=0}
}
function start(onStatus){
 if(active){active.status=onStatus;return active}
 const s={worker:new Worker(WORKER_URL),status:onStatus,job:null,readyResolve:null,readyReject:null,startupTimer:0,jobTimer:0};
 active=s;
 s.ready=new Promise((resolve,reject)=>{s.readyResolve=resolve;s.readyReject=reject});
 s.startupTimer=setTimeout(()=>discard(s,Error("LOCAL_VOICE_LOAD_TIMEOUT")),65000);
 s.worker.onerror=()=>discard(s,Error("LOCAL_VOICE_WORKER_ERROR"));
 s.worker.onmessageerror=()=>discard(s,Error("LOCAL_VOICE_MESSAGE_ERROR"));
 s.worker.onmessage=({data})=>{
  if(active!==s||!data)return;
  if(data.type==="status"){
   // Only model-loading status, never user text or worker exception details.
   s.status("Загружаю новый голос на устройстве…");return
  }
  if(data.type==="ready"){
   if(data.sampleRate!==24000||!Array.isArray(data.voices)||!data.voices.includes("F")){discard(s,Error("LOCAL_VOICE_BAD_MODEL"));return}
   s.voice=data.voices.indexOf("F");clearTimeout(s.startupTimer);s.startupTimer=0;
   const resolve=s.readyResolve;s.readyResolve=s.readyReject=null;resolve?.(s);return
  }
  if(data.type==="error"&&s.readyReject){discard(s,Error("LOCAL_VOICE_LOAD_FAILED"));return}
  if(!s.job||data.id!==s.job.id)return;
  if(data.type==="done"||data.type==="error"){
   const job=s.job;s.job=null;clearTimeout(s.jobTimer);s.jobTimer=0;
   if(data.type==="done")job.resolve(data);else job.reject(Error("LOCAL_VOICE_SYNTH_FAILED"))
  }
  // Ignore per-sentence audio; only the final concatenated waveform is played.
 };
 s.worker.postMessage({type:"load"});return s
}
function pcmWav(input,rate){
 if(!(input instanceof Float32Array)||rate!==24000||input.length<rate/8||input.length>rate*90)throw Error("LOCAL_VOICE_INVALID_WAVE");
 const len=input.length,bytes=new Uint8Array(44+len*2),view=new DataView(bytes.buffer);
 function label(at,s){for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i)}
 label(0,"RIFF");view.setUint32(4,36+len*2,true);label(8,"WAVE");label(12,"fmt ");
 view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);
 view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);label(36,"data");view.setUint32(40,len*2,true);
 const cues=[],stride=Math.round(rate*.04);let power=0,peak=0,count=0;
 for(let i=0;i<len;i++){
  const a=input[i];if(!Number.isFinite(a))throw Error("LOCAL_VOICE_NONFINITE_WAVE");
  const v=Math.max(-.99,Math.min(.99,a));view.setInt16(44+i*2,Math.round(v*32767),true);
  power+=v*v;count++;peak=Math.max(peak,Math.abs(v));
  if(count===stride||i===len-1){cues.push({open:Math.max(0,Math.min(1,(Math.sqrt(power/count)-.012)*7))});power=0;count=0}
 }
 if(peak<.001)throw Error("LOCAL_VOICE_SILENT_WAVE");
 let str="";for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return {audio:btoa(str),cues,engine:"tiny-voca-ru",sampleRate:rate,samples:len,peak}
}
async function run(text,{signal,onStatus}){
 checkAbort(signal);onStatus("Подключаю новый голос на устройстве…");
 const s=start(onStatus);await s.ready;checkAbort(signal);
 onStatus("Новый голос готовит ответ…");
 const id=++nextId;const started=performance.now();
 const result=await new Promise((resolve,reject)=>{
  s.job={id,resolve,reject};s.jobTimer=setTimeout(()=>discard(s,Error("LOCAL_VOICE_SYNTH_TIMEOUT")),45000);
  try{s.worker.postMessage({type:"speak",id,text,voice:s.voice,speed:1.02})}catch(e){discard(s,e)}
 });
 checkAbort(signal);
 const data=pcmWav(result.audio,result.sampleRate);
 // Diagnostic evidence only; no customer text.
 window.mariaLocalVoiceDiagnostics={modelRevision:MODEL_REVISION,engine:data.engine,sampleRate:data.sampleRate,samples:data.samples,peak:data.peak,elapsedMs:Math.round(performance.now()-started),id};
 return data
}
export function synthesizeMariaVoice(text,{signal,onStatus=passthrough}={}){
 const value=String(text||"").trim().slice(0,500);
 if(!value)return Promise.reject(Error("LOCAL_VOICE_EMPTY_TEXT"));
 // Serialize requests. Cancellation suppresses playback immediately; a running worker
 // completes internally before the next job, so requests never share model state concurrently.
 const p=tail.then(()=>run(value,{signal,onStatus}),()=>run(value,{signal,onStatus}));
 tail=p.catch(passthrough);
 return waitAbort(p,signal)
}
