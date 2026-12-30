"""One-shot local Pico worker. No listener, stdout/stderr are never request logs."""
import argparse, hashlib, json, pathlib, sys, wave, os, stat
ASSETS={
"kitten_tts_2_pico_ru_int4.onnx":(3966773,"cc9f192600bfb54d320aa3e08c0eb214d2d029adff290a6f84b2368d51ee2024"),
"vocab.json":(1313,"f96ba7baac25095152c28d9d23bca33685cd7411aad802f9fb1c9a3d2b06d046"),
"style.bin":(522240,"8e0d21917bc4e43e553be821ef4be84844324323ca02b54e0d9f10c34b5ffafa")}
SOURCE={"kittenref/espeak.py":"f7087f5b2933664a1ffd7e58f99ac379cc997911","kittenref/phonemize_v1.py":"6593e573c288a10925848a9b87d001bab0021256"}
REFS=[{"text":"Вам больше нравится светлый пол?","reference":"vˈɑm bˈolʃy nrˈɑvʲiʦʌ svʲˈetlyj pˈol?"},{"text":"На пол двенадцать квадратных метров.","reference":"nə pˈol dvʲinˈɑtʦʌtʲ kvadrˈɑtnyx mʲˈetrʌf."},{"text":"Айджард или Аксима?","reference":"ajdʒˈɑrt ˌɪlʲɪ aksʲˈima?"},{"text":"Покажу бежевую плитку.","reference":"pʌkaʒˈu bʲˈeʒyvuju plʲˈitku."},{"text":"Желаете тёплый оттенок?","reference":"ʒylˈɑjitʲi tʲˈøplyj ʌtʲtʲˈenʌk?"},{"text":"Можно выбрать другую плитку?","reference":"mˈoʒnʌ vˈybrʌtʲ druɡˈuju plʲˈitku?"},{"text":"Жёлтая и серая плитка.","reference":"ʒˈoltʌja ɪ sʲˈerʌja plʲˈitka."},{"text":"Где лежит плитка?","reference":"ɡdʲˈe lʲiʒˈyt plʲˈitka?"},{"text":"Керамогранит для ванной.","reference":"kʲirʌmʌɡranʲˈit dlʲɑ vˈɑnnʌj."},{"text":"Закажем позже.","reference":"zakˈɑʒym pˈoʒʒy."},{"text":"Важный заказ.","reference":"vˈɑʒnyj zakˈɑs."},{"text":"Нож.","reference":"nˈoʃ."}]
def ck(v):
    if not v: raise ValueError("invalid")
def verify(root):
    def readonly(p):
        st=p.lstat();return st.st_uid==0 and not (stat.S_IMODE(st.st_mode)&0o222) and not p.is_symlink()
    ck(root.is_dir() and readonly(root) and readonly(root/'kittenref'))
    for name,(size,h) in ASSETS.items():
        p=root/name;ck(p.is_file() and readonly(p) and p.stat().st_size==size)
        ck(hashlib.sha256(p.read_bytes()).hexdigest()==h)
    init=root/'kittenref/__init__.py';ck(init.is_file() and readonly(init) and init.read_bytes()==b'')
    for name,h in SOURCE.items():
        p=root/name;ck(p.is_file() and readonly(p) and p.stat().st_size<20000)
        b=p.read_bytes();ck(hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()==h)
def main():
    # Bound this child only; do not change existing Piper service limits.
    import resource
    ck(os.getuid()>0 and os.getgid()>0 and os.getuid()==os.geteuid()==int(os.environ['PICO_EXPECT_UID']) and os.getgid()==os.getegid()==int(os.environ['PICO_EXPECT_GID']) and not os.getgroups())
    def bounded(kind,soft,hard):
        a,b=resource.getrlimit(kind)
        lim=hard if b==resource.RLIM_INFINITY else min(b,hard)
        sl=soft if a==resource.RLIM_INFINITY else min(a,soft)
        resource.setrlimit(kind,(min(sl,lim),lim))
    bounded(resource.RLIMIT_AS,512*1024*1024,512*1024*1024)
    bounded(resource.RLIMIT_CPU,6,7)
    os.nice(15)
    arg=argparse.ArgumentParser();arg.add_argument("--assets",required=True);arg.add_argument("--output",required=True);q=arg.parse_args()
    root=pathlib.Path(q.assets);output=pathlib.Path(q.output);ck(root.is_absolute() and output.is_absolute() and not output.exists())
    raw=sys.stdin.buffer.read(4097);ck(len(raw)<=4096);text=raw.decode("utf-8");ck(text.strip()==text and 0<len(text)<=500)
    verify(root);sys.path.insert(0,str(root))
    import numpy as np
    import onnxruntime as ort
    from kittenref import phonemize_v1 as f
    from phonemizer.backend.espeak.wrapper import EspeakWrapper
    import phonemizer
    ck(ort.__version__=="1.20.1" and np.__version__=="1.26.4" and phonemizer.__version__=="3.6.0")
    g=f.get_g2p("ru");ck(tuple(EspeakWrapper().version)==(1,52,0))
    v=json.loads((root/"vocab.json").read_bytes())
    for r in REFS:
        p=f.phonemize_lang(g,r["text"],"ru");ck(p==r["reference"] and not(set(p)-set(v)))
    p=f.phonemize_lang(g,text,"ru");ck(not(set(p)-set(v)))
    tokens=[0,*[v[x] for x in p],10,0];ck(3<len(tokens)<350)
    opts=ort.SessionOptions();opts.graph_optimization_level=ort.GraphOptimizationLevel.ORT_DISABLE_ALL;opts.intra_op_num_threads=1;opts.inter_op_num_threads=1;opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
    session=ort.InferenceSession(str(root/"kitten_tts_2_pico_ru_int4.onnx"),sess_options=opts,providers=["CPUExecutionProvider"])
    ck([i.name for i in session.get_inputs()]==["input_ids","style","speed"])
    ck(set(o.name for o in session.get_outputs())=={"waveform","durations"})
    pack=np.fromfile(root/"style.bin",dtype="<f4").reshape(510,256);row=len(tokens)-1
    a,d=session.run(["waveform","durations"],{"input_ids":np.asarray([tokens],dtype=np.int64),"style":pack[row:row+1],"speed":np.asarray([1],dtype=np.float32)})
    a=np.asarray(a,dtype=np.float32).reshape(-1);d=np.asarray(d).reshape(-1)
    ck(2400<len(a)<480000 and len(d)==len(tokens) and np.isfinite(a).all() and np.isfinite(d).all())
    ck((d>=0).all() and (d<=1000).all() and np.equal(d,np.round(d)).all())
    spf=max(1,round(len(a)/max(int(d.sum()),1)));trail=max(0,int(d[-1])-1)*spf
    if trail+spf<len(a) and trail:a=a[:-trail]
    a=np.clip(a,-.99,.99);fade=min(120,len(a)//8);a[:fade]*=np.linspace(0,1,fade);a[-fade:]*=np.linspace(1,0,fade)
    ck((np.abs(a)>.01).sum()>1000)
    with wave.open(str(output),"wb") as w:
        w.setnchannels(1);w.setsampwidth(2);w.setframerate(24000);w.writeframes(np.rint(a*32767).astype("<i2").tobytes())
if __name__=="__main__":
    try:main()
    except Exception:sys.exit(2)
