"""One generic synthetic Russian speech fixture, generated ephemerally from pinned public model."""
import array,base64,hashlib,importlib.util,json,math,pathlib,struct,sys,wave
p=pathlib.Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("proof",p/"duration.py");m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
m.PHRASES=[("fullapp_smoke","Мама, папа, Вова, Фома. Оля, Уля.")]
assets=pathlib.Path(sys.argv[1]);out=pathlib.Path(sys.argv[2])
sys.argv=[str(p/"duration.py"),"--assets",str(assets),"--out",str(out)];m.main()
receipt=json.loads((out/"pico-duration-proof.json").read_text());assert len(receipt["phrases"])==1 and receipt["invariant_samples_per_frame"]==600
x=receipt["phrases"][0];raw=(out/x["production_wav"]["file"]).read_bytes();h=hashlib.sha256(raw).hexdigest();assert h==x["production_wav"]["wav_sha256"]
with wave.open(str(out/x["production_wav"]["file"]),"rb") as f:
 n=f.getnframes();assert (f.getframerate(),f.getnchannels(),f.getsampwidth())==(24000,1,2)
 pcm=struct.unpack("<"+"h"*n,f.readframes(n))
def rms(a):return math.sqrt(sum((v/32768)**2 for v in a)/max(1,len(a)))
rs=[rms(pcm[i:i+600]) for i in range(0,n,600)]
groups=[[g["start_sample"],g["end_sample"],g["cue_class"]] for g in x["cue_groups"]]
assert groups[0][0]==0 and groups[-1][1]==n and n%600==0
cues=[{"time":i/24000,"open":min(1,rms(pcm[i:i+960])*4)} for i in range(0,n,960)]
payload={"engine":"kitten-pico-olga-native","mime":"audio/wav","audio":base64.b64encode(raw).decode(),"duration":n/24000,"cues":cues,"durationCues":{"version":"pico-duration-v1","sampleRate":24000,"sampleCount":n,"hopSamples":600,"wavSha256":h,"segments":groups,"rmsQ":[round(v*1000) for v in rs],"quiet":[v<.005 for v in rs]}}
(out/"fullapp-fixture.json").write_text(json.dumps(payload))
print("GENERIC_FULLAPP_FIXTURE",n,h,len(groups),len(cues),flush=True)
