"use strict";
(()=>{
const assistant=document.getElementById("mariaAssistant"),dock=document.getElementById("mariaMobileDock"),
 ask=document.getElementById("mariaDockAsk"),context=document.getElementById("mariaDockContext"),
 back=document.getElementById("mariaReturn"),row=document.getElementById("mariaReturnRow"),question=document.getElementById("chatQuestion");
 if(!assistant||!dock||!ask||!context||!back||!row||!question)return;
 const mobile=matchMedia("(max-width:790px)");
 let returnY=null, queued=false;
 function refresh(){
  const a=assistant.getBoundingClientRect(), visible=a.bottom>110&&a.top<innerHeight-110;
  dock.hidden=!mobile.matches||visible;
  const active=document.querySelector(".workspace-section.active")?.id;
  context.textContent=active==="roomSection"?"Помогу с выбранным полом и стенами":active==="calcSection"?"Проверю количество плитки":"Помогу подобрать коллекцию";
 }
 function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;refresh()})}
 addEventListener("scroll",schedule,{passive:true});addEventListener("resize",schedule,{passive:true});
 new MutationObserver(schedule).observe(document.querySelector(".workspace"),{subtree:true,attributes:true,attributeFilter:["class"]});
 ask.addEventListener("click",()=>{returnY=scrollY;row.hidden=false;assistant.scrollIntoView({block:"start",behavior:"instant"});question.focus({preventScroll:true});schedule()});
 back.addEventListener("click",()=>{row.hidden=true;question.blur();if(returnY!==null)scrollTo({top:returnY,behavior:"instant"});returnY=null;schedule()});
 refresh();
})();
