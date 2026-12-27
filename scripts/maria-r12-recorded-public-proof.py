import json,os,time,hashlib
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
import urllib.request
origin="https://ckgspb2004.github.io"
prefix="/omnititan-tile-miniapp"
expected={"maria.js":"b662dd757e7fcd52da48b07fef0ac0e3d17b9c3f","maria.css":"c5143f68213b93b60294b9715eb1308add915e44","maria.html":"db7cd4be387e846f0cea1d0b48bb30c10de9f472","index.html":"ec879a4939328e078ec294f8419dbe0ad345394b","assets/maria-approved-walk-20261227.mp4":"b896da7ad17261b644f6555d3b62b97352583b6a","assets/maria-approved-walk-frames/frame-01.webp":"782cfe0e288b671f2cc570eafd5a8389217cb789","assets/maria-approved-walk-frames/frame-02.webp":"78b274a7a9df740ab7d0f72abe998a5d641e507c","assets/maria-approved-walk-frames/frame-03.webp":"9818aca34e5ec2a4cbd67a48f882f74cef291ed2","assets/maria-approved-walk-frames/frame-04.webp":"91f83c06586c61b0d43ad00c12985ccc59c0e5a5","assets/maria-approved-walk-frames/frame-05.webp":"f2b1cb9b50008ae36c36226123c9c1e0867111e2","assets/maria-approved-walk-frames/frame-06.webp":"d141198e740cee025ee2da3e203cb32f79796a70","assets/maria-approved-walk-frames/frame-07.webp":"dcb5ae6bf7c90f72d71a2bfc5c3e125568a41960","assets/maria-approved-walk-frames/frame-08.webp":"f12be6c0d727c5818b5c017a5053a81d53b97391","assets/maria-approved-walk-frames/frame-09.webp":"cc8b56c9c143e2d626a285f1f97fd4573c46a9da","assets/maria-approved-walk-frames/frame-10.webp":"a7bb6bf5ff1a8aeb342cb74a8d5a3fda2fd488ef","assets/maria-approved-walk-frames/frame-11.webp":"1831561073f8799685eed04d6434140fd6faef80","assets/maria-approved-walk-frames/frame-12.webp":"61cc7747df5b68e646ddde4fe4cc2d0cd31d4da8","assets/maria-approved-walk-frames/frame-13.webp":"a539b9c011c27841108b9f545bcdf2a660560f61","assets/maria-approved-walk-frames/frame-14.webp":"70ea79a0d4e03a116b8e3c3cc4a04a12af0e4ad4","assets/maria-approved-walk-frames/frame-15.webp":"f176ec07a1bdef6442aae2bad9bcc92af4beed75","assets/maria-approved-walk-frames/frame-16.webp":"d9ea6e62c71cf8ce6a58f2363bc9dc46767f70e4","assets/maria-approved-walk-frames/manifest.json":"7925825a31695a824d36c802d2ae3697db850df6"}
def blob(data):return hashlib.sha1(b"blob "+str(len(data)).encode()+bytes([0])+data).hexdigest()
for retry in range(36):
 try:
  with urllib.request.urlopen(origin+prefix+"/maria.html?v=20261227-walk-r1",timeout=15) as r:current=blob(r.read())
  if current==expected["maria.html"]:break
 except Exception as e:print("PAGES_WAIT",str(e)[:150],flush=True)
 time.sleep(5)
else:raise AssertionError("PAGES_EXACT_VERSION_NOT_AVAILABLE")
for path,sha in expected.items():
 with urllib.request.urlopen(origin+prefix+"/"+path+"?v=20261227-walk-r1",timeout=20) as r:assert blob(r.read())==sha,path
print("PUBLIC_EXACT_22_BLOBS_PASS",flush=True)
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
 p.goto(origin+prefix+"/maria.html?v=20261227-walk-r1",wait_until="domcontentloaded")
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
   print("PUBLIC_R12_APPROVED_ACTUAL_COMPLETE_WITH_REAL_LOCAL_VOICE_CATALOG_PASS",engine,json.dumps({"walk":d,"actual_local_voice_signals":first,"shortlist":p.evaluate("window.mariaApp.state.shortlist.length"),"explicit_skip":True,"no_external":True}),flush=True)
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

