import json,os,time,hashlib,urllib.request
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
out=Path("proactive-proof");out.mkdir(exist_ok=True)
origin="https://ckgspb2004.github.io/omnititan-tile-miniapp"
exact={"maria.js":"3e927ba93befdf4ba97c8732809bd8bd52ece3df","maria.html":"a5f4619998b9c590dc11cffa8592d6f9a22de00a","maria.css":"e2ddc7d717b315426518e351b11f427405197d9c","index.html":"cf9ba686f72b969f163c8a1437827fe51133d180"}
for fname in ["assets/maria-approved-walk-20261227.mp4","assets/maria-approved-walk-frames/frame-01.webp","assets/maria-voice/worker.js","assets/maria-alex-approved-20261227.webp"]:
 local=Path(fname).read_bytes();exact[fname]=hashlib.sha1(("blob "+str(len(local))+"\0").encode()+local).hexdigest()
for fname,sha in exact.items():
 with urllib.request.urlopen(origin+"/"+fname+"?v=20261227-proactive-r1",timeout=30) as response:
  b=response.read();actual=hashlib.sha1(("blob "+str(len(b))+"\0").encode()+b).hexdigest()
  assert response.status==200 and actual==sha,(fname,response.status,actual,sha)
  print("PUBLIC_R14_EXACT_HTTP200",fname,len(b),actual,flush=True)
init="""window.__spoken=[];const send=Worker.prototype.postMessage;Worker.prototype.postMessage=function(data,...args){if(data?.type==="speak")window.__spoken.push(data.text);return send.call(this,data,...args)};"""
def open_site(pw,engine,reduced=False):
 b=getattr(pw,engine).launch(headless=True)
 options={"viewport":{"width":390,"height":844},"device_scale_factor":3,"has_touch":True,"is_mobile":True} if engine=="webkit" else {"viewport":{"width":1400,"height":1000}}
 c=b.new_context(reduced_motion="reduce" if reduced else "no-preference",**options);c.add_init_script(init)
 ext=[];tts=[];errors=[];video=[]
 def route(r):
  u=r.request.url
  if "/api/maria/speech" in u:tts.append(u);r.abort()
  elif u.startswith(origin+"/") or u.startswith("blob:"+origin+"/"):
   if "/assets/maria-live/vendor/callable/js/web.js" in u:r.abort()
   else:
    if "maria-approved-walk" in u:video.append(u)
    r.continue_()
  else:ext.append(u);r.abort()
 c.route("**/*",route);p=c.new_page();p.on("pageerror",lambda e:errors.append(str(e)))
 p.goto(origin+"/maria.html?v=20261227-proactive-r1",wait_until="domcontentloaded")
 p.wait_for_function("mariaApp.state.products.length===193 && mariaApp.state.welcomeShown && mariaApp.state.shortlist.length===3 && document.querySelectorAll('#products .tile-card').length===3",timeout=45000)
 return b,c,p,ext,tts,errors,video
def last(p):return p.locator("#chatLog .from-maria").last.inner_text()
def ask(p,s):p.locator("#chatQuestion").fill(s);p.locator("#sendQuestion").click()
def items(p):return p.evaluate("mariaApp.state.shortlist.map(x=>({name:x.name,brand:x.brand,format:x.format,photo:!!x.surface_photo}))")
def movement(p):
 p.wait_for_function("window.mariaRecordedWalkDiagnostics && (window.mariaRecordedWalkDiagnostics.nativeLast>.12 || window.mariaRecordedWalkDiagnostics.framesDrawn>3)",timeout=25000)
 assert p.locator("#mariaWalkOverlay").is_visible()
 return p.evaluate("window.mariaRecordedWalkDiagnostics")
def initial(p):
 a=items(p);assert len(a)==3 and all(x["photo"] and x["name"] in last(p) for x in a)
 assert "пол или стены" in last(p)
 assert p.evaluate("mariaApp.state.selected.floor===null && mariaApp.state.selected.wall===null")
 assert p.locator("#portraitMode").get_attribute("aria-pressed")=="true"
 assert not p.evaluate("mariaApp.state.voiceEnabled") and p.evaluate("window.__spoken.length")==0
 assert p.locator("#chatLog .from-maria").count()==1
 return a
with sync_playwright() as pw:
 for engine in ["webkit"]:
  b,c,p,ext,tts,err,video=open_site(pw,engine)
  try:
   a=initial(p);mv=movement(p);p.screenshot(path=str(out/f"{engine}-initial-auto-walk.png"))
   assert not p.evaluate("mariaApp.state.voiceEnabled") and p.evaluate("window.__spoken.length")==0
   if engine=="chromium":
    # The first real gesture may turn on voice during the recording, without
    # skipping it. Speech starts only once the actual clip has ended.
    p.locator("#mariaWalkVoice").click()
    assert p.locator("#mariaWalkOverlay").is_visible()
    assert p.evaluate("window.__spoken.length")==0
   p.wait_for_function("window.mariaRecordedWalkDiagnostics?.complete===true",timeout=35000)
   diag=p.evaluate("window.mariaRecordedWalkDiagnostics")
   assert diag["nativeLast"]>4 or diag["framesDrawn"]==124,diag
   assert not p.locator("#mariaWalkOverlay").is_visible()
   if engine=="webkit":
    assert p.evaluate("window.__spoken.length")==0
    p.screenshot(path=str(out/f"{engine}-initial-offers-no-gesture.png"))
    p.locator("#toggleVoice").click()
   p.wait_for_function("window.__spoken.length===1 && mariaApp.state.speaking && window.mariaLocalVoiceDiagnostics?.samples>24000 && window.mariaLiveDiagnostics?.stats.basicSignalFrames>3",timeout=65000)
   greeting=p.evaluate("window.__spoken[0]")
   assert "шестьсот на шестьсот миллиметров" in greeting and "тысяча двести на шестьсот миллиметров" in greeting
   assert "AA120101T" not in greeting and "1200 × 600 мм" in last(p)
   assert p.evaluate("window.mariaLocalVoiceDiagnostics.engine")== "tiny-voca-ru"
   p.screenshot(path=str(out/f"{engine}-first-gesture-real-voice.png"))
   p.evaluate("mariaApp.stopSpeech()")
   before=len(video);ask(p,"Привет")
   assert "Уже показала" in last(p) and items(p)==a and p.locator("#chatLog .from-maria").count()==2
   assert not p.locator("#mariaWalkOverlay").is_visible()
   p.wait_for_function("window.__spoken.length>=2",timeout=18000)
   p.evaluate("mariaApp.stopSpeech()");p.locator("#toggleVoice").click()
   assert not p.evaluate("mariaApp.state.voiceEnabled")
   ask(p,"Ещё варианты");other=items(p);assert len(other)==3 and {x["name"] for x in a}.isdisjoint({x["name"] for x in other})
   ask(p,"Для ванной");ask(p,"На пол");assert "противоскольжения" in last(p)
   ask(p,"Хочу светлую плитку 1200х600");floor=items(p);assert floor and all("1200" in x["format"] and "600" in x["format"] for x in floor)
   ask(p,"Первый");assert p.evaluate("mariaApp.state.selected.floor.name")==floor[0]["name"]
   assert p.locator("#roomSection").evaluate("(x)=>x.classList.contains('active')")
   ask(p,"Рассчитай площадь пола 12 м²");assert p.evaluate("mariaApp.state.areaOverrides.floor")==12 and p.locator("#calcSection").evaluate("(x)=>x.classList.contains('active')")
   p.locator('[data-target="catalogSection"]').click();p.locator("#catalogSearch").fill("Медан")
   assert p.locator("#products .tile-card").count()==2
   assert len(video)==before and not ext and not tts and not err,(video,before,ext,tts,err)
   row={"engine":engine,"initial_without_gesture":True,"initial_approved_cards":a,"recording":diag,"first_gesture":"overlay-voice" if engine=="chromium" else "voice-button-after-no-gesture-complete","actual_greeting_worker":greeting,"later_greeting_no_duplicate":True,"different_alternatives":other,"floor_selected":floor[0]["name"],"calculator_floor_m2":12,"catalogue":193,"server_tts":0,"external":0}
   (out/f"{engine}.json").write_text(json.dumps(row,ensure_ascii=False,indent=2));print("PUBLIC_PROACTIVE_OPEN_R14_REAL_UI_PASS",json.dumps(row,ensure_ascii=False),flush=True)
  except Exception:
   p.screenshot(path=str(out/f"{engine}-failure.png"))
   print("PROACTIVE_R14_DIAG",engine,p.evaluate("({short:mariaApp.state.shortlist,voice:mariaApp.state.voiceEnabled,spoken:window.__spoken,walk:window.mariaRecordedWalkDiagnostics||null,stats:window.mariaLiveDiagnostics?.stats||null,voiceStatus:document.querySelector('#voiceStatus').textContent,body:document.querySelector('#bodyStatus').textContent,last:mariaApp.state.lastReply})"),ext,tts,err,flush=True)
   raise
  finally:c.close();b.close()

