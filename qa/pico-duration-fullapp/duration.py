#!/usr/bin/env python3
"""Private Russian Pico duration-output proof. Exact immutable model, offline runtime only."""
import argparse, hashlib, json, pathlib, time, wave, sys, math, re
import numpy as np
import onnxruntime as ort
import phonemizer
from phonemizer.backend.espeak.wrapper import EspeakWrapper
P=pathlib.Path
A={
"kitten_tts_2_pico_ru_int4.onnx":(3966773,"cc9f192600bfb54d320aa3e08c0eb214d2d029adff290a6f84b2368d51ee2024"),
"vocab.json":(1313,"f96ba7baac25095152c28d9d23bca33685cd7411aad802f9fb1c9a3d2b06d046"),
"style.bin":(522240,"8e0d21917bc4e43e553be821ef4be84844324323ca02b54e0d9f10c34b5ffafa")}
SRC={"kittenref/espeak.py":"f7087f5b2933664a1ffd7e58f99ac379cc997911","kittenref/phonemize_v1.py":"6593e573c288a10925848a9b87d001bab0021256"}
REFS=[
("Вам больше нравится светлый пол?","vˈɑm bˈolʃy nrˈɑvʲiʦʌ svʲˈetlyj pˈol?"),
("На пол двенадцать квадратных метров.","nə pˈol dvʲinˈɑtʦʌtʲ kvadrˈɑtnyx mʲˈetrʌf."),
("Айджард или Аксима?","ajdʒˈɑrt ˌɪlʲɪ aksʲˈima?"),
("Покажу бежевую плитку.","pʌkaʒˈu bʲˈeʒyvuju plʲˈitku."),
("Желаете тёплый оттенок?","ʒylˈɑjitʲi tʲˈøplyj ʌtʲtʲˈenʌk?"),
("Можно выбрать другую плитку?","mˈoʒnʌ vˈybrʌtʲ druɡˈuju plʲˈitku?"),
("Жёлтая и серая плитка.","ʒˈoltʌja ɪ sʲˈerʌja plʲˈitka."),
("Где лежит плитка?","ɡdʲˈe lʲiʒˈyt plʲˈitka?"),
("Керамогранит для ванной.","kʲirʌmʌɡranʲˈit dlʲɑ vˈɑnnʌj."),
("Закажем позже.","zakˈɑʒym pˈoʒʒy."),
("Важный заказ.","vˈɑʒnyj zakˈɑs."),
("Нож.","nˈoʃ.")]
PHRASES=[
("mbp_stops_nasal","Мама, папа, баба."),
("fv_fricatives","Форма. Вова, Вера."),
("ou_rounding","Оля. Уля. Воду."),
("pause_question","Мама. Папа?"),
("seller_short","Покажу бежевую плитку."),
("seller_question","Вам больше нравится светлый пол?")]
SR=24000
def sha(data):return hashlib.sha256(data).hexdigest()
def blob(data):return hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()
def check_assets(root):
 for n,(size,h) in A.items():
  b=(root/n).read_bytes();assert len(b)==size and sha(b)==h,(n,"SHA_MISMATCH")
 for n,h in SRC.items():assert blob((root/n).read_bytes())==h,(n,"SOURCE_MISMATCH")
 assert (root/"kittenref/__init__.py").read_bytes()==b""
def klass(s):
 if s in ("<BOS>","<EOS>","<TRAIL_ELLIPSIS>") or s in " ;:,.!?—…\"()“”":return "REST_OR_BOUNDARY"
 if s in "ˈˌ":return "PREFIX_MODIFIER"
 if s in "ʲː̃ʰˤ":return "SUFFIX_MODIFIER"
 if s in "pbm":return "MBP"
 if s in "fv":return "FV"
 if s in "oɔøœɒ":return "O_ROUND"
 if s in "uʊ":return "U_ROUND"
 if s in "aɑʌɐæ":return "OPEN_VOWEL"
 if s in "əɚɜɤ":return "MID_VOWEL"
 if s in "iɪeɛɨy":return "SPREAD_OR_NEUTRAL_VOWEL"
 return "OTHER_CONSONANT"
def energy(x):
 if not len(x):return {"rms":0.0,"peak":0.0,"active_gt_001_fraction":0.0}
 return {"rms":round(float(np.sqrt(np.mean(x.astype(np.float64)**2))),6),"peak":round(float(np.max(np.abs(x))),6),"active_gt_001_fraction":round(float(np.mean(np.abs(x)>.01)),4)}
def wav(path,a):
 pcm=np.rint(np.clip(a,-.99,.99)*32767).astype("<i2").tobytes()
 with wave.open(str(path),"wb") as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes(pcm)
 with wave.open(str(path),"rb") as w:assert w.getframerate()==SR and w.getnframes()==len(a) and w.readframes(len(a))==pcm
 return {"file":path.name,"samples":len(a),"seconds":len(a)/SR,"pcm16_sha256":sha(pcm),"wav_sha256":sha(path.read_bytes())}
def grouping(rows):
 # Preserve model-derived token time and names. Leading stress joins following IPA base
 # (only adjacent, never across punctuation); trailing palatal/length marks join previous
 # base. This is a visually motivated display map, not independently measured articulation.
 out=[];prefix=[]
 def group(r,cls=None):return {"tokens":[r["symbol"]],"token_indices":[r["index"]],"start_sample":r["start_sample"],"end_sample":r["end_sample"],"cue_class":cls or r["cue_class"]}
 def flush_prefix():
  while prefix:out.append(group(prefix.pop(0),"MODIFIER_UNASSIGNED"))
 for r in rows:
  c=r["cue_class"]
  if c=="PREFIX_MODIFIER":prefix.append(r);continue
  if c=="SUFFIX_MODIFIER":
   flush_prefix()
   if out and out[-1]["cue_class"] not in ("REST_OR_BOUNDARY","MODIFIER_UNASSIGNED"):
    out[-1]["tokens"].append(r["symbol"]);out[-1]["token_indices"].append(r["index"]);out[-1]["end_sample"]=r["end_sample"]
   else:out.append(group(r,"MODIFIER_UNASSIGNED"))
   continue
  if c=="REST_OR_BOUNDARY":flush_prefix();out.append(group(r));continue
  g=group(r)
  if prefix:
   g["tokens"]=[x["symbol"] for x in prefix]+g["tokens"];g["token_indices"]=[x["index"] for x in prefix]+g["token_indices"];g["start_sample"]=prefix[0]["start_sample"];prefix.clear()
  out.append(g)
 flush_prefix()
 return out
def main():
 ap=argparse.ArgumentParser();ap.add_argument("--assets",required=True);ap.add_argument("--out",required=True);args=ap.parse_args()
 root=P(args.assets).resolve();out=P(args.out).resolve();out.mkdir(parents=True,exist_ok=True)
 assert not list(out.iterdir()),"OUTPUT_DIR_NOT_EMPTY"
 check_assets(root);sys.path.insert(0,str(root))
 from kittenref import phonemize_v1 as g2pref
 assert ort.__version__=="1.20.1" and np.__version__=="1.26.4" and phonemizer.__version__=="3.6.0"
 g=g2pref.get_g2p("ru");assert tuple(EspeakWrapper().version)==(1,52,0),EspeakWrapper().version
 v=json.loads((root/"vocab.json").read_bytes());assert len(v)==114 or len(v)>100
 for text,ref in REFS:
  got=g2pref.phonemize_lang(g,text,"ru");assert got==ref and not(set(got)-set(v)),(text,got,ref)
 opts=ort.SessionOptions();opts.graph_optimization_level=ort.GraphOptimizationLevel.ORT_DISABLE_ALL;opts.intra_op_num_threads=1;opts.inter_op_num_threads=1;opts.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL
 t0=time.monotonic();session=ort.InferenceSession(str(root/"kitten_tts_2_pico_ru_int4.onnx"),sess_options=opts,providers=["CPUExecutionProvider"]);load_ms=round((time.monotonic()-t0)*1000)
 assert [x.name for x in session.get_inputs()]==["input_ids","style","speed"]
 outputs={x.name:{"type":x.type,"shape":x.shape} for x in session.get_outputs()}
 assert set(outputs)=={"waveform","durations"} and outputs["durations"]["type"]=="tensor(int64)"
 style=np.fromfile(root/"style.bin",dtype="<f4").reshape(510,256)
 report={"model_sha256":A["kitten_tts_2_pico_ru_int4.onnx"][1],"model_graph_unchanged":True,"official_g2p_reference_pass":len(REFS),"sample_rate":SR,"ort":ort.__version__,"outputs":outputs,"cold_model_load_ms":load_ms,"phrases":[],"limitations":"Durations are exact model-predicted token frame counts; not acoustic forced alignment or measured visible lips. Modifiers are preserved and grouped for tentative cues."}
 hops=set();class_counts={}
 for label,text in PHRASES:
  p=g2pref.phonemize_lang(g,text,"ru");assert p and not(set(p)-set(v)),(label,p,set(p)-set(v))
  symbols=["<BOS>",*p,"<TRAIL_ELLIPSIS>","<EOS>"]
  tokens=[0,*[v[x] for x in p],10,0]
  t0=time.monotonic()
  a,d=session.run(["waveform","durations"],{"input_ids":np.asarray([tokens],dtype=np.int64),"style":style[len(tokens)-1:len(tokens)],"speed":np.asarray([1],dtype=np.float32)})
  infer_ms=round((time.monotonic()-t0)*1000)
  a=np.asarray(a,dtype=np.float32).reshape(-1);d=np.asarray(d).reshape(-1)
  assert d.dtype==np.int64 and len(d)==len(tokens)==len(symbols) and (d>=0).all() and (d<=1000).all() and np.isfinite(a).all() and len(a)>2400
  frames=int(d.sum());assert frames>0
  exact_hop,rem=divmod(len(a),frames)
  if rem:raise RuntimeError(f"Raw waveform duration not exact frame multiple {label}: {len(a)} samples / {frames} frames, rem {rem}")
  assert exact_hop>0;hops.add(exact_hop)
  raw=a.copy()
  # Exact current production trim/fade/clip and PCM conversion, not a new voice alteration.
  spf=max(1,round(len(a)/frames));trail=max(0,int(d[-1])-1)*spf
  if trail+spf<len(a) and trail:a=a[:-trail]
  a=np.clip(a,-.99,.99);fade=min(120,len(a)//8);a[:fade]*=np.linspace(0,1,fade);a[-fade:]*=np.linspace(1,0,fade)
  raw_w=wav(out/(label+"-raw.wav"),raw);prod_w=wav(out/(label+"-production.wav"),a)
  rows=[];cum=0
  for i,(sym,tid,frames_i) in enumerate(zip(symbols,tokens,d.tolist())):
   rs=cum*exact_hop;cum+=int(frames_i);re_=cum*exact_hop
   start=min(len(a),rs);end=min(len(a),re_)
   c=klass(sym);class_counts[c]=class_counts.get(c,0)+1
   rows.append({"index":i,"symbol":sym,"token_id":tid,"duration_frames":frames_i,"raw_start_sample":rs,"raw_end_sample":re_,"start_sample":start,"end_sample":end,"start_ms":round(start*1000/SR,3),"end_ms":round(end*1000/SR,3),"cue_class":c,**energy(a[start:end])})
  assert cum==frames and rows[0]["start_sample"]==0 and rows[-1]["end_sample"]==len(a)
  assert all(x["end_sample"]==y["start_sample"] for x,y in zip(rows,rows[1:]))
  cues=grouping(rows)
  assert [i for c in cues for i in c["token_indices"]]==list(range(len(rows)))
  assert cues[0]["start_sample"]==0 and cues[-1]["end_sample"]==len(a) and all(x["end_sample"]==y["start_sample"] for x,y in zip(cues,cues[1:]))
  # Measured PCM silence frames is distinct from predicted punctuation/space tags.
  energy_windows=[]
  for start in range(0,len(a),exact_hop):
   z=energy(a[start:start+exact_hop]);energy_windows.append({"start_sample":start,"end_sample":min(start+exact_hop,len(a)),"rms":z["rms"],"below_0005_rms":z["rms"]<.005})
  report["phrases"].append({"label":label,"text":text,"ipa":p,"tokens":tokens,"sum_duration_frames":frames,"raw_samples":len(raw),"exact_samples_per_frame":exact_hop,"raw_frame_residual_samples":len(raw)-frames*exact_hop,"production_trim_samples":len(raw)-len(a),"production_samples":len(a),"inference_ms":infer_ms,"raw_wav":raw_w,"production_wav":prod_w,"token_intervals":rows,"cue_groups":cues,"measured_silent_windows":sum(z["below_0005_rms"] for z in energy_windows),"energy_windows":energy_windows})
  print("PICO_DURATION_PHRASE_PASS",label,"ipa",p,"tokens",len(tokens),"frames",frames,"raw",len(raw),"hop",exact_hop,"trim",len(raw)-len(a),"actual",len(a),"ms",infer_ms,flush=True)
 assert len(hops)==1,"Frame hop is not invariant between phrases"
 for c in ("MBP","FV","O_ROUND","U_ROUND","REST_OR_BOUNDARY"):assert class_counts.get(c,0)>0,c
 report["invariant_samples_per_frame"]=hops.pop();report["cue_class_counts"]=class_counts
 check_assets(root)
 q=out/"pico-duration-proof.json";q.write_text(json.dumps(report,ensure_ascii=False,sort_keys=True,indent=2),encoding="utf-8")
 print("PICO_DURATION_PROOF_PASS",len(PHRASES),"reference",len(REFS),"hop",report["invariant_samples_per_frame"],"classes",json.dumps(class_counts,sort_keys=True),"receipt_sha",sha(q.read_bytes()),flush=True)
if __name__=="__main__":main()
