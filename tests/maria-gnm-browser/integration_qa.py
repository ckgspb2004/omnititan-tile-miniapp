import pathlib,sys,subprocess,base64,json,time
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
root=pathlib.Path(sys.argv[1]);audio=base64.b64encode(pathlib.Path(sys.argv[2]).read_bytes()).decode()
body=json.dumps({"audio":audio,"cues":[{"open":0.3}]*200})
server=subprocess.Popen([sys.executable,"-m","http.server","18797","--bind","127.0.0.1","--directory",str(root)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
out=pathlib.Path(sys.argv[3]);out.mkdir(parents=True,exist_ok=True)
try:
 with sync_playwright() as w:
  for name in ["chromium","webkit"]:
   b=getattr(w,name).launch(headless=True,**({"args":["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader","--disable-dev-shm-usage"]} if name=="chromium" else {}))
   try:
    ctx=b.new_context(viewport={"width":1280,"height":920}) if name=="chromium" else b.new_context(**w.devices["iPhone 13"])
    page=ctx.new_page();errors=[];speech=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.add_init_script("window.MARIA_SPEECH_ENDPOINT='http://127.0.0.1:18797'")
    def answer(route):
     speech.append(route.request.post_data)
     route.fulfill(status=200,content_type="application/json",body=body)
    page.route("**/api/maria/speech",answer)
    page.goto("http://127.0.0.1:18797/maria.html")
    page.wait_for_function("document.getElementById('catalogueCount').textContent.includes('193')",timeout=30000)
    page.locator("#toggleVoice").click()
    page.wait_for_function("window.mariaLiveDiagnostics?.stats.audioFrames>12 && window.mariaLiveDiagnostics.stats.jawMax>.025",timeout=30000)
    assert page.locator("#mariaLiveCanvas").get_attribute("data-live")=="speaking"
    page.locator("#mariaPortraitBox").screenshot(path=str(out/(name+"-live.png")))
    # Stop while actually speaking; preserve standard toggle semantics and terminate delayed audio.
    page.locator("#toggleVoice").click()
    page.wait_for_function("document.querySelector('#mariaLiveCanvas').dataset.live==='idle'")
    first=page.evaluate("window.mariaLiveDiagnostics.stats.audioFrames")
    page.wait_for_timeout(450)
    assert page.evaluate("window.mariaLiveDiagnostics.stats.audioFrames")==first
    assert len(speech)==1
    # Text/catalog works when real avatar is installed; choose a real source tile.
    page.locator("#chatQuestion").fill("Покажи плитку AXIMA")
    page.locator("#sendQuestion").click()
    page.wait_for_function("document.querySelectorAll('.tile-card').length>0")
    # Depending on voice toggle, wait or stop; no duplicate sends on failed route.
    if page.locator("#mariaLiveCanvas").get_attribute("data-live")=="speaking":page.locator("#toggleVoice").click()
    page.locator(".tile-card img").first.click()
    page.wait_for_function("document.getElementById('floorChosen').textContent!=='Не выбран' || document.getElementById('wallChosen').textContent!=='Не выбран'")
    assert not errors,errors
    print("INTEGRATED_R3_MOCK_VOICE_AND_TILE_PASS",name,"audio_frames",first,"calls",len(speech),flush=True)
    if name=="chromium":
     fallback=ctx.new_page();fallback.add_init_script("window.MARIA_SPEECH_ENDPOINT='http://127.0.0.1:18797'")
     fallback.route("**/api/maria/speech",answer)
     fallback.route("**/assets/maria-live/rig.bin",lambda r:r.abort())
     fallback.goto("http://127.0.0.1:18797/maria.html")
     fallback.locator("#toggleVoice").click()
     fallback.wait_for_function("document.getElementById('voiceStatus').textContent.includes('Мария говорит')",timeout=20000)
     fallback.wait_for_function("document.getElementById('voiceStatus').textContent==='Ответ завершён'",timeout=20000)
     assert not fallback.locator("#mariaLiveCanvas").count()
     print("INTEGRATED_EXISTING_UNANIMATED_VOICE_FALLBACK_PASS",flush=True)
    b.close()
   except:
    b.close();raise
finally:server.terminate()
