"use strict";
// Optional same-origin local inbox; default off. No public endpoint, automatic
// send, storage, external provider or receipt claimed by browser alone.
(()=>{
 const LEAD=/^L-[0-9a-f]{32}$/,RECEIPT=/^R-[0-9a-f]{32}$/,MAC=/^[0-9a-f]{64}$/;
 const paths=Object.freeze({session:"/api/maria/lead/session",submit:"/api/maria/lead/submit",status:"/api/maria/lead/status"});
 const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("");
 const validEnv=()=>window.MARIA_LEAD_RECEIPT_ENABLED===true&&(location.protocol==="https:"||(window.MARIA_LEAD_RECEIPT_LOCAL_FIXTURE===true&&location.hostname==="127.0.0.1"));
 function parse(text){
  if(typeof text!=="string")return null;
  const lines=text.split("\n"),lead=lines.at(-2)?.match(/^Номер запроса: (L-[0-9a-f]{32})$/)?.[1],revision=Number(lines.at(-1)?.match(/^Редакция запроса: ([1-9][0-9]?)$/)?.[1]);
  return lead&&Number.isInteger(revision)?{lead_id:lead,revision,quote_text:text}:null
 }
 function exactReceipt(value,expected){
  if(!value||typeof value!=="object"||Object.keys(value).sort().join(",")!=="accepted_at,lead_id,receipt_id,receipt_mac,received_at,revision,state")return false;
  return value.lead_id===expected.lead_id&&value.revision===expected.revision&&RECEIPT.test(value.receipt_id)&&MAC.test(value.receipt_mac)&&
   Number.isSafeInteger(value.received_at)&&value.received_at>0&&
   (value.state==="received_local"&&value.accepted_at===null||value.state==="manager_accepted"&&Number.isSafeInteger(value.accepted_at)&&value.accepted_at>=value.received_at)
 }
 async function post(kind,body){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try{
   const response=await fetch(paths[kind],{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",redirect:"error",cache:"no-store",signal:controller.signal,body:JSON.stringify(body)});
   if(!response.ok)throw Error("RECEIPT_HTTP_"+response.status);
   if(!response.headers.get("Content-Type")?.toLowerCase().includes("application/json"))throw Error("RECEIPT_TYPE");
   return await response.json()
  }finally{clearTimeout(timer)}
 }
 function bind({getPayload}){
  const $=id=>document.getElementById(id),box=$("managerLeadTransfer"),consent=$("managerLeadConsent"),send=$("managerLeadSubmit"),check=$("managerLeadCheck"),status=$("managerLeadStatus");
  if(!box||!consent||!send||!check||!status||!validEnv()||typeof getPayload!=="function")return Object.freeze({reset(){}});
  box.hidden=false;
  let session=null,lastReceipt=null,version=0,busy=false;
  function paint(){
   send.disabled=busy||!consent.checked;check.disabled=busy||!lastReceipt;check.hidden=!lastReceipt;
   // Existing preview-tools button display rules must not override hidden state.
   if(lastReceipt)check.style.removeProperty("display");else check.style.setProperty("display","none","important")
  }
  function reset(){
   version++;consent.checked=false;lastReceipt=null;status.textContent="Запрос ещё не передан. Передача только после вашего согласия.";paint()
  }
  function show(receipt){
   lastReceipt=receipt;
   status.textContent=receipt.state==="manager_accepted"?
    "Менеджер подтвердил получение именно этой редакции. Квитанция "+receipt.receipt_id+".":
    "Запрос принят локальной очередью. Получение менеджером ещё не подтверждено. Квитанция "+receipt.receipt_id+".";
  }
  consent.addEventListener("change",paint);
  send.addEventListener("click",async()=>{
   if(busy||!consent.checked)return;
   const data=parse(getPayload());
   if(!data||!LEAD.test(data.lead_id)){status.textContent="Проверьте выбранный товар и телефон. Запрос не передан.";return}
   const current=version;busy=true;paint();status.textContent="Передаю выбранную редакцию. Жду подтверждение очереди.";
   try{
    if(!session||session.lead_id!==data.lead_id)session={lead_id:data.lead_id,nonce:random(),token:null};
    if(!session.token){
     const v=await post("session",{lead_id:data.lead_id,nonce:session.nonce,consent:true});
     if(!v||v.lead_id!==data.lead_id||!MAC.test(v.session_token)||!Number.isSafeInteger(v.expires_at))throw Error("SESSION_MISMATCH");
     session.token=v.session_token;
    }
    // Do not send contact/quote after consent has been revoked or form changed.
    if(current!==version||!consent.checked)return;
    const v=await post("submit",{...data,session_token:session.token,consent:true});
    if(!exactReceipt(v,data))throw Error("RECEIPT_MISMATCH");
    if(current===version)show(v)
   }catch{if(current===version)status.textContent="Не удалось подтвердить приём. Не считаю запрос доставленным. Можно повторить ту же редакцию или передать текст вручную."}
   finally{busy=false;paint()}
  });
  check.addEventListener("click",async()=>{
   if(busy||!lastReceipt||!session?.token)return;
   const before=lastReceipt,current=version;busy=true;paint();
   try{
    const v=await post("status",{lead_id:before.lead_id,revision:before.revision,receipt_id:before.receipt_id,session_token:session.token});
    if(!exactReceipt(v,before)||v.receipt_id!==before.receipt_id)throw Error("RECEIPT_MISMATCH");
    if(current===version)show(v)
   }catch{if(current===version)status.textContent="Свежая квитанция недоступна. Нового подтверждения получения менеджером нет."}
   finally{busy=false;paint()}
  });
  reset();return Object.freeze({reset})
 }
 window.MariaLeadReceipt=Object.freeze({bind});
})();