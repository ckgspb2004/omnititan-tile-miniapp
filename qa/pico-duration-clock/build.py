#!/usr/bin/env python3
"""Private cue/audio-clock diagnostic. No Maria image, no external requests, no production edits."""
import argparse,base64,hashlib,json,pathlib,math,time
P=pathlib.Path
MODEL_SHA="cc9f192600bfb54d320aa3e08c0eb214d2d029adff290a6f84b2368d51ee2024"
def sha(b):return hashlib.sha256(b).hexdigest()
def main():
 ap=argparse.ArgumentParser();ap.add_argument("--source",required=True);ap.add_argument("--out",required=True);ap.add_argument("--source-sha",required=True);q=ap.parse_args()
 src=P(q.source).resolve();out=P(q.out).resolve();out.mkdir(parents=True,exist_ok=True);assert not list(out.iterdir())
 raw=(src/"pico-duration-proof.json").read_bytes();assert sha(raw)==q.source_sha
 d=json.loads(raw);assert d["model_sha256"]==MODEL_SHA and d["official_g2p_reference_pass"]==12 and d["invariant_samples_per_frame"]==600 and d["sample_rate"]==24000 and len(d["phrases"])==6
 phrases=[]
 for p in d["phrases"]:
  w=p["production_wav"];b=(src/w["file"]).read_bytes();assert sha(b)==w["wav_sha256"]
  assert p["production_samples"]==w["samples"] and p["raw_frame_residual_samples"]==0
  phrases.append({"label":p["label"],"text":p["text"],"ipa":p["ipa"],"samples":p["production_samples"],"cues":p["cue_groups"],"windows":p["energy_windows"],"wav":base64.b64encode(b).decode()})
 payload=json.dumps({"sr":24000,"hop":600,"phrases":phrases},ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")
 html="""<!doctype html><html lang=ru><meta charset=utf-8><title>Pico Russian private timing diagnostic</title><style>
 body{margin:0;background:#f3f5f7;color:#152235;font:16px system-ui;padding:20px;max-width:800px}h1{font-size:22px;margin:0 0 8px}#why{font-size:13px;color:#526174;margin:0 0 18px}button,select{font:inherit;padding:8px 12px;margin:4px}canvas{display:block;border:1px solid #ccd5df;border-radius:12px;background:white;margin:12px 0;max-width:100%}#text,#ipa,#status{font-variant-numeric:tabular-nums;min-height:24px}#status{font-size:14px}#bar{width:100%}pre{background:white;padding:12px;white-space:pre-wrap}
 </style><h1>Диагностика артикуляции русской речи Pico</h1><p id=why>Схема губ, не Мария и не измеренная мимика. Звук и интервалы модели проверяются на одном аудиочасе.</p>
 <select id=select></select><button id=play>▶ Воспроизвести</button><div id=text></div><div id=ipa></div><canvas id=mouth width=480 height=260></canvas><progress id=bar max=1 value=0></progress><div id=status></div><pre id=weights></pre>
 <script type=application/json id=data>"""+payload+"""</script><script>
 const data=JSON.parse(document.getElementById('data').textContent), SR=data.sr, HOP=data.hop;
 const cs=document.getElementById('mouth'),cv=cs.getContext('2d',{willReadFrequently:true}), select=document.getElementById('select');
 for(const p of data.phrases){const o=document.createElement('option');o.value=p.label;o.textContent=p.text;select.append(o);}
 const key=['jawOpen','mouthClose','mouthPucker','mouthFunnel','mouthStretch_L','mouthStretch_R','mouthPress_L','mouthPress_R','mouthRollLower','mouthUpperUp_L','mouthUpperUp_R'];
 const T={
 MBP:{jawOpen:0,mouthClose:.30,mouthPress_L:.36,mouthPress_R:.36},
 FV:{jawOpen:.075,mouthRollLower:.30,mouthPress_L:.10,mouthPress_R:.10},
 O_ROUND:{jawOpen:.23,mouthPucker:.25,mouthFunnel:.34},
 U_ROUND:{jawOpen:.12,mouthPucker:.42,mouthFunnel:.22},
 OPEN_VOWEL:{jawOpen:.37,mouthStretch_L:.08,mouthStretch_R:.08,mouthUpperUp_L:.07,mouthUpperUp_R:.07},
 MID_VOWEL:{jawOpen:.17,mouthStretch_L:.08,mouthStretch_R:.08},
 SPREAD_OR_NEUTRAL_VOWEL:{jawOpen:.15,mouthStretch_L:.27,mouthStretch_R:.27},
 OTHER_CONSONANT:{jawOpen:.08,mouthStretch_L:.05,mouthStretch_R:.05},
 MODIFIER_UNASSIGNED:{}
 };
 function clamp(x,l,h){return Math.max(l,Math.min(h,x))}
 function rowAt(p,s){let lo=0,hi=p.cues.length-1;while(lo<hi){let m=(lo+hi)>>1;if(p.cues[m].end_sample<=s)lo=m+1;else hi=m;}return p.cues[lo]}
 function cue(p,s){
   s=clamp(Math.floor(s),0,Math.max(0,p.samples-1));
   const g=rowAt(p,s),w=p.windows[Math.min(p.windows.length-1,Math.floor(s/HOP))];
   const weights=Object.fromEntries(key.map(k=>[k,0]));let label=g.cue_class;
   if(g.cue_class==='REST_OR_BOUNDARY'){
     if(w.below_0005_rms){label='MEASURED_SILENCE'}
     else{label='BOUNDARY_AUDIO_ACTIVE_UNRESOLVED';weights.jawOpen=clamp(w.rms*1.2,0,.12)}
   }else Object.assign(weights,T[g.cue_class]||{});
   return {sample:s,tokens:g.tokens,label,predicted:g.cue_class,rms:w.rms,weights};
 }
 function render(p,s){
  const q=cue(p,s), w=q.weights;
  cv.clearRect(0,0,480,260);cv.fillStyle='#fff';cv.fillRect(0,0,480,260);
  cv.fillStyle='#42566e';cv.font='16px system-ui';cv.fillText(q.label,24,27);
  cv.fillStyle='#6a7b8f';cv.font='13px system-ui';cv.fillText(q.tokens.join('')+'  •  '+(q.sample*1000/SR).toFixed(1)+' ms',24,48);
  let width=65+w.mouthStretch_L*55-w.mouthPucker*72, height=3+w.jawOpen*105+w.mouthFunnel*22;
  if(q.label==='MBP'){width=66;height=2}
  if(q.label==='FV'){width=64;height=8}
  let x=240,y=146;
  cv.fillStyle='#bf6d75';cv.beginPath();cv.ellipse(x,y,width,height+10,0,0,Math.PI*2);cv.fill();
  cv.fillStyle='#3b1624';cv.beginPath();cv.ellipse(x,y,Math.max(8,width-10),Math.max(1,height),0,0,Math.PI*2);cv.fill();
  if(q.label==='FV'){cv.fillStyle='#fff3e9';cv.fillRect(x-43,y-6,86,8);cv.fillStyle='#bd6572';cv.beginPath();cv.ellipse(x,y+6,48,7,0,0,Math.PI*2);cv.fill()}
  if(q.label==='MBP'){cv.strokeStyle='#682b3a';cv.lineWidth=3;cv.beginPath();cv.moveTo(x-66,y);cv.quadraticCurveTo(x,y+4,x+66,y);cv.stroke()}
  cv.fillStyle='#42566e';cv.font='12px system-ui';cv.fillText('model token / measured waveform energy',24,230);
  document.getElementById('bar').value=q.sample/p.samples;
  document.getElementById('status').textContent=q.label+' | RMS '+q.rms.toFixed(5)+' | '+q.sample+' / '+p.samples;
  document.getElementById('weights').textContent=Object.entries(w).filter(x=>x[1]>0).map(x=>x[0]+': '+x[1].toFixed(3)).join('   ')||'neutral morphs';
  return q;
 }
 function pix(){const a=cv.getImageData(130,90,220,110).data;let h=2166136261;for(let i=0;i<a.length;i+=4){h=Math.imul(h^a[i],16777619);h=Math.imul(h^a[i+1],16777619);h=Math.imul(h^a[i+2],16777619)}return (h>>>0).toString(16)}
 let ctx=null,source=null,raf=null,seq=0;window.results={};window.isPlaying=false;
 function pfor(label){return data.phrases.find(x=>x.label===label)}
 window.staticCue=(label,s)=>{let p=pfor(label);document.getElementById('text').textContent=p.text;document.getElementById('ipa').textContent=p.ipa;let r=render(p,s);return {...r,pixel:pix()}}
 async function play(label){
  if(window.isPlaying)return;
  let p=pfor(label);window.isPlaying=true;let ticket=++seq;let frames=[],labelSamples={},lastSample=-1,prevLabel='';
  ctx??=new (window.AudioContext||window.webkitAudioContext)();await ctx.resume();
  const bytes=Uint8Array.from(atob(p.wav),c=>c.charCodeAt(0));let decoded=await ctx.decodeAudioData(bytes.buffer);
  source=ctx.createBufferSource();source.buffer=decoded;source.connect(ctx.destination);
  const start=ctx.currentTime+.03;let startedWall=performance.now();
  document.getElementById('text').textContent=p.text;document.getElementById('ipa').textContent=p.ipa;
  source.onended=()=>{if(ticket!==seq)return;window.isPlaying=false;cancelAnimationFrame(raf);let expected=p.samples/SR;let finalSample=Math.min(p.samples,Math.floor((ctx.currentTime-start)*SR));
   window.results[label]={frames,labelSamples,contextRate:ctx.sampleRate,contextState:ctx.state,decodedSamples:decoded.length,decodedDuration:decoded.duration,expectedDuration:expected,finalSample,elapsedWallMs:performance.now()-startedWall};render(p,p.samples-1);};
  source.start(start);
  function tick(){if(ticket!==seq||!window.isPlaying)return;const clock=ctx.currentTime-start;let sample=clamp(Math.floor(clock*SR),0,p.samples-1);let r=render(p,sample);
    if(sample!==lastSample){frames.push({sample,clock,label:r.label,predicted:r.predicted,rms:r.rms,weights:r.weights});lastSample=sample}
    if(!labelSamples[r.label])labelSamples[r.label]={sample,pixel:pix(),weights:r.weights};
    raf=requestAnimationFrame(tick)
  }
  tick();
 }
 document.getElementById('play').addEventListener('click',()=>play(select.value));
 window.staticCue(data.phrases[0].label,0)
 </script></html>"""
 path=out/"pico-mouth-clock-private.html";path.write_text(html,encoding="utf-8")
 print("PICO_SYNTHETIC_CLOCK_HTML_READY",len(phrases),"generated_source_sha",q.source_sha,"html_sha",sha(path.read_bytes()),flush=True)
if __name__=="__main__":main()
