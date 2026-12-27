import json,base64,wave,os,hashlib,urllib.request
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from playwright.sync_api import sync_playwright
out=Path("dimensions-proof");out.mkdir(exist_ok=True)
origin="https://ckgspb2004.github.io/omnititan-tile-miniapp"
exact={"maria.js":"4d4c44a5e447db56d4d918418eb61146c55a24e1","maria.html":"5b0afe785dced880792bd2725c88db7712765a1d","index.html":"76525646889f2ee7b5e95303ef420a9fa00d154e"}
for fname in ["assets/maria-approved-walk-20261227.mp4","assets/maria-approved-walk-frames/frame-01.webp","assets/maria-voice/voice-local.js","assets/maria-voice/worker.js","assets/maria-live/live.js","assets/maria-alex-approved-20261227.webp"]:
 local=Path(fname).read_bytes();exact[fname]=hashlib.sha1(("blob "+str(len(local))+"\0").encode()+local).hexdigest()
for fname,sha in exact.items():
 with urllib.request.urlopen(origin+"/"+fname+"?v=20261227-dimensions-r1",timeout=30) as response:
  b=response.read();actual=hashlib.sha1(("blob "+str(len(b))+"\0").encode()+b).hexdigest()
  assert response.status==200 and actual==sha,(fname,response.status,actual,sha)
  print("PUBLIC_R13_EXACT_HTTP200",fname,len(b),actual,flush=True)
init="""window.__spoken=[];const send=Worker.prototype.postMessage;Worker.prototype.postMessage=function(data,...args){if(data?.type==="speak")window.__spoken.push(data.text);return send.call(this,data,...args)};"""
def ask(p,q):
 p.locator("#chatQuestion").fill(q);p.locator("#sendQuestion").click()
def captured(p,n,fragment):
 p.wait_for_function("(n)=>window.__spoken.length>n",arg=n,timeout=60000)
 text=p.evaluate("window.__spoken.at(-1)")
 assert fragment in text,(fragment,text)
 assert not any(t in text for t in ["120101","21201","1200","600×","600х","1200x"]),text
 p.wait_for_function("window.mariaApp.state.speaking && window.mariaApp.state.audioSource?.buffer && window.mariaLocalVoiceDiagnostics?.samples>24000 && window.mariaLiveDiagnostics?.stats.basicSignalFrames>3",timeout=60000)
 assert p.evaluate("window.mariaLocalVoiceDiagnostics.engine")=="tiny-voca-ru"
 assert p.evaluate("window.mariaLocalVoiceDiagnostics.modelRevision")=="406538817cc365e55b6571c12b81ca74e4cb878c"
 return text
def save_audio(p,name):
 d=p.evaluate("""()=>{const b=mariaApp.state.audioSource.buffer,a=b.getChannelData(0),bytes=new Uint8Array(a.length*2),v=new DataView(bytes.buffer);let peak=0;for(let i=0;i<a.length;i++){const x=Math.max(-1,Math.min(1,a[i]));peak=Math.max(peak,Math.abs(x));v.setInt16(i*2,x<0?x*32768:x*32767,true)}let s="";for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return{rate:b.sampleRate,samples:a.length,peak,pcm:btoa(s)}}""")
 assert d["samples"]>d["rate"]*2 and d["peak"]>.05
 with wave.open(str(out/name),"wb") as w:
  w.setnchannels(1);w.setsampwidth(2);w.setframerate(d["rate"]);w.writeframes(base64.b64decode(d["pcm"]))
 return {k:v for k,v in d.items() if k!="pcm"}
def stop(p):
 p.evaluate("mariaApp.stopSpeech()")
 p.wait_for_function("!mariaApp.state.speaking")
def open_site(pw,engine):
 b=getattr(pw,engine).launch(headless=True)
 options={"viewport":{"width":390,"height":844},"device_scale_factor":3,"has_touch":True,"is_mobile":True} if engine=="webkit" else {"viewport":{"width":1400,"height":1000}}
 c=b.new_context(**options);c.add_init_script(init)
 ext=[];tts=[];errors=[]
 def route(r):
  u=r.request.url
  if "/api/maria/speech" in u:tts.append(r.request.post_data_json);r.abort()
  elif u.startswith(origin+"/") or u.startswith("blob:"+origin+"/"):
   if "/assets/maria-live/vendor/callable/js/web.js" in u:r.abort()
   else:r.continue_()
  else:ext.append(u);r.abort()
 c.route("**/*",route);p=c.new_page();p.on("pageerror",lambda e:errors.append(str(e)))
 p.goto(origin+"/maria.html?v=20261227-dimensions-r1",wait_until="domcontentloaded")
 p.wait_for_function("document.querySelector('#catalogCountTop').textContent.startsWith('193')",timeout=45000)
 return b,c,p,ext,tts,errors
with sync_playwright() as pw:
 for engine in ["webkit"]:
  b,c,p,ext,tts,err=open_site(pw,engine)
  try:
   ask(p,"Привет")
   p.wait_for_function("window.mariaRecordedWalkDiagnostics?.complete===true",timeout=30000)
   walk=p.evaluate("window.mariaRecordedWalkDiagnostics")
   assert walk["nativeLast"]>4 or walk["framesDrawn"]==124,walk
   greeting=captured(p,0,"шестьсот на шестьсот миллиметров")
   assert "тысяча двести на шестьсот миллиметров" in greeting
   assert "Travertino White" in greeting and "AA120101T" not in greeting
   written=p.locator("#chatLog .from-maria").last.inner_text()
   assert "AA120101T" in written and "1200 × 600 мм" in written and "600 × 600 мм" in written
   assert p.locator("#products .tile-card").count()==3
   audio=save_audio(p,f"{engine}-greeting-real.wav")
   p.screenshot(path=str(out/f"{engine}-greeting.png"))
   stop(p)
   # Different true catalogue format, not a mocked response.
   ask(p,"Покажи плитку AGE ART 1200х200")
   narrow=captured(p,1,"тысяча двести на двести миллиметров")
   assert "1200 × 200 мм" in p.locator("#chatLog .from-maria").last.inner_text()
   assert all("1200" in x["format"] and "200" in x["format"] for x in p.evaluate("mariaApp.state.shortlist"))
   small=save_audio(p,f"{engine}-1200x200-real.wav")
   p.screenshot(path=str(out/f"{engine}-narrow.png"));stop(p)
   assert not tts and not ext and not err,(tts,ext,err)
   row={"walk":walk,"engine":engine,"greeting_worker":greeting,"narrow_worker":narrow,"greeting_wav":audio,"narrow_wav":small,"real_external_calls":0}
   (out/f"{engine}.json").write_text(json.dumps(row,ensure_ascii=False,indent=2))
   print("PUBLIC_R13_DIMENSION_SPEECH_REAL_WAVEFORM_PASS",json.dumps(row,ensure_ascii=False),flush=True)
  except Exception:
   p.screenshot(path=str(out/f"{engine}-failure.png"))
   print("DIMENSION_SPEECH_DIAG",engine,p.evaluate("({spoken:window.__spoken,last:mariaApp.state.lastReply,prepared:mariaApp.state.lastSpeech,voice:window.mariaLocalVoiceDiagnostics||null,stats:window.mariaLiveDiagnostics?.stats||null,status:document.querySelector('#voiceStatus').textContent})"),tts,ext,err,flush=True)
   raise
  finally:c.close();b.close()

