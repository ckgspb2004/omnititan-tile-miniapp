"use strict";
(()=>{
 const launch=document.getElementById("guideLaunch"),panel=document.getElementById("guidePanel"),ask=document.getElementById("mariaStudioAsk");
 if(!launch||!panel)return;
 const img=document.createElement("img");img.src="assets/maria-alex-approved-20261227.webp";img.alt="";img.width=150;img.height=218;const face=document.createElement("span");face.className="maria-entry-face";face.setAttribute("aria-hidden","true");face.append(img);
 const label=document.createElement("span");label.textContent="Мария · консультант";
 launch.replaceChildren(face,label);launch.setAttribute("aria-label","Открыть консультанта Марии");
 // The older overlay is not used: open the real dedicated consultant in a same-origin dialog.
 const modal=document.createElement("dialog");modal.id="mariaConsultDialog";modal.setAttribute("aria-label","Консультация Марии");
 modal.style.cssText="padding:0;border:1px solid #547a9b;background:#0b1726;color:white;border-radius:14px;width:min(1320px,96vw);height:min(94dvh,960px);max-width:96vw;max-height:94dvh;overflow:hidden";
 if(window.matchMedia("(max-width:790px)").matches){modal.style.cssText+=";position:fixed;inset:0;margin:0;width:100vw;height:100dvh;max-width:100vw;max-height:100dvh;border-radius:0;border:0;";}
 const close=document.createElement("button");close.type="button";close.textContent="← Вернуться в примерочную";close.style.cssText="display:block;height:45px;width:100%;background:#193954;border:0;color:white;font-weight:700;text-align:left;padding:10px 16px";
 const frame=document.createElement("iframe");frame.title="Мария — консультант";frame.style.cssText="display:block;border:none;width:100%;height:calc(100% - 45px)";frame.allow="microphone 'self'";frame.setAttribute("scrolling","yes");modal.append(close,frame);document.body.append(modal);
 let opener=null, requestedContext=null,releaseViewport=null;
 const viewport=window.omniTitanTelegramViewport;
 function syncViewport(){
  if(!modal.open||!window.matchMedia('(max-width:790px)').matches)return;
  const h=viewport?.getHeight?.();const size=Number.isFinite(h)&&h>60?Math.floor(Math.min(innerHeight,h))+"px":"100dvh";
  modal.style.height=size;modal.style.maxHeight=size
 }
 function getContext(){
  return {floor:regionStates.floor.key||null,wall:regionStates.wall.key||null,surface:guideSurface,dimensions:{length:document.getElementById("length").value,width:document.getElementById("width").value,height:document.getElementById("roomHeight").value,openings:document.getElementById("roomOpenings").value,reserve:document.getElementById("reserve").value}};
 }
 function show(e){e.preventDefault();e.stopImmediatePropagation();if(modal.open)return;opener=e.target.closest('#guideLaunch,#mariaStudioAsk');panel.hidden=true;launch.hidden=false;requestedContext=getContext();frame.src="maria.html?v=20270101-logistics-budget-r2&embedded=1"+(new URLSearchParams(location.search).get("voice")==="legacy"?"&voice=legacy":"");modal.showModal();syncViewport();releaseViewport=viewport?.subscribe?.(syncViewport)||null}
 // Capture at window level before the older launcher handlers and preserve underlying showroom selections.
 window.addEventListener("click",e=>{if(e.target.closest("#guideLaunch,#mariaStudioAsk"))show(e)},true);
 close.addEventListener("click",()=>modal.close());
 window.addEventListener("resize",syncViewport,{passive:true});window.visualViewport?.addEventListener("resize",syncViewport,{passive:true});
 modal.addEventListener("close",()=>{releaseViewport?.();releaseViewport=null;try{frame.contentWindow.mariaApp?.releaseTelegramViewport?.()}catch{}try{frame.contentWindow.mariaApp?.stopSpeech()}catch{}frame.removeAttribute("src");requestedContext=null;opener?.focus({preventScroll:true})});
 frame.addEventListener("load",()=>{if(!modal.open||!requestedContext)return;try{const win=frame.contentWindow;if(win.location.origin!==location.origin||!win.location.pathname.endsWith("/maria.html"))return;win.mariaApp?.importShowroomSelection(requestedContext)}catch{}});
})();
