import os,json,hashlib,time,re,urllib.request,urllib.error
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from PIL import Image
from playwright.sync_api import sync_playwright
out=Path("r15-integrated-proof");out.mkdir(exist_ok=True)
asset=Path("assets/maria-approved-walk-native-20261227.webp");manifest=json.loads(asset.with_suffix(".json").read_text())
assert hashlib.sha256(asset.read_bytes()).hexdigest()==manifest["sha256"] and manifest["frames"]==124 and manifest["duration_ms"]==5167 and manifest["dimensions"]==[192,280]
origin="https://ckgspb2004.github.io/omnititan-tile-miniapp"
exact={"maria.js":"f814ee8f138e71cc044e57fca9d9f1b045e35300","maria.html":"63f2460ffd859f0fec26c468cd86cb05e8c4b5ce","maria.css":"b6b553ac544b89b5bf99cf25ca39b607a1155390","index.html":"25d6f7c61d1ccbdbec050eb299f741413c62e78c","assets/maria-approved-walk-native-20261227.webp":"3cc38647031c1f273da4e57b97add3905d22c075","assets/maria-approved-walk-native-20261227.json":"a4faaaacabb46d3ba83b36d4cc271fa697bd4f26"}
for fname in ["assets/maria-approved-walk-20261227.mp4","assets/maria-approved-walk-frames/frame-01.webp","assets/maria-voice/worker.js","assets/maria-alex-approved-20261227.webp"]:
 local=Path(fname).read_bytes();exact[fname]=hashlib.sha1(("blob "+str(len(local))+"\0").encode()+local).hexdigest()
for fname,sha in exact.items():
 for attempt in range(2):
  try:
   with urllib.request.urlopen(origin+"/"+fname+"?v=20261227-native-motion-r1",timeout=40) as response:
    b=response.read();actual=hashlib.sha1(("blob "+str(len(b))+"\0").encode()+b).hexdigest()
    assert response.status==200 and actual==sha,(fname,response.status,actual,sha)
    print("PUBLIC_R15_EXACT_HTTP200",fname,len(b),actual,flush=True)
   break
  except urllib.error.HTTPError as e:
   if e.code!=503 or attempt:raise
   time.sleep(2)
mock="""const nativePlay=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(this.id==="mariaIntroVideo")return Promise.reject(new DOMException("Simulated WebView native autoplay refusal","NotAllowedError"));return nativePlay.call(this)};
const realTimeout=window.setTimeout.bind(window);window.setTimeout=(f,ms=0,...args)=>realTimeout(f,Math.max(1100,ms),...args);
window.requestAnimationFrame=f=>realTimeout(()=>f(performance.now()),1400);window.cancelAnimationFrame=id=>clearTimeout(id);
window.__spoken=[];const send=Worker.prototype.postMessage;Worker.prototype.postMessage=function(data,...args){if(data?.type==="speak")window.__spoken.push(data.text);return send.call(this,data,...args)};
const vv=new EventTarget();Object.assign(vv,{offsetLeft:0,offsetTop:0,width:390,height:844,scale:1});Object.defineProperty(window,"visualViewport",{configurable:true,value:vv});window.__vv=vv;
"""
def screenshot_hash(p,name):
 q=out/name;p.locator("#mariaNativeRecordedAnimation").screenshot(path=str(q),animations="allow")
 return hashlib.sha256(Image.open(q).convert("RGB").tobytes()).hexdigest()
def open_site(pw,engine,blocked=False):
 b=getattr(pw,engine).launch(headless=True)
 c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=3,has_touch=True,is_mobile=True)
 c.add_init_script(mock);ext=[];tts=[];err=[];flags={"blocked":blocked,"count":0}
 def route(r):
  u=r.request.url
  if "/api/maria/speech" in u:tts.append(u);r.abort()
  elif u.startswith(origin+"/") or u.startswith("blob:"+origin+"/"):
   if "/assets/maria-live/vendor/callable/js/web.js" in u:r.abort()
   elif "maria-approved-walk-native-20261227.webp" in u and flags["blocked"]:flags["count"]+=1;r.abort()
   else:r.continue_()
  else:ext.append(u);r.abort()
 c.route("**/*",route);p=c.new_page();p.on("pageerror",lambda e:err.append(str(e)))
 p.goto(origin+"/maria.html?v=20261227-native-motion-r1",wait_until="domcontentloaded")
 p.wait_for_function("mariaApp.state.products.length===193 && mariaApp.state.welcomeShown && mariaApp.state.shortlist.length===3",timeout=45000)
 return b,c,p,ext,tts,err,flags
def no_external(ext,tts,err):assert not ext and not tts and not err,(ext,tts,err)
def geom(p,selector,expected_side=None):
 d=p.evaluate("""sel=>{const a=document.querySelector('#mariaWalkOverlay').getBoundingClientRect(),b=document.querySelector(sel).getBoundingClientRect(),v=window.__vv;return{overlay:a.toJSON(),input:b.toJSON(),viewport:{x:v.offsetLeft,y:v.offsetTop,w:v.width,h:v.height},keyboard:document.querySelector('#mariaWalkOverlay').classList.contains('is-keyboard'),tiny:document.querySelector('#mariaWalkOverlay').classList.contains('is-keyboard-tiny')}}""",selector)
 a,b,v=d["overlay"],d["input"],d["viewport"]
 assert d["keyboard"] and not d["tiny"]
 assert a["left"]>=v["x"] and a["top"]>=v["y"] and a["right"]<=v["x"]+v["w"]+2 and a["bottom"]<=v["y"]+v["h"]+2,d
 assert a["right"]<=b["left"] or a["left"]>=b["right"] or a["bottom"]<=b["top"] or a["top"]>=b["bottom"],d
 if expected_side=="left":assert a["right"]<=b["left"],d
 if expected_side=="right":assert a["left"]>=b["right"],d
 return d
def snapshot(p):
 return p.evaluate("""()=>{const s=mariaApp.state;return {items:s.shortlist.map(x=>({key:x.brand+'|'+x.name,name:x.name,format:x.format,surface:x.surface,brand:x.brand})),target:s.dialog.shortlistSurface,active:s.dialog.activeSurface,reply:s.lastReply,speech:s.lastSpeech,count:s.products.length}}""")
def ask(p,t):
 p.locator("#chatQuestion").fill(t);p.locator("#sendQuestion").click()
 return snapshot(p)
def keys(x):return {p["key"] for p in x["items"]}
def assert_list(x,kind,seen):
 assert x["target"]==kind and x["count"]==193 and len(keys(x))==len(x["items"]) and len(keys(x))>=2,x
 assert not keys(x)&seen,(x,seen)
 assert x["speech"] and len(x["speech"])<=340,(x["speech"],len(x["speech"]))
 seen.update(keys(x))
with sync_playwright() as pw:
 b,c,p,ext,tts,err,flags=open_site(pw,"webkit")
 try:
  p.wait_for_function("window.mariaRecordedWalkDiagnostics?.mode==='native-animated-webp' && !document.querySelector('#mariaNativeRecordedAnimation').hidden",timeout=30000)
  assert p.evaluate("window.mariaRecordedWalkDiagnostics.nativeFrameCounterAvailable") is None
  assert p.evaluate("window.mariaRecordedWalkDiagnostics.framesDrawn") is None
  hashes=[]
  for i in range(3):
   hashes.append(screenshot_hash(p,f"integrated-native-{i}.png"));p.wait_for_timeout(570)
  assert len(set(hashes))>=2,hashes
  initial=snapshot(p);seen=keys(initial);assert initial["count"]==193 and len(seen)==3
  p.locator("#chatQuestion").focus()
  p.evaluate("""()=>{document.documentElement.style.scrollBehavior="auto";const r=document.querySelector('.chat-composer').getBoundingClientRect();window.scrollBy(0,r.top-180);window.__vv.height=360;window.__vv.dispatchEvent(new Event("resize"))}""")
  geometry=geom(p,".chat-composer");p.screenshot(path=str(out/"integrated-keyboard-safe.png"))
  first=ask(p,"Подбери плитку для пола ванной комнаты");assert_list(first,"floor",seen)
  assert sum(bool(re.search(r"matt|матов",x["name"],re.I)) for x in first["items"])>=2,first
  assert "класс противоскольжения не подтверждён" in first["reply"] and "расходится" in first["reply"],first
  assert "Для пола" in first["speech"] and not re.search(r"[A-Za-z0-9]",first["speech"]),first["speech"]
  p.wait_for_function("window.__spoken.length>0&&mariaApp.state.speaking&&window.mariaLocalVoiceDiagnostics?.samples>24000",timeout=65000)
  assert p.evaluate("window.mariaLocalVoiceDiagnostics.engine")=="tiny-voca-ru" and p.evaluate("window.mariaLocalVoiceDiagnostics.modelRevision")=="406538817cc365e55b6571c12b81ca74e4cb878c"
  assert p.evaluate("window.__spoken.at(-1)")==first["speech"]
  assert p.locator("#mariaNativeRecordedAnimation").is_visible()
  p.screenshot(path=str(out/"integrated-real-voice-and-motion.png"))
  p.evaluate("mariaApp.stopSpeech();mariaApp.state.voiceEnabled=false;mariaApp.state.voiceOptedOut=true")
  p.evaluate("()=>{document.activeElement.blur();window.__vv.height=844;window.__vv.dispatchEvent(new Event('resize'))}")
  second=ask(p,"А теперь стены");assert_list(second,"wall",seen)
  assert all(x.get("surface")=="полированная" for x in second["items"]),second
  third=ask(p,"Покажи ещё варианты на стены");assert_list(third,"wall",seen)
  four=ask(p,"Покажи другие варианты пола");assert_list(four,"floor",seen)
  five=ask(p,"Покажи другие варианты пола");assert_list(five,"floor",seen)
  assert "Для стен" in second["speech"] and not re.search(r"[A-Za-z0-9]",second["speech"])
  sized=ask(p,"Подбери для стен плитку формата 600 на 600 мм")
  assert sized["items"] and all(re.search(r"600\s*[×xх]\s*600",x["format"]) for x in sized["items"]),sized
  assert "шестьсот на шестьсот миллиметров" in sized["speech"],sized
  def browse(name):
   p.evaluate("(n)=>{const e=document.querySelector('#catalogSearch');e.value=n;e.dispatchEvent(new Event('input',{bubbles:true}))}",name)
   p.wait_for_timeout(1450)
   return p.locator("#mariaBrowseHint").inner_text()
  prev=snapshot(p)["speech"];old=browse(first["items"][0]["name"]);assert "уже смотрели" in old and snapshot(p)["speech"]==prev
  assert p.evaluate("(n)=>mariaApp.state.filtered.some(x=>x.name===n)",first["items"][0]["name"])
  allShown=list(seen|keys(sized));nn=p.evaluate("(seen)=>mariaApp.state.products.find(x=>!seen.includes(x.brand+'|'+x.name)&&mariaApp.state.products.filter(y=>y.name===x.name).length===1).name",allShown)
  new=browse(nn);assert nn in new and "уже смотрели" not in new
  repeat=browse(nn);assert "уже смотрели" in repeat
  assert p.locator("#mariaNativeRecordedAnimation").is_visible() and p.evaluate("window.mariaPresenceDiagnostics.enabled")
  hashes2=[screenshot_hash(p,"integrated-after-dialogue-a.png")];p.wait_for_timeout(650);hashes2.append(screenshot_hash(p,"integrated-after-dialogue-b.png"))
  assert len(set(hashes2))==2
  p.locator("#mariaWalkRestart").click()
  p.wait_for_function("window.mariaRecordedWalkDiagnostics?.mode==='recorded-frames'&&window.mariaRecordedWalkDiagnostics.skippedFrames>0",timeout=20000)
  decimation=p.evaluate("window.mariaRecordedWalkDiagnostics");assert decimation["lastFrame"]>decimation["framesDrawn"]
  no_external(ext,tts,err)
  row={"catalogue":193,"unique_offers":len(seen),"floor_voice":first["speech"],"wall_voice":second["speech"],"dimensions":sized["speech"],"distinct_native_pixels_before":len(set(hashes)),"distinct_native_pixels_after":len(set(hashes2)),"keyboard":geometry,"browse":{"old":old,"new":new,"repeat":repeat},"canvas_decimation":decimation,"actual_real_voice":True,"external_calls":0}
  (out/"integrated-result.json").write_text(json.dumps(row,ensure_ascii=False,indent=2))
  print("PUBLIC_R15_INTEGRATED_NATIVE_DIALOGUE_VOICE_PASS",json.dumps(row,ensure_ascii=False),flush=True)
 finally:c.close();b.close()

