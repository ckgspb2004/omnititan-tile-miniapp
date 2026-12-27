"""Stage a reversible audio-route integration over exact existing public r3.
This modifies only isolated test copy; never the main branch or deployed site.
"""
import pathlib,sys,shutil,hashlib
root=pathlib.Path(sys.argv[1]);web=pathlib.Path(sys.argv[2]);assets=pathlib.Path(sys.argv[3])
assert root.resolve()!=web.resolve()
web.mkdir(parents=True,exist_ok=True)
for p in root.iterdir():
 if p.name in (".git",".github","tests","node_modules"):continue
 if p.is_file():shutil.copy(p,web/p.name)
 elif p.is_dir():shutil.copytree(p,web/p.name,dirs_exist_ok=True)
source=web/'maria.js';b=source.read_bytes()
assert hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()=='f77891604276c11fd8e6600d08b70fc7ea3eca00'
s=b.decode()
def one(old,new):
 global s
 assert s.count(old)==1,old[:100]
 s=s.replace(old,new,1)
one('function unlockAudio(){','''let mariaLiveInit=null;
function loadMariaLive(ctx){
 if(!ctx)return Promise.reject(Error("AudioContext unavailable"));
 if(!mariaLiveInit){
  mariaLiveInit=(async()=>{
   const p=$("mariaPortraitBox"),canvas=document.createElement("canvas");canvas.id="mariaLiveCanvas";canvas.width=720;canvas.height=1047;
   canvas.style.cssText="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;z-index:1";p.appendChild(canvas);
   try{
    const m=await import("./assets/maria-live/live.js");
    const avatar=await m.mountMariaAvatar(canvas);await avatar.prepare(ctx);
    window.mariaLiveDiagnostics=avatar;
    return avatar
   }catch(e){canvas.remove();throw e}
  })().catch(e=>{mariaLiveInit=null;throw e});
 }
 return mariaLiveInit
}
function stopSpeechRoute(){
 if(state.liveAvatarFinish){clearTimeout(state.liveAvatarFinish);state.liveAvatarFinish=0}
 if(state.liveAvatarRoute){try{state.liveAvatarRoute.stop()}catch{}state.liveAvatarRoute=null}
}
function unlockAudio(){''')
one('if(state.audioContext?.state==="suspended")state.audioContext.resume().catch(()=>{})','if(state.audioContext?.state==="suspended")state.audioContext.resume().catch(()=>{});if(state.voiceEnabled&&state.audioContext)loadMariaLive(state.audioContext).catch(()=>{})')
one('function stopSpeech(){\n state.voiceRequest++;','function stopSpeech(){\n state.voiceRequest++;stopSpeechRoute();')
one('const source=state.audioContext.createBufferSource();source.buffer=buffer;source.connect(state.audioContext.destination);','''const source=state.audioContext.createBufferSource();source.buffer=buffer;
   let route=null;try{
    const avatar=await Promise.race([loadMariaLive(state.audioContext),new Promise(resolve=>setTimeout(()=>resolve(null),6500))]);
    if(id!==state.voiceRequest||!state.voiceEnabled)return;
    if(avatar)route=avatar.connect(source);
   }catch{}
   if(id!==state.voiceRequest||!state.voiceEnabled){route?.stop();return}
   if(!route)source.connect(state.audioContext.destination);
   state.liveAvatarRoute=route;''')
one('source.onended=()=>{if(id===state.voiceRequest){state.audioSource=null;state.speaking=false;sayStatus("Ответ завершён");for(const b of soundBars)b.style.height="4px"}};','''source.onended=()=>{const finish=()=>{if(id===state.voiceRequest){stopSpeechRoute();state.audioSource=null;state.speaking=false;sayStatus("Ответ завершён");for(const b of soundBars)b.style.height="4px"}};
   if(route)state.liveAvatarFinish=setTimeout(finish,Math.ceil(route.delay*1000)+80);else finish()};''')
one('const t=state.audioContext.currentTime-start;','const t=Math.max(0,state.audioContext.currentTime-start-(route?.delay||0));')
source.write_text(s)
css=web/'maria.css';css.write_text(css.read_text()+'\n.portrait-box.video-playing #mariaLiveCanvas{display:none!important}.portrait-box .sound-bars{z-index:2}\n')
a=web/'assets/maria-live';a.mkdir(parents=True,exist_ok=True)
for n in ("rig.bin","rig.json","approved.webp","reference-mouth.webp","reference-eyes.webp"):shutil.copy(assets/n,a/n)
shutil.copytree(assets/'vendor',a/'vendor')
shutil.copy(root/'tests/maria-gnm-browser/live.js',a/'live.js')
print("MARIA_R3_INTEGRATION_STAGED_NO_PRODUCTION")
