import pathlib,sys,hashlib,urllib.request,time,json,base64
from playwright.sync_api import sync_playwright
live=pathlib.Path(sys.argv[1]);wav=pathlib.Path(sys.argv[2]);out=pathlib.Path(sys.argv[3]);out.mkdir(parents=True,exist_ok=True)
sites=["https://ckgspb2004.github.io/omnititan-tile-miniapp/","https://ageart.com.ru/omnititan-showroom/"]
paths=["maria.html","maria.js","maria.css","index.html","assets/maria-live/live.js","assets/maria-live/rig.json","assets/maria-live/approved.webp","assets/maria-live/vendor/callable/js/web.js"]
def read(url):
 with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0"}),timeout=15) as r:return r.read()
for base in sites:
 deadline=time.monotonic()+180
 while True:
  try:passed=read(base+"maria.html?v=20261227-r4")== (live/"maria.html").read_bytes()
  except Exception as e:print("PUBLIC_STATIC_WAIT",base,type(e).__name__,flush=True);passed=False
  if passed:break
  assert time.monotonic()<deadline,("expected public release not visible",base)
  time.sleep(15)
 for p in paths:
  url=base+p+("?v=20261227-r4" if p in ("maria.html","maria.js","maria.css","index.html") else "")
  assert hashlib.sha256(read(url)).hexdigest()==hashlib.sha256((live/p).read_bytes()).hexdigest(),(base,p)
 print("R4_PUBLIC_STATIC_EXACT",base,len(paths),flush=True)
reply=json.dumps({"audio":base64.b64encode(wav.read_bytes()).decode(),"cues":[{"open":0.3}]*200})
with sync_playwright() as w:
 for base,name in [(sites[0],"chromium"),(sites[1],"chromium"),(sites[1],"webkit")]:
  b=getattr(w,name).launch(headless=True,**({"args":["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader","--disable-dev-shm-usage"]} if name=="chromium" else {}))
  try:
   ctx=b.new_context(viewport={"width":1280,"height":920}) if name=="chromium" else b.new_context(**w.devices["iPhone 13"])
   page=ctx.new_page();errors=[];speech=[];network=[];console=[]
   page.on("pageerror",lambda e:errors.append(str(e)))
   page.on("requestfailed",lambda q:network.append((q.url.split("?")[0][-140:],str(q.failure))))
   page.on("response",lambda q:network.append((q.url.split("?")[0][-140:],q.status)) if q.status>=400 and "maria-live" in q.url else None)
   page.on("console",lambda m:console.append(m.text[:300]) if m.type=="error" else None)
   def answer(route):
    if route.request.method=="OPTIONS":
     route.fulfill(status=204,headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type"})
    else:
     speech.append(route.request.post_data);route.fulfill(status=200,content_type="application/json",headers={"Access-Control-Allow-Origin":"*"},body=reply)
   page.route("**/api/maria/speech",answer)
   page.goto(base+"maria.html?v=20261227-r4",wait_until="domcontentloaded")
   page.wait_for_function("document.getElementById('catalogueCount').textContent.includes('193')",timeout=45000)
   page.locator("#toggleVoice").click()
   try:
    page.wait_for_function("window.mariaLiveDiagnostics?.stats.audioFrames>6 && window.mariaLiveDiagnostics.stats.jawMax>.025",timeout=16000)
   except:
    # Cold public downloads may exceed the guarded fallback interval.
    print("R4_PUBLIC_COLD_STATUS",base,name,page.locator("#voiceStatus").inner_text(),len(speech),"diagnostics",page.evaluate("Boolean(window.mariaLiveDiagnostics)"),"network",network[:12],"console",console[:5],flush=True)
    try:page.wait_for_function("Boolean(window.mariaLiveDiagnostics)",timeout=45000)
    except:
     print("R4_PUBLIC_LOAD_BLOCKED",base,name,page.locator("#voiceStatus").inner_text(),"network",network[:20],"console",console[:10],errors[:5],flush=True)
     raise
    page.locator("#chatQuestion").fill("Здравствуйте")
    page.locator("#sendQuestion").click()
    page.wait_for_function("window.mariaLiveDiagnostics?.stats.audioFrames>6 && window.mariaLiveDiagnostics.stats.jawMax>.025",timeout=30000)
   assert page.locator("#mariaLiveCanvas").get_attribute("data-live")=="speaking"
   page.locator("#mariaPortraitBox").screenshot(path=str(out/((base.split('/')[2])+"-"+name+".png")))
   page.locator("#toggleVoice").click()
   page.wait_for_function("document.querySelector('#mariaLiveCanvas').dataset.live==='idle'")
   page.locator("#chatQuestion").fill("Покажи плитку AXIMA")
   page.locator("#sendQuestion").click()
   page.wait_for_function("document.querySelectorAll('.tile-card').length>0")
   if page.locator("#mariaLiveCanvas").get_attribute("data-live")=="speaking":page.locator("#toggleVoice").click()
   page.locator(".tile-card img").first.click()
   page.wait_for_function("document.getElementById('floorChosen').textContent!=='Не выбран' || document.getElementById('wallChosen').textContent!=='Не выбран'")
   assert not errors,errors
   print("R4_PUBLIC_BROWSER_EXISTING_SITE_PASS",base,name,len(speech),"VOICE_MOCK_SYNTHETIC_ONLY",flush=True)
  finally:b.close()
