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
manifest=json.loads(Path("assets/maria-approved-walk-frames/manifest.json").read_text());assert manifest["source_sha256"]==hashlib.sha256(data).hexdigest() and manifest["frame_count"]==124 and manifest["source_fps"]==24 and not manifest["audio"]
for i,e in enumerate(manifest["sheets"]):
 b=Path("assets/maria-approved-walk-frames",e["path"]).read_bytes();assert e["first_frame"]==i*8 and e["frame_count"]==min(8,124-i*8) and len(b)==e["bytes"] and hashlib.sha256(b).hexdigest()==e["sha256"]
print("EXACT_APPROVED_SOURCE_AND_16_SHEETS_PASS",flush=True)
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
   elif "/assets/maria-approved-walk-frames/" in u:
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
 p.wait_for_function("""()=>{let d=window.mariaRecordedWalkDiagnostics;return !!d&&!document.querySelector('#mariaWalkOverlay').hidden&&!window.mariaApp.state.speaking&&(document.querySelector('#mariaIntroVideo').currentTime>.08||d.framesDrawn>0)}""",timeout=18000)
def voice(p,prior=0):
 p.wait_for_function("(n)=>window.mariaLocalVoiceDiagnostics?.engine==='tiny-voca-ru'&&window.mariaLiveDiagnostics?.stats.basicSignalFrames>n+3&&window.mariaApp.state.speaking&&document.querySelector('#mariaWalkOverlay').hidden&&document.querySelector('#mariaIntroVideo').getAttribute('src')===null",arg=prior,timeout=60000)
 return p.evaluate("window.mariaLiveDiagnostics.stats.basicSignalFrames")
def stop(p):
 p.evaluate("document.querySelector('#toggleVoice').click()");p.wait_for_function("!window.mariaApp.state.speaking",timeout=5000)
def diag(p):return p.evaluate("window.mariaRecordedWalkDiagnostics")
with sync_playwright() as pw:
 for engine in ("webkit","chromium"):
  b,c,p,ext,tts,requests,err=opened(pw,engine)
  try:
   ask(p,"Здравствуйте!");playing(p)
   assert p.evaluate("window.mariaApp.state.shortlist.length>=2")
   assert p.evaluate("document.querySelector('#mariaIntroVideo').muted&&!document.querySelector('#mariaIntroVideo').loop")
   if engine=="webkit":
    p.wait_for_function("window.mariaRecordedWalkDiagnostics.mode==='recorded-frames'&&window.mariaRecordedWalkDiagnostics.framesDrawn>=12",timeout=20000)
    f1=p.evaluate("document.querySelector('#mariaRecordedFrames').toDataURL()");p.screenshot(path=str(out/"webkit-actual-recorded-walk-start.png"))
    p.wait_for_function("window.mariaRecordedWalkDiagnostics.framesDrawn>=65",timeout=12000)
    f2=p.evaluate("document.querySelector('#mariaRecordedFrames').toDataURL()");assert f1!=f2
    p.screenshot(path=str(out/"webkit-actual-recorded-walk-palm.png"))
    assert not p.evaluate("window.mariaApp.state.speaking")
   else:
    p.wait_for_function("document.querySelector('#mariaIntroVideo').currentTime>.6",timeout=8000);p.screenshot(path=str(out/"chromium-actual-native-walk-start.png"))
    p.wait_for_function("document.querySelector('#mariaIntroVideo').currentTime>2.7",timeout=8000)
    assert diag(p)["mode"]=="native"
    p.screenshot(path=str(out/"chromium-actual-native-walk-palm.png"))
   p.wait_for_function("window.mariaRecordedWalkDiagnostics.complete===true&&window.mariaRecordedWalkDiagnostics.reason==='end'&&document.querySelector('#mariaWalkOverlay').hidden",timeout=25000)
   d=diag(p)
   if engine=="webkit":
    assert d["mode"]=="recorded-frames" and d["framesDrawn"]==124 and d["lastFrame"]==123 and d["peakDecodedSheets"]<=2,d
    assert 4800<=d["finishedDrawingAt"]-d["startedAt"]<=15000,d
   else:assert d["mode"]=="native" and d["nativeLast"]>=5.16,d
   first=voice(p);p.screenshot(path=str(out/f"{engine}-actual-voice-after.png"));stop(p)
   ask(p,"Покажи как ты ходишь");playing(p);p.locator("#mariaWalkSkip").click()
   p.wait_for_function("document.querySelector('#mariaWalkOverlay').hidden&&!window.mariaApp.state.speaking",timeout=4000)
   assert diag(p)["reason"]=="skip" and not diag(p)["complete"]
   assert not ext and not tts and not err,(ext,tts,err)
   print("R12_APPROVED_ACTUAL_COMPLETE_WITH_REAL_LOCAL_VOICE_CATALOG_PASS",engine,json.dumps({"walk":d,"actual_local_voice_signals":first,"shortlist":p.evaluate("window.mariaApp.state.shortlist.length"),"explicit_skip":True,"no_external":True}),flush=True)
  except Exception:
   p.screenshot(path=str(out/f"{engine}-failure.png"))
   print("R12_ACTUAL_FRAME_DIAGNOSTIC",engine,diag(p),p.locator("#walkStatus").inner_text(),ext,tts,err,flush=True);raise
  finally:c.close();b.close()
  b,c,p,ext,tts,requests,err=opened(pw,engine,missing=True)
  try:
   ask(p,"Здравствуйте!");v=voice(p);assert diag(p)["reason"]=="error" and not diag(p)["complete"]
   assert not ext and not tts and not err
   print("R12_MISSING_MP4_AND_FRAMES_FALLBACK_REAL_VOICE_PASS",engine,v,flush=True)
  finally:c.close();b.close()
server.shutdown()
