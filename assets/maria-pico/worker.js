/* Experimental private local Russian Pico voice; no remote requests. */
'use strict';
const expected={"kitten_tts_2_pico_ru_int4.onnx":[3966773,"cc9f192600bfb54d320aa3e08c0eb214d2d029adff290a6f84b2368d51ee2024"],"vocab.json":[1313,"f96ba7baac25095152c28d9d23bca33685cd7411aad802f9fb1c9a3d2b06d046"],"official-g2p.js":[660430,"192d5916950d26f30d839895f96f067dcfe453d1be1006c4ba733a547bdea59b"],"espeak-ng-data/phontab":[58652,"1b40690667e1e9aa1ba5e5234773c799e7e72ea751426e5150423d53c3f24fa2"],"espeak-ng-data/phonindex":[43316,"384e5fa6f714ba5356c58008249b78699c31c1ad044b243068d263fb806b7d73"],"espeak-ng-data/phondata":[554740,"a0b643b155cb6b12628d9e7865b57d9fca0d35844614f2594a5e009c80c80bb4"],"espeak-ng-data/intonations":[2312,"031a105bf6bb2ebcd73a2c579ccfb42469b27266db0078af65ae298fd3588b21"],"espeak-ng-data/lang/zle/ru":[57,"9f52d00a279aaeaa45a786b4fd3a98b34e95fedbf823f8cdb9fecc1339751d3a"],"espeak-ng-data/ru_dict":[8538195,"5fe35e079e1fc44feed6429acd8c12e4cd974ad43e96f1968018c4d92a6dddd6"],"espeak-ng-data/en_dict":[168204,"1053f74a34af38abb6fbd64b7838dacbc655a687c48ce1bb663d364a127b05de"],"espeak-ng-data/el_dict":[72841,"5d9f759750131da777d2fd4f06aa602ed746d38f27b84dd9a2d4a550f2cd452e"]};
const refs=[{"text":"Вам больше нравится светлый пол?","reference":"vˈɑm bˈolʃy nrˈɑvʲiʦʌ svʲˈetlyj pˈol?"},{"text":"На пол двенадцать квадратных метров.","reference":"nə pˈol dvʲinˈɑtʦʌtʲ kvadrˈɑtnyx mʲˈetrʌf."},{"text":"Айджард или Аксима?","reference":"ajdʒˈɑrt ˌɪlʲɪ aksʲˈima?"},{"text":"Покажу бежевую плитку.","reference":"pʌkaʒˈu bʲˈeʒyvuju plʲˈitku."},{"text":"Желаете тёплый оттенок?","reference":"ʒylˈɑjitʲi tʲˈøplyj ʌtʲtʲˈenʌk?"},{"text":"Можно выбрать другую плитку?","reference":"mˈoʒnʌ vˈybrʌtʲ druɡˈuju plʲˈitku?"},{"text":"Жёлтая и серая плитка.","reference":"ʒˈoltʌja ɪ sʲˈerʌja plʲˈitka."},{"text":"Где лежит плитка?","reference":"ɡdʲˈe lʲiʒˈyt plʲˈitka?"},{"text":"Керамогранит для ванной.","reference":"kʲirʌmʌɡranʲˈit dlʲɑ vˈɑnnʌj."},{"text":"Закажем позже.","reference":"zakˈɑʒym pˈoʒʒy."},{"text":"Важный заказ.","reference":"vˈɑʒnyj zakˈɑs."},{"text":"Нож.","reference":"nˈoʃ."}];
let g=null,session=null,vocab=null,pack=null,busy=false,ready=false;
const at=p=>new URL(p,self.location.href).href;
const ck=(v,m)=>{if(!v)throw Error(m)};
async function read(p,n,sha){const u=at(p);ck(new URL(u).origin===self.location.origin,'ORIGIN');const r=await fetch(u,{redirect:'error',credentials:'same-origin'});ck(r.ok,'ASSET');const b=new Uint8Array(await r.arrayBuffer());ck(b.length===n,'SIZE');const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');ck(h===sha,'HASH');return b}
async function load(){
 const t=performance.now();
 await read('official-g2p.js',...expected['official-g2p.js']);self.window=self;importScripts(at('official-g2p.js'));
 importScripts(at('../maria-voice/vendor/ort/ort.wasm.min.js'));ort.env.wasm.wasmPaths=at('../maria-voice/vendor/ort/');ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
 const files={};for(const k of Object.keys(expected).filter(k=>k.startsWith('espeak-ng-data/')))files[k.slice(15)]=await read(k,...expected[k]);
 g=await self.KittenOfficialG2P.create(files,'ru');ck(g.version==='1.52.0','VERSION');
 vocab=JSON.parse(new TextDecoder().decode(await read('vocab.json',...expected['vocab.json'])));
 for(const r of refs){const p=g.phonemizeLang(r.text,'ru','v1');ck(p===r.reference&&[...p].every(x=>Object.hasOwn(vocab,x)),'REFERENCE_PARITY')}
 importScripts(at('style-manifest.js'));ck(/^[a-f0-9]{64}$/.test(self.PICO_STYLE_SHA),'STYLE_MANIFEST');
 pack=new Float32Array((await read('style.bin',522240,self.PICO_STYLE_SHA)).buffer);
 const model=await read('kitten_tts_2_pico_ru_int4.onnx',...expected['kitten_tts_2_pico_ru_int4.onnx']);
 session=await ort.InferenceSession.create(model,{executionProviders:['wasm'],graphOptimizationLevel:'disabled'});
 ck(session.inputNames.join(',')==='input_ids,style,speed','SCHEMA');ready=true;postMessage({type:'ready',loadMs:Math.round(performance.now()-t),parity:12});
}
async function synth(text){
 ck(ready&&typeof text==='string'&&text.length>0&&text.length<=500,'TEXT_LIMIT');
 const t=performance.now();const p=g.phonemizeLang(text,'ru','v1');ck([...p].every(x=>Object.hasOwn(vocab,x)),'UNMAPPED');
 const tokens=[0,...[...p].map(x=>vocab[x]),10,0];ck(tokens.length>3&&tokens.length<350,'TOKEN_LIMIT');
 const row=tokens.length-1,out=await session.run({input_ids:new ort.Tensor('int64',BigInt64Array.from(tokens,BigInt),[1,tokens.length]),style:new ort.Tensor('float32',pack.slice(row*256,(row+1)*256),[1,256]),speed:new ort.Tensor('float32',Float32Array.of(1),[1])});
 const a=out.waveform.data,d=out.durations.data;ck(a instanceof Float32Array&&a.length>2400&&a.length<480000&&d.length===tokens.length,'OUTPUT');let total=0;for(const x of d){const n=Number(x);ck(Number.isInteger(n)&&n>=0&&n<=1000,'DURATION');total+=n}
 const spf=Math.max(1,Math.round(a.length/Math.max(total,1))),trail=Math.max(0,Number(d.at(-1))-1)*spf,n=trail+spf<a.length?a.length-trail:a.length,f=Math.min(120,Math.floor(n/8)),pcm=a.slice(0,n);let peak=0,active=0;
 for(let i=0;i<n;i++){ck(Number.isFinite(pcm[i]),'NONFINITE');pcm[i]=Math.max(-.99,Math.min(.99,pcm[i]))*(i<f?i/(f-1):i>=n-f?(n-1-i)/(f-1):1);peak=Math.max(peak,Math.abs(pcm[i]));if(Math.abs(pcm[i])>.01)active++}ck(peak>.001&&active>1000,'SILENT');
 return {pcm,sampleRate:24000,peak,elapsedMs:Math.round(performance.now()-t)}
}
onmessage=async({data})=>{if(busy)return;busy=true;try{if(data.type==='load')await load();else if(data.type==='speak'){const r=await synth(data.text);postMessage({type:'done',id:data.id,...r},[r.pcm.buffer])}}catch{postMessage({type:'error',id:data.id})}finally{busy=false}};
