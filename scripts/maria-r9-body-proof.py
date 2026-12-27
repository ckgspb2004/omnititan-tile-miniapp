import json,time,os
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from PIL import Image
from playwright.sync_api import sync_playwright
import numpy as np
out=Path("r9-proof");out.mkdir(exist_ok=True)
handler=partial(SimpleHTTPRequestHandler,directory=os.environ["GITHUB_WORKSPACE"])
server=ThreadingHTTPServer(("127.0.0.1",0),handler)
Thread(target=server.serve_forever,daemon=True).start()
origin=f"http://127.0.0.1:{server.server_port}"
def open_site(pw,engine,missing=False):
 browser=getattr(pw,engine).launch(headless=True)
 options={"viewport":{"width":390,"height":844},"device_scale_factor":3,"has_touch":True,"is_mobile":True} if engine=="webkit" else {"viewport":{"width":1400,"height":1000}}
 ctx=browser.new_context(**options); ext=[];tts=[];body=[];errors=[];blocked=[]
 def route(r):
  url=r.request.url
  if "/api/maria/speech" in url:tts.append(url);r.abort()
  elif url.startswith(origin+"/") or url.startswith("blob:"+origin+"/"):
   if "/assets/maria-live/vendor/callable/js/web.js" in url:r.abort()
   elif "/assets/maria-body-proof/" in url:
    body.append(url)
    if missing and url.endswith("/background.png"):blocked.append(url);r.abort()
    else:r.continue_()
   else:r.continue_()
  else:ext.append(url);r.abort()
 ctx.route("**/*",route)
 page=ctx.new_page();page.on("pageerror",lambda e:errors.append(str(e)))
 page.goto(origin+"/maria.html?v=20261227-body-r1",wait_until="domcontentloaded")
 page.wait_for_function("document.querySelector('#catalogCountTop').textContent.startsWith('193')",timeout=45000)
 assert page.locator("#localVoice").get_attribute("aria-pressed")=="true";assert not body
 assert page.locator("#mariaBodyCanvas").count()==0
 return browser,ctx,page,ext,tts,body,errors,blocked
def voice(page):
 page.wait_for_function("window.mariaLocalVoiceDiagnostics?.samples>24000 && window.mariaLiveDiagnostics?.stats.basicSignalFrames>3 && window.mariaLiveDiagnostics?.stats.basicJawMax>.045 && document.querySelector('#mariaLiveCanvas')?.dataset.mode==='basic' && document.querySelector('#voiceStatus').textContent.includes('новым голосом')",timeout=60000)
 d=page.evaluate("({voice:window.mariaLocalVoiceDiagnostics,stats:window.mariaLiveDiagnostics.stats,status:document.querySelector('#voiceStatus').textContent})")
 assert d["voice"]["engine"]=="tiny-voca-ru" and d["voice"]["sampleRate"]==24000
 assert d["stats"]["basicEnergyMax"]>0.012
 return d
def ask(p,text):
 p.locator("#chatQuestion").fill(text);p.locator("#sendQuestion").click()
 p.locator("#portraitStage").scroll_into_view_if_needed()
def image(p,name):
 q=out/name;p.locator("#mariaPortraitBox").screenshot(path=str(q));return np.asarray(Image.open(q).convert("RGB"))
def changed_body(a,b):
 assert a.shape==b.shape,(a.shape,b.shape)
 # Chromium element screenshots can round a fractional scroll offset to a
 # different physical pixel. Register ONLY against the immutable showroom
 # strip; never use the moving body to estimate alignment.
 h,w=a.shape[:2]; y0,y1=int(h*.22),int(h*.84); x0,x1=int(w*.035),int(w*.11)
 anchor=a[y0:y1,x0:x1].astype(np.int16)
 offsets=[]
 for dy in range(-3,4):
  for dx in range(-3,4):
   candidate=b[y0+dy:y1+dy,x0+dx:x1+dx].astype(np.int16)
   offsets.append((int(np.abs(anchor-candidate).sum()),abs(dx)+abs(dy),dx,dy))
 loss,_,dx,dy=min(offsets);assert loss==0,("BACKGROUND_REGISTRATION",loss,dx,dy)
 y0,y1=int(h*.36),int(h*.91);x0,x1=int(w*.12),int(w*.88)
 return int(np.any(a[y0:y1,x0:x1]!=b[y0+dy:y1+dy,x0+dx:x1+dx],axis=2).sum())
def status(p,txt,timeout=12000):
 p.wait_for_function("(s)=>document.querySelector('#bodyStatus').textContent.includes(s)",arg=txt,timeout=timeout)
with sync_playwright() as pw:
 for engine in ["webkit","chromium"]:
  b,c,p,ext,tts,body,err,blocked=open_site(pw,engine)
  try:
   p.locator("#portraitMode").click();p.locator("#portraitStage").scroll_into_view_if_needed()
   status(p,"готова к речи");assert len(body)>=4
   assert p.locator("#mariaBodyCanvas").is_visible()
   p.wait_for_function("document.querySelector('#portraitStage').getBoundingClientRect().height>=380")
   neutral=image(p,f"{engine}-neutral.png")
   ask(p,"Здравствуйте!");stats=voice(p);status(p,"движется во время речи")
   p.locator("#portraitStage").scroll_into_view_if_needed();p.wait_for_timeout(550)
   assert p.locator("#mariaBodyCanvas").is_visible()
   motion=image(p,f"{engine}-voice-body-face.png")
   changes=changed_body(neutral,motion);assert changes>1000,changes
   # Closeup toggle stops and releases body but keeps active facial layer.
   p.evaluate("document.querySelector('#portraitMode').click()")
   assert p.locator("#mariaBodyCanvas").count()==0;assert p.locator("#mariaLiveCanvas").count()==1
   p.evaluate("document.querySelector('#portraitMode').click()")
   p.locator("#portraitStage").scroll_into_view_if_needed()
   p.wait_for_function("!!window.mariaBodyDiagnostics",timeout=12000)
   p.evaluate("document.querySelector('#toggleVoice').click()")
   p.wait_for_function("document.querySelector('#voiceStatus').textContent.includes('остановлена')",timeout=4000)
   status(p,"готова к речи");p.wait_for_timeout(200)
   stopped=image(p,f"{engine}-stopped.png")
   stopped_changes=changed_body(neutral,stopped);assert stopped_changes==0,stopped_changes
   assert p.locator("#mariaLiveCanvas").get_attribute("data-mode")=="idle"
   assert not ext and not tts and not err,(ext,tts,err)
   print("REAL_LOCAL_VOICE_FACE_BODY_PASS",engine,json.dumps({"body_pixels_changed":changes,"body_pixels_after_stop":stopped_changes,"signal":stats["stats"]["basicSignalFrames"],"jaw":stats["stats"]["basicJawMax"],"sample_rate":stats["voice"]["sampleRate"],"no_external":True,"toggle_release":True}),flush=True)
  except Exception:
   p.screenshot(path=str(out/f"{engine}-failure.png"))
   print("BODY_DIAGNOSTIC",engine,p.evaluate("({voice:window.mariaLocalVoiceDiagnostics||null,stats:window.mariaLiveDiagnostics?.stats||null,body:document.querySelector('#bodyStatus').textContent,status:document.querySelector('#voiceStatus').textContent,full:document.querySelector('#mariaPortraitBox').className,stage:document.querySelector('#portraitStage').getBoundingClientRect().toJSON()})"),ext,tts,err,flush=True)
   raise
  finally:c.close();b.close()
  b,c,p,ext,tts,body,err,blocked=open_site(pw,engine,True)
  try:
   p.locator("#portraitMode").click();status(p,"движения недоступны")
   assert p.locator("#mariaBodyCanvas").count()==0 and p.locator("#mariaPortrait").is_visible() and blocked
   ask(p,"Спасибо!");stats=voice(p)
   assert p.locator("#mariaLiveCanvas").is_visible()
   assert p.locator("#bodyStatus").inner_text().endswith("движения недоступны")
   assert not ext and not tts and not err,(ext,tts,err)
   image(p,f"{engine}-missing-body-face-voice.png")
   p.evaluate("document.querySelector('#toggleVoice').click()")
   print("MISSING_BODY_PRESERVES_REAL_LOCAL_VOICE_FACE_PASS",engine,flush=True)
  finally:c.close();b.close()
server.shutdown()
