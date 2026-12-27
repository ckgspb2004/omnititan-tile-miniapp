import os,json,hashlib,time
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from PIL import Image
from playwright.sync_api import sync_playwright
out=Path("native-motion-proof");out.mkdir(exist_ok=True)
asset=Path("assets/maria-approved-walk-native-20261227.webp");manifest=json.loads(asset.with_suffix(".json").read_text())
assert hashlib.sha256(asset.read_bytes()).hexdigest()==manifest["sha256"] and manifest["frames"]==124 and manifest["duration_ms"]==5167 and manifest["dimensions"]==[192,280]
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=os.environ["GITHUB_WORKSPACE"]))
Thread(target=server.serve_forever,daemon=True).start()
origin=f"http://127.0.0.1:{server.server_port}"
mock="""const nativePlay=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(this.id==="mariaIntroVideo")return Promise.reject(new DOMException("Simulated WebView native autoplay refusal","NotAllowedError"));return nativePlay.call(this)};
const realTimeout=window.setTimeout.bind(window);window.setTimeout=(f,ms=0,...args)=>realTimeout(f,Math.max(1100,ms),...args);
window.requestAnimationFrame=f=>realTimeout(()=>f(performance.now()),1400);window.cancelAnimationFrame=id=>clearTimeout(id);
window.__spoken=[];const send=Worker.prototype.postMessage;Worker.prototype.postMessage=function(data,...args){if(data?.type==="speak")window.__spoken.push(data.text);return send.call(this,data,...args)};
const vv=new EventTarget();Object.assign(vv,{offsetLeft:0,offsetTop:0,width:390,height:844,scale:1});Object.defineProperty(window,"visualViewport",{configurable:true,value:vv});window.__vv=vv;
"""
def screenshot_hash(p,name):
 q=out/name;p.locator("#mariaNativeRecordedAnimation").screenshot(path=str(q),animations="allow")
 return hashlib.sha256(Image.open(q).convert("RGB").tobytes()).hexdigest()
def open_site(pw,engine,blocked=False):
 b=getattr(pw,engine).launch(headless=True)
 c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=3,has_touch=True,is_mobile=True)
 c.add_init_script(mock);ext=[];tts=[];err=[];flags={"blocked":blocked,"count":0}
 def route(r):
  u=r.request.url
  if "/api/maria/speech" in u:tts.append(u);r.abort()
  elif u.startswith(origin+"/") or u.startswith("blob:"+origin+"/"):
   if "/assets/maria-live/vendor/callable/js/web.js" in u:r.abort()
   elif "maria-approved-walk-native-20261227.webp" in u and flags["blocked"]:flags["count"]+=1;r.abort()
   else:r.continue_()
  else:ext.append(u);r.abort()
 c.route("**/*",route);p=c.new_page();p.on("pageerror",lambda e:err.append(str(e)))
 p.goto(origin+"/maria.html?v=20261227-native-motion-r1",wait_until="domcontentloaded")
 p.wait_for_function("mariaApp.state.products.length===193 && mariaApp.state.welcomeShown && mariaApp.state.shortlist.length===3",timeout=45000)
 return b,c,p,ext,tts,err,flags
def no_external(ext,tts,err):assert not ext and not tts and not err,(ext,tts,err)
def geom(p,selector,expected_side=None):
 d=p.evaluate("""sel=>{const a=document.querySelector('#mariaWalkOverlay').getBoundingClientRect(),b=document.querySelector(sel).getBoundingClientRect(),v=window.__vv;return{overlay:a.toJSON(),input:b.toJSON(),viewport:{x:v.offsetLeft,y:v.offsetTop,w:v.width,h:v.height},keyboard:document.querySelector('#mariaWalkOverlay').classList.contains('is-keyboard'),tiny:document.querySelector('#mariaWalkOverlay').classList.contains('is-keyboard-tiny')}}""",selector)
 a,b,v=d["overlay"],d["input"],d["viewport"]
 assert d["keyboard"] and not d["tiny"]
 assert a["left"]>=v["x"] and a["top"]>=v["y"] and a["right"]<=v["x"]+v["w"]+2 and a["bottom"]<=v["y"]+v["h"]+2,d
 assert a["right"]<=b["left"] or a["left"]>=b["right"] or a["bottom"]<=b["top"] or a["top"]>=b["bottom"],d
 if expected_side=="left":assert a["right"]<=b["left"],d
 if expected_side=="right":assert a["left"]>=b["right"],d
 return d
with sync_playwright() as pw:
 for engine in ["webkit","chromium"]:
  b,c,p,ext,tts,err,flags=open_site(pw,engine)
  try:
   p.wait_for_function("window.mariaRecordedWalkDiagnostics?.mode==='native-animated-webp' && !document.querySelector('#mariaNativeRecordedAnimation').hidden",timeout=30000)
   diag=p.evaluate("window.mariaRecordedWalkDiagnostics");assert diag["nativeImageLoaded"] and diag["framesDrawn"] is None and diag["actualFrameCounterAvailable"] is False
   assert p.evaluate("window.__spoken.length")==0 and p.locator("#mariaQuickCards .maria-quick-tile").count()==3
   # Pixel samples are actual compositor screenshots, not canvas drawImage
   # (which may only return the first frame of native animated images).
   hashes=[]
   for i in range(4):
    hashes.append(screenshot_hash(p,f"{engine}-motion-{i}.png"));p.wait_for_timeout(530)
   assert len(set(hashes))>=2,hashes
   # Verify actual chat composer geometry against a simulated keyboard viewport.
   p.locator("#chatQuestion").focus()
   p.evaluate("""()=>{document.documentElement.style.scrollBehavior="auto";const r=document.querySelector('.chat-composer').getBoundingClientRect();window.scrollBy(0,r.top-180);window.__vv.height=360;window.__vv.dispatchEvent(new Event("resize"))}""")
   d=geom(p,".chat-composer");p.screenshot(path=str(out/f"{engine}-keyboard-safe.png"))
   # Real narrow form input on left/right; emulate keyboard leaving very little
   # vertical room and prove the motion card chooses opposite side.
   for name,side in [("#length","right"),("#width","left")]:
    p.evaluate("""({name,side})=>{const e=document.querySelector(name);const panel=document.querySelector('#calcSection');panel.style.display="block";e.style.cssText="position:fixed;z-index:10;top:48px;height:185px;width:100px;"+(side==="right"?"left:8px":"right:8px");e.focus();window.__vv.height=280;window.__vv.dispatchEvent(new Event("resize"))}""",{"name":name,"side":side})
    p.wait_for_timeout(150);g=geom(p,name,side);print("KEYBOARD_SIDE_PASS",engine,side,json.dumps(g,ensure_ascii=False),flush=True)
    p.evaluate("sel=>{document.querySelector(sel).style.cssText='';document.querySelector(sel).blur()}",name)
   p.evaluate("()=>{document.querySelector('#calcSection').style.display='';window.__vv.height=844;window.__vv.dispatchEvent(new Event('resize'))}")
   if engine=="webkit":
    p.locator("#mariaQuickVoice").click()
    p.wait_for_function("window.__spoken.length>0&&mariaApp.state.speaking&&window.mariaLocalVoiceDiagnostics?.samples>24000",timeout=65000)
    assert p.locator("#mariaNativeRecordedAnimation").is_visible()
    p.evaluate("mariaApp.stopSpeech()")
   # Explicit replay switches to the timer-decimated real frames if native
   # image animation is not satisfactory; do not pretend all 124 rendered.
   p.locator("#mariaWalkRestart").click()
   p.wait_for_function("window.mariaRecordedWalkDiagnostics?.mode==='recorded-frames'&&window.mariaRecordedWalkDiagnostics.framesDrawn>=2",timeout=20000)
   p.wait_for_function("window.mariaRecordedWalkDiagnostics?.skippedFrames>0",timeout=12000)
   canvas=p.evaluate("window.mariaRecordedWalkDiagnostics")
   assert canvas["lastFrame"]>canvas["framesDrawn"] and canvas["skippedFrames"]>0,canvas
   no_external(ext,tts,err)
   row={"engine":engine,"native_image_loaded":True,"source_frames":124,"native_frame_counter_available":False,"distinct_compositor_samples":len(set(hashes)),"keyboard":d,"canvas_decimation_actual":canvas,"real_voice_preserved":engine=="webkit","no_external":True}
   (out/f"{engine}.json").write_text(json.dumps(row,ensure_ascii=False,indent=2));print("NATIVE_MOTION_R14_4_REAL_PASS",json.dumps(row,ensure_ascii=False),flush=True)
  except Exception:
   p.screenshot(path=str(out/f"{engine}-failure.png"))
   print("NATIVE_MOTION_DIAG",engine,p.evaluate("({diag:window.mariaRecordedWalkDiagnostics||null,presence:window.mariaPresenceDiagnostics,spoken:window.__spoken,overlay:document.querySelector('#mariaWalkOverlay').getBoundingClientRect().toJSON(),status:document.querySelector('#mariaWalkProgress').textContent,img:document.querySelector('#mariaNativeRecordedAnimation').naturalWidth})"),ext,tts,err,flush=True);raise
  finally:c.close();b.close()
 # The native animated asset can fail independently; canvas keeps moving
 # with elapsed-time decimation even under 1.1s setTimeout/1.4s rAF clocks.
 b,c,p,ext,tts,err,flags=open_site(pw,"webkit",True)
 try:
  p.wait_for_function("window.mariaRecordedWalkDiagnostics?.fallbackCause==='animated-image-unavailable' && window.mariaRecordedWalkDiagnostics.skippedFrames>0",timeout=30000)
  assert flags["count"]>=1
  d=p.evaluate("window.mariaRecordedWalkDiagnostics")
  assert d["framesDrawn"]>=2 and d["lastFrame"]>d["framesDrawn"]
  no_external(ext,tts,err);print("NATIVE_MOTION_BLOCKED_IMAGE_DECIMATION_PASS",json.dumps(d,ensure_ascii=False),flush=True)
 finally:c.close();b.close()
server.shutdown()
