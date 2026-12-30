
(function(root){"use strict";
const R=root.MariaRetail;if(!R)return;
const el=id=>document.getElementById(id);
let items=[],lastEstimate=null;
function render(selections,calcs){
 lastEstimate=R.estimate(selections,calcs);el("retailPreviewLines")?.replaceChildren(...R.linesText(lastEstimate).map(text=>Object.assign(document.createElement("p"),{textContent:text})));
 if(el("retailPreview"))el("retailPreview").hidden=!lastEstimate.lines.length;
 return lastEstimate;
}
function refreshCut(){
 const box=el("cuttingLines"),result=el("cuttingTotal");if(!box||!result)return;
 const c=R.cutting(items);box.replaceChildren(...items.map((x,i)=>{
  const line=c.lines[i],row=document.createElement("div");row.style.display="flex";row.style.gap="8px";row.style.alignItems="center";
  const t=document.createElement("span");t.textContent=line.name+" · "+line.quantity+" "+(line.unit==="piece"?"шт.":"пог. м")+" · от "+R.rub(line.amount);
  const b=document.createElement("button");b.type="button";b.textContent="Убрать";b.addEventListener("click",()=>{items.splice(i,1);refreshCut();document.dispatchEvent(new Event("maria-cutting-changed"))});row.append(t,b);return row;
 }));
 result.textContent=items.length?"Предварительно за резку: от "+R.rub(c.total)+" (минимальный заказ 3 000 ₽).":"Добавьте нужную операцию и объём.";
}
function init(){
 const s=el("cuttingService"),q=el("cuttingQuantity"),label=el("cuttingQuantityLabel"),status=el("cuttingInputStatus");if(!s||!q||!status)return;
 s.replaceChildren(...R.cuttingRows.map(r=>Object.assign(document.createElement("option"),{value:r.id,textContent:r.name+" — от "+r.price+(r.unit==="piece"?"/шт.":"/пог. м")})));
 function unit(){const r=R.cuttingRows.find(x=>x.id===s.value);q.step=r.unit==="piece"?"1":"0.001";q.min=q.step;label.textContent=r.unit==="piece"?"Количество, шт.":"Длина, пог. м";q.value="";status.textContent=""}
 s.addEventListener("change",unit);unit();el("cuttingAdd").addEventListener("click",()=>{
  const r=R.cuttingRows.find(x=>x.id===s.value);
  try{const next=items.filter(x=>x.id!==r.id).concat({id:r.id,unit:r.unit,quantity:q.value});R.cutting(next);items=next;refreshCut();status.textContent="Добавлено. Повторное добавление этой операции заменяет её объём.";document.dispatchEvent(new Event("maria-cutting-changed"))}catch{status.textContent="Укажите положительный объём в указанной единице; штуки вводятся целым числом."}
 });refreshCut();
}
function quoteLines(){let a=R.linesText(lastEstimate||{lines:[],all:false});if(a.length)a.unshift("Розничный ориентир сайта от 30.12.2026, не окончательное предложение:");if(items.length){let c=R.cutting(items);a.push("Резка отдельно (стоимость от, не входит в скидку на плитку):",...c.lines.map(l=>l.name+" "+l.quantity+" "+(l.unit==="piece"?"шт.":"пог. м")+" — от "+R.rub(l.amount)),"Минимум заказа 3 000 ₽, предварительно от "+R.rub(c.total)+".","Уточнить толщину, размеры, чертёж, количество и возможность обработки.")}return a}
root.MariaRetailUI=Object.freeze({render,quoteLines,priceSentence(p){const i=R.priceInfo(p);return i?p.name+": "+i.label+" по розничной цене сайта от 30.12.2026. Фактическую цену с НДС и наличие подтвердит менеджер.":""}});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})(window);
