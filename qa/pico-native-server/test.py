import pathlib,sys,os,time,resource,json,wave,io,base64,hashlib,math,importlib.util
D=pathlib.Path('/tmp/pico-native')
sys.path.insert(0,str(D));sys.path.insert(0,'/tmp/pico-native-deps')
def rss():return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
t0=time.perf_counter();rss0=rss()
import numpy as np
import onnxruntime as ort
from kittenref import phonemize_v1 as f
from phonemizer.backend.espeak.wrapper import EspeakWrapper
import phonemizer
assert ort.__version__=='1.20.1' and np.__version__=='1.26.4' and phonemizer.__version__=='3.6.0'
g=f.get_g2p('ru');assert tuple(EspeakWrapper().version)==(1,52,0)
v=json.loads((D/'vocab.json').read_bytes())
refs=[{"text":"Вам больше нравится светлый пол?","reference":"vˈɑm bˈolʃy nrˈɑvʲiʦʌ svʲˈetlyj pˈol?"},{"text":"На пол двенадцать квадратных метров.","reference":"nə pˈol dvʲinˈɑtʦʌtʲ kvadrˈɑtnyx mʲˈetrʌf."},{"text":"Айджард или Аксима?","reference":"ajdʒˈɑrt ˌɪlʲɪ aksʲˈima?"},{"text":"Покажу бежевую плитку.","reference":"pʌkaʒˈu bʲˈeʒyvuju plʲˈitku."},{"text":"Желаете тёплый оттенок?","reference":"ʒylˈɑjitʲi tʲˈøplyj ʌtʲtʲˈenʌk?"},{"text":"Можно выбрать другую плитку?","reference":"mˈoʒnʌ vˈybrʌtʲ druɡˈuju plʲˈitku?"},{"text":"Жёлтая и серая плитка.","reference":"ʒˈoltʌja ɪ sʲˈerʌja plʲˈitka."},{"text":"Где лежит плитка?","reference":"ɡdʲˈe lʲiʒˈyt plʲˈitka?"},{"text":"Керамогранит для ванной.","reference":"kʲirʌmʌɡranʲˈit dlʲɑ vˈɑnnʌj."},{"text":"Закажем позже.","reference":"zakˈɑʒym pˈoʒʒy."},{"text":"Важный заказ.","reference":"vˈɑʒnyj zakˈɑs."},{"text":"Нож.","reference":"nˈoʃ."}]
for x in refs:
    p=f.phonemize_lang(g,x['text'],'ru');assert p==x['reference'] and not (set(p)-set(v)), 'REFERENCE'
t1=time.perf_counter();rss1=rss()
opts=ort.SessionOptions();opts.graph_optimization_level=ort.GraphOptimizationLevel.ORT_DISABLE_ALL;opts.intra_op_num_threads=1;opts.inter_op_num_threads=1;opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
session=ort.InferenceSession(str(D/'kitten_tts_2_pico_ru_int4.onnx'),sess_options=opts,providers=['CPUExecutionProvider'])
assert [i.name for i in session.get_inputs()]==['input_ids','style','speed']
assert set(o.name for o in session.get_outputs())=={'waveform','durations'}
pack=np.fromfile(D/'style.bin',dtype='<f4').reshape(510,256)
t2=time.perf_counter();rss2=rss()
outdir=pathlib.Path('/tmp/pico-native-proof');outdir.mkdir()
# Reuse exact current server's WAV->cues function, not a live server.
spec=importlib.util.spec_from_file_location('existing_maria_speech','server/maria_speech.py');server=importlib.util.module_from_spec(spec);spec.loader.exec_module(server)
def generate(text):
    assert isinstance(text,str) and 1<=len(text)<=500 and text.strip()==text,'TEXT'
    a0=time.perf_counter();p=f.phonemize_lang(g,text,'ru')
    assert not (set(p)-set(v)),'UNMAPPED'
    tokens=[0,*[v[x] for x in p],10,0];assert 3<len(tokens)<350,'TOKEN_LIMIT'
    row=len(tokens)-1;a1=time.perf_counter()
    a,d=session.run(['waveform','durations'],{'input_ids':np.asarray([tokens],dtype=np.int64),'style':pack[row:row+1],'speed':np.asarray([1],dtype=np.float32)})
    a2=time.perf_counter();a=np.asarray(a,dtype=np.float32).reshape(-1);d=np.asarray(d).reshape(-1)
    assert 2400<len(a)<480000 and len(d)==len(tokens) and np.isfinite(a).all() and np.isfinite(d).all()
    assert (d>=0).all() and (d<=1000).all() and np.equal(d,np.round(d)).all()
    spf=max(1,round(len(a)/max(int(d.sum()),1)));trail=max(0,int(d[-1])-1)*spf
    if trail+spf<len(a):a=a[:-trail] if trail else a
    a=np.clip(a,-.99,.99);fade=min(120,len(a)//8);a[:fade]*=np.linspace(0,1,fade);a[-fade:]*=np.linspace(1,0,fade)
    assert (np.abs(a)>.01).sum()>1000
    wav=io.BytesIO()
    with wave.open(wav,'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(24000);w.writeframes(np.rint(a*32767).astype('<i2').tobytes())
    raw=wav.getvalue();assert len(raw)<server.MAX_AUDIO
    pth=outdir/f'phrase-{len(list(outdir.glob("phrase-*.wav")))+1}.wav';pth.write_bytes(raw)
    cues,duration=server.mouth_cues(pth)
    envelope={'audio':base64.b64encode(raw).decode('ascii'),'mime':'audio/wav','cues':cues,'duration':duration,'engine':'kitten-pico-olga-native'}
    assert len(cues)>10 and all(0<=c['open']<=1 for c in cues)
    assert base64.b64decode(envelope['audio'])==raw
    return {'phrase':text,'tokens':len(tokens),'g2p_ms':round((a1-a0)*1000),'inference_ms':round((a2-a1)*1000),'total_ms':round((time.perf_counter()-a0)*1000),'samples':len(a),'duration':duration,'sha256':hashlib.sha256(raw).hexdigest(),'peak':float(np.abs(a).max()),'rms':float(np.sqrt(np.mean(a*a))),'cues':len(cues),'envelope_bytes':len(json.dumps(envelope).encode()),'rss_peak_kib':rss()}
rows=[generate('Для стен предложу тёплую бежевую плитку.'),generate('Пол уже выбрали. Теперь сравним два светлых варианта.')]
# Invalid input is rejected before calling any inference; no server request or external transfer.
neg=0
for bad in ['', 'а'*501]:
    try:generate(bad)
    except AssertionError:neg+=1
assert neg==2
summary={'scope':'Native CPU isolated hosted proof only; no listening server or external runtime call','onnxruntime':ort.__version__,'numpy':np.__version__,'threads':1,'reference_parity':12,'startup_g2p_import_ms':round((t1-t0)*1000),'model_load_ms':round((t2-t1)*1000),'rss_initial_kib':rss0,'rss_after_g2p_kib':rss1,'rss_after_model_kib':rss2,'rss_peak_kib':rss(),'negative_checks':neg,'actual_calls':len(rows),'results':rows}
(outdir/'receipt.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
print('NATIVE_PICO_SERVER_CANARY',json.dumps(summary,ensure_ascii=False))
