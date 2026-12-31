import ast,hashlib,json,pathlib,urllib.request,urllib.parse,urllib.error,gzip,io,struct,math,zipfile
D=pathlib.Path("/tmp/pico-native");D.mkdir(exist_ok=False)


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

P=D/"kittenref";P.mkdir();(P/"__init__.py").write_text("")
ref="7dbd28f8d5183a2c1657675977813c91fb6d2c0c"
for name,sha in [("espeak.py","f7087f5b2933664a1ffd7e58f99ac379cc997911"),("phonemize_v1.py","6593e573c288a10925848a9b87d001bab0021256")]:
    b=get(f"https://raw.githubusercontent.com/KittenML/KittenTTS/{ref}/kittenml/kittentts2_tiny/frontend/{name}",20000)
    assert hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()==sha
    (P/name).write_bytes(b)
    print("EXACT_NATIVE_REFERENCE",name,sha)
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

print("NATIVE_OLGA_STYLE_SHA",hashlib.sha256((D/"style.bin").read_bytes()).hexdigest())
