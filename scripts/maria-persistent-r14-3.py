import json,os,time,hashlib
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
out=Path("presence-proof");out.mkdir(exist_ok=True)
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
 p.goto(origin+"/maria.html?v=20261227-presence-r1",wait_until="domcontentloaded")
 p.wait_for_function("mariaApp.state.products.length===193 && mariaApp.state.welcomeShown && mariaApp.state.shortlist.length===3 && document.querySelectorAll('#mariaQuickCards .maria-quick-tile').length===3",timeout=45000)
 return b,c,p,ext,tts,err,flags,video
def diag(p):return p.evaluate("window.mariaRecordedWalkDiagnostics||null")
def cycles(p,n):
 p.wait_for_function("(n)=>window.mariaPresenceDiagnostics.completedCycles>=n",arg=n,timeout=40000)
 return p.evaluate("window.mariaPresenceDiagnostics")
def actual_motion(p):
 p.wait_for_function("window.mariaRecordedWalkDiagnostics?.persistent && (window.mariaRecordedWalkDiagnostics.framesDrawn>3 || window.mariaRecordedWalkDiagnostics.nativeLast>.12)",timeout=25000)
 assert p.locator("#mariaWalkOverlay").is_visible()
 return diag(p)
def pixels(p):
 return p.evaluate("""()=>{const d=window.mariaRecordedWalkDiagnostics,src=d.mode==="recorded-frames"?document.querySelector('#mariaRecordedFrames'):document.querySelector('#mariaIntroVideo'),c=document.createElement('canvas');c.width=96;c.height=140;c.getContext('2d').drawImage(src,0,0,96,140);return c.toDataURL()}""")
def voice(p,n,fragment):
 p.wait_for_function("(n)=>window.__spoken.length>=n && mariaApp.state.speaking && window.mariaLocalVoiceDiagnostics?.samples>24000",arg=n,timeout=60000)
 assert fragment.lower() in p.evaluate("window.__spoken.at(-1)").lower()
 assert p.evaluate("window.mariaLocalVoiceDiagnostics.engine")=="tiny-voca-ru"
def no_external(ext,tts,err):assert not ext and not tts and not err,(ext,tts,err)
with sync_playwright() as pw:
 for engine in ["webkit","chromium"]:
  b,c,p,ext,tts,err,flags,video=open_site(pw,engine)
  try:
   d=actual_motion(p);assert d["inline"] and p.locator("#mariaWalkOverlay").get_attribute("aria-modal") is None
   assert p.evaluate("window.__spoken.length")==0
   assert p.locator("#mariaQuickOffer").is_visible() and p.locator("#chatLog .from-maria").count()==1
   assert p.evaluate("mariaApp.state.selected.floor===null && mariaApp.state.selected.wall===null")
   a=cycles(p,2);assert a["enabled"] and a["completedCycles"]>=2
   p.wait_for_function("window.mariaRecordedWalkDiagnostics?.sequence>=3 && !window.mariaRecordedWalkDiagnostics.complete && ((window.mariaRecordedWalkDiagnostics.framesDrawn>=10 && window.mariaRecordedWalkDiagnostics.framesDrawn<40)||(window.mariaRecordedWalkDiagnostics.nativeLast>.4&&window.mariaRecordedWalkDiagnostics.nativeLast<1.8))",timeout=20000)
   seq=diag(p)["sequence"];x=pixels(p)
   p.wait_for_function("(seq)=>window.mariaRecordedWalkDiagnostics.sequence===seq && (window.mariaRecordedWalkDiagnostics.framesDrawn>=75||window.mariaRecordedWalkDiagnostics.nativeLast>3.0)",arg=seq,timeout=8000)
   y=pixels(p);assert x!=y
   p.screenshot(path=str(out/f"{engine}-idle-persistent-movement.png"))
   rect=p.locator("#mariaWalkOverlay").bounding_box();assert rect and rect["y"]<p.evaluate("innerHeight") and rect["y"]+rect["height"]>0
   p.locator("#mariaQuickVoice").click();voice(p,1,"шестьсот на шестьсот миллиметров")
   assert p.evaluate("window.mariaPresenceDiagnostics.enabled") and p.locator("#mariaWalkOverlay").is_visible()
   assert "голос отдельно" in p.locator("#avatarStatus").inner_text()
   seen=p.evaluate("window.mariaPresenceDiagnostics.completedCycles")
   cycles(p,seen+1)
   assert p.evaluate("mariaApp.state.speaking") and p.locator("#mariaWalkOverlay").is_visible()
   p.screenshot(path=str(out/f"{engine}-voice-and-recorded-movement.png"))
   p.evaluate("mariaApp.stopSpeech()");assert p.evaluate("window.mariaPresenceDiagnostics.enabled")
   p.locator("#catalogSearch").fill("Медан")
   p.wait_for_function("document.querySelectorAll('#products .tile-card').length===2 && !document.querySelector('#mariaBrowseHint').hidden")
   hint=p.locator("#mariaBrowseHint").inner_text();names=p.evaluate("mariaApp.state.filtered.map(x=>x.name)")
   assert any(n in hint for n in names) and "Предлагаю" in hint
   if engine=="webkit":p.wait_for_function("document.querySelector('#mariaWalkOverlay').classList.contains('is-mini')",timeout=10000)
   rect=p.locator("#mariaWalkOverlay").bounding_box();assert rect and rect["y"]<p.evaluate("innerHeight") and rect["y"]+rect["height"]>0
   if engine=="webkit":assert rect["y"]>=0 and rect["y"]+rect["height"]<=p.evaluate("innerHeight")+2
   p.screenshot(path=str(out/f"{engine}-browse-context-visible-motion.png"))
   voice(p,2,"Medan");p.locator("#products .tile-card").first.locator("button").click()
   assert p.evaluate("!!mariaApp.state.selected.floor && window.mariaPresenceDiagnostics.enabled") and p.locator("#roomSection").evaluate("(x)=>x.classList.contains('active')")
   p.locator("#mariaWalkSkip").click()
   assert not p.evaluate("window.mariaPresenceDiagnostics.enabled") and not p.locator("#mariaWalkOverlay").is_visible()
   paused=p.evaluate("window.mariaPresenceDiagnostics.completedCycles");p.wait_for_timeout(600)
   assert p.evaluate("window.mariaPresenceDiagnostics.completedCycles")==paused
   p.locator("#playIntro").click();cycles(p,paused+1);assert p.evaluate("window.mariaPresenceDiagnostics.enabled")
   no_external(ext,tts,err)
   row={"engine":engine,"idle_cycles":a["completedCycles"],"changed_actual_pixels":hashlib.sha256(x.encode()).hexdigest()!=hashlib.sha256(y.encode()).hexdigest(),"voice_and_recorded_motion":True,"browse_hint":hint,"mini_viewport":rect,"selected":p.evaluate("mariaApp.state.selected.floor.name"),"stop_restart":True,"catalogue":193,"no_external":True}
   (out/f"{engine}.json").write_text(json.dumps(row,ensure_ascii=False,indent=2));print("PERSISTENT_R14_3_REAL_PASS",json.dumps(row,ensure_ascii=False),flush=True)
  except Exception:
   p.screenshot(path=str(out/f"{engine}-failure.png"));print("PERSISTENT_DIAG",engine,diag(p),p.evaluate("({presence:window.mariaPresenceDiagnostics,spoken:window.__spoken,voice:mariaApp.state.voiceEnabled,speaking:mariaApp.state.speaking,status:document.querySelector('#voiceStatus').textContent,walk:document.querySelector('#mariaWalkProgress').textContent,overlay:document.querySelector('#mariaWalkOverlay').getBoundingClientRect().toJSON()})"),ext,tts,err,flush=True);raise
  finally:c.close();b.close()
 b,c,p,ext,tts,err,flags,video=open_site(pw,"webkit",reject)
 try:
  a=cycles(p,2);d=diag(p);assert a["enabled"] and d["fallbackCause"]=="recorded-repeat"
  no_external(ext,tts,err);print("PERSISTENT_R14_3_REJECT_REPEAT_PASS",json.dumps({"presence":a,"recording":d},ensure_ascii=False),flush=True)
 finally:c.close();b.close()
 b,c,p,ext,tts,err,flags,video=open_site(pw,"chromium",stall)
 try:
  actual_motion(p);d=diag(p);assert d["fallbackCause"]=="native-stall" and d["fallbackAtMs"]<3000,d;cycles(p,2)
  no_external(ext,tts,err);print("PERSISTENT_R14_3_STALL_REPEAT_PASS",json.dumps(d,ensure_ascii=False),flush=True)
 finally:c.close();b.close()
 b,c,p,ext,tts,err,flags,video=open_site(pw,"webkit",reject,True)
 try:
  p.wait_for_function("window.mariaRecordedWalkDiagnostics?.reason==='error'",timeout=18000)
  assert not p.evaluate("window.mariaPresenceDiagnostics.enabled") and p.locator("#mariaQuickOffer").is_visible()
  assert "не загрузилась" in p.locator("#mariaQuickMotionStatus").inner_text()
  blocked=flags["blocked"];p.wait_for_timeout(1000);assert flags["blocked"]==blocked
  flags["block"]=False;p.locator("#mariaQuickMotion").click();cycles(p,1)
  no_external(ext,tts,err);print("PERSISTENT_R14_3_BLOCKED_RETRY_PASS",flush=True)
 finally:c.close();b.close()
 b,c,p,ext,tts,err,flags,video=open_site(pw,"webkit",reject,reduced=True)
 try:
  assert not p.evaluate("window.mariaPresenceDiagnostics.enabled") and diag(p) is None and not video
  assert "Автодвижение отключено" in p.locator("#mariaQuickMotionStatus").inner_text()
  p.locator("#mariaQuickMotion").click();cycles(p,1);p.locator("#mariaWalkSkip").click()
  assert not p.evaluate("window.mariaPresenceDiagnostics.enabled")
  no_external(ext,tts,err);print("PERSISTENT_R14_3_REDUCED_OPT_IN_PASS",flush=True)
 finally:c.close();b.close()
server.shutdown()
