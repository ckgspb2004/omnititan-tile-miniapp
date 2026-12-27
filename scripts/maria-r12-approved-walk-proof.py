import json,os,time,hashlib
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
class RangeHandler(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path.split("?")[0]=="/assets/maria-approved-walk-20261227.mp4":
   raw=Path(self.translate_path(self.path)).read_bytes()
   n=len(raw);rg=self.headers.get("Range")
   start=0;end=n-1
   if rg and rg.startswith("bytes="):
    a,b=rg[6:].split("-",1);start=int(a) if a else max(0,n-int(b));end=min(n-1,int(b)) if a and b else n-1
    self.send_response(206);self.send_header("Content-Range",f"bytes {start}-{end}/{n}")
   else:self.send_response(200)
   self.send_header("Accept-Ranges","bytes");self.send_header("Content-Type","video/mp4");self.send_header("Content-Length",str(end-start+1));self.end_headers()
   try:self.wfile.write(raw[start:end+1])
   except (BrokenPipeError,ConnectionResetError):pass
   return
  return super().do_GET()
handler=partial(RangeHandler,directory=os.environ["GITHUB_WORKSPACE"])
server=ThreadingHTTPServer(("127.0.0.1",0),handler)
Thread(target=server.serve_forever,daemon=True).start()
origin=f"http://127.0.0.1:{server.server_port}"
fixture="assets/maria-approved-walk-20261227.mp4"
data=Path(fixture).read_bytes();assert len(data)==2906466 and hashlib.sha256(data).hexdigest()=="e7d444834fb10429f20598d48f41f1d3865f9aca308e0cf7c6a7ee864e9e35f4" and data[4:8]==b"ftyp", "EXACT APPROVED WALK SHA REQUIRED"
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
  b=getattr(pw,engine).launch(headless=True)
  c=b.new_context(viewport={"width":390,"height":730},has_touch=True,is_mobile=True,device_scale_factor=2)
  p=c.new_page();p.goto(origin+"/maria.html");p.set_content("""<meta name="viewport" content="width=device-width,initial-scale=1"><video id="v" style="position:fixed;top:0;left:0;width:250px;height:365px;object-fit:contain" playsinline muted src="/assets/maria-approved-walk-20261227.mp4"></video><button id="go" style="position:fixed;bottom:15px" onclick="document.querySelector('#v').play()">Play</button>""")
  p.locator("#go").click()
  for i in range(7):
   p.wait_for_timeout(1000)
   print("STANDALONE_SAMPLE",engine,i,p.evaluate("({t:v.currentTime,paused:v.paused,ended:v.ended,ready:v.readyState,w:v.videoWidth,h:v.videoHeight,error:v.error?.message,buffered:Array.from({length:v.buffered.length},(_,i)=>[v.buffered.start(i),v.buffered.end(i)])})"),flush=True)
   if i==2:p.screenshot(path=str(out/f"{engine}-standalone-mid.png"))
  print("STANDALONE_ACTUAL_ENDED",engine,p.evaluate("v.ended&&v.currentTime>5"),flush=True)
  c.close();b.close()
  b,c,p,ext,tts,requests,err=opened(pw,engine)
  p.locator("#playIntro").scroll_into_view_if_needed();p.locator("#playIntro").click()
  p.evaluate("document.querySelector('#portraitStage').scrollIntoView({block:'center'})")
  for i in range(7):
   p.wait_for_timeout(1000)
   print("IN_STAGE_SAMPLE",engine,i,p.evaluate("(()=>{let v=document.querySelector('#mariaIntroVideo');return {t:v.currentTime,paused:v.paused,ended:v.ended,ready:v.readyState,box:document.querySelector('#mariaPortraitBox').className,status:document.querySelector('#walkStatus').textContent,error:v.error?.message}})()"),flush=True)
   if i==2:p.screenshot(path=str(out/f"{engine}-in-stage-mid.png"))
  c.close();b.close()
server.shutdown()
