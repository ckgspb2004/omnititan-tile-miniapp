"use strict";
// Existing optional Telegram SDK may be late, blocked, or absent.
// No user data, initData, sendData, openLink, or model/lead access.
(()=>{
 const listeners=new Set(),invoked=new WeakMap();let sdkObject=null,viewportHandler=null;
 const sdkTag=document.getElementById("omniTitanTelegramSDK");
 function getHeight(){
  try{const h=Number(sdkObject?.viewportHeight);return Number.isFinite(h)&&h>60&&h<10000?h:null}catch{return null}
 }
 function notify(){const value=getHeight();for(const fn of [...listeners])try{fn(value)}catch{}}
 function subscribe(fn){
  if(typeof fn!=="function"||listeners.size>=8)return ()=>{};
  listeners.add(fn);let done=false;return ()=>{if(!done){done=true;listeners.delete(fn)}}
 }
 function invoke(tg,name,...args){try{if(typeof tg[name]==="function")tg[name](...args)}catch{}}
 function once(tg,name,...args){
  let done=invoked.get(tg);if(!done){done=new Set();invoked.set(tg,done)}
  try{if(!done.has(name)&&typeof tg[name]==="function"){done.add(name);tg[name](...args)}}catch{}
 }
 function initialize(){
  let tg=null;try{tg=window.Telegram?.WebApp}catch{}
  if(!tg||(typeof tg!=="object"&&typeof tg!=="function"))return;
  if(tg!==sdkObject){if(sdkObject&&viewportHandler)invoke(sdkObject,"offEvent","viewportChanged",viewportHandler);sdkObject=tg;viewportHandler=null}
  once(tg,"ready");once(tg,"expand");once(tg,"setHeaderColor","#070d17");once(tg,"setBackgroundColor","#080d17");
  try{if(!viewportHandler&&typeof tg.onEvent==="function"){viewportHandler=notify;tg.onEvent("viewportChanged",viewportHandler)}}catch{}
  notify()
 }
 Object.defineProperty(window,"omniTitanTelegramViewport",{value:Object.freeze({getHeight,subscribe}),writable:false,configurable:false});
 if(sdkTag){sdkTag.addEventListener("load",initialize,{once:true});sdkTag.addEventListener("error",notify,{once:true})}
 initialize()
})();
