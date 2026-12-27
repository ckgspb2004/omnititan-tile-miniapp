"use strict";
(()=>{
 const button=document.getElementById("mariaAvatarToggle"), panel=document.getElementById("mariaAvatarStage"), host=document.getElementById("mariaAvatarCanvas"), notice=document.getElementById("mariaAvatarStatus"), walkButton=document.getElementById("mariaAvatarWalk");
 if(!button||!panel||!host||!notice||!walkButton)return;
 let engine=null,loading=false,shown=false,voice={phase:"idle",open:0,time:0},requestedWalk=false;
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const tell=t=>notice.textContent=t;
 function setVisible(v){shown=v;panel.hidden=!v;button.setAttribute("aria-expanded",String(v));button.textContent=v?"◀ Обычный консультант":"◈ Мария в полный рост";if(engine){engine.setVisible(v);if(v)engine.resize()}}
 // Existing speech/player events are the only source for the mouth timing.
 window.addEventListener("maria:avatar-voice",e=>{
  const d=e.detail||{};voice={phase:d.phase||"idle",open:Math.max(0,Math.min(1,Number(d.open)||0)),time:Math.max(0,Number(d.time)||0)};
  if(engine&&shown)engine.voice(voice)
 });
 window.addEventListener("maria:avatar-reply",()=>{if(engine&&shown&&voice.phase!=="speaking")engine.explain()});
 button.addEventListener("click",async()=>{
  if(shown){setVisible(false);return}
  setVisible(true);if(engine){if(!reduced.matches)engine.walk();return}
  if(loading)return;loading=true;button.disabled=true;tell("Загружаю 3D-модель…");
  try{engine=await createEngine();engine.setVisible(shown);engine.resize();engine.voice(voice);if(!reduced.matches&&voice.phase!=="speaking")engine.walk();if(requestedWalk){requestedWalk=false;engine.walk()}tell("Интерактивный 3D-прототип · речь по аудиосигналу.")}
  catch(err){console.warn("Maria 3D fallback",err?.message||err);tell("3D недоступно в этом браузере. Каталог, текст и обычный голос продолжают работать.");setVisible(false)}
  finally{loading=false;button.disabled=false}
 });
 walkButton.addEventListener("click",()=>{if(engine&&!reduced.matches)engine.walk();else if(loading)requestedWalk=true});
 async function createEngine(){
  const [THREE,{GLTFLoader}]=await Promise.all([import("./vendor/three.module.min.js"),import("./vendor/loaders/GLTFLoader.js")]);
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:"low-power"});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.25));renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x172635);
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,30);
  scene.add(new THREE.HemisphereLight(0xfce5d0,0x4d657e,2.4));
  const key=new THREE.DirectionalLight(0xfff4e7,3.0);key.position.set(-2,3,3);key.castShadow=true;key.shadow.mapSize.set(512,512);key.shadow.camera.left=-2;key.shadow.camera.right=2;key.shadow.camera.top=2;key.shadow.camera.bottom=-2;scene.add(key);
  const fill=new THREE.DirectionalLight(0xbad7ff,1.3);fill.position.set(2,2,2);scene.add(fill);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(12,12),new THREE.MeshStandardMaterial({color:0x758091,roughness:.8}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const loaded=await new GLTFLoader().loadAsync("assets/maria-rig-preview.glb");
  const model=loaded.scene,actor=new THREE.Group(),bounds=new THREE.Box3();
  // GLTF skin matrices are not guaranteed to have been updated at parse time.
  // Frame the actual exported rest-pose mesh bounds, not an uninitialised skinned box.
  model.updateMatrixWorld(true);model.traverse(o=>{if(o.isMesh&&o.geometry?.attributes?.position){o.geometry.computeBoundingBox();if(o.geometry.boundingBox)bounds.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))}});
  const size=bounds.getSize(new THREE.Vector3());
  if(bounds.isEmpty()||!Number.isFinite(size.y)||size.y<.8||size.y>2.6)throw Error("Avatar height incorrect: "+size.y);
  model.position.y-=bounds.min.y;actor.add(model);scene.add(actor);
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
  const jaw=model.getObjectByName("jaw");if(!jaw||!jaw.isBone)throw Error("Jaw bone missing");
  // GLTFLoader sanitizes punctuation in node names. Use normalized skeletal name for the test witness.
  let leg=null;model.traverse(o=>{if(o.isBone&&o.name.replace(/[^a-z0-9]/gi,"").toLowerCase()==="upperleg01l")leg=o});
  if(!leg)throw Error("Walk bone missing");
  const rest=jaw.quaternion.clone();model.updateMatrixWorld(true);
  const axis=new THREE.Vector3(1,0,0).applyQuaternion(jaw.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
  const mixer=new THREE.AnimationMixer(model);
  const clips=Object.fromEntries(loaded.animations.map(c=>[c.name.toLowerCase(),c]));
  if(!clips.idle||!clips.walk||!clips.explain)throw Error("Required skeletal clips missing");
  const actions=Object.fromEntries(Object.entries(clips).map(([name,clip])=>[name,mixer.clipAction(clip)]));
  let mode="idle",visible=false,walk=null,speech={phase:"idle",open:0,time:0},explainUntil=0,last=performance.now(),frame=0,phase=0;
  actions.idle.play();host.replaceChildren(renderer.domElement);
  function setMode(next){if(next===mode)return;actions[next].reset().fadeIn(.18).play();actions[mode].fadeOut(.18);mode=next}
  function resize(){
   const w=host.clientWidth,h=host.clientHeight;if(w<2||h<2)return;
   renderer.setSize(w,h,false);const aspect=w/h,half=Math.max(size.y*.61,size.x*.8/aspect);
   camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.position.set(0,size.y*.53,4.4);camera.lookAt(0,size.y*.53,0);camera.updateProjectionMatrix();renderer.render(scene,camera)
  }
  const observer=new ResizeObserver(resize);observer.observe(host);
  function walkNow(){
   if(reduced.matches){tell("Системная настройка уменьшенного движения включена.");return}
   if(speech.phase==="speaking"){tell("Мария объясняет. Прогулка доступна после ответа.");return}
   const from=actor.position.x,span=Math.max(.45,Math.min(.7,size.y*.35)),dest=from<.02?span:-span;
   walk={from,dest,elapsed:0,duration:Math.max(1,Math.abs(dest-from)*1.7)};
   actor.rotation.y=dest>from?Math.PI/2.4:-Math.PI/2.4;setMode("walk");tell("Мария проходит по шоуруму.")
  }
  function explain(){if(reduced.matches)return;walk=null;actor.rotation.y=0;setMode("explain");explainUntil=performance.now()+2600}
  function setVoice(v){
   speech=v;if(v.phase==="speaking"){walk=null;actor.rotation.y=0;setMode(reduced.matches?"idle":"explain")}
   else if(v.phase==="stop"||v.phase==="idle"||v.phase==="error"){jaw.quaternion.copy(rest);setMode("idle");explainUntil=0}
  }
  function tick(now){
   if(!visible)return;frame=requestAnimationFrame(tick);let dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;mixer.update(dt);
   if(walk){walk.elapsed+=dt;const t=Math.min(1,walk.elapsed/walk.duration);actor.position.x=THREE.MathUtils.lerp(walk.from,walk.dest,t);if(t>=1){walk=null;actor.rotation.y=0;setMode("idle");tell("Мария готова ответить на вопрос.")}}
   if(!walk&&mode==="explain"&&speech.phase!=="speaking"&&now>explainUntil)setMode("idle");
   const op=speech.phase==="speaking"?speech.open:0;const open=THREE.MathUtils.clamp(op,0,1);
   // Base orientation is the true rig rest; never cumulate the angle or drift.
   jaw.quaternion.copy(rest).multiply(new THREE.Quaternion().setFromAxisAngle(axis,.24*open));
   phase+=dt;actor.userData.currentMouth=open;renderer.render(scene,camera);
   host.dataset.avatarMode=mode;host.dataset.mouthOpen=open.toFixed(3);host.dataset.jawAngle=(2*Math.acos(THREE.MathUtils.clamp(Math.abs(jaw.quaternion.dot(rest)),0,1))).toFixed(4);host.dataset.walkX=actor.position.x.toFixed(3);host.dataset.legPose=leg.quaternion.toArray().map(x=>x.toFixed(4)).join(",");host.dataset.frame=String(Math.floor(phase*1000))
  }
  function setEngineVisible(v){if(visible===v)return;visible=v;if(v){last=performance.now();frame=requestAnimationFrame(tick)}else{cancelAnimationFrame(frame);walk=null;setMode("idle")}}
  window.addEventListener("pagehide",()=>{observer.disconnect();cancelAnimationFrame(frame);renderer.dispose()},{once:true});
  panel.dataset.rig="skinned";panel.dataset.clips=Object.keys(clips).join(",");panel.dataset.height=size.y.toFixed(3);panel.dataset.walkBone=leg.name;
  return {setVisible:setEngineVisible,resize,walk:walkNow,voice:setVoice,explain}
 }
})();
