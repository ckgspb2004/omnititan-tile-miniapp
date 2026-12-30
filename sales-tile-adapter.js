"use strict";
// Tile-specific adapters call this local, tenant-neutral ledger only after
// real UI evidence. Diagnostic panel exposes aggregate flags, not contacts.
(()=>{
 let ledger=null;
 try{ledger=window.SalesCore?.create({tenantId:"omnititan",adapterId:"tile-v1"})||null}catch{}
 const $=id=>document.getElementById(id);
 function render(){
  if(!ledger)return;
  const state=ledger.snapshot(),seen=new Set(state.events.map(e=>e.kind));
  const stages={salesConsultation:"consultation_started",salesVisualization:"visualization_completed",salesEstimate:"estimate_viewed",salesLead:"lead_prepared",salesCopy:"lead_copied",salesShare:"lead_share_completed"};
  for(const [id,kind] of Object.entries(stages)){const node=$(id);if(node)node.textContent=seen.has(kind)?"Зафиксировано":"Не было"}
  if($("salesLeadRef"))$("salesLeadRef").textContent=state.lead_ref||"пока нет";
 }
 function mark(kind){try{if(ledger?.mark(kind))render()}catch{}}
 window.TileSales=Object.freeze({mark,leadRef:()=>ledger?.leadRef()||null,snapshot:()=>ledger?.snapshot()||null});
 document.addEventListener("DOMContentLoaded",()=>{render();if(new URLSearchParams(location.search).get("sales_debug")==="1"&&$("salesDiagnostics"))$("salesDiagnostics").hidden=false},{once:true});
})();
