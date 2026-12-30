const {chromium}=require('playwright'),fs=require('node:fs'),crypto=require('node:crypto');
(async()=>{const base='http://127.0.0.1:8765/',b=await chromium.launch({headless:true});try{
 const c=await b.newContext({serviceWorkers:'block'});let external=0,requests=[];
 await c.route('**/*',r=>{const q=r.request();if(!q.url().startsWith(base)||q.method()!=='GET'){external++;return r.abort()}requests.push(new URL(q.url()).pathname);return r.continue()});
 const p=await c.newPage();await p.goto(base+'_pico_canary/index.html',{waitUntil:'load'});
 const result=await p.evaluate(async()=>{
  function ck(v,s){if(!v)throw Error(s)}
  const data=await fetch('reference.json').then(r=>r.json()),vocab=await fetch('vocab.json').then(r=>r.json());
  const names=["phontab","phonindex","phondata","intonations","lang/zle/ru","ru_dict","en_dict","el_dict"];
  const files={};for(const n of names){const r=await fetch('espeak-ng-data/'+n);ck(r.ok,'DATA_ASSET');files[n]=new Uint8Array(await r.arrayBuffer())}
  const t0=performance.now(),g=await window.KittenOfficialG2P.create(files,'ru');
  ck(g.version==='1.52.0','ESPEAK_VERSION');const g2pLoad=Math.round(performance.now()-t0),rows=[];
  for(const fixture of data){const start=performance.now(),phones=g.phonemizeLang(fixture.text,'ru','v1'),g2p_ms=Math.round((performance.now()-start)*100)/100;
   const unmapped=[...new Set([...phones].filter(x=>!Object.hasOwn(vocab,x)))];
   rows.push({text:fixture.text,phones,g2p_ms,reference_equal:phones===fixture.reference,unmapped});
  }
  const matched=rows.filter(x=>x.reference_equal&&!x.unmapped.length).length;
  if(matched!==12){g.dispose();return {matched,rows,g2pLoad,calls:0,stop:'REFERENCE_PARITY_NOT_12'};}
  const ort=window.ort;ort.env.wasm.wasmPaths=new URL('/assets/maria-voice/vendor/ort/',location.origin).href;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
  const p0=performance.now(),session=await ort.InferenceSession.create('kitten_tts_2_pico_ru_int4.onnx',{executionProviders:['wasm'],graphOptimizationLevel:'disabled'});
  const picoLoad=Math.round(performance.now()-p0);ck(session.inputNames.join(',')==='input_ids,style,speed','PICO_SCHEMA');
  const pack=new Float32Array(await fetch('style.bin').then(x=>x.arrayBuffer()));ck(pack.length===510*256,'STYLE_PACK');
  function wav(a,d){let total=0;for(const x of d){const n=Number(x);ck(Number.isInteger(n)&&n>=0&&n<=1000,'DURATION');total+=n}
   const spf=Math.max(1,Math.round(a.length/Math.max(total,1))),trail=Math.max(0,Number(d.at(-1))-1)*spf,n=trail+spf<a.length?a.length-trail:a.length,f=Math.min(120,Math.floor(n/8));
   const bytes=new Uint8Array(44+n*2),v=new DataView(bytes.buffer),tag=(i,t)=>{for(let j=0;j<t.length;j++)bytes[i+j]=t.charCodeAt(j)};
   tag(0,'RIFF');v.setUint32(4,36+n*2,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,24000,true);v.setUint32(28,48000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,n*2,true);
   let peak=0,sq=0,active=0;for(let i=0;i<n;i++){ck(Number.isFinite(a[i]),'NONFINITE');const x=Math.max(-1,Math.min(1,a[i]))*(i<f?i/(f-1):i>=n-f?(n-1-i)/(f-1):1);peak=Math.max(peak,Math.abs(x));sq+=x*x;if(Math.abs(x)>.01)active++;v.setInt16(44+i*2,Math.round(x*32767),true)}ck(peak>.001&&active>1000,'SILENT');let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));return {wav:btoa(str),samples:n,seconds:n/24000,peak,rms:Math.sqrt(sq/n),active};
  }
  let calls=0;try{
   // New actual trained frontend audio on the voiced ž and affricate cases.
   for(const row of rows.filter(r=>["Желаете тёплый оттенок?","На пол двенадцать квадратных метров."].includes(r.text))){
    const phones=g.phonemizeLang(row.text,'ru','v1');ck(phones===row.phones,'G2P_NONDETERMINISTIC');
    const tokens=[0,...[...phones].map(x=>vocab[x]),10,0];ck(tokens.length>2&&tokens.length<350,'TOKEN_LIMIT');
    const styleRow=Math.min(tokens.length-1,509),p1=performance.now();calls++;const out=await session.run({input_ids:new ort.Tensor('int64',BigInt64Array.from(tokens,BigInt),[1,tokens.length]),style:new ort.Tensor('float32',pack.slice(styleRow*256,(styleRow+1)*256),[1,256]),speed:new ort.Tensor('float32',Float32Array.of(1),[1])});
    row.pico_model_ms=Math.round(performance.now()-p1);const a=out.waveform.data,d=out.durations.data;ck(a instanceof Float32Array&&a.length>2400&&a.length<480000&&d.length===tokens.length,'PICO_OUTPUT');row.pico=wav(a,d);
   }
  }finally{g.dispose();await session.release()}
  ck(calls===2,'EXACT_TWO_CALLS');
  return {matched,rows,g2pLoad,picoLoad,calls,voice:'Olga',sampleRate:24000,scope:'Exact corresponding-source official G2P private test only'};
 });
 if(external)throw Error('EXTERNAL_REQUEST');result.requests=[...new Set(requests)];
 for(let i=0;i<result.rows.length;i++){const a=result.rows[i];if(a.pico){const b=Buffer.from(a.pico.wav,'base64');delete a.pico.wav;fs.writeFileSync('_pico_canary/official-phrase-'+i+'.wav',b);a.pico.sha256=crypto.createHash('sha256').update(b).digest('hex');a.pico.file='official-phrase-'+i+'.wav'}}
 fs.writeFileSync('/tmp/pico-build-output/parity.json',JSON.stringify(result,null,2));
 console.log('OFFICIAL_ESPEAK_BROWSER_RESULT',JSON.stringify(result));await c.close();
 if(result.matched!==12||result.calls!==2)throw Error('OFFICIAL_REFERENCE_GATE');
}finally{await b.close()}})().catch(e=>{console.error('OFFICIAL_ESPEAK_BROWSER_STOP',e.message);process.exit(1)});
