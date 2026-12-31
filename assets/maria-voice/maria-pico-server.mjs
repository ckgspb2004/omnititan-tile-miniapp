// Opt-in project-server TTS. No GPL runtime sent to browser. Default caller never invokes this.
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
  return d;
 }catch{return null}finally{clearTimeout(timer);signal?.removeEventListener("abort",abort)}
}
