// Preferred project-server TTS after explicit audio consent. No GPL runtime sent to browser.
const PICO_TIMING_CLASSES=new Set(["MBP","FV","O_ROUND","U_ROUND","OPEN_VOWEL","MID_VOWEL","SPREAD_OR_NEUTRAL_VOWEL","OTHER_CONSONANT","REST_OR_BOUNDARY","MODIFIER_UNASSIGNED"]);
function validWavHeader(bytes,n){
 // Standard PCM RIFF chunks, bounded by the already capped audio response.
 if(bytes.length<44)return false;const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const tag=i=>String.fromCharCode(...bytes.subarray(i,i+4));
 if(tag(0)!=="RIFF"||tag(8)!=="WAVE"||v.getUint32(4,true)+8!==bytes.length)return false;
 let fmt=false,data=false,at=12;
 while(at+8<=bytes.length){
  const kind=tag(at),size=v.getUint32(at+4,true),start=at+8,end=start+size;
  if(end>bytes.length)return false;
  if(kind==="fmt "){
   if(fmt||size<16||v.getUint16(start,true)!==1||v.getUint16(start+2,true)!==1||v.getUint32(start+4,true)!==24000||v.getUint32(start+8,true)!==48000||v.getUint16(start+12,true)!==2||v.getUint16(start+14,true)!==16)return false;
   fmt=true;
  }
  if(kind==="data"){if(data||size!==n*2)return false;data=true}
  at=end+(size&1);
 }
 return fmt&&data&&at===bytes.length;
}
export async function validatePicoTiming(t,audio,duration,cryptoImpl=globalThis.crypto){
 try{
  if(!t||typeof t!=="object"||Object.getPrototypeOf(t)!==Object.prototype||
    Object.keys(t).sort().join(",")!=="hopSamples,quiet,rmsQ,sampleCount,sampleRate,segments,version,wavSha256")return null;
  const n=t.sampleCount;
  if(t.version!=="pico-duration-v1"||t.sampleRate!==24000||t.hopSamples!==600||!Number.isInteger(n)||n<=2400||n>=480000||n%600||!Number.isFinite(duration)||Math.abs(n/24000-duration)>.001||typeof t.wavSha256!=="string"||!/^[a-f0-9]{64}$/.test(t.wavSha256))return null;
  if(!Array.isArray(t.segments)||t.segments.length<1||t.segments.length>350)return null;
  let at=0;
  for(const seg of t.segments){
   if(!Array.isArray(seg)||seg.length!==3)return null;
   const [a,b,c]=seg;if(!Number.isInteger(a)||!Number.isInteger(b)||a!==at||a>=b||b>n||a%600||b%600||!PICO_TIMING_CLASSES.has(c))return null;at=b;
  }
  if(at!==n||!Array.isArray(t.rmsQ)||!Array.isArray(t.quiet)||t.rmsQ.length!==n/600||t.quiet.length!==n/600)return null;
  for(let i=0;i<t.rmsQ.length;i++){const x=t.rmsQ[i],q=t.quiet[i];if(!Number.isInteger(x)||x<0||x>1000||typeof q!=="boolean"||(q&&x>5)||(!q&&x<5))return null}
  if(typeof audio!=="string"||audio.length<500||audio.length>1300000||!cryptoImpl?.subtle)return null;
  const bytes=Uint8Array.from(atob(audio),c=>c.charCodeAt(0));
  if(!validWavHeader(bytes,n))return null;
  const digest=new Uint8Array(await cryptoImpl.subtle.digest("SHA-256",bytes));
  const hex=Array.from(digest,x=>x.toString(16).padStart(2,"0")).join("");
  if(hex!==t.wavSha256)return null;
  return {version:t.version,sampleRate:24000,sampleCount:n,hopSamples:600,wavSha256:hex,segments:t.segments.map(x=>x.slice()),rmsQ:t.rmsQ.slice(),quiet:t.quiet.slice()};
 }catch{return null}
}
export async function tryPicoServerSpeech(text,{endpoint,signal,fetchImpl=fetch,timeoutMs=15000}={}){
 if(signal?.aborted)return null;
 const ctl=new AbortController(),abort=()=>ctl.abort();
 signal?.addEventListener("abort",abort,{once:true});
 const timer=setTimeout(abort,timeoutMs);
 try{
  const url=new URL(endpoint,location.href);
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.pathname.endsWith('/api/maria/speech')===false)return null;
  // Existing project endpoint only; caller supplies the already configured route.
  const res=await fetchImpl(url.href,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:String(text).slice(0,500),engine:"pico-experimental"}),signal:ctl.signal,credentials:"omit",redirect:"error"});
  if(!res.ok||signal?.aborted)return null;
  const d=await res.json();
  if(d.engine!=="kitten-pico-olga-native"||d.mime!=="audio/wav"||typeof d.audio!=="string"||d.audio.length<500||d.audio.length>1300000||!Array.isArray(d.cues)||d.cues.length<1||d.cues.length>501||!d.cues.every(c=>Number.isFinite(c.open)&&c.open>=0&&c.open<=1)||!Number.isFinite(d.duration)||d.duration<=0||d.duration>20)return null;
  // Optional invalid/unsupported timing must never suppress otherwise valid audio/RMS.
  if(Object.prototype.hasOwnProperty.call(d,"durationCues")){
   const timing=await validatePicoTiming(d.durationCues,d.audio,d.duration);
   if(timing)d.durationCues=timing;else delete d.durationCues;
  }
  if(ctl.signal.aborted||signal?.aborted)return null;
  return d;
 }catch{return null}finally{clearTimeout(timer);signal?.removeEventListener("abort",abort)}
}
