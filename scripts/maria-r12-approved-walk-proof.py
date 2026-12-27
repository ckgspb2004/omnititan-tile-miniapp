import json,os,time,hashlib
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
class RangeHandler(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path.split("?")[0]=="/assets/maria-approved-walk-browser-20261227.webm":
   raw=Path(self.translate_path(self.path)).read_bytes()
   n=len(raw);rg=self.headers.get("Range")
   start=0;end=n-1
   if rg and rg.startswith("bytes="):
    a,b=rg[6:].split("-",1);start=int(a) if a else max(0,n-int(b));end=min(n-1,int(b)) if a and b else n-1
    self.send_response(206);self.send_header("Content-Range",f"bytes {start}-{end}/{n}")
   else:self.send_response(200)
   self.send_header("Accept-Ranges","bytes");self.send_header("Content-Type","video/webm");self.send_header("Content-Length",str(end-start+1));self.end_headers()
   try:self.wfile.write(raw[start:end+1])
   except (BrokenPipeError,ConnectionResetError):pass
   return
  return super().do_GET()
handler=partial(RangeHandler,directory=os.environ["GITHUB_WORKSPACE"])
server=ThreadingHTTPServer(("127.0.0.1",0),handler)
Thread(target=server.serve_forever,daemon=True).start()
origin=f"http://127.0.0.1:{server.server_port}"
fixture="assets/maria-approved-walk-browser-20261227.webm"
data=Path(fixture).read_bytes();assert len(data)==591339 and hashlib.sha256(data).hexdigest()=="405078b4c2489a17fb42d3cf56b7572e1f5089899cc43a418b61d2caed1c95a3" and data[:4].hex()=="1a45dfa3", "EXACT APPROVED WALK SHA REQUIRED"
assert hashlib.sha256(Path("assets/maria-approved-walk-20261227.mp4").read_bytes()).hexdigest()=="e7d444834fb10429f20598d48f41f1d3865f9aca308e0cf7c6a7ee864e9e35f4"
out=Path("r12-approved-proof");out.mkdir(exist_ok=True)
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
   media=p.evaluate("""()=>{const v=document.querySelector('#mariaIntroVideo');return {width:v.videoWidth,height:v.videoHeight,duration:v.duration,muted:v.muted,loop:v.loop,current:v.currentTime,src:v.currentSrc}}""")
   assert media["width"]==576 and media["height"]==840 and 5.1<=media["duration"]<=5.2 and media["muted"] and not media["loop"],media
   if engine=="webkit":
    p.evaluate("window.scrollTo(0,window.scrollY+document.querySelector('#portraitStage').getBoundingClientRect().bottom+25)")
    p.wait_for_function("document.querySelector('#mariaPortraitBox').classList.contains('is-pip')",timeout=3000)
    assert p.evaluate("document.querySelector('#mariaPortraitBox').getBoundingClientRect().height>250")
   p.wait_for_function("document.querySelector('#mariaIntroVideo').currentTime>.6",timeout=4000)
   p.screenshot(path=str(out/f"{engine}-actual-approved-walk-start.png"))
   p.wait_for_function("document.querySelector('#mariaIntroVideo').currentTime>2.7",timeout=5000)
   assert not p.evaluate("window.mariaApp.state.speaking")
   p.screenshot(path=str(out/f"{engine}-actual-approved-walk-palm.png"))
   first=voice(p)
   assert p.locator("#walkStatus").inner_text()=="Видеоприветствие завершено"
   p.screenshot(path=str(out/f"{engine}-actual-interactive-voice-after.png"));stop(p)
   # The explicit natural show command reuses the approved clip, not a new model call.
   ask(p,"Покажи как ты ходишь");playing(p)
   assert p.evaluate("window.mariaApp.state.lastReply.includes('записанную сцену')")
   p.evaluate("document.querySelector('#playIntro').click()")
   p.wait_for_function("!document.querySelector('#mariaPortraitBox').classList.contains('video-playing')&&!window.mariaApp.state.speaking",timeout=4000)
   assert not ext and not tts and not err,(ext,tts,err)
   print("APPROVED_DERIVATIVE_WALK_ACTUAL_BROWSER_LOCAL_VOICE_CATALOG_PASS",engine,json.dumps({"approved_sha256":"405078b4c2489a17fb42d3cf56b7572e1f5089899cc43a418b61d2caed1c95a3","media":media,"actual_local_voice_signals":first,"shortlist":p.evaluate("window.mariaApp.state.shortlist.length"),"explicit_motion_command":True,"no_external":True}),flush=True)
  except Exception:
   p.screenshot(path=str(out/f"{engine}-failure.png"))
   print("R12_APPROVED_DIAGNOSTIC",engine,p.evaluate("({walk:document.querySelector('#walkStatus').textContent,status:document.querySelector('#voiceStatus').textContent,avatar:document.querySelector('#avatarStatus').textContent,box:document.querySelector('#mariaPortraitBox').className,media:(()=>{let v=document.querySelector('#mariaIntroVideo');return {current:v.currentTime,ready:v.readyState,network:v.networkState,paused:v.paused,ended:v.ended,error:v.error?.message,buffered:Array.from({length:v.buffered.length},(_,i)=>[v.buffered.start(i),v.buffered.end(i)]),rect:v.getBoundingClientRect().toJSON()}})(),src:document.querySelector('#mariaIntroVideo').getAttribute('src'),voice:window.mariaLocalVoiceDiagnostics||null,stats:window.mariaLiveDiagnostics?.stats||null,shortlist:window.mariaApp.state.shortlist.length})"),ext,tts,err,flush=True)
   raise
  finally:c.close();b.close()
server.shutdown()
