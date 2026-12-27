import json,os,time
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
out=Path("motion-proof");out.mkdir(exist_ok=True)
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=os.environ["GITHUB_WORKSPACE"]))
Thread(target=server.serve_forever,daemon=True).start()
origin=f"http://127.0.0.1:{server.server_port}"
init="""window.__spoken=[];const send=Worker.prototype.postMessage;Worker.prototype.postMessage=function(data,...args){if(data?.type==="speak")window.__spoken.push(data.text);return send.call(this,data,...args)};"""
reject="""const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(this.id==="mariaIntroVideo")return Promise.reject(new DOMException("Simulated muted autoplay rejection","NotAllowedError"));return play.call(this)};"""
stall="""const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(this.id==="mariaIntroVideo")return new Promise(()=>{});return play.call(this)};"""
def open_site(pw,engine,mock="",block=False,reduced=False):
 b=getattr(pw,engine).launch(headless=True)
 options={"viewport":{"width":390,"height":844},"device_scale_factor":3,"has_touch":True,"is_mobile":True} if engine=="webkit" else {"viewport":{"width":1400,"height":1000}}
 c=b.new_context(reduced_motion="reduce" if reduced else "no-preference",**options);c.add_init_script(init+mock)
 ext=[];tts=[];err=[];flags={"block":block,"blocked":0};video=[]
 def route(r):
  u=r.request.url
  if "/api/maria/speech" in u:tts.append(u);r.abort()
  elif u.startswith(origin+"/") or u.startswith("blob:"+origin+"/"):
   if "/assets/maria-live/vendor/callable/js/web.js" in u:r.abort()
   elif "maria-approved-walk" in u:
    video.append(u)
    if flags["block"] and u.endswith("/frame-01.webp"):flags["blocked"]+=1;r.abort()
    else:r.continue_()
   else:r.continue_()
  else:ext.append(u);r.abort()
 c.route("**/*",route);p=c.new_page();p.on("pageerror",lambda e:err.append(str(e)))
 p.goto(origin+"/maria.html?v=20261227-motion-r1",wait_until="domcontentloaded")
 p.wait_for_function("mariaApp.state.products.length===193 && mariaApp.state.welcomeShown && mariaApp.state.shortlist.length===3 && document.querySelectorAll('#mariaQuickCards .maria-quick-tile').length===3",timeout=45000)
 return b,c,p,ext,tts,err,flags,video
def diag(p):return p.evaluate("window.mariaRecordedWalkDiagnostics||null")
def complete(p,n):
 p.wait_for_function("(n)=>window.mariaRecordedWalkDiagnostics?.sequence===n && window.mariaRecordedWalkDiagnostics.complete",arg=n,timeout=30000)
 d=diag(p);assert d["nativeLast"]>4 or d["framesDrawn"]==124,d
 return d
def movement(p,n):
 p.wait_for_function("(n)=>window.mariaRecordedWalkDiagnostics?.sequence===n && (window.mariaRecordedWalkDiagnostics.nativeLast>.12 || window.mariaRecordedWalkDiagnostics.framesDrawn>3)",arg=n,timeout=25000)
 return diag(p)
def ask(p,s):p.locator("#chatQuestion").fill(s);p.locator("#sendQuestion").click()
def real_voice(p,n,fragment):
 p.wait_for_function("(n)=>window.__spoken.length>=n && mariaApp.state.speaking && window.mariaLocalVoiceDiagnostics?.samples>24000 && window.mariaLiveDiagnostics?.stats.basicSignalFrames>3",arg=n,timeout=65000)
 assert fragment in p.evaluate("window.__spoken.at(-1)")
 assert p.evaluate("window.mariaLocalVoiceDiagnostics.engine")=="tiny-voca-ru"
def no_external(ext,tts,err):assert not ext and not tts and not err,(ext,tts,err)
with sync_playwright() as pw:
 for engine in ["webkit","chromium"]:
  b,c,p,ext,tts,err,flags,video=open_site(pw,engine)
  try:
   d1=movement(p,1);assert p.locator("#mariaWalkProgress").is_visible()
   assert p.evaluate("window.__spoken.length")==0
   d1=complete(p,1)
   assert p.evaluate("window.__spoken.length")==0 and p.locator("#mariaQuickMotion").is_visible()
   assert "завершено" in p.locator("#mariaQuickMotionStatus").inner_text()
   p.screenshot(path=str(out/f"{engine}-initial-motion-replay.png"))
   p.locator("#mariaQuickVoice").click();real_voice(p,1,"шестьсот на шестьсот миллиметров")
   p.evaluate("mariaApp.stopSpeech()")
   ask(p,"Ещё варианты")
   assert p.locator("#mariaQuickOffer").is_visible() and p.locator("#products .tile-card").count()==3
   d2=movement(p,2);assert d2["inline"] and p.locator("#mariaWalkOverlay").get_attribute("aria-modal") is None
   assert p.locator("#mariaWalkProgress").is_visible() and p.evaluate("window.__spoken.length")==1
   p.locator("#mariaQuickCards .maria-quick-tile").nth(1).click()
   p.wait_for_function("""()=>{const card=document.querySelectorAll('#products .tile-card')[1],r=card.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight&&document.activeElement===card.querySelector('button')}""",timeout=8000)
   assert p.evaluate("mariaApp.state.selected.floor===null && mariaApp.state.selected.wall===null")
   p.screenshot(path=str(out/f"{engine}-new-offer-nonmodal-motion.png"))
   d2=complete(p,2);real_voice(p,2,"миллиметров");p.evaluate("mariaApp.stopSpeech()")
   # A same exact recommendation must not start another recording.
   ask(p,"Покажи плитку AGE ART 1200х200");d3=complete(p,3);real_voice(p,3,"тысяча двести на двести миллиметров");p.evaluate("mariaApp.stopSpeech()")
   ask(p,"Покажи плитку AGE ART 1200х200");assert diag(p)["sequence"]==3 and not p.locator("#mariaWalkOverlay").is_visible();real_voice(p,4,"тысяча двести на двести миллиметров");p.evaluate("mariaApp.stopSpeech()")
   # A further different offer keeps the card actionable while the clip runs.
   ask(p,"Хочу светлую плитку 1200х600, любой бренд");d4=movement(p,4)
   assert d4["inline"] and p.locator("#products .tile-card").count()>=2
   p.locator("#products .tile-card").first.locator("button").click()
   assert p.evaluate("!!mariaApp.state.selected.floor") and p.locator("#roomSection").evaluate("(x)=>x.classList.contains('active')")
   assert diag(p)["reason"]=="cancel" and not p.locator("#mariaWalkOverlay").is_visible()
   p.evaluate("mariaApp.stopSpeech()")
   no_external(ext,tts,err)
   row={"engine":engine,"initial":d1,"next_offer":d2,"same_offer_no_repeat":True,"new_offer_interrupted_by_real_card":diag(p),"normal_voice":True,"no_external":True,"catalogue":193,"selected":p.evaluate("mariaApp.state.selected.floor.name")}
   (out/f"{engine}.json").write_text(json.dumps(row,ensure_ascii=False,indent=2));print("MOTION_R14_2_NORMAL_PASS",json.dumps(row,ensure_ascii=False),flush=True)
  except Exception:
   p.screenshot(path=str(out/f"{engine}-failure.png"));print("MOTION_DIAG",engine,diag(p),p.evaluate("({status:document.querySelector('#mariaWalkProgress').textContent,spoken:window.__spoken,offer:mariaApp.state.shortlist,voice:window.mariaLocalVoiceDiagnostics||null})"),ext,tts,err,flush=True);raise
  finally:c.close();b.close()
 # Browser-policy rejection: actual decoded frames, and explicit replay same clip.
 b,c,p,ext,tts,err,flags,video=open_site(pw,"webkit",reject)
 try:
  d=complete(p,1);assert d["fallbackCause"]=="play-rejected" and d["framesDrawn"]==124
  assert p.locator("#mariaQuickMotion").inner_text().endswith("Повторить движение")
  p.locator("#mariaQuickMotion").click();r=complete(p,2);assert r["inline"] and r["framesDrawn"]==124
  assert p.locator("#chatLog .from-maria").count()==1 and p.evaluate("window.__spoken.length")==0
  no_external(ext,tts,err)
  print("MOTION_R14_2_AUTOPLAY_REJECT_AND_REPLAY_PASS",json.dumps({"initial":d,"replay":r},ensure_ascii=False),flush=True)
 finally:c.close();b.close()
 # Native play promise never settles/stalls. Watchdog starts actual frames promptly.
 b,c,p,ext,tts,err,flags,video=open_site(pw,"chromium",stall)
 try:
  d=complete(p,1);assert d["fallbackCause"]=="native-stall" and d["fallbackAtMs"]<3000 and d["framesDrawn"]==124,d
  no_external(ext,tts,err);print("MOTION_R14_2_STALLED_PROMISE_PASS",json.dumps(d,ensure_ascii=False),flush=True)
 finally:c.close();b.close()
 # Network failure of first recorded sheet should leave actual offers usable;
 # exact same authorized recorded clip can be retried after recovery.
 b,c,p,ext,tts,err,flags,video=open_site(pw,"webkit",reject,True)
 try:
  p.wait_for_function("window.mariaRecordedWalkDiagnostics?.reason==='error'",timeout=18000)
  assert not p.locator("#mariaWalkOverlay").is_visible() and p.locator("#mariaQuickOffer").is_visible() and flags["blocked"]>=1
  assert "не загрузилась" in p.locator("#mariaQuickMotionStatus").inner_text()
  assert p.locator("#mariaQuickCards .maria-quick-tile").count()==3
  flags["block"]=False;p.locator("#mariaQuickMotion").click();d=complete(p,2);assert d["framesDrawn"]==124
  no_external(ext,tts,err);print("MOTION_R14_2_BLOCKED_FRAME_RETRY_PASS",json.dumps(d,ensure_ascii=False),flush=True)
 finally:c.close();b.close()
 # Respect reduced motion automatically; explicit owner/customer gesture still works.
 b,c,p,ext,tts,err,flags,video=open_site(pw,"webkit",reject,reduced=True)
 try:
  assert diag(p) is None and not video and not p.locator("#mariaWalkOverlay").is_visible()
  assert "Автодвижение отключено" in p.locator("#mariaQuickMotionStatus").inner_text()
  p.locator("#mariaQuickMotion").click();d=complete(p,1);assert d["inline"] and d["framesDrawn"]==124
  no_external(ext,tts,err);print("MOTION_R14_2_REDUCED_MOTION_EXPLICIT_PASS",json.dumps(d,ensure_ascii=False),flush=True)
 finally:c.close();b.close()
server.shutdown()
