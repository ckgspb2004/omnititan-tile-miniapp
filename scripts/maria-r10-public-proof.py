import json,time,os,hashlib,urllib.request
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np
out=Path("r10-public-proof");out.mkdir(exist_ok=True)
origin="https://ckgspb2004.github.io/omnititan-tile-miniapp"
expected=[["maria.js","faf6f83f5a754201d45dba8cb7f3e069170f118f"],["maria.css","f70f71b6c68b8b535209a4f42767fde06d1e84ad"],["maria.html","17425ef7e8460c83f0e3fedd2bac8ba8205ec441"],["index.html","7d7e79792d89bef09ffef9c00ccfc1ff268a0857"],["assets/maria-live/live.js","f388e4dd36720c1719e53197419289a6abaebcdf"],["assets/maria-body-proof/body.js","5321bdbff2a358282e0f3b23e206941e45d63c1d"]]
def published():
 for path,sha in expected:
  try:
   req=urllib.request.Request(origin+"/"+path+"?v=20261227-pip-r2",headers={"Cache-Control":"no-cache","User-Agent":"Maria-Public-Proof"})
   with urllib.request.urlopen(req,timeout=15) as r:
    if r.status!=200:return False
    data=r.read()
   actual=hashlib.sha1(b"blob "+str(len(data)).encode()+bytes([0])+data).hexdigest()
   if actual!=sha:print("PUBLIC_WAIT_HASH",path,actual,sha,flush=True);return False
  except Exception as e:print("PUBLIC_WAIT",path,type(e).__name__,flush=True);return False
 return True
deadline=time.monotonic()+180
while not published():
 if time.monotonic()>deadline:raise RuntimeError("PUBLIC_VERSION_NOT_YET_EXACT")
 time.sleep(8)
print("PUBLIC_RUNTIME_EXACT_SIX_BLOBS_PASS",json.dumps(expected),flush=True)
with sync_playwright() as pw:
 for engine in ("webkit",):
  browser=getattr(pw,engine).launch(headless=True)
  options={"viewport":{"width":390,"height":730},"device_scale_factor":3,"has_touch":True,"is_mobile":True} if engine=="webkit" else {"viewport":{"width":390,"height":730},"device_scale_factor":2,"has_touch":True,"is_mobile":True}
  context=browser.new_context(**options);external=[];tts=[];errors=[]
  def route(r):
   url=r.request.url
   if "/api/maria/speech" in url:tts.append(url);r.abort()
   elif url.startswith(origin+"/") or url.startswith("blob:https://ckgspb2004.github.io/"):r.continue_()
   else:external.append(url);r.abort()
  context.route("**/*",route)
  p=context.new_page();p.on("pageerror",lambda e:errors.append(str(e)))
  try:
   p.goto(origin+"/maria.html?v=20261227-pip-r2",wait_until="domcontentloaded")
   p.wait_for_function("document.querySelector('#catalogCountTop').textContent.startsWith('193')",timeout=45000)
   p.locator("#portraitMode").click();p.wait_for_function("!!window.mariaBodyDiagnostics",timeout=20000)
   p.locator("#chatQuestion").fill("Здравствуйте!");p.locator("#sendQuestion").click()
   # Reproduce owner screenshot: question composer is in view, full portrait stage is offstage.
   p.evaluate("""()=>{const stage=document.querySelector('#portraitStage');window.scrollTo(0,window.scrollY+stage.getBoundingClientRect().bottom+40)}""")
   p.wait_for_function("window.mariaLocalVoiceDiagnostics?.engine==='tiny-voca-ru' && window.mariaLiveDiagnostics?.stats.basicSignalFrames>3 && document.querySelector('#mariaLiveCanvas')?.dataset.mode==='basic' && document.querySelector('#mariaPortraitBox').classList.contains('is-pip')",timeout=60000)
   p.wait_for_function("document.querySelector('#bodyStatus').textContent.includes('движется')",timeout=5000)
   sizes=p.evaluate("""()=>{let b=document.querySelector('#mariaPortraitBox'),c=document.querySelector('#mariaBodyCanvas'),h=document.querySelector('#mariaLiveCanvas');let r=b.getBoundingClientRect(),s=c.getBoundingClientRect(),t=h.getBoundingClientRect();return {box:[r.width,r.height],body:[s.width,s.height],head:[t.width,t.height],objectFit:getComputedStyle(c).objectFit,headFit:getComputedStyle(h).objectFit,display:getComputedStyle(c).display,full:b.classList.contains('show-full'),pip:b.classList.contains('is-pip')}}""")
   assert sizes["full"] and sizes["pip"] and sizes["display"]!="none" and sizes["objectFit"]=="contain" and sizes["headFit"]=="contain"
   assert sizes["box"][0]>=175 and sizes["box"][1]>=250 and sizes["box"][1]>sizes["box"][0]*1.40,sizes
   assert abs(sizes["body"][0]-sizes["box"][0])<3 and abs(sizes["head"][0]-sizes["box"][0])<3,sizes
   p.screenshot(path=str(out/f"{engine}-mobile-actual.png"))
   # Detect visible body motion in the actual offstage floating portrait, below face and above sound bar.
   a=out/f"{engine}-full-pip-a.png";b=out/f"{engine}-full-pip-b.png"
   p.locator("#mariaPortraitBox").screenshot(path=str(a));p.wait_for_timeout(650);p.locator("#mariaPortraitBox").screenshot(path=str(b))
   aa=np.asarray(Image.open(a).convert("RGB"));bb=np.asarray(Image.open(b).convert("RGB"));assert aa.shape==bb.shape
   h,w=aa.shape[:2]; delta=int(np.any(aa[int(.33*h):int(.93*h),int(.16*w):int(.83*w)]!=bb[int(.33*h):int(.93*h),int(.16*w):int(.83*w)],axis=2).sum());assert delta>1500,delta
   # Record consecutive genuine browser viewport frames during the already-playing local speech.
   # No synthetic video or music; actual frame times are retained.
   frames=[];times=[]
   for i in range(16):
    if not p.evaluate("window.mariaApp.state.speaking"):break
    stamp=time.monotonic()
    raw=p.screenshot(scale="css")
    from io import BytesIO
    frames.append(Image.open(BytesIO(raw)).convert("RGB"));times.append(stamp)
    if len(times)>1 and times[-1]-times[0]>=2.4:break
    p.wait_for_timeout(100)
   if len(times)>1:
    duration=times[-1]-times[0];assert len(frames)>=6 and duration>=1.8,(len(frames),duration)
    delays=[max(30,round((times[j+1]-times[j])*1000)) for j in range(len(times)-1)];delays.append(delays[-1])
    frames[0].save(out/"webkit-public-consecutive-frames.gif",save_all=True,append_images=frames[1:],duration=delays,loop=1,disposal=2)
    print("PUBLIC_ACTUAL_CONSECUTIVE_VIEWPORT_FRAMES",len(frames),round(duration,3),flush=True)
   else:raise RuntimeError("PUBLIC_SPEECH_FRAMES_NOT_CAPTURED")
   stats=p.evaluate("window.mariaLiveDiagnostics.stats");assert stats["basicJawMax"]<=.321 and stats["basicJawMax"]>.04,stats["basicJawMax"]
   assert stats["basicSignalFrames"]>3 and stats["basicEnergyMax"]>.012
   p.evaluate("document.querySelector('#toggleVoice').click()")
   p.wait_for_function("document.querySelector('#voiceStatus').textContent.includes('остановлена')")
   assert not external and not tts and not errors,(external,tts,errors)
   print("PUBLIC_MOBILE_FULL_PIP_ACTUAL_VOICE_AND_VISIBLE_BODY_PASS",engine,json.dumps({"sizes":sizes,"bodyPixelsChanged":delta,"basicJawMax":stats["basicJawMax"],"signalFrames":stats["basicSignalFrames"],"noExternal":True}),flush=True)
  except Exception:
   p.screenshot(path=str(out/f"{engine}-failure.png"))
   print("R10_DIAGNOSTIC",engine,p.evaluate("({voice:window.mariaLocalVoiceDiagnostics||null,stats:window.mariaLiveDiagnostics?.stats||null,body:document.querySelector('#bodyStatus').textContent,status:document.querySelector('#voiceStatus').textContent,box:document.querySelector('#mariaPortraitBox').className,stage:document.querySelector('#portraitStage').getBoundingClientRect().toJSON()})"),external,tts,errors,flush=True)
   raise
  finally:context.close();browser.close()

