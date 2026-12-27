import json,time,os,hashlib,urllib.request
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
out=Path("consultant-proof");out.mkdir(exist_ok=True)
origin="https://ckgspb2004.github.io/omnititan-tile-miniapp"
exact={"maria.js":"94973672197d85ca640a7fba2dbb5eb2afa209a9","maria.html":"c352b70a98df91a8e33900499c161477bd93dcc5","index.html":"513ee4c31d60778c4a44030145631585da6aaa62"}
for fname in ["maria.css","room-renderer.js","assets/maria-live/live.js","assets/maria-body-proof/body.js","assets/maria-alex-approved-20261227.webp","assets/maria-voice/voice-local.js","assets/maria-voice/worker.js","data/official-axima-catalog.json","data/official-china-catalog.json"]:
 local=Path(fname).read_bytes();exact[fname]=hashlib.sha1(("blob "+str(len(local))+"\0").encode()+local).hexdigest()
for fname,sha in exact.items():
 with urllib.request.urlopen(origin+"/"+fname+"?v=20261227-consultant-r1",timeout=30) as response:
  b=response.read();actual=hashlib.sha1(("blob "+str(len(b))+"\0").encode()+b).hexdigest()
  assert response.status==200 and actual==sha,(fname,response.status,actual,sha)
  print("PUBLIC_R11_EXACT_HTTP200",fname,len(b),actual,flush=True)
def last(p):return p.locator("#chatLog .from-maria").last.inner_text()
def ask(p,q):
 p.locator("#chatQuestion").fill(q);p.locator("#sendQuestion").click()
 return last(p)
def cards(p):
 a=p.evaluate("""()=>({all:mariaApp.state.products.length,selected:mariaApp.state.selected,short:mariaApp.state.shortlist.map(x=>({name:x.name,brand:x.brand,format:x.format,photo:!!x.surface_photo})),filtered:mariaApp.state.filtered.map(x=>({name:x.name,brand:x.brand,format:x.format,photo:!!x.surface_photo})),target:mariaApp.state.dialog.shortlistSurface,room:mariaApp.state.roomName})""")
 assert a["all"]==193 and a["short"]==a["filtered"] and p.locator("#products .tile-card").count()==len(a["short"])
 assert all(x["photo"] for x in a["short"])
 assert all(x["name"] in last(p) for x in a["short"])
 return a
def selected(p):return p.evaluate("Object.fromEntries(Object.entries(mariaApp.state.selected).map(([k,v])=>[k,v?.name||null]))")
def reset(p):
 p.reload(wait_until="domcontentloaded");p.wait_for_function("document.querySelector('#catalogCountTop').textContent.startsWith('193')",timeout=45000)
with sync_playwright() as pw:
 for engine in ["webkit"]:
  b=getattr(pw,engine).launch(headless=True)
  c=b.new_context(**({"viewport":{"width":390,"height":844},"device_scale_factor":3,"has_touch":True,"is_mobile":True} if engine=="webkit" else {"viewport":{"width":1400,"height":1000}}))
  ext=[];tts=[];errors=[]
  def route(r):
   u=r.request.url
   if "/api/maria/speech" in u:tts.append(u);r.abort()
   elif u.startswith(origin+"/") or u.startswith("blob:"+origin+"/"):
    if "/assets/maria-live/vendor/callable/js/web.js" in u:r.abort()
    else:r.continue_()
   else:ext.append(u);r.abort()
  c.route("**/*",route);p=c.new_page();p.on("pageerror",lambda e:errors.append(str(e)))
  try:
   p.goto(origin+"/maria.html?v=20261227-consultant-r1",wait_until="domcontentloaded")
   p.wait_for_function("document.querySelector('#catalogCountTop').textContent.startsWith('193')",timeout=45000)
   greeting=ask(p,"Привет")
   a=cards(p);assert len(a["short"])==3 and a["target"] is None and selected(p)=={"floor":None,"wall":None}
   assert "примерить" in greeting.lower() and "рассчитать" in greeting.lower() and "пол или стены" in greeting
   p.wait_for_function("window.mariaLocalVoiceDiagnostics?.samples>24000 && window.mariaLiveDiagnostics?.stats.basicSignalFrames>3 && window.mariaLiveDiagnostics?.stats.basicJawMax>.045 && document.querySelector('#mariaLiveCanvas')?.dataset.mode==='basic' && document.querySelector('#voiceStatus').textContent.includes('новым голосом')",timeout=65000)
   p.screenshot(path=str(out/f"{engine}-greeting.png"))
   voice=p.evaluate("({engine:window.mariaLocalVoiceDiagnostics.engine,rate:window.mariaLocalVoiceDiagnostics.sampleRate,model:window.mariaLocalVoiceDiagnostics.modelRevision,jaw:window.mariaLiveDiagnostics.stats.basicJawMax})")
   assert voice["engine"]=="tiny-voca-ru" and voice["rate"]==24000 and voice["model"]=="406538817cc365e55b6571c12b81ca74e4cb878c"
   p.locator("#toggleVoice").click()
   ask(p,"Ещё варианты");other=cards(p);assert {x["name"] for x in a["short"]}.isdisjoint({x["name"] for x in other["short"]})
   assert selected(p)=={"floor":None,"wall":None}
   ask(p,"Для ванной");bath=cards(p);assert bath["room"]=="ванной" and bath["target"] is None and len(bath["short"])==3
   answer=ask(p,"На пол");floor=cards(p);assert floor["target"]=="floor" and "противоскольжения" in answer and "визуальные" in answer
   answer=ask(p,"Хочу светлую плитку 1200х600");matches=cards(p);assert matches["target"]=="floor" and len(matches["short"])>=2
   assert all("1200" in x["format"] and "600" in x["format"] for x in matches["short"])
   assert all(any(z in x["name"].lower() for z in ["светл","бел","light","white","ivory","bianco"]) for x in matches["short"])
   answer=ask(p,"Первый");assert selected(p)["floor"]==matches["short"][0]["name"] and selected(p)["wall"] is None
   assert p.locator("#roomSection").evaluate("(el)=>el.classList.contains('active')")
   assert "Применяю отдельную фотографию" in answer
   answer=ask(p,"На стены хочу белую плитку 1200х600");wall=cards(p);assert wall["target"]=="wall" and len(wall["short"])>=1
   assert all("1200" in x["format"] and "600" in x["format"] for x in wall["short"])
   ask(p,"Первый");assert selected(p)["wall"]==wall["short"][0]["name"] and selected(p)["floor"]==matches["short"][0]["name"]
   p.screenshot(path=str(out/f"{engine}-preview.png"))
   answer=ask(p,"Рассчитай площадь пола 12 м²");assert "12" in answer and p.locator("#calcSection").evaluate("(el)=>el.classList.contains('active')")
   assert p.evaluate("mariaApp.state.areaOverrides.floor")==12
   before=selected(p);answer=ask(p,"Нет спасибо");assert "не тороплю" in answer and selected(p)==before
   answer=ask(p,"Сколько стоит");assert "подтверждает менеджер" in answer or "подтверждает" in answer
   assert selected(p)==before
   # Existing search remains unconstrained after explicit input.
   p.locator('[data-target="catalogSection"]').click();p.locator("#catalogSearch").fill("Медан")
   assert p.locator("#products .tile-card").count()==2
   assert not ext and not tts and not errors,(ext,tts,errors)
   print("PUBLIC_CONSULTANT_R11_UI_PASS",engine,json.dumps({"catalog":193,"greeting":a["short"],"alternatives":other["short"],"bathroom_floor":matches["short"],"wall":wall["short"],"selected":before,"calculated_floor_m2":12,"voice":voice,"no_external":True,"user_decline_preserved":True},ensure_ascii=False),flush=True)
  except Exception:
   p.screenshot(path=str(out/f"{engine}-failure.png"))
   print("CONSULTANT_R11_DIAGNOSTIC",engine,last(p),p.evaluate("({short:mariaApp.state.shortlist,room:mariaApp.state.roomName,selected:mariaApp.state.selected,target:mariaApp.state.dialog.shortlistSurface,voice:window.mariaLocalVoiceDiagnostics||null,stats:window.mariaLiveDiagnostics?.stats||null})"),ext,tts,errors,flush=True)
   raise
  finally:c.close();b.close()

