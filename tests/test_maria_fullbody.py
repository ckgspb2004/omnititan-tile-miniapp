import threading,http.server,functools,time,os,json,math,base64,io,wave,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
p=Path(__file__).resolve().parents[1]
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(p)))
threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{server.server_port}'
buf=io.BytesIO()
with wave.open(buf,'wb') as w:
 w.setnchannels(1);w.setsampwidth(2);w.setframerate(16000);w.writeframes(bytes(16000*2*4))
# Silent test material plus explicit cues — no external TTS calls; this verifies the actual audio-clock plumbing.
speech={'audio':base64.b64encode(buf.getvalue()).decode(),'cues':[{'open':(i%8)/8} for i in range(100)]}
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN') or None,headless=True,args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 context=browser.new_context(viewport={'width':1280,'height':920})
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('console',lambda msg:print('BROWSER_CONSOLE',msg.type,msg.text[:400],flush=True) if msg.type in ('error','warning') else None);page.on('requestfailed',lambda req:print('LOCAL_REQUEST_FAILED',req.url[:200],req.failure,flush=True) if req.url.startswith(url) else None)
 def route(r):
  if '/api/maria/speech' in r.request.url:
   r.fulfill(status=200,content_type='application/json',body=json.dumps(speech),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'})
  elif r.request.url.startswith(url):r.continue_()
  else:r.abort()
 page.route('**/*',route)
 page.goto(url+'/maria.html',wait_until='domcontentloaded');page.wait_for_function("document.getElementById('catalogCountTop').textContent.includes('193')",timeout=15000)
 assert page.locator('#mariaAvatarStage').is_hidden();print('CATALOG193_UNCHANGED')
 page.locator('#mariaAvatarToggle').click()
 try:
  page.wait_for_function("document.getElementById('mariaAvatarStage').dataset.rig==='skinned' || document.getElementById('mariaAvatarStatus').textContent.includes('недоступно')",timeout=20000)
 except Exception:
  print('AVATAR_LOAD_TIMEOUT_STATE',page.locator('#mariaAvatarStatus').text_content(),errors,flush=True);page.screenshot(path=str(p/'maria-local-avatar.png'));raise
 print('AVATAR_LOAD_STATE',page.locator('#mariaAvatarStatus').text_content(),errors,flush=True)
 assert page.locator('#mariaAvatarStage').get_attribute('data-rig')=='skinned'

 info=page.locator('#mariaAvatarStage').evaluate('(e)=>({...e.dataset})')
 assert 'walk' in info['clips'] and 'idle' in info['clips'] and 'explain' in info['clips']
 print('REAL_GLTF_SKIN_AND_CLIPS',info)
 try:
  page.wait_for_function("document.getElementById('mariaAvatarCanvas').dataset.frame!==undefined && document.getElementById('mariaAvatarCanvas').dataset.legPose!==undefined",timeout=25000)
 except Exception:
  print('NO_RENDERED_FRAME',errors,page.locator('#mariaAvatarStatus').text_content(),flush=True);raise
 page.locator('#mariaAvatarWalk').click()
 p1=page.locator('#mariaAvatarCanvas').get_attribute('data-walk-x');l1=page.locator('#mariaAvatarCanvas').get_attribute('data-leg-pose')
 page.wait_for_function("([x,leg])=>{const e=document.getElementById('mariaAvatarCanvas');return typeof e.dataset.legPose==='string' && e.dataset.walkX!==x && e.dataset.legPose!==leg}",arg=[p1,l1],timeout=20000)
 p2=page.locator('#mariaAvatarCanvas').get_attribute('data-walk-x');l2=page.locator('#mariaAvatarCanvas').get_attribute('data-leg-pose');assert l1!=l2,(l1,l2)
 assert p1!=p2,(p1,p2);print('REAL_WALK_TRANSLATION',p1,p2)
 page.wait_for_function("document.getElementById('mariaAvatarCanvas').dataset.avatarMode==='idle'",timeout=40000)
 page.locator('#mariaAvatarStage').screenshot(path=str(p/'maria-local-avatar.png'))
 page.locator('#chatQuestion').fill('Подбери светлую плитку для ванной');page.locator('#sendQuestion').click();page.wait_for_function("document.getElementById('chatLog').textContent.includes('ванн')",timeout=5000)
 assert page.locator('#chatLog .from-maria').count()>=2;print('CONSULTANT_CHAT_UNCHANGED')
 page.locator('#chatQuestion').fill('Какая толщина Barcelona кофейная?');page.locator('#sendQuestion').click();page.wait_for_function("document.getElementById('chatLog').textContent.includes('толщина 10 мм')",timeout=5000);print('REAL_CATALOG_SPECIFICATION_PASS')
 page.locator('#toggleVoice').click()
 page.wait_for_function("Number(document.getElementById('mariaAvatarCanvas').dataset.mouthOpen)>0.20",timeout=10000)
 assert page.locator('#mariaAvatarCanvas').get_attribute('data-avatar-mode')=='explain';assert float(page.locator('#mariaAvatarCanvas').get_attribute('data-jaw-angle'))>.02
 print('ACTUAL_AUDIO_CLOCK_OPENS_JAW',page.locator('#mariaAvatarCanvas').get_attribute('data-mouth-open'))
 page.wait_for_function("document.getElementById('voiceStatus').textContent.includes('завершён')",timeout=10000)
 assert float(page.locator('#mariaAvatarCanvas').get_attribute('data-mouth-open'))<.01
 print('VOICE_END_CLOSES_JAW')
 page.locator('#mariaAvatarToggle').click();assert page.locator('#mariaAvatarStage').is_hidden();assert '193' in page.locator('#catalogCountTop').inner_text();print('PORTRAIT_FALLBACK_AND_CATALOG_PASS')
 assert not errors,errors
 browser.close()
print('MARIA_FULLBODY_AVATAR_LOCAL_E2E_PASS')
server.shutdown()
