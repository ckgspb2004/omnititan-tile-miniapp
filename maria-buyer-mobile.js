"use strict";
(()=>{
 const $=id=>document.getElementById(id),mobile=window.matchMedia("(max-width:790px)");
 const key=p=>p.brand+"|"+p.name;
 if(new URLSearchParams(location.search).get("embedded")==="1")document.body.classList.add("embedded-maria");
 function app(){return window.mariaApp}
 function activeSection(){return document.querySelector(".workspace-section.active")?.id||"catalogSection"}
 function scrollToWorkspace(){if(!mobile.matches)return;requestAnimationFrame(()=>{document.querySelector(".workspace")?.scrollIntoView({block:"start",behavior:"instant"})})}
 function scrollToPlan(){if(!mobile.matches)return;requestAnimationFrame(()=>$("buyerSteps")?.scrollIntoView({block:"start",behavior:"instant"}))}
 const rooms={"bath":{"id":"bath","cap":"Bathroom","label":"Ванная","gen":"ванной","acc":"ванную","src":"assets/demo-bathroom.svg","dims":[2.2,2,2.5,2]},"living":{"id":"living","cap":"Living","label":"Гостиная","gen":"гостиной","acc":"гостиную","src":"assets/demo-living.svg","dims":[4.5,3.4,2.6,3]},"bedroom":{"id":"bedroom","cap":"Bedroom","label":"Спальня","gen":"спальни","acc":"спальню","dims":[4.2,3.6,2.6,3],"src":"assets/demo-bedroom.webp"},"nursery":{"id":"nursery","cap":"Nursery","label":"Детская","gen":"детской","acc":"детскую","dims":[3.6,3.4,2.6,2.8],"src":"assets/demo-nursery.webp"},"kitchen":{"id":"kitchen","cap":"Kitchen","label":"Кухня","gen":"кухни","acc":"кухню","dims":[3.3,3,2.6,2.8],"src":"assets/demo-kitchen.webp"},"hallway":{"id":"hallway","cap":"Hallway","label":"Прихожая","gen":"прихожей","acc":"прихожую","dims":[3,2.1,2.6,2],"src":"assets/demo-hallway.webp"}};
 function currentRoom(s){return Object.values(rooms).find(r=>s.sceneSrc===r.src&&s.roomName===r.gen)?.id||null}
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
 function renderContinuation(a,f,w,section){
  const s=a.state,offer=a.buyerRemainingOffer?.(),guided=!!s.buyerJourney;
  const preview=$("buyerPreviewOffer"),prompt=$("buyerPreviewPrompt"),next=$("buyerNext");
  preview.hidden=!offer;
  if(offer){
   const p=offer.product,where=offer.surface==="wall"?"стены":"пол";
   prompt.textContent="Одна поверхность готова. Сравним "+where+"?";
   $("buyerPreviewOfferPhoto").src=p.surface_photo||"assets/tile-grey.webp";
   $("buyerPreviewOfferPhoto").alt=p.surface_photo?"Фото фактуры "+p.name:"Фото фактуры не подтверждено";
   $("buyerPreviewOfferName").textContent=p.name;
   $("buyerPreviewOfferReason").textContent=offer.reason||"Сравните выбранное сочетание.";
   $("buyerPreviewApply").textContent="Примерить "+where;
   $("buyerPreviewApply").setAttribute("aria-label","Примерить "+p.name+" на "+where);
   next.textContent="Другие варианты "+(offer.surface==="wall"?"для стен":"для пола");
   $("buyerNextHint").textContent="Первый материал останется на месте."
  }else if(f&&w){
   prompt.textContent="Пол и стены готовы. Каковы размеры вашей комнаты?";
   next.textContent=guided?"Указать размеры и посчитать":"Рассчитать количество";
   $("buyerNextHint").textContent=guided?"Следующим шагом уточним размеры и запас.":"Укажите реальные размеры своей комнаты."
  }else{prompt.textContent=f||w?"Подберём вторую поверхность":"Сравним материалы";next.textContent=f?"Выбрать плитку на стены":"Выбрать плитку на пол";$("buyerNextHint").textContent=f||w?"Выбранная плитка сохранится.":"Плитку на пол и стены выбираем отдельно."}
  const approval=a.buyerDimensionApproval?.(),valid=a.buyerDimensionValid?.();
  $("buyerDimensionsGuide").hidden=!guided;
  $("buyerDimensionConfirmations").hidden=!guided;
  $("buyerEstimateGuide").hidden=!guided;
  $("buyerConfirmActual").disabled=$("buyerConfirmPreliminary").disabled=!valid;
  $("buyerDimensionStatus").textContent=approval?(approval.provisional?"Предварительные размеры приняты для оценки.":"Размеры подтверждены для расчёта."):valid?"Подтвердите показанные значения.":"Проверьте размеры и запас.";
  $("buyerEstimateGuide").textContent=approval?"Расчёт готов. Хотите узнать цену, наличие и срок поставки у менеджера?":"Пока расчёт предварительный. Подтвердите размеры выше, затем можно запросить цену и наличие.";
  $("prepareQuote").disabled=guided&&(!approval||(!f&&!w));
  $("prepareQuote").textContent=guided?"Узнать цену и наличие у менеджера":"Подготовить запрос менеджеру"
 }
 function sync(){
  const a=app();if(!a)return;
  const s=a.state,f=!!s.selected.floor,w=!!s.selected.wall,room=currentRoom(s),section=activeSection(),ready=s.products.length>0;
  for(const entry of Object.values(rooms)){const button=$("buyer"+entry.cap);button.disabled=!ready;button.setAttribute("aria-pressed",String(room===entry.id));}
  $("buyerStepLabel").textContent=!room&&!f&&!w?"1. Выберите комнату":section==="calcSection"?"Рассчитайте количество":f&&w?"Пол и стены выбраны":room?"2. Сравните плитку для "+rooms[room].gen:"Выберите поверхность";
  $("buyerCurrentChoice").textContent=(f?"Пол: выбран":"Пол: не выбран")+" · "+(w?"Стены: выбраны":"Стены: не выбраны");
  const next=$("buyerNext");next.textContent=f&&w?"Рассчитать количество":f?"Выбрать плитку на стены":w?"Выбрать плитку на пол":"Выбрать плитку на пол";
  $("buyerNextHint").textContent=f&&w?"Укажите реальные размеры своей комнаты.":f||w?"Выбранная плитка сохранится.":"Плитку на пол и стены выбираем отдельно.";
  const reply=s.lastReply||"Выберите комнату или напишите Марии свой вопрос.";
  $("buyerReply").textContent=reply;
  renderSeller(s,room);renderContinuation(a,f,w,section)
 }
 function chooseSurface(which,room){
  const a=app();if(!a?.state.products.length)return;
  a.switchSurface(which);a.handleQuestion("Подбери плитку "+(which==="floor"?"на пол":"на стены")+(room?" в "+rooms[room].acc:""));
  sync();scrollToPlan()
 }
 function chooseRoom(room){
  const a=app();if(!a?.state.products.length)return;
  if(mobile.matches)setMobileFullHeight(false);
  a.buyerOpenRoom(room);sync();
  // Preserve the visible seller flow. Do not jump to the lower catalogue.
 }
 for(const room of Object.values(rooms))$("buyer"+room.cap).addEventListener("click",()=>chooseRoom(room.id));
 for(const [id,surface] of [["buyerOtherFloor","floor"],["buyerOtherWall","wall"]])$(id).addEventListener("click",()=>{const a=app();a?.buyerMore(surface);sync();scrollToPlan()});
 function estimate(){const a=app();if(!a)return;a.handleQuestion("Рассчитать плитку");sync();scrollToWorkspace()}
 $("buyerPlanEstimate").addEventListener("click",estimate);
 $("buyerNext").addEventListener("click",()=>{
  const a=app();if(!a)return;
  const f=a.state.selected.floor,w=a.state.selected.wall;
  if(f&&w){estimate();return}
  const missing=f?"wall":"floor";
  if(a.buyerRemainingOffer?.()){a.buyerMore(missing);sync();scrollToPlan()}
  else if(a.state.buyerOffer?.items?.some(x=>x.surface===missing)){sync();scrollToPlan()}
  else chooseSurface(missing,null)
 });
 $("buyerPreviewApply").addEventListener("click",()=>{const a=app(),offer=a?.buyerRemainingOffer?.();if(offer&&a.buyerApplyOffer(offer.surface,key(offer.product))){sync();scrollToWorkspace()}});
 for(const [id,preliminary] of [["buyerConfirmActual",false],["buyerConfirmPreliminary",true]])$(id).addEventListener("click",()=>{const a=app();if(a?.buyerConfirmDimensions(preliminary)){sync();if(mobile.matches)requestAnimationFrame(()=>document.querySelector(".estimates")?.scrollIntoView({block:"start",behavior:"instant"}))}});
 for(const id of ["length","width","height","openings","reserve"])$(id).addEventListener("input",sync);
 $("buyerFilterToggle").addEventListener("click",()=>{const open=$("buyerFilters").classList.toggle("buyer-filter-open");$("buyerFilterToggle").setAttribute("aria-expanded",String(open));$("buyerFilterToggle").textContent=open?"Поиск и бренд ▴":"Поиск и бренд ▾"});
 $("buyerReadReply").addEventListener("click",()=>{const open=$("buyerLatest").classList.toggle("expanded");$("buyerReadReply").textContent=open?"Свернуть":"Развернуть";$("buyerReadReply").setAttribute("aria-expanded",String(open))});
 $("products").addEventListener("click",e=>{if(e.target.closest("article button")&&activeSection()==="roomSection")scrollToWorkspace();sync()});
 for(const b of document.querySelectorAll(".workspace-tabs button"))b.addEventListener("click",()=>{if(mobile.matches)scrollToWorkspace();sync()});
 for(const id of ["roomChooseFloor","roomChooseWall","backToCatalog"])$(id)?.addEventListener("click",()=>{scrollToWorkspace();sync()});
 const observer=new MutationObserver(sync);
 for(const id of ["catalogCountTop","floorChosen","wallChosen","chatLog"])observer.observe($(id),{subtree:true,childList:true,characterData:true});
 for(const item of document.querySelectorAll(".workspace-section"))observer.observe(item,{attributes:true,attributeFilter:["class"]});
 const fullHeightButton=$("mariaMobileFullHeight"),fullHeightNote=$("mariaMobileFullHeightNote");
 function setMobileFullHeight(open){
  if(!fullHeightButton||!fullHeightNote)return;
  const head=fullHeightButton.closest(".assistant-head"),stage=$("portraitStage");if(!head||!stage)return;
  if(open&&!stage.classList.contains("show-full"))$("portraitMode")?.click();
  head.classList.toggle("maria-mobile-fullheight",open);
  fullHeightButton.textContent=open?"Свернуть Марию ▴":"Мария в полный рост ▾";
  fullHeightButton.setAttribute("aria-expanded",String(open));fullHeightNote.hidden=!open;
 }
 fullHeightButton?.addEventListener("click",()=>setMobileFullHeight(fullHeightButton.getAttribute("aria-expanded")!=="true"));
 $("mariaMobileRecordedMotion")?.addEventListener("click",()=>$("playIntro")?.click());
 $("mariaMobileRoomReturn")?.addEventListener("click",()=>{setMobileFullHeight(false);scrollToPlan()});
 setMobileFullHeight(false);
 function layout(){if(!mobile.matches)setMobileFullHeight(false);if(mobile.matches){$("buyerAdvanced").open=false}else $("buyerAdvanced").open=true;sync()}
 document.addEventListener("maria-buyer-followup",()=>{sync();scrollToPlan()});
 mobile.addEventListener("change",layout);layout();
})();
