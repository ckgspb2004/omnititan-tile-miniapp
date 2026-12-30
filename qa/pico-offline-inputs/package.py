import pathlib,hashlib,shutil,json
root=pathlib.Path("/tmp/pico-offline-inputs")
D=pathlib.Path("/tmp/pico-native")
assets=root/"assets";assets.mkdir()
for n in ["kitten_tts_2_pico_ru_int4.onnx","voices_ru.npz","vocab.json","style.bin","kittenref/__init__.py","kittenref/espeak.py","kittenref/phonemize_v1.py"]:
 p=assets/n;p.parent.mkdir(exist_ok=True,parents=True);shutil.copyfile(D/n,p)
for a in ("cp310","cp312"):
 p=root/"wheels"/a
 assert len(list(p.glob("*.whl")))==9
 shutil.copyfile("qa/pico-offline-inputs/requirements-"+a+".txt",p/"requirements.txt")
 # Require exact hash set, no unexpected files or package substitutions.
 expected={x.split("--hash=sha256:")[1].strip() for x in (p/"requirements.txt").read_text().splitlines() if x.strip()}
 actual={hashlib.sha256(f.read_bytes()).hexdigest() for f in p.glob("*.whl")}
 assert expected==actual,(a,len(expected),len(actual))
# Deduplicate common identical wheels; each ABI has a direct requirements file and shared wheelhouse.
common=root/"wheels"/"common";common.mkdir()
for p in sorted((root/"wheels"/"cp310").glob("*.whl")):
 q=root/"wheels"/"cp312"/p.name
 if q.is_file():
  assert hashlib.sha256(p.read_bytes()).digest()==hashlib.sha256(q.read_bytes()).digest()
  shutil.move(p,common/p.name);q.unlink()
assert len(list(common.glob("*.whl")))==7
assert len(list((root/"wheels"/"cp310").glob("*.whl")))==2 and len(list((root/"wheels"/"cp312").glob("*.whl")))==2
manifest={p.relative_to(root).as_posix():{"size":p.stat().st_size,"sha256":hashlib.sha256(p.read_bytes()).hexdigest()} for p in sorted(root.rglob("*")) if p.is_file()}
(root/"MANIFEST.json").write_text(json.dumps(manifest,sort_keys=True,indent=2))
print("PUBLIC_UPSTREAM_PACKAGE_READY",len(manifest),sum(x["size"] for x in manifest.values()),hashlib.sha256((root/"MANIFEST.json").read_bytes()).hexdigest())
