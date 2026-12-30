// Optional local Pico canary. Existing tiny-voca module is not modified.
const WORKER_URL=new URL('./worker.js?v=20261231-private-pico-r1',import.meta.url);
let active=null,disabled=false,serial=Promise.resolve(),seq=0;
const noOp=()=>{};
const abortError=()=>new DOMException('Voice request cancelled','AbortError');
function discard(s,error){if(active===s)active=null;try{s.worker.terminate()}catch{};clearTimeout(s.timer);s.reject?.(error);s.resolve=s.reject=null;}
function request(s,data,ms,signal){return new Promise((resolve,reject)=>{if(signal?.aborted)return reject(abortError());const clean=()=>{signal?.removeEventListener('abort',abort);clearTimeout(s.timer);s.resolve=s.reject=null;};const abort=()=>{discard(s,abortError())};s.resolve=m=>{clean();resolve(m)};s.reject=e=>{clean();reject(e)};signal?.addEventListener('abort',abort,{once:true});s.timer=setTimeout(()=>discard(s,Error('PICO_TIMEOUT')),ms);s.worker.postMessage(data)})}
function start(){const s={worker:new Worker(WORKER_URL),timer:0,resolve:null,reject:null};active=s;s.worker.onerror=()=>discard(s,Error('PICO_WORKER'));s.worker.onmessageerror=()=>discard(s,Error('PICO_MESSAGE'));s.worker.onmessage=({data})=>{if(active!==s)return;if(data.type==='error')discard(s,Error('PICO_UNAVAILABLE'));else s.resolve?.(data)};return s}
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
 return {audio:btoa(str),cues,engine:"kitten-pico-olga",sampleRate:rate,samples:len,peak}
}

async function run(text,{signal,onStatus}){if(disabled)throw Error('PICO_SESSION_DISABLED');if(signal?.aborted)throw abortError();try{let s=active;if(!s){onStatus('Загружаю экспериментальный голос на устройстве…');s=start();const d=await request(s,{type:'load'},35000,signal);if(d.type!=='ready'||d.parity!==12)throw Error('PICO_READINESS');s.loadMs=d.loadMs;}onStatus('Мария готовит ответ…');const id=++seq;const d=await request(s,{type:'speak',id,text},12000,signal);if(d.type!=='done'||d.id!==id)throw Error('PICO_JOB');const data=pcmWav(d.pcm,d.sampleRate);window.mariaPicoDiagnostics={engine:data.engine,parity:12,loadMs:s.loadMs,elapsedMs:d.elapsedMs,samples:data.samples,rate:data.sampleRate,peak:data.peak,id};return data}catch(e){if(active)discard(active,e);if(e.name!=='AbortError'){disabled=true;window.mariaPicoDiagnostics={engine:'fallback',code:'PICO_SESSION_DISABLED'};}throw e}}
export function synthesizePicoVoice(text,{signal,onStatus=noOp}={}){const value=String(text||'').trim();if(!value)return Promise.reject(Error('PICO_EMPTY'));const p=serial.then(()=>run(value,{signal,onStatus}),()=>run(value,{signal,onStatus}));serial=p.catch(noOp);return p}
