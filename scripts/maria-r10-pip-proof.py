import json,time,os
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
from PIL import Image
import numpy as np
out=Path("r10-proof");out.mkdir(exist_ok=True)
handler=partial(SimpleHTTPRequestHandler,directory=os.environ["GITHUB_WORKSPACE"])
server=ThreadingHTTPServer(("127.0.0.1",0),handler)
Thread(target=server.serve_forever,daemon=True).start()
origin=f"http://127.0.0.1:{server.server_port}"
with sync_playwright() as pw:
 for engine in ("webkit","chromium"):
  browser=getattr(pw,engine).launch(headless=True)
  options={"viewport":{"width":390,"height":730},"device_scale_factor":3,"has_touch":True,"is_mobile":True} if engine=="webkit" else {"viewport":{"width":390,"height":730},"device_scale_factor":2,"has_touch":True,"is_mobile":True}
  context=browser.new_context(**options);external=[];tts=[];errors=[]
  def route(r):
   url=r.request.url
   if "/api/maria/speech" in url:tts.append(url);r.abort()
   elif url.startswith(origin+"/") or url.startswith("blob:"+origin+"/"):r.continue_()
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
   # Closeup is now only a real explicit user selection; capture natural restrained mouth during same speech.
   p.evaluate("document.querySelector('#portraitMode').click()")
   p.wait_for_function("document.querySelector('#mariaPortraitBox').classList.contains('is-pip') && !document.querySelector('#mariaPortraitBox').classList.contains('show-full')")
   for i in range(3):
    p.locator("#mariaPortraitBox").screenshot(path=str(out/f"{engine}-close-up-{i}.png"));p.wait_for_timeout(120)
   stats=p.evaluate("window.mariaLiveDiagnostics.stats");assert stats["basicJawMax"]<=.321 and stats["basicJawMax"]>.04,stats["basicJawMax"]
   assert stats["basicSignalFrames"]>3 and stats["basicEnergyMax"]>.012
   p.evaluate("document.querySelector('#toggleVoice').click()")
   p.wait_for_function("document.querySelector('#voiceStatus').textContent.includes('остановлена')")
   assert not external and not tts and not errors,(external,tts,errors)
   print("MOBILE_FULL_PIP_ACTUAL_VOICE_AND_VISIBLE_BODY_PASS",engine,json.dumps({"sizes":sizes,"bodyPixelsChanged":delta,"basicJawMax":stats["basicJawMax"],"signalFrames":stats["basicSignalFrames"],"noExternal":True}),flush=True)
  except Exception:
   p.screenshot(path=str(out/f"{engine}-failure.png"))
   print("R10_DIAGNOSTIC",engine,p.evaluate("({voice:window.mariaLocalVoiceDiagnostics||null,stats:window.mariaLiveDiagnostics?.stats||null,body:document.querySelector('#bodyStatus').textContent,status:document.querySelector('#voiceStatus').textContent,box:document.querySelector('#mariaPortraitBox').className,stage:document.querySelector('#portraitStage').getBoundingClientRect().toJSON()})"),external,tts,errors,flush=True)
   raise
  finally:context.close();browser.close()
server.shutdown()
