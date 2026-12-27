# Actual Chromium and mobile WebKit QA in an isolated runner, no production writes.
import pathlib,sys,json,time,subprocess,os,hashlib
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
root=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=True)
server=subprocess.Popen([sys.executable,"-m","http.server","18796","--bind","127.0.0.1","--directory",str(root)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
 with sync_playwright() as w:
  for name in ["chromium","webkit"]:
   b=None
   try:
    b=getattr(w,name).launch(headless=True,**({"args":["--no-sandbox","--enable-unsafe-swiftshader","--use-angle=swiftshader","--disable-dev-shm-usage"]} if name=="chromium" else {}))
    ctx=b.new_context(viewport={"width":740,"height":1140},device_scale_factor=1) if name=="chromium" else b.new_context(**w.devices["iPhone 13"])
    page=ctx.new_page();errors=[];external=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("request",lambda r:external.append(r.url) if not r.url.startswith(("http://127.0.0.1:18796/","blob:","data:")) else None)
    page.goto("http://127.0.0.1:18796/index.html")
    page.wait_for_function("window.qaReady===true",timeout=30000)
    for label in ["reset","jaw","smile","blink"]:
     page.locator("#"+label).click()
     page.locator("#stage").screenshot(path=str(out/(name+"-"+label+".png")))
    state=page.evaluate("window.qa.gl()");assert state["error"]==0
    neutral=np.asarray(Image.open(out/(name+"-reset.png")).convert("RGB"))
    for label in ["jaw","smile","blink"]:
     changed=int(np.any(neutral!=np.asarray(Image.open(out/(name+"-"+label+".png")).convert("RGB")),axis=-1).sum());assert changed>8,(label,changed)
     print("BROWSER_MORPH_RENDER",name,label,changed,flush=True)
    page.locator("#reset").click()\n    page.evaluate("Object.assign(window.qa.stats,{frames:0,animatedFrames:0,jawMax:0,renderMs:[],audioFrames:0,networkErrors:0})")\n    page.locator("#speak").click()
    page.wait_for_function("window.qa.stats.audioFrames>10 && window.qa.stats.animatedFrames>5 && window.qa.stats.jawMax>0.025",timeout=60000)
    page.locator("#stage").screenshot(path=str(out/(name+"-speech.png")))
    page.wait_for_function("window.qa.getState().status==='Тест речи закончен'",timeout=30000)
    stats=page.evaluate("window.qa.stats")\n    assert stats["audioFrames"]>10 and stats["animatedFrames"]>5 and stats["jawMax"]>.025,stats
    state=page.evaluate("window.qa.getState()");print("BROWSER_REAL_AUDIO_MOTION",name,stats["audioFrames"],stats["jawMax"],stats["animatedFrames"],"delay",state["delay"],"channels",len(state["modelNames"]),"median_render_ms",float(np.median(stats["renderMs"])),flush=True)
    assert len(state["modelNames"])>=50 and stats["networkErrors"]==0 and not errors and not external,(name,errors,external)
    print("BROWSER_LOCAL_AVATAR_PASS",name,flush=True)
   except Exception as e:
    print("BROWSER_LOCAL_AVATAR_FAILED",name,type(e).__name__,str(e)[:1000],flush=True)
    if name=="chromium":raise
   finally:
    if b:b.close()
finally:
 server.terminate()
