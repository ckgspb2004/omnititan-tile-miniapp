"use strict";
(()=>{
const assistant=document.getElementById("mariaAssistant"),dock=document.getElementById("mariaMobileDock"),
 ask=document.getElementById("mariaDockAsk"),context=document.getElementById("mariaDockContext"),
 back=document.getElementById("mariaReturn"),row=document.getElementById("mariaReturnRow"),question=document.getElementById("chatQuestion");
 if(!assistant||!dock||!ask||!context||!back||!row||!question)return;
 const mobile=matchMedia("(max-width:790px)"),portrait=document.getElementById("mariaPortraitBox"),portraitImage=document.getElementById("mariaPortrait");
 let returnY=null, queued=false;
 function refresh(){
  const vv=window.visualViewport,top=vv?.offsetTop||0,bottom=Math.min(innerHeight,top+(vv?.height||innerHeight));
  const r=portrait?.getBoundingClientRect(),shown=r?Math.max(0,Math.min(r.bottom,bottom)-Math.max(r.top,top)):0;
  const portraitVisible=Boolean(r&&r.width>0&&portraitImage?.complete&&portraitImage.naturalWidth>0&&shown>=Math.min(80,r.height*.6));
  const focused=document.activeElement,keyboard=vv&&innerHeight-vv.height>100;
  const typing=focused===question||(keyboard&&focused?.matches("input,textarea,[contenteditable=true]"));
  dock.hidden=!mobile.matches||portraitVisible||typing;
  const active=document.querySelector(".workspace-section.active")?.id;
  context.textContent=active==="roomSection"?"Помогу с выбранным полом и стенами":active==="calcSection"?"Проверю количество плитки":"Помогу подобрать коллекцию";
 }
 function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;refresh()})}
 addEventListener("scroll",schedule,{passive:true});addEventListener("resize",schedule,{passive:true});
 window.visualViewport?.addEventListener("resize",schedule,{passive:true});
 window.visualViewport?.addEventListener("scroll",schedule,{passive:true});
 document.addEventListener("focusin",schedule);document.addEventListener("focusout",schedule);
 portraitImage?.addEventListener("load",schedule);portraitImage?.addEventListener("error",schedule);
 new MutationObserver(schedule).observe(document.querySelector(".workspace"),{subtree:true,attributes:true,attributeFilter:["class"]});
 ask.addEventListener("click",()=>{returnY=scrollY;row.hidden=false;assistant.scrollIntoView({block:"start",behavior:"instant"});question.focus({preventScroll:true});schedule()});
 back.addEventListener("click",()=>{row.hidden=true;question.blur();if(returnY!==null)scrollTo({top:returnY,behavior:"instant"});returnY=null;schedule()});
 refresh();
})();
