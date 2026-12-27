import json,os,time
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
handler=partial(SimpleHTTPRequestHandler,directory=os.environ["GITHUB_WORKSPACE"])
server=ThreadingHTTPServer(("127.0.0.1",0),handler)
Thread(target=server.serve_forever,daemon=True).start()
origin=f"http://127.0.0.1:{server.server_port}"
fixture="assets/maria-approved-walk-20261227.mp4"
assert Path(fixture).is_file(), "SYNTHETIC CONTROL FIXTURE IS REQUIRED"
def opened(pw,engine,missing=False):
 b=getattr(pw,engine).launch(headless=True)
 opts={"viewport":{"width":390,"height":730},"device_scale_factor":2,"has_touch":True,"is_mobile":True} if engine=="webkit" else {"viewport":{"width":1200,"height":900}}
 c=b.new_context(**opts);ext=[];tts=[];walk_requests=[];err=[]
 def route(r):
  u=r.request.url
  if "/api/maria/speech" in u:tts.append(u);r.abort()
  elif u.startswith(origin+"/") or u.startswith("blob:"+origin+"/"):
   if fixture in u:
    walk_requests.append(u)
    if missing:r.abort()
    else:r.continue_()
   elif "/assets/maria-live/vendor/callable/js/web.js" in u:r.abort()
   else:r.continue_()
  else:ext.append(u);r.abort()
 c.route("**/*",route)
 p=c.new_page();p.on("pageerror",lambda e:err.append(str(e)))
 p.goto(origin+"/maria.html?v=20261227-walk-r1",wait_until="domcontentloaded")
 p.wait_for_function("window.mariaApp?.state.products.length===193",timeout=45000)
 assert p.locator("#playIntro").is_visible() and not walk_requests
 assert p.locator("#mariaIntroVideo").get_attribute("src") is None
 return b,c,p,ext,tts,walk_requests,err
def ask(p,text):
 p.locator("#chatQuestion").fill(text);p.locator("#sendQuestion").click()
def playing(p):
 p.wait_for_function("""()=>{let v=document.querySelector('#mariaIntroVideo'),box=document.querySelector('#mariaPortraitBox');return box.classList.contains('video-playing')&&box.classList.contains('show-full')&&!v.paused&&v.currentTime>.08&&v.muted&&!v.loop&&getComputedStyle(v).objectFit==='contain'&&getComputedStyle(document.querySelector('#soundBars')).display==='none'&&!window.mariaApp.state.speaking&&document.querySelector('#avatarStatus').textContent.includes('Записанный ролик')}""",timeout=12000)
def voice(p,prior=0):
 p.wait_for_function("(n)=>window.mariaLocalVoiceDiagnostics?.engine==='tiny-voca-ru'&&window.mariaLiveDiagnostics?.stats.basicSignalFrames>n+3&&window.mariaApp.state.speaking&&!document.querySelector('#mariaPortraitBox').classList.contains('video-playing')&&document.querySelector('#mariaIntroVideo').getAttribute('src')===null",arg=prior,timeout=60000)
 return p.evaluate("window.mariaLiveDiagnostics.stats.basicSignalFrames")
def stop(p):
 p.evaluate("document.querySelector('#toggleVoice').click()");p.wait_for_function("!window.mariaApp.state.speaking",timeout=5000)
with sync_playwright() as pw:
 for engine in ("webkit","chromium"):
  b,c,p,ext,tts,requests,err=opened(pw,engine)
  try:
   ask(p,"Здравствуйте!");playing(p)
   assert p.evaluate("window.mariaApp.state.shortlist.length>=2")
   assert p.locator("#walkStatus").inner_text().startswith("Видеоприветствие")
   assert len(requests)>=1
   if engine=="webkit":
    p.evaluate("window.scrollTo(0,window.scrollY+document.querySelector('#portraitStage').getBoundingClientRect().bottom+25)")
    p.wait_for_function("document.querySelector('#mariaPortraitBox').classList.contains('is-pip')",timeout=3000)
    assert p.evaluate("document.querySelector('#mariaPortraitBox').getBoundingClientRect().height>250")
   first=voice(p);stop(p)
   # Second greeting must not replay the recorded scene automatically.
   before=len(requests);ask(p,"Привет!");
   p.wait_for_function("!document.querySelector('#mariaPortraitBox').classList.contains('video-playing')")
   second=voice(p,first);assert len(requests)==before
   stop(p)
   # Explicit replay is allowed, but the prerecorded clip is still silent and never fabricates live audio.
   p.evaluate("document.querySelector('#playIntro').click()");playing(p);p.evaluate("document.querySelector('#playIntro').click()")
   p.wait_for_function("!document.querySelector('#mariaPortraitBox').classList.contains('video-playing')&&!window.mariaApp.state.speaking",timeout=4000)
   # New question while explicit scene playing cancels current clip and starts only current dialogue.
   p.evaluate("document.querySelector('#playIntro').click()");playing(p)
   ask(p,"Для ванной нужна светлая плитка");third=voice(p,second)
   assert "ванн" in p.evaluate("window.mariaApp.state.lastReply").lower() or len(p.evaluate("window.mariaApp.state.shortlist"))>0
   stop(p)
   assert not ext and not tts and not err,(ext,tts,err)
   print("SYNTHETIC_CONTROL_ONLY_WALK_SEQUENCE_PASS",engine,json.dumps({"catalog":193,"first_greeting_clip":True,"voice_after_end":True,"no_repeat":True,"explicit_replay_skip":True,"new_question_interrupt":True,"real_local_voice_signals":third,"no_external":True}),flush=True)
  except Exception:
   print("R12_CONTROL_DIAGNOSTIC",engine,p.evaluate("({walk:document.querySelector('#walkStatus').textContent,status:document.querySelector('#voiceStatus').textContent,avatar:document.querySelector('#avatarStatus').textContent,box:document.querySelector('#mariaPortraitBox').className,current:document.querySelector('#mariaIntroVideo').currentTime,src:document.querySelector('#mariaIntroVideo').getAttribute('src'),voice:window.mariaLocalVoiceDiagnostics||null,stats:window.mariaLiveDiagnostics?.stats||null,shortlist:window.mariaApp.state.shortlist.length})"),ext,tts,err,flush=True)
   raise
  finally:c.close();b.close()
  b,c,p,ext,tts,requests,err=opened(pw,engine,True)
  try:
   ask(p,"Здравствуйте!");f=voice(p)
   assert len(requests)>=1
   assert "недоступен" in p.locator("#walkStatus").inner_text()
   assert not ext and not tts and not err
   stop(p)
   print("MISSING_APPROVED_WALK_FALLBACK_REAL_VOICE_PASS",engine,f,flush=True)
  finally:c.close();b.close()
server.shutdown()
