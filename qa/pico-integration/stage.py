import ast,hashlib,json,pathlib,urllib.request,urllib.parse,urllib.error,gzip,io,struct,math,zipfile
D=pathlib.Path("assets/maria-pico");assert D.is_dir()


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        u=urllib.parse.urlsplit(newurl)
        if u.scheme!="https" or u.username or u.password or u.port not in(None,443) or u.hostname not in ("huggingface.co","us.aws.cdn.hf.co"):
            raise RuntimeError("UNEXPECTED_REDIRECT_HOST")
        if getattr(req,"_pico_redirected",False):raise RuntimeError("SECOND_REDIRECT_REFUSED")
        q=super().redirect_request(req,fp,code,msg,headers,newurl);q._pico_redirected=True;return q
op=urllib.request.build_opener(urllib.request.ProxyHandler({}),SafeRedirect())
def get(url,cap):
    try:
        with op.open(url,timeout=30) as r:
            assert r.status==200
            b=r.read(cap+1)
    except urllib.error.HTTPError as e:
        print("OFFICIAL_SOURCE_STOP",e.code,urllib.parse.urlsplit(url).hostname);raise SystemExit(12)
    assert len(b)<=cap
    return b
def exact(url,size,sha):
    b=get(url,size);assert len(b)==size and hashlib.sha256(b).hexdigest()==sha;return b

import tarfile
A=pathlib.Path("/tmp/pico-source-artifact")
def one(n):
    paths=list(A.rglob(n));assert len(paths)==1,(n,len(paths));return paths[0]
def set_asset(path,raw,size,sha):
    assert len(raw)==size and hashlib.sha256(raw).hexdigest()==sha
    p=D/path;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(raw)
set_asset("official-g2p.js",one("official-g2p.js").read_bytes(),660430,"192d5916950d26f30d839895f96f067dcfe453d1be1006c4ba733a547bdea59b")
known={"kitten_tts_2_pico_ru_int4.onnx":[3966773,"cc9f192600bfb54d320aa3e08c0eb214d2d029adff290a6f84b2368d51ee2024"],"vocab.json":[1313,"f96ba7baac25095152c28d9d23bca33685cd7411aad802f9fb1c9a3d2b06d046"],"official-g2p.js":[660430,"192d5916950d26f30d839895f96f067dcfe453d1be1006c4ba733a547bdea59b"],"espeak-ng-data/phontab":[58652,"1b40690667e1e9aa1ba5e5234773c799e7e72ea751426e5150423d53c3f24fa2"],"espeak-ng-data/phonindex":[43316,"384e5fa6f714ba5356c58008249b78699c31c1ad044b243068d263fb806b7d73"],"espeak-ng-data/phondata":[554740,"a0b643b155cb6b12628d9e7865b57d9fca0d35844614f2594a5e009c80c80bb4"],"espeak-ng-data/intonations":[2312,"031a105bf6bb2ebcd73a2c579ccfb42469b27266db0078af65ae298fd3588b21"],"espeak-ng-data/lang/zle/ru":[57,"9f52d00a279aaeaa45a786b4fd3a98b34e95fedbf823f8cdb9fecc1339751d3a"],"espeak-ng-data/ru_dict":[8538195,"5fe35e079e1fc44feed6429acd8c12e4cd974ad43e96f1968018c4d92a6dddd6"],"espeak-ng-data/en_dict":[168204,"1053f74a34af38abb6fbd64b7838dacbc655a687c48ce1bb663d364a127b05de"],"espeak-ng-data/el_dict":[72841,"5d9f759750131da777d2fd4f06aa602ed746d38f27b84dd9a2d4a550f2cd452e"]}
with tarfile.open(one("exact-espeak-data-runtime.tar.gz"),"r:gz") as z:
    for n,(size,sha) in known.items():
        if not n.startswith("espeak-ng-data/"):continue
        m=z.getmember(n);assert m.isfile() and m.size==size
        set_asset(n,z.extractfile(m).read(size+1),size,sha)
assert one("GPL-3.0.txt").is_file() and one("NOTICE.txt").is_file() and one("espeak-ng-1.52.0-source.tar.gz").is_file() and one("official-wrapper-source.tar.gz").is_file() and one("kitten-rn-exact-selected-source.tar.gz").is_file()
print("EXACT_REUSED_CORRESPONDING_SOURCE")
model_ref="a5632deac7d92f6178db814d933eba746a97f2dc"
B=f"https://huggingface.co/KittenML/kitten-tts-2-pico/resolve/{model_ref}/"
model="kitten_tts_2_pico_ru_int4.onnx";voice="voices_ru.npz"
for f,size,sha in [(model,3966773,"cc9f192600bfb54d320aa3e08c0eb214d2d029adff290a6f84b2368d51ee2024"),(voice,2089956,"76f67e934c4400dbc0f10efb135e8c9011781d0f23286bd45a0a9d29a6c43c3d")]:
    (D/f).write_bytes(exact(B+f,size,sha));print("EXACT_PICO_MODEL_DATA",f,size,sha)
(D/"vocab.json").write_bytes(exact(f"https://huggingface.co/KittenML/kitten-tts-2-pico/raw/{model_ref}/vocab.json",1313,"f96ba7baac25095152c28d9d23bca33685cd7411aad802f9fb1c9a3d2b06d046"))
with zipfile.ZipFile(D/voice) as z:
    items=z.infolist();assert len(items)==4 and sum(x.file_size for x in items)<2100000
    b=z.read("olga.npy");assert b[:8]==b"\x93NUMPY\x01\x00"
    n=struct.unpack_from("<H",b,8)[0];assert n<1024
    assert ast.literal_eval(b[10:10+n].decode("ascii"))=={"descr":"<f4","fortran_order":False,"shape":(510,256)}
    raw=b[10+n:];assert len(raw)==522240 and all(math.isfinite(x) for x in struct.unpack("<130560f",raw))
    (D/"style.bin").write_bytes(raw)

(D/"style-manifest.js").write_text('self.PICO_STYLE_SHA='+json.dumps(hashlib.sha256((D/"style.bin").read_bytes()).hexdigest())+';\n')
(D/voice).unlink()
print("PICO_LOCAL_ASSETS_READY",sum(x.stat().st_size for x in D.rglob("*") if x.is_file()))
