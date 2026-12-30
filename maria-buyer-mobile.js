"use strict";
(()=>{
 const $=id=>document.getElementById(id),mobile=window.matchMedia("(max-width:790px)");
 function app(){return window.mariaApp}
 function mark(){try{window.TileSales?.mark("consultation_started")}catch{}}
 function scrollToWorkspace(){if(!mobile.matches)return;requestAnimationFrame(()=>{document.querySelector(".workspace")?.scrollIntoView({block:"start",behavior:"instant"})})}
 function activeSection(){return document.querySelector(".workspace-section.active")?.id||"catalogSection"}
 function sync(){
  const a=app();if(!mobile.matches||!a)return;
  const s=a.state,f=!!s.selected.floor,w=!!s.selected.wall,room=s.sceneSrc.endsWith("demo-bathroom.svg")&&s.roomName==="ванной"?"bath":s.sceneSrc.endsWith("demo-living.svg")&&s.roomName==="гостиной"?"living":null;
  const section=activeSection(),ready=s.products.length>0;
  $("buyerBathroom").disabled=$("buyerLiving").disabled=!ready;
  $("buyerBathroom").setAttribute("aria-pressed",String(room==="bath"));$("buyerLiving").setAttribute("aria-pressed",String(room==="living"));
  $("buyerStepLabel").textContent=!room&&!f&&!w?"1. Выберите комнату":section==="calcSection"?"4. Рассчитайте количество":section==="roomSection"?"Проверьте примерку":s.surface==="wall"?"3. Выберите плитку на стены":"2. Выберите плитку на пол";
  $("buyerCurrentChoice").textContent=(f?"Пол: выбран":"Пол: не выбран")+" · "+(w?"Стены: выбраны":"Стены: не выбраны");
  const next=$("buyerNext");next.textContent=f&&w?"Рассчитать количество":f?"Выбрать плитку на стены":w?"Выбрать плитку на пол":"Выбрать плитку на пол";
  $("buyerNextHint").textContent=f&&w?"Укажите реальные размеры своей комнаты.":f||w?"Выбранная плитка сохранится.":"Плитку на пол и стены выбираем отдельно.";
  const reply=s.lastReply||"Выберите комнату или напишите Марии свой вопрос.";
  $("buyerReply").textContent=reply;
 }
 function chooseSurface(which,room){
  const a=app();if(!a?.state.products.length)return;
  a.switchSurface(which);a.handleQuestion("Подбери плитку "+(which==="floor"?"на пол":"на стены")+(room?" в "+(room==="bath"?"ванную":"гостиную"):""));
  scrollToWorkspace();sync();
 }
 function chooseRoom(room){
  const a=app();if(!a?.state.products.length)return;
  mark();a.state.userEngaged=true;
  $(room==="bath"?"demoBathroom":"demoLiving").click();
  const f=a.state.selected.floor,w=a.state.selected.wall;
  if(f&&w){a.switchTo("roomSection");scrollToWorkspace();sync()}
  else chooseSurface(f?"wall":"floor",room);
 }
 $("buyerBathroom").addEventListener("click",()=>chooseRoom("bath"));
 $("buyerLiving").addEventListener("click",()=>chooseRoom("living"));
 $("buyerNext").addEventListener("click",()=>{
  const a=app();if(!a)return;
  const f=a.state.selected.floor,w=a.state.selected.wall;
  if(f&&w){a.handleQuestion("Рассчитать плитку");scrollToWorkspace();sync()}
  else chooseSurface(f?"wall":"floor",null);
 });
 $("buyerFilterToggle").addEventListener("click",()=>{const open=$("buyerFilters").classList.toggle("buyer-filter-open");$("buyerFilterToggle").setAttribute("aria-expanded",String(open));$("buyerFilterToggle").textContent=open?"Поиск и бренд ▴":"Поиск и бренд ▾"});
 $("buyerReadReply").addEventListener("click",()=>{const expanded=$("buyerLatest").classList.toggle("buyer-reply-expanded");$("buyerReadReply").setAttribute("aria-expanded",String(expanded));$("buyerReadReply").textContent=expanded?"Свернуть":"Читать ответ"});
 $("buyerPortrait").addEventListener("click",()=>{if(!mobile.matches)return;const expanded=document.querySelector(".assistant-head").classList.toggle("buyer-portrait-expanded");$("buyerPortrait").setAttribute("aria-pressed",String(expanded));$("buyerPortrait").textContent=expanded?"Вернуть компактный вид":"Увеличить фигуру"});
 $("products").addEventListener("click",e=>{if(e.target.closest("article button")&&activeSection()==="roomSection")scrollToWorkspace();sync()});
 for(const b of document.querySelectorAll(".workspace-tabs button"))b.addEventListener("click",()=>{if(mobile.matches)scrollToWorkspace();sync()});
 for(const id of ["roomChooseFloor","roomChooseWall","backToCatalog"])$(id)?.addEventListener("click",()=>{scrollToWorkspace();sync()});
 const observer=new MutationObserver(sync);
 for(const id of ["catalogCountTop","floorChosen","wallChosen","chatLog"])observer.observe($(id),{subtree:true,childList:true,characterData:true});
 for(const item of document.querySelectorAll(".workspace-section"))observer.observe(item,{attributes:true,attributeFilter:["class"]});
 function layout(){if(mobile.matches){$("buyerAdvanced").open=false;sync()}else $("buyerAdvanced").open=true}
 mobile.addEventListener("change",layout);layout();
})();
