"use strict";
// Tenant-neutral, memory-only sales event ledger. No networking, browser
// storage, cookies, customer text, contact details, catalogue or room data.
(()=>{
 const VERSION=1,ALLOWED=Object.freeze(["consultation_started","visualization_completed","estimate_viewed","lead_prepared","lead_copied","lead_share_completed"]);
 const id=()=>{const a=new Uint8Array(16);crypto.getRandomValues(a);return Array.from(a,x=>x.toString(16).padStart(2,"0")).join("")};
 const validSlug=x=>typeof x==="string"&&/^[a-z][a-z0-9-]{0,47}$/.test(x);
 function create({tenantId,adapterId}){
  if(!validSlug(tenantId)||!validSlug(adapterId))throw Error("SALES_CORE_INVALID_CONFIG");
  const sessionId=id(),events=new Map();let leadRef=null;
  function mark(kind){
   if(!ALLOWED.includes(kind))return false; // verified human receipt is never written by client
   if((kind==="lead_copied"||kind==="lead_share_completed")&&!leadRef)return false;
   if(events.has(kind))return false;
   if(kind==="lead_prepared")leadRef="L-"+sessionId;
   const sequence=events.size+1;
   const event=Object.freeze({schema_version:VERSION,event_id:sessionId+":"+kind,session_id:sessionId,tenant_id:tenantId,adapter_id:adapterId,kind,sequence,source:"client_observed",...(kind.startsWith("lead_")?{lead_ref:leadRef}:{})});
   events.set(kind,event);return true
  }
  function snapshot(){return Object.freeze({schema_version:VERSION,scope:"current_page_memory_only",tenant_id:tenantId,adapter_id:adapterId,events:Object.freeze([...events.values()]),lead_ref:leadRef,verified_human_receipt:null,receipt_state:"not_connected",verified_order:null,order_state:"not_connected"})}
  return Object.freeze({mark,snapshot,leadRef:()=>leadRef})
 }
 window.SalesCore=Object.freeze({create,VERSION});
})();
