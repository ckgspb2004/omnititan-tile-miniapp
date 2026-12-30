import ast,hashlib,json,pathlib,urllib.request,urllib.parse,urllib.error,gzip,io,struct,math,zipfile
D=pathlib.Path("_pico_canary");D.mkdir(exist_ok=False)
R=pathlib.Path("/tmp/pico-rn-src");R.mkdir()
O=pathlib.Path("/tmp/pico-build-output")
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
ref="720189f706e03cfcb78e19c37a89051c6243e01c"
files=[("src/KittenTTSError.ts","7240c17302a7144ef263f42627a45c81ea8ead56"),
("src/KittenVoice.ts","b2dc3bcb26acf703f0a6ccffeb62a3255fcc0a73"),
("src/tiny/frontend/phonemize.ts","d120bb51b441791283077dc13b2ea827176de430"),
("src/tiny/frontend/pystr.ts","d5acad54675a9169fa3920f17f916ff6debfffd5"),
("src/tiny/frontend/espeak/EspeakG2P.ts","0ba1d7ddbc013f72208c72141e7158fab4f58f1d"),
("src/tiny/frontend/espeak/files.ts","850333531910dfe1cd2d8a329995e97b38f7cb72"),
("LICENSE","4a75cec792cb68aed11ac6f5a4837746a67cea97"),
("THIRD_PARTY_NOTICES.md","f1877d692fef056fb98530c2833967c76975556c")]
for name,sha in files:
    b=get(f"https://raw.githubusercontent.com/KittenML/KittenTTS-react-native/{ref}/{name}",20000)
    assert hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()==sha
    p=R/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
    print("EXACT_RN_SOURCE",name,sha)
H="https://huggingface.co/dewan-sl/kitten-tts-2-text"
HFREV="aa463ca42e6346689c2193c57646aaa5530b5640"
manifest_bytes=get(f"{H}/raw/{HFREV}/manifest.json",20000)
manifest=json.loads(manifest_bytes);(O/"official-text-data-manifest.json").write_bytes(manifest_bytes)
assert manifest["sources"]["espeak-ng"]=="1.52.0 (espeakng_loader 0.2.4 data)"
names=["phontab","phonindex","phondata","intonations","lang/zle/ru","ru_dict","en_dict","el_dict"]
assert manifest["espeakLanguages"]["ru"]==names
# Pinned expected raw and compressed hashes from official manifest at revision.
data={
 "phontab":(58652,"1b40690667e1e9aa1ba5e5234773c799e7e72ea751426e5150423d53c3f24fa2",23225,"57d5a7df65d28d4fb7a6ecd0e3e07c2fa78b94de0d15a2460d411b5e2ac7bc49"),
 "phonindex":(43316,"384e5fa6f714ba5356c58008249b78699c31c1ad044b243068d263fb806b7d73",17293,"339685d5344d14c41976f70f31b475470e7d53afc490549f24a9c767c53115fa"),
 "phondata":(554740,"a0b643b155cb6b12628d9e7865b57d9fca0d35844614f2594a5e009c80c80bb4",293418,"99f5d4869c57701fe78a8a93a2ab9accb283c5e644dd818a85ec53322ca5ae94"),
 "intonations":(2312,"031a105bf6bb2ebcd73a2c579ccfb42469b27266db0078af65ae298fd3588b21",None,None),
 "lang/zle/ru":(57,"9f52d00a279aaeaa45a786b4fd3a98b34e95fedbf823f8cdb9fecc1339751d3a",None,None),
 "ru_dict":(8538195,"5fe35e079e1fc44feed6429acd8c12e4cd974ad43e96f1968018c4d92a6dddd6",4775555,"c27126b1a064276bfb06e3831c2113252a9b8a79cfc8d9032b9c7a58143aaf84"),
 "en_dict":(168204,"1053f74a34af38abb6fbd64b7838dacbc655a687c48ce1bb663d364a127b05de",106731,"fd96390cd0ac47848fd116b3847c800209de95e8d714853a2d648e6fe8192a4e"),
 "el_dict":(72841,"5d9f759750131da777d2fd4f06aa602ed746d38f27b84dd9a2d4a550f2cd452e",24514,"30efd0ba948bbadbf051d2d9b0dcfb2b88ee227c55560397bc3997e9e4a45655")
}
total=0
for name,(size,sha,gz,gsha) in data.items():
    rel="espeak-ng-data/"+name;m=manifest["files"][rel]
    assert (m["size"],m["sha256"])==(size,sha)
    if gz is not None:
        assert (m["gzip"]["size"],m["gzip"]["sha256"])==(gz,gsha)
        raw=exact(f"{H}/resolve/{HFREV}/{rel}.gz",gz,gsha)
        with gzip.GzipFile(fileobj=io.BytesIO(raw)) as f:b=f.read(size+1)
        assert len(b)==size and hashlib.sha256(b).hexdigest()==sha;total+=gz
    else:
        b=exact(f"{H}/raw/{HFREV}/{rel}",size,sha);total+=size
    p=D/rel;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
    print("EXACT_ESPEAK_DATA",name,size,sha)
print("ESPEAK_DATA_TRANSFER",total)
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
(D/"index.html").write_text('<!doctype html><meta charset="utf-8"><script src="../assets/maria-voice/vendor/ort/ort.wasm.min.js"></script><script src="official-g2p.js"></script><p>Private corresponding-source local G2P test.</p>')

(D/"reference.json").write_text("[{\"text\":\"Вам больше нравится светлый пол?\",\"reference\":\"vˈɑm bˈolʃy nrˈɑvʲiʦʌ svʲˈetlyj pˈol?\"},{\"text\":\"На пол двенадцать квадратных метров.\",\"reference\":\"nə pˈol dvʲinˈɑtʦʌtʲ kvadrˈɑtnyx mʲˈetrʌf.\"},{\"text\":\"Айджард или Аксима?\",\"reference\":\"ajdʒˈɑrt ˌɪlʲɪ aksʲˈima?\"},{\"text\":\"Покажу бежевую плитку.\",\"reference\":\"pʌkaʒˈu bʲˈeʒyvuju plʲˈitku.\"},{\"text\":\"Желаете тёплый оттенок?\",\"reference\":\"ʒylˈɑjitʲi tʲˈøplyj ʌtʲtʲˈenʌk?\"},{\"text\":\"Можно выбрать другую плитку?\",\"reference\":\"mˈoʒnʌ vˈybrʌtʲ druɡˈuju plʲˈitku?\"},{\"text\":\"Жёлтая и серая плитка.\",\"reference\":\"ʒˈoltʌja ɪ sʲˈerʌja plʲˈitka.\"},{\"text\":\"Где лежит плитка?\",\"reference\":\"ɡdʲˈe lʲiʒˈyt plʲˈitka?\"},{\"text\":\"Керамогранит для ванной.\",\"reference\":\"kʲirʌmʌɡranʲˈit dlʲɑ vˈɑnnʌj.\"},{\"text\":\"Закажем позже.\",\"reference\":\"zakˈɑʒym pˈoʒʒy.\"},{\"text\":\"Важный заказ.\",\"reference\":\"vˈɑʒnyj zakˈɑs.\"},{\"text\":\"Нож.\",\"reference\":\"nˈoʃ.\"}]")
