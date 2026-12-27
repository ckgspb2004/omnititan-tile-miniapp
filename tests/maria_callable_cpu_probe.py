"""Branch-only engineering probe: audio-driven motion, NOT a photoreal avatar."""
import base64, io, json, time, urllib.request, wave
import numpy as np
from callable_lipsync import LipSync, Arkit

URL = "https://ageart.com.ru/omnititan-maria/api/maria/speech"
TEXT = "Мама, папа, Вера. Плитка для пола и стены. Выберите образец."
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None
req = urllib.request.Request(URL, data=json.dumps({"text":TEXT}).encode("utf-8"),
       headers={"Content-Type":"application/json","Origin":"https://ageart.com.ru"}, method="POST")
with urllib.request.build_opener(NoRedirect).open(req, timeout=25) as response:
    assert response.status == 200
    payload = json.loads(response.read(2_000_001))
raw = base64.b64decode(payload["audio"], validate=True)
assert 0 < len(raw) < 2_000_000
with wave.open(io.BytesIO(raw), "rb") as w:
    assert w.getnchannels() == 1 and w.getsampwidth() == 2 and w.getcomptype() == "NONE"
    rate = w.getframerate(); data = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32)/32768
assert 8000 <= rate <= 48000 and 1.0 < len(data)/rate < 15.0
target=np.interp(np.arange(int(len(data)*16000/rate))*rate/16000,np.arange(len(data)),data).astype(np.float32)
audio=np.concatenate([np.zeros(12800,dtype=np.float32),target,np.zeros(12800,dtype=np.float32)])
assert np.max(np.abs(audio))>0.01
print("APPROVED_LOCAL_TTS_RUSSIAN_FIXTURE",json.dumps({"rate":rate,"seconds":round(len(data)/rate,3),"no_customer_data":True}))
for size in ("nano","tiny"):
    model= LipSync(size)
    converter=Arkit(size)
    names=list(converter.names)
    assert len(names)==51 and "jawOpen" in names and "mouthFunnel" in names
    chunks=[]; elapsed=[]
    for begin in range(0,len(audio),640):
        t=time.perf_counter(); frames=model(audio[begin:begin+640]); elapsed.append(time.perf_counter()-t)
        if len(frames): chunks.append(np.asarray(frames))
    motion=np.concatenate(chunks,axis=0)
    assert motion.ndim==2 and motion.shape[1]==118 and np.isfinite(motion).all()
    weights=np.asarray(converter(motion))
    assert weights.shape==(len(motion),51) and np.isfinite(weights).all()
    assert weights.min()>=-0.0001 and weights.max()<=1.0001
    assert len(motion)>=int(len(audio)/640)-25
    jaw=weights[:,names.index("jawOpen")]; funnel=weights[:,names.index("mouthFunnel")]
    jaw_range=float(np.ptp(jaw)); funnel_range=float(np.ptp(funnel))
    assert jaw_range>0.05 and funnel_range>0.005
    rt_factor=(len(audio)/16000)/sum(elapsed)
    assert rt_factor>1.0
    print("AUDIO_MOTION_COMPONENT_PASS",json.dumps({"model":size,"frames":len(motion),"audio_seconds":round(len(audio)/16000,3),"audio_to_motion_realtime_factor":round(rt_factor,2),"p95_chunk_ms":round(float(np.percentile(elapsed,95))*1000,2),"jaw_range":round(jaw_range,4),"mouth_funnel_range":round(funnel_range,4),"not_identity_not_russian_visual_QA":True}))
print("CALLABLE_CPU_RUSSIAN_COMPONENT_PASS_ONLY")
