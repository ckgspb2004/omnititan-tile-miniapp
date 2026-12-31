export async function mountMariaAvatar(canvas,options={}){
const base=new URL(options.base||'./',import.meta.url);
const file=n=>new URL(n,base).href;
const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:true,preserveDrawingBuffer:false});
if(!gl)throw Error('WEBGL2_REQUIRED');
const [m,buf]=await Promise.all([fetch(file('rig.json')).then(r=>{if(!r.ok)throw Error('RIG_JSON_HTTP_'+r.status);return r.json()}),fetch(file('rig.bin')).then(r=>{if(!r.ok)throw Error('RIG_BINARY_HTTP_'+r.status);return r.arrayBuffer()})]);
const field=(k,C=Float32Array)=>new C(buf,m.fields[k].offset,m.fields[k].count);
const pos=field('positions'),uv=field('uv'),groups=field('groups'),indices=field('indices',Uint32Array),morph=field('morphs'),v=new Float32Array(pos),N=pos.length/3,L=pos.length,W=m.width,H=m.height;
if(N!==17821||m.names.length!==68||indices.length!==35324*3||m.cameraPosition.some(x=>Math.abs(x)>1e-6)||m.cameraRotation.some(x=>Math.abs(x)>1e-6))throw Error('RIG_CONTRACT');
const vs=`#version 300 es
in vec3 aPos;in vec2 aUv;in float aGroup;uniform vec2 uF,uC,uSize;out vec2 vUv;flat out int vGroup;
void main(){ float z=aPos.z;float sx=uF.x*aPos.x+uC.x*z,sy=uF.y*aPos.y+uC.y*z;gl_Position=vec4(2.*sx/uSize.x-z,z-2.*sy/uSize.y,(10.1/9.9)*z-2./9.9,z);vUv=aUv;vGroup=int(aGroup+.5);}`;
const fs=`#version 300 es
precision highp float;precision highp sampler2D;in vec2 vUv;flat in int vGroup;uniform sampler2D uPhoto,uMouth,uEyes;uniform vec2 uSize;uniform vec4 uOral[3];uniform vec2 uBlink;uniform float uJaw;out vec4 color;
float edge(float v,float a,float b){return smoothstep(a,b,v);}
void main(){vec2 p=vec2(gl_FragCoord.x,uSize.y-gl_FragCoord.y);vec3 col=texture(uPhoto,vUv/uSize).rgb;float d=length(p-vUv);float a=edge(d,.12,.85);float width=49.-12.*clamp((p.y-139.)/25.,0.,1.);a*=clamp((width-abs(p.x-361.))/10.,0.,1.)*clamp((171.-p.y)/18.,0.,1.);
if(vGroup>=3){int i=vGroup-3;vec4 b=uOral[i];vec2 t=clamp((p-b.xy)/max(b.zw-b.xy,vec2(1.)),0.,1.);float y0=i==0?45.:i==1?73.:60.;float y1=i==0?62.:i==1?90.:80.;vec2 q=vec2(49.+105.*t.x,mix(y0,y1,t.y));col=texture(uMouth,q/vec2(200.,140.)).rgb;col*=.92;a=edge(uJaw,.07,.17);}
if(vGroup==0){for(int i=0;i<2;i++){vec2 c=i==0?vec2(342.,99.):vec2(378.,95.);vec2 t=(p-c)/vec2(12.,8.);float mk=clamp((1.20-dot(t,t))/.45,0.,1.)*pow(uBlink[i],1.4);if(mk>0.){vec2 r=clamp((t+1.)*.5,0.,1.);vec2 q=i==0?vec2(mix(38.,150.,r.x),mix(39.,105.,r.y)):vec2(mix(190.,283.,r.x),mix(25.,94.,r.y));col=mix(col,min(vec3(1.),texture(uEyes,q/vec2(360.,115.)).rgb*vec3(1.04,1.04,1.02)),mk);a=max(a,mk);}}}color=vec4(col,a);}`;
function compile(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
const prog=gl.createProgram();gl.attachShader(prog,compile(gl.VERTEX_SHADER,vs));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);
const vao=gl.createVertexArray();gl.bindVertexArray(vao);
function attr(name,a,n,usage=gl.STATIC_DRAW){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a,usage);const k=gl.getAttribLocation(prog,name);gl.enableVertexAttribArray(k);gl.vertexAttribPointer(k,n,gl.FLOAT,false,0,0);return b}
const vb=attr('aPos',v,3,gl.DYNAMIC_DRAW);attr('aUv',uv,2);attr('aGroup',groups,1);
const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
const u=n=>gl.getUniformLocation(prog,n);
gl.uniform2fv(u('uF'),m.focal);gl.uniform2fv(u('uC'),m.principal);gl.uniform2f(u('uSize'),W,H);
async function texture(file,unit,name){const img=new Image();img.src=new URL(file,base).href;await img.decode();const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.uniform1i(u(name),unit);return t}
await texture('approved.webp',0,'uPhoto');await texture('reference-mouth.webp',1,'uMouth');await texture('reference-eyes.webp',2,'uEyes');
gl.viewport(0,0,W,H);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.BLEND);gl.clearColor(0,0,0,0);
const weights=new Float32Array(68),nameIdx=Object.fromEntries(m.names.map((n,i)=>[n,i])),stats={frames:0,animatedFrames:0,jawMax:0,renderMs:[],audioFrames:0,basicAudioFrames:0,basicSignalFrames:0,basicEnergyMax:0,basicJawMax:0,networkErrors:0,mode:'idle',heavyState:'not-started',rigMounted:true};
function setWeights(obj){weights.fill(0);for(const [n,k] of Object.entries(obj)){if(nameIdx[n]!==undefined)weights[nameIdx[n]]=Math.max(0,Math.min(1,k))}}
function render(){const t=performance.now();v.set(pos);let active=0;for(let j=0;j<68;j++){const w=weights[j];if(w<.005)continue;active++;const off=j*L;for(let k=0;k<L;k++)v[k]+=morph[off+k]*w;}
const oral=new Float32Array(12);for(let j=0;j<3;j++){oral[j*4]=10000;oral[j*4+1]=10000;oral[j*4+2]=-10000;oral[j*4+3]=-10000}for(let i=0;i<N;i++){let g=groups[i]|0;if(g<3)continue;let j=(g-3)*4,z=v[i*3+2],xp=m.focal[0]*v[i*3]/z+m.principal[0],yp=m.focal[1]*v[i*3+1]/z+m.principal[1];oral[j]=Math.min(oral[j],xp);oral[j+1]=Math.min(oral[j+1],yp);oral[j+2]=Math.max(oral[j+2],xp);oral[j+3]=Math.max(oral[j+3],yp);}
gl.uniform4fv(u('uOral[0]'),oral);gl.uniform2f(u('uBlink'),weights[nameIdx.eyes_closed_r],weights[nameIdx.eyes_closed_l]);const jaw=weights[nameIdx.jaw_drop];gl.uniform1f(u('uJaw'),jaw);gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferSubData(gl.ARRAY_BUFFER,0,v);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_INT,0);
stats.frames++;if(active>0)stats.animatedFrames++;stats.jawMax=Math.max(stats.jawMax,jaw);stats.renderMs.push(performance.now()-t);if(stats.renderMs.length>1000)stats.renderMs.shift();}
const map={browDownLeft:['brow_lowerer_l'],browDownRight:['brow_lowerer_r'],browInnerUp:['inner_brow_raiser_l','inner_brow_raiser_r'],browOuterUpLeft:['outer_brow_raiser_l'],browOuterUpRight:['outer_brow_raiser_r'],cheekPuff:['cheek_puff_l','cheek_puff_r'],cheekSquintLeft:['cheek_raiser_l'],cheekSquintRight:['cheek_raiser_r'],eyeBlinkLeft:['eyes_closed_l'],eyeBlinkRight:['eyes_closed_r'],eyeLookDownLeft:['eyes_look_down_l'],eyeLookDownRight:['eyes_look_down_r'],eyeLookInLeft:['eyes_look_right_l'],eyeLookInRight:['eyes_look_left_r'],eyeLookOutLeft:['eyes_look_left_l'],eyeLookOutRight:['eyes_look_right_r'],eyeLookUpLeft:['eyes_look_up_l'],eyeLookUpRight:['eyes_look_up_r'],eyeSquintLeft:['lid_tightener_l'],eyeSquintRight:['lid_tightener_r'],eyeWideLeft:['upper_lid_raiser_l'],eyeWideRight:['upper_lid_raiser_r'],jawForward:['jaw_thrust'],jawLeft:['jaw_sideways_left'],jawRight:['jaw_sideways_right'],jawOpen:['jaw_drop'],mouthClose:['lips_toward'],mouthDimpleLeft:['dimpler_l'],mouthDimpleRight:['dimpler_r'],mouthFrownLeft:['lip_corner_depressor_l'],mouthFrownRight:['lip_corner_depressor_r'],mouthFunnel:['lip_funneler_lb','lip_funneler_lt','lip_funneler_rb','lip_funneler_rt'],mouthLeft:['mouth_left'],mouthLowerDownLeft:['lower_lip_depressor_l'],mouthLowerDownRight:['lower_lip_depressor_r'],mouthPressLeft:['lip_pressor_l'],mouthPressRight:['lip_pressor_r'],mouthPucker:['lip_pucker_l','lip_pucker_r'],mouthRight:['mouth_right'],mouthRollLower:['lip_suck_lb','lip_suck_rb'],mouthRollUpper:['lip_suck_lt','lip_suck_rt'],mouthShrugLower:['chin_raiser_b'],mouthShrugUpper:['chin_raiser_t'],mouthSmileLeft:['lip_corner_puller_l'],mouthSmileRight:['lip_corner_puller_r'],mouthStretchLeft:['lip_stretcher_l'],mouthStretchRight:['lip_stretcher_r'],mouthUpperUpLeft:['upper_lip_raiser_l'],mouthUpperUpRight:['upper_lip_raiser_r'],noseSneerLeft:['nose_wrinkler_l'],noseSneerRight:['nose_wrinkler_r'],tongueOut:['tongue_out']};
function arkit(w,ns){const out={};for(let i=0;i<ns.length;i++)for(const n of map[ns[i]]||[]){
 let k=w[i];if(n==='jaw_drop')k=Math.min(.36,k*.55);
 else if(/^(?:lip_|lower_lip_|upper_lip_|mouth_|lips_|chin_raiser|jaw_)/.test(n))k=Math.min(.30,k*.52);
 out[n]=Math.max(out[n]||0,k);
}setWeights(out)}

let ctx=null,lip=null,preparePromise=null,raf=0,active=null,generation=0;
function useContext(audioContext){
 if(ctx&&ctx!==audioContext){stop();generation++;if(lip)lip.dispose();lip=null;preparePromise=null;stats.heavyState='not-started'}
 ctx=audioContext;
}
async function prepare(audioContext){
 useContext(audioContext);
 if(gl.isContextLost())throw Error('WEBGL_CONTEXT_LOST');
 if(lip)return true;
 if(!preparePromise){
  const g=generation;stats.heavyState='loading';
  preparePromise=(async()=>{const {LipSyncNode}=await import(file('vendor/callable/js/web.js'));const node=await LipSyncNode.create(audioContext,{model:'tiny',ahead:.32,seed:1,base:file('vendor/callable/models/'),ort:file('vendor/ort/ort.wasm.min.mjs'),wasmPaths:file('vendor/ort/')});if(g!==generation||gl.isContextLost()){node.dispose();return false}lip=node;stats.heavyState='ready';return true})().catch(e=>{if(g===generation){preparePromise=null;stats.heavyState='failed'}throw e});
 }
 return preparePromise
}
function stop(){
 if(raf)cancelAnimationFrame(raf);raf=0;
 const old=active;active=null;
 if(old?.mode==='basic'){
  try{old.source.disconnect(old.analyser)}catch{}
  try{old.analyser.disconnect(ctx.destination)}catch{}
 }else if(old?.mode==='full'&&lip){
  try{old.source.disconnect(lip.input)}catch{}
  try{lip.halt()}catch{}
  try{lip.output.disconnect(ctx.destination)}catch{}
 }
 setWeights({});if(!gl.isContextLost())render();stats.mode='idle';canvas.dataset.live='idle';canvas.dataset.mode='idle';
}
function connect(source){
 if(!lip||!ctx)throw Error('AVATAR_NOT_PREPARED');
 if(gl.isContextLost())throw Error('WEBGL_CONTEXT_LOST');
 stop();lip.start();try{source.connect(lip.input);lip.output.connect(ctx.destination)}catch(e){try{source.disconnect(lip.input)}catch{}try{lip.output.disconnect(ctx.destination)}catch{}try{lip.halt()}catch{}throw e}const token={source,mode:'full'};active=token;stats.mode='full';canvas.dataset.live='speaking';canvas.dataset.mode='full';
 function loop(){if(active!==token||gl.isContextLost())return;const w=lip.weights();if(w){arkit(w,lip.names);stats.audioFrames++}render();raf=requestAnimationFrame(loop)}
 raf=requestAnimationFrame(loop);
 return {delay:lip.delay||0,mode:'full',stop:()=>{if(active===token)stop()}};
}
// True waveform-driven lightweight morphs, not phoneme or viseme recognition.
// The actual audible AudioBufferSource passes through the same analyser once.
function connectBasic(source,audioContext){
 useContext(audioContext);
 if(gl.isContextLost())throw Error('WEBGL_CONTEXT_LOST');
 stop();
 const analyser=audioContext.createAnalyser();analyser.fftSize=512;
 const samples=new Float32Array(analyser.fftSize),byteSamples=new Uint8Array(analyser.fftSize);
 try{source.connect(analyser);analyser.connect(audioContext.destination)}catch(e){try{source.disconnect(analyser)}catch{}try{analyser.disconnect(audioContext.destination)}catch{}throw e}
 const token={source,analyser,mode:'basic'};active=token;stats.mode='basic';canvas.dataset.live='speaking';canvas.dataset.mode='basic';
 let envelope=0,lastFrame=0;
 function loop(now){
  if(options.gentle&&lastFrame&&now-lastFrame<33){raf=requestAnimationFrame(loop);return}
  const dt=lastFrame?Math.max(1,Math.min(100,now-lastFrame)):33;lastFrame=now;
  if(active!==token||gl.isContextLost())return;
  let power=0;
  if(typeof analyser.getFloatTimeDomainData==='function'){
   analyser.getFloatTimeDomainData(samples);
   for(let i=0;i<samples.length;i++)power+=samples[i]*samples[i]
  }else{
   analyser.getByteTimeDomainData(byteSamples);
   for(let i=0;i<byteSamples.length;i++){const x=(byteSamples[i]-128)/128;power+=x*x}
  }
  const rms=Math.sqrt(power/samples.length),target=Math.max(0,Math.min(options.gentle?.17:.32,(rms-.012)*(options.gentle?1.35:2.35)));
  envelope+=(target-envelope)*(options.gentle?(1-Math.exp(-dt/(target>envelope?110:155))):(target>envelope?.46:.24));
  const jaw=envelope<.008?0:envelope;
  setWeights({jaw_drop:jaw,lower_lip_depressor_l:jaw*.07,lower_lip_depressor_r:jaw*.07});
  stats.basicAudioFrames++;if(rms>.012)stats.basicSignalFrames++;stats.basicEnergyMax=Math.max(stats.basicEnergyMax,rms);stats.basicJawMax=Math.max(stats.basicJawMax,jaw);
  render();raf=requestAnimationFrame(loop)
 }
 raf=requestAnimationFrame(loop);
 return {delay:0,mode:'basic',stop:()=>{if(active===token)stop()}};
}
canvas.addEventListener('webglcontextlost',event=>{
 event.preventDefault();const source=active?.source;stop();stats.rigMounted=false;canvas.dataset.live='unavailable';
 // Preserve actual sound rather than pretending a lost 3D layer is still working.
 if(source&&ctx){try{source.connect(ctx.destination)}catch{}}
 if(typeof options.onContextLost==='function')options.onContextLost();
});
render();canvas.dataset.live='idle';canvas.dataset.mode='idle';
return {prepare,connect,connectBasic,stop,isPrepared:()=>Boolean(lip)&&!gl.isContextLost(),isUsable:()=>!gl.isContextLost(),stats,gl:()=>({error:gl.getError(),renderer:gl.getParameter(gl.RENDERER)})}
}
