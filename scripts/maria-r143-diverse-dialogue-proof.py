import os,json,base64,wave,io,re
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
server=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=os.environ["GITHUB_WORKSPACE"]));Thread(target=server.serve_forever,daemon=True).start()
origin=f"http://127.0.0.1:{server.server_port}";out=Path("maria-dialogue-proof");out.mkdir(exist_ok=True)
def snapshot(p):
 return p.evaluate("""()=>{const s=window.mariaApp.state;return {items:s.shortlist.map(x=>({key:x.brand+'|'+x.name,name:x.name,format:x.format,surface:x.surface,brand:x.brand})),target:s.dialog.shortlistSurface,active:s.dialog.activeSurface,reply:s.lastReply,speech:s.lastSpeech,count:s.products.length}}""")
def ask(p,t):
 p.evaluate("(t)=>window.mariaApp.handleQuestion(t)",t)
 return snapshot(p)
def keys(x):return {p["key"] for p in x["items"]}
def assert_list(x,kind,seen):
 assert x["target"]==kind and x["count"]==193 and len(keys(x))==len(x["items"]) and len(keys(x))>=2,x
 assert not keys(x)&seen,(x,seen)
 assert x["speech"] and len(x["speech"])<=340,(x["speech"],len(x["speech"]))
 seen.update(keys(x))
with sync_playwright() as pw:
 for engine in ("webkit","chromium"):
  b=getattr(pw,engine).launch(headless=True)
  c=b.new_context(viewport={"width":390,"height":780} if engine=="webkit" else {"width":1200,"height":900},has_touch=engine=="webkit",is_mobile=engine=="webkit")
  ext=[];errors=[]
  def route(r):
   u=r.request.url
   if u.startswith(origin+"/") or u.startswith("blob:"+origin+"/"):r.continue_()
   else:ext.append(u);r.abort()
  c.route("**/*",route);p=c.new_page();p.on("pageerror",lambda e:errors.append(str(e)))
  p.goto(origin+"/maria.html",wait_until="domcontentloaded");p.wait_for_function("window.mariaApp?.state.products.length===193",timeout=45000)
  p.evaluate("window.mariaApp.state.voiceEnabled=false;window.mariaApp.state.voiceOptedOut=true;window.mariaApp.stopSpeech()")
  initial=snapshot(p);seen=keys(initial)
  first=ask(p,"Подбери плитку для пола ванной комнаты");assert_list(first,"floor",seen)
  assert sum(bool(re.search(r"matt|матов",x["name"],re.I)) for x in first["items"])>=2,first
  assert "класс противоскольжения не подтверждён" in first["reply"] and "расходится" in first["reply"],first
  second=ask(p,"А теперь стены");assert_list(second,"wall",seen)
  assert all(x.get("surface")=="полированная" for x in second["items"]),second
  third=ask(p,"Покажи ещё варианты на стены");assert_list(third,"wall",seen)
  four=ask(p,"Покажи другие варианты пола");assert_list(four,"floor",seen)
  assert four["active"]=="floor",four
  five=ask(p,"Покажи другие варианты пола");assert_list(five,"floor",seen)
  assert first["speech"]!=second["speech"]!=third["speech"] and "Для пола" in first["speech"] and "Для стен" in second["speech"],(first["speech"],second["speech"])
  assert not re.search(r"[A-Za-z0-9]",first["speech"]+second["speech"]),(first["speech"],second["speech"])
  sized=ask(p,"Подбери для стен плитку формата 600 на 600 мм")
  assert sized["items"] and all(re.search(r"600\s*[×xх]\s*600",x["format"]) for x in sized["items"]),sized
  assert "шестьсот на шестьсот миллиметров" in sized["speech"],sized
  # Exact filter for already offered item leaves its card visible, no repeated suggestion/voice.
  def browse(name):
   p.evaluate("(n)=>{const e=document.querySelector('#catalogSearch');e.value=n;e.dispatchEvent(new Event('input',{bubbles:true}))}",name)
   p.wait_for_timeout(1000)
   return p.locator("#mariaBrowseHint").inner_text()
  previousSpeech=snapshot(p)["speech"];oldHint=browse(first["items"][0]["name"]);assert "уже смотрели" in oldHint and snapshot(p)["speech"]==previousSpeech,oldHint
  assert p.evaluate("(n)=>window.mariaApp.state.filtered.some(x=>x.name===n)",first["items"][0]["name"])
  allShown=list(seen|keys(sized));newName=p.evaluate("(seen)=>window.mariaApp.state.products.find(x=>!seen.includes(x.brand+'|'+x.name)&&window.mariaApp.state.products.filter(y=>y.name===x.name).length===1).name",allShown)
  newHint=browse(newName);assert newName in newHint and "уже смотрели" not in newHint,newHint
  repeatedHint=browse(newName);assert "уже смотрели" in repeatedHint,repeatedHint
  print("BROWSE_HISTORY_NO_REPEAT_PASS",engine,json.dumps({"prior":oldHint,"new":newHint,"repeat":repeatedHint},ensure_ascii=False),flush=True)
  # Explicit named product still resolves even after it was shown.
  exact=first["items"][0]["name"];named=ask(p,"Покажи "+exact)
  assert any(x["name"]==exact for x in named["items"]) or p.evaluate("window.mariaApp.state.selected.floor?.name||window.mariaApp.state.selected.wall?.name")==exact,named
  p.screenshot(path=str(out/f"{engine}-catalogue.png"))
  print("SURFACE_DIVERSITY_HISTORY_PASS",engine,json.dumps({"floor":first,"wall":second,"other_wall":third,"other_floor":four,"next_floor":five,"unique_seen":len(seen)},ensure_ascii=False),flush=True)
  if engine=="chromium":
   for label,phrase in [("floor",first["speech"]),("wall",second["speech"]),("size",sized["speech"])]:
    result=p.evaluate("""async(text)=>{const {synthesizeMariaVoice}=await import('./assets/maria-voice/voice-local.js?v=20261227-local-r1');const a=await synthesizeMariaVoice(text);return {audio:a.audio,engine:a.engine,samples:a.samples,rate:a.sampleRate,peak:a.peak,diag:window.mariaLocalVoiceDiagnostics}}""",phrase)
    audio=base64.b64decode(result.pop("audio"));wf=wave.open(io.BytesIO(audio));assert wf.getframerate()==24000 and wf.getnchannels()==1 and wf.getnframes()==result["samples"] and result["peak"]>.02 and result["engine"]=="tiny-voca-ru" and result["diag"]["modelRevision"]=="406538817cc365e55b6571c12b81ca74e4cb878c"
    (out/f"actual-new-{label}.wav").write_bytes(audio);(out/f"actual-new-{label}.txt").write_text(phrase,encoding="utf8")
    print("REAL_LOCAL_VOICE_WAV_PASS",label,json.dumps({"text":phrase,"duration":wf.getnframes()/wf.getframerate(),**result},ensure_ascii=False),flush=True)
  assert not ext and not errors,(ext,errors)
  c.close();b.close()
server.shutdown()
