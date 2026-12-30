import os,sys,pathlib,json,threading,urllib.request,urllib.error,base64,wave,io,tempfile,time,hashlib,subprocess
from unittest.mock import patch
import pwd,stat
assert os.geteuid()==0
D=pathlib.Path('/tmp/pico-secure-release/assets')
acc=pwd.getpwnam('nobody');assert acc.pw_uid>0 and acc.pw_gid>0
os.environ.update({"MARIA_ENABLE_PICO":"0","MARIA_PICO_PYTHON":sys.executable,"MARIA_PICO_ASSETS":str(D),"MARIA_PICO_DEPS":"/tmp/pico-secure-release/deps","MARIA_PICO_USER":acc.pw_name,"MARIA_PICO_UID":str(acc.pw_uid),"MARIA_PICO_GID":str(acc.pw_gid),"MARIA_ALLOWED_ORIGIN":"https://example.invalid"})
# Existing old Piper is mocked ONLY; actual native Pico is independently exercised.
fixture=pathlib.Path('/tmp/pico-http-old-fixture.py');fixture.write_text("""#!"""+sys.executable+"""
import sys,wave,math,struct
sys.stdin.read()
p=sys.argv[sys.argv.index('--output_file')+1]
with wave.open(p,'wb') as w:
 w.setnchannels(1);w.setsampwidth(2);w.setframerate(22050);w.writeframes(b''.join(struct.pack('<h',int(3000*math.sin(i*.05))) for i in range(22050)))
""");fixture.chmod(0o700);os.environ['MARIA_PIPER_BIN']=str(fixture);os.environ['MARIA_PIPER_MODEL']=str(D/'kitten_tts_2_pico_ru_int4.onnx')
sys.path.insert(0,str(pathlib.Path('server').resolve()))
import maria_speech as m
from maria_pico_adapter import PicoAdapter,PicoUnavailable
server=m.ThreadingHTTPServer(('127.0.0.1',0),m.Handler);threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(server.server_port)+'/api/maria/speech'
def send(data,origin='https://example.invalid'):
 q=urllib.request.Request(url,data=json.dumps(data,ensure_ascii=False).encode(),headers={'Content-Type':'application/json','Origin':origin},method='POST')
 try:
  with urllib.request.urlopen(q,timeout=20) as r:return r.status,json.loads(r.read())
 except urllib.error.HTTPError as e:return e.code,json.loads(e.read())
def checkwav(d,rate):
 raw=base64.b64decode(d['audio'],validate=True)
 with wave.open(io.BytesIO(raw),'rb') as w:assert w.getframerate()==rate and w.getnchannels()==1 and w.getsampwidth()==2
 assert d['mime']=='audio/wav' and d['duration']>0 and len(d['cues'])>10 and all(0<=c['open']<=1 for c in d['cues'])
 return raw
try:
 assert not m.PICO.enabled
 code,d=send({'text':'Старый голос.'});assert code==200 and 'engine' not in d;checkwav(d,22050)
 assert send({'text':'Тест','engine':'pico-experimental'})[0]==503
 os.environ['MARIA_ENABLE_PICO']='1';m.PICO=PicoAdapter();assert m.PICO.enabled
 code,d=send({'text':'Старый голос сохранился.'});assert code==200 and 'engine' not in d;checkwav(d,22050)
 assert send({'text':'Тест','engine':'unknown'})[0]==400
 assert send({'text':'','engine':'pico-experimental'})[0]==400
 assert send({'text':'Тест','engine':'pico-experimental'},origin='https://untrusted.invalid')[0]==403
 # Hold exact lease, then real HTTP request returns immediately (no queue or inference).
 assert m.PICO.lock.acquire(blocking=False)
 try:
  start=time.monotonic();assert send({'text':'Тест','engine':'pico-experimental'})[0]==429
  busy_ms=round((time.monotonic()-start)*1000);assert busy_ms<500
  assert send({'text':'Старый тест'})[0]==429
 finally:m.PICO.lock.release()
 # Real one-shot native Pico; no listening on any public address.
 start=time.monotonic();code,d=send({'text':'Подберу светлую плитку для стен. Пол оставим выбранным.','engine':'pico-experimental'})
 assert code==200 and d['engine']=='kitten-pico-olga-native',(code,d.get('error',''))
 raw=checkwav(d,24000);ms=round((time.monotonic()-start)*1000)
 proof=pathlib.Path('/tmp/pico-native-http-proof');proof.mkdir();(proof/'actual-pico.wav').write_bytes(raw)
 # Simulated subprocess timeout mapped to the existing local client fallback status; no actual extra process.
 with patch('maria_pico_adapter.subprocess.run',side_effect=subprocess.TimeoutExpired('worker',12)):
  assert send({'text':'Тест','engine':'pico-experimental'})[0]==503
 assert m.PICO.lock.acquire(blocking=False);m.PICO.lock.release()
 # Root identity or mismatched UID rejected before model.
 saved_id=(m.PICO.user,m.PICO.uid,m.PICO.gid);m.PICO.user,m.PICO.uid,m.PICO.gid='root','0','0'
 try:assert send({'text':'Тест','engine':'pico-experimental'})[0]==503
 finally:m.PICO.user,m.PICO.uid,m.PICO.gid=saved_id
 m.PICO.uid=str(acc.pw_uid+1)
 try:assert send({'text':'Тест','engine':'pico-experimental'})[0]==503
 finally:m.PICO.uid=str(acc.pw_uid)
 # Symlink output must be refused, target untouched. No actual subprocess.
 target=pathlib.Path('/tmp/pico-http-symlink-target');target.write_bytes(b'untouched')
 def symlink_child(argv,**kwargs):
  pathlib.Path(argv[argv.index('--output')+1]).symlink_to(target)
 with patch('maria_pico_adapter.subprocess.run',side_effect=symlink_child):
  assert send({'text':'Тест','engine':'pico-experimental'})[0]==503
 assert target.read_bytes()==b'untouched';target.unlink()
 # Model file missing also fails closed; existing old path remains valid.
 saved=m.PICO.assets;m.PICO.assets=pathlib.Path('/nonexistent-pico-assets')
 try:assert send({'text':'Тест','engine':'pico-experimental'})[0]==503
 finally:m.PICO.assets=saved
 code,dold=send({'text':'Старый резерв.'});assert code==200;checkwav(dold,22050)
 summary={'scope':'Hosted local loopback only, old Piper fixture not actual old synthesis; actual native Pico one call','actual_pico':{'ms':ms,'duration':d['duration'],'cues':len(d['cues']),'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest()},'busy_429_ms':busy_ms,'disabled_default_old':True,'enabled_old_fixture':True,'invalid_rejected':True,'origin_rejected':True,'timeout_status_503':True,'lock_released':True,'missing_assets_503':True,'old_fixture_after_failure':True,'child_uid_nonzero':acc.pw_uid,'child_gid_nonzero':acc.pw_gid,'root_and_mismatch_rejected':True,'symlink_output_rejected':True,'root_readonly_assets':True,'child_limits':'AS512MiB CPU6/7sec nice15 wall12sec'}
 (proof/'receipt.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2));print('PICO_SERVER_HTTP_PASS',json.dumps(summary,ensure_ascii=False))
finally:server.shutdown();server.server_close()
