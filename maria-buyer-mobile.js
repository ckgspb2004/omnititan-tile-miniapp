"use strict";
(()=>{
 const $=id=>document.getElementById(id),mobile=window.matchMedia("(max-width:790px)");
 const key=p=>p.brand+"|"+p.name;
 function app(){return window.mariaApp}
 function activeSection(){return document.querySelector(".workspace-section.active")?.id||"catalogSection"}
 function scrollToWorkspace(){if(!mobile.matches)return;requestAnimationFrame(()=>{document.querySelector(".workspace")?.scrollIntoView({block:"start",behavior:"instant"})})}
 function scrollToPlan(){if(!mobile.matches)return;requestAnimationFrame(()=>$("buyerSteps")?.scrollIntoView({block:"start",behavior:"instant"}))}
 function currentRoom(s){return s.sceneSrc.endsWith("demo-bathroom.svg")&&s.roomName==="ванной"?"bath":s.sceneSrc.endsWith("demo-living.svg")&&s.roomName==="гостиной"?"living":null}
 let planSignature="";
 function renderSeller(s,room){
  const panel=$("buyerSellerPlan"),cards=$("buyerSellerCards"),f=s.selected.floor,w=s.selected.wall;
  const plan=s.buyerOffer;
  const items=(plan?.items||[]).filter(x=>plan.kind==="alternatives"||!s.selected[x.surface]);
  panel.hidden=!room&&!items.length;
  const title=plan?.kind==="alternatives"?(items.length?"Другие варианты":"Новых вариантов не найдено"):f&&w?"Материалы выбраны":items.length===2?"Предлагаю пару для вашей комнаты":items.length?"Предлагаю для оставшейся поверхности":"Сравните другие варианты";
  $("buyerSellerTitle").textContent=title;
  $("buyerSellerNote").textContent=items.some(x=>x.surface==="floor")?"Для пола пригодность и противоскольжение уточним. Выбор сделаете сами.":"Выбор сделаете сами. Цена и наличие после подтверждения.";
  $("buyerOtherFloor").textContent=f?"Заменить пол":"Другой пол";$("buyerOtherWall").textContent=w?"Заменить стены":"Другие стены";
  $("buyerPlanEstimate").hidden=!(f&&w);
  const signature=JSON.stringify([plan?.kind,items.map(x=>[x.surface,key(x.product),x.reason]),f&&key(f),w&&key(w)]);
  if(signature===planSignature)return;planSignature=signature;cards.replaceChildren();
  for(const item of items){
   const p=item.product,article=document.createElement("article");article.className="buyer-seller-card";article.dataset.productKey=key(p);article.dataset.surface=item.surface;
   const label=document.createElement("strong");label.className="buyer-seller-surface";label.textContent=item.surface==="floor"?"На пол":"На стены";
   const img=document.createElement("img");img.src=p.surface_photo||"assets/tile-grey.webp";img.alt=p.surface_photo?(p.surface_photo_approximate?"Ориентировочная фактура "+p.name:"Фото фактуры "+p.name):"Фактура пока не подтверждена";img.width=96;img.height=56;
   const name=document.createElement("strong");name.className="buyer-seller-name";name.textContent=p.name;
   const meta=document.createElement("small");meta.textContent=p.brand+" · "+(p.format||"формат уточняется");
   const reason=document.createElement("p");reason.textContent=item.reason;
   const action=document.createElement("button");action.type="button";action.textContent="Примерить";action.setAttribute("aria-label","Примерить "+p.name+" "+(item.surface==="floor"?"на пол":"на стены"));
   action.addEventListener("click",()=>{const a=app();if(a?.buyerApplyOffer(item.surface,key(p))){sync();scrollToWorkspace()}});
   article.append(label,img,name,meta,reason,action);cards.append(article)
  }
 }
 function sync(){
  const a=app();if(!a)return;
  const s=a.state,f=!!s.selected.floor,w=!!s.selected.wall,room=currentRoom(s),section=activeSection(),ready=s.products.length>0;
  $("buyerBathroom").disabled=$("buyerLiving").disabled=!ready;
  $("buyerBathroom").setAttribute("aria-pressed",String(room==="bath"));$("buyerLiving").setAttribute("aria-pressed",String(room==="living"));
  $("buyerStepLabel").textContent=!room&&!f&&!w?"Для какой комнаты подбираем плитку?":section==="calcSection"?"Рассчитайте количество":f&&w?"Пол и стены выбраны":room?"Сравните плитку для "+(room==="bath"?"ванной":"гостиной"):"Выберите поверхность";
  $("buyerCurrentChoice").textContent=(f?"Пол: выбран":"Пол: не выбран")+" · "+(w?"Стены: выбраны":"Стены: не выбраны");
  const next=$("buyerNext");next.textContent=f&&w?"Рассчитать количество":f?"Выбрать плитку на стены":w?"Выбрать плитку на пол":"Выбрать плитку на пол";
  $("buyerNextHint").textContent=f&&w?"Укажите реальные размеры своей комнаты.":f||w?"Выбранная плитка сохранится.":"Плитку на пол и стены выбираем отдельно.";
  const reply=s.lastReply||"Выберите комнату или напишите Марии свой вопрос.";
  $("buyerReply").textContent=reply;
  renderSeller(s,room)
 }
 function chooseSurface(which,room){
  const a=app();if(!a?.state.products.length)return;
  a.switchSurface(which);a.handleQuestion("Подбери плитку "+(which==="floor"?"на пол":"на стены")+(room?" в "+(room==="bath"?"ванную":"гостиную"):""));
  sync();scrollToPlan()
 }
 function chooseRoom(room){
  const a=app();if(!a?.state.products.length)return;
  a.buyerOpenRoom(room);sync();
  // Preserve the visible seller flow. Do not jump to the lower catalogue.
 }
 $("buyerBathroom").addEventListener("click",()=>chooseRoom("bath"));
 $("buyerLiving").addEventListener("click",()=>chooseRoom("living"));
 for(const [id,surface] of [["buyerOtherFloor","floor"],["buyerOtherWall","wall"]])$(id).addEventListener("click",()=>{const a=app();a?.buyerMore(surface);sync();scrollToPlan()});
 function estimate(){const a=app();if(!a)return;a.handleQuestion("Рассчитать плитку");sync();scrollToWorkspace()}
 $("buyerPlanEstimate").addEventListener("click",estimate);
 $("buyerNext").addEventListener("click",()=>{
  const a=app();if(!a)return;
  const f=a.state.selected.floor,w=a.state.selected.wall;
  if(f&&w){estimate();return}
  const missing=f?"wall":"floor";
  if(a.state.buyerOffer?.items?.some(x=>x.surface===missing)){sync();scrollToPlan()}
  else chooseSurface(missing,null)
 });
 $("buyerFilterToggle").addEventListener("click",()=>{const open=$("buyerFilters").classList.toggle("buyer-filter-open");$("buyerFilterToggle").setAttribute("aria-expanded",String(open));$("buyerFilterToggle").textContent=open?"Поиск и бренд ▴":"Поиск и бренд ▾"});
 $("buyerReadReply").addEventListener("click",()=>{const open=$("buyerLatest").classList.toggle("expanded");$("buyerReadReply").textContent=open?"Свернуть":"Развернуть";$("buyerReadReply").setAttribute("aria-expanded",String(open))});
 $("products").addEventListener("click",e=>{if(e.target.closest("article button")&&activeSection()==="roomSection")scrollToWorkspace();sync()});
 for(const b of document.querySelectorAll(".workspace-tabs button"))b.addEventListener("click",()=>{if(mobile.matches)scrollToWorkspace();sync()});
 for(const id of ["roomChooseFloor","roomChooseWall","backToCatalog"])$(id)?.addEventListener("click",()=>{scrollToWorkspace();sync()});
 const observer=new MutationObserver(sync);
 for(const id of ["catalogCountTop","floorChosen","wallChosen","chatLog"])observer.observe($(id),{subtree:true,childList:true,characterData:true});
 for(const item of document.querySelectorAll(".workspace-section"))observer.observe(item,{attributes:true,attributeFilter:["class"]});
 function layout(){if(mobile.matches){$("buyerAdvanced").open=false}else $("buyerAdvanced").open=true;sync()}
 mobile.addEventListener("change",layout);layout();
})();
