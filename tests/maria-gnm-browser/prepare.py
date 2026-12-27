import pathlib,sys,json,hashlib,base64,shutil
import numpy as np
root=pathlib.Path(sys.argv[1]);asset=pathlib.Path(sys.argv[2]);motion=pathlib.Path(sys.argv[3]);web=pathlib.Path(sys.argv[4]);web.mkdir(parents=True,exist_ok=True)
p=asset/"maria-gnm-development-rig.npz";manifest=json.loads((asset/"manifest.json").read_text())
assert hashlib.sha256(p.read_bytes()).hexdigest()==manifest["sha256"]=="db8e4e2321dfdd2e2db26ca302ab0ebe53f1e6b10835c0dd434b550b2315df42"
assert manifest["channels"]==manifest["nonzero_channels"]==68
d=np.load(p,allow_pickle=False);fields={'positions':d['vertices'].astype('<f4'),'uv':d['uv_px'].astype('<f4'),'groups':np.argmax(d['group_weights'],axis=0).astype('<f4'),'indices':d['triangles'].astype('<u4'),'morphs':d['expression_deltas'].astype('<f4')}
meta={'names':d['names'].tolist(),'groupNames':d['group_names'].tolist(),'width':int(d['source_size'][0]),'height':int(d['source_size'][1]),'cameraPosition':d['camera_position'].tolist(),'cameraRotation':d['camera_rotation'].tolist(),'focal':d['focal_length'].tolist(),'principal':d['principal_point'].tolist(),'skew':float(d['skew'][0]),'fields':{}}
offset=0
with (web/'rig.bin').open('wb') as f:
 for k,v in fields.items():
  buf=v.tobytes();meta['fields'][k]={'offset':offset,'count':v.size,'shape':list(v.shape)};f.write(buf);offset+=len(buf)
(web/'rig.json').write_text(json.dumps(meta))
photo=root/"assets/maria-alex-approved-20261227.webp";b=photo.read_bytes()
assert hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()=="a0b6d1ba8e904dfcfc238011e6ffa22aceb48ba1"
shutil.copy(photo,web/'approved.webp')
src=root/'tests/maria-gnm-browser'
for n in ('index.html','rig.js'):shutil.copy(src/n,web/n)
patches=json.loads((src/'reference-patches.json').read_text())
assert set(patches)=={'reference-mouth.webp','reference-eyes.webp'}
for n,b in patches.items():(web/n).write_bytes(base64.b64decode(b,validate=True))
shutil.copytree(motion/'vendor',web/'vendor')
shutil.copy(motion/'speech-qa.wav',web/'speech-qa.wav')
print("BROWSER_BUILD_EXACT_RIG_RUNTIME",offset)
