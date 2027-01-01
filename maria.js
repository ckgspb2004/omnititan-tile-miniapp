"use strict";
(()=>{
const $=id=>document.getElementById(id);
const salesEvent=kind=>{try{window.TileSales?.mark(kind)}catch{}};
const formatNumber=(n,d=2)=>Number(n||0).toLocaleString("ru-RU",{minimumFractionDigits:d,maximumFractionDigits:d});
const state={products:[],filtered:[],limit:12,tileSurfaceStatus:{},surface:"floor",selected:{floor:null,wall:null},textures:{floor:null,wall:null},scene:null,sceneSrc:"assets/demo-bathroom.svg",room:null,voiceEnabled:false,voiceOptedOut:false,voiceAbort:null,deviceUtterance:null,deviceWatchdog:0,deviceVoicePreferred:false,localVoicePreferred:true,audio:null,audioSource:null,audioContext:null,voiceRequest:0,readySpeech:null,lipFrame:0,speaking:false,shortlist:[],roomName:"",welcomeShown:false,userEngaged:false,lastReply:"",lastSpeech:"",lastAudioResult:"",catalogFocus:null,areaOverrides:{floor:null,wall:null},dialog:{activeSurface:null,shortlistSurface:null,pendingChoice:null,lastProduct:null,awaiting:null,preferences:{floor:{},wall:{}},unassigned:{}}};
const voiceEndpoint=window.MARIA_SPEECH_ENDPOINT||"https://ageart.com.ru/omnititan-maria";
const picoServerPreview=new URLSearchParams(location.search).get("voice")!=="legacy";
const mobileSpeechPolicy=()=>window.matchMedia("(max-width:790px)").matches;
let picoRetryAfter=0;const mobileSpeechCache=new Map();
function conciseMobileSpeech(text){if(!mobileSpeechPolicy()||text.length<=170)return text;const head=text.slice(0,150);const end=Math.max(head.lastIndexOf(". "),head.lastIndexOf("! "),head.lastIndexOf("? "));if(end>=25)return head.slice(0,end+1)+" Подробности на экране.";return "Посмотрите мой ответ и варианты на экране.";}
const speechPanel=$("mariaPortraitBox"),soundBars=[...document.querySelectorAll("#soundBars i")];
const imgCache=new Map();
const UI_BUILD="20261230-physical-r3";
const norm=s=>String(s||"").toLocaleLowerCase("ru").replaceAll("ё","е").replace(/(\d)\s*[×хx]\s*(?=\d)/gi,"$1x").replace(/[^а-яa-z0-9]+/g," ").trim();
const translit={а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"kh",ц:"ts",ч:"ch",ш:"ch",щ:"sch",ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya"};
const latin=s=>norm(s).replace(/[а-я]/g,c=>translit[c]||c);
const productKey=p=>p.brand+"|"+p.name;
const parseFormat=p=>{const m=String(p?.format||"").match(/(\d{2,4})\s*[×xх*]\s*(\d{2,4})/i);return m?{a:+m[1],b:+m[2]}:null};
// Speech only: do not alter catalogue strings, SKU, calculation, or user answers.
// TTS engines treat the Latin/Cyrillic dimension separator inconsistently; feed
// explicit Russian words for tile sizes, and leave room areas and prices alone.
function russianTileNumber(n){
 const ones=["","один","два","три","четыре","пять","шесть","семь","восемь","девять"];
 const teens=["десять","одиннадцать","двенадцать","тринадцать","четырнадцать","пятнадцать","шестнадцать","семнадцать","восемнадцать","девятнадцать"];
 const tens=["","","двадцать","тридцать","сорок","пятьдесят","шестьдесят","семьдесят","восемьдесят","девяносто"];
 const hundreds=["","сто","двести","триста","четыреста","пятьсот","шестьсот","семьсот","восемьсот","девятьсот"];
 const thousands=["","тысяча","две тысячи","три тысячи","четыре тысячи"];
 if(!Number.isInteger(n)||n<1||n>4999)return String(n);
 const result=[thousands[Math.floor(n/1000)]||"",hundreds[Math.floor(n%1000/100)]];
 const r=n%100;if(r>=10&&r<20)result.push(teens[r-10]);else result.push(tens[Math.floor(r/10)],ones[r%10]);
 return result.filter(Boolean).join(" ");
}
function millimetreWord(n){const a=n%100,b=n%10;return a>=11&&a<=14?"миллиметров":b===1?"миллиметр":b>=2&&b<=4?"миллиметра":"миллиметров"}
function normalizeTileSpeech(text){
 const dim=/(^|[^0-9A-Za-zА-Яа-яЁё.,×])((?:[1-4][ \u00a0\u202f]\d{3}|[1-9]\d{2,3}))[ \t\u00a0\u202f]*[×xхXХ][ \t\u00a0\u202f]*((?:[1-4][ \u00a0\u202f]\d{3}|[1-9]\d{2,3}))(?:[ \t\u00a0\u202f]*[×xхXХ][ \t\u00a0\u202f]*(\d{1,3}))?(?:[ \t\u00a0\u202f]*(миллиметр(?:а|ов)?|мм|mm))?(?![0-9A-Za-zА-Яа-яЁё²³]|[.,]\d|[ \t\u00a0\u202f]*[×xхXХ][ \t\u00a0\u202f]*\d)/giu;
 return String(text||"").replace(dim,(match,lead,a,b,c,unit,offset,whole)=>{
  const x=Number(a.replace(/\s/g,"")),y=Number(b.replace(/\s/g,"")),z=c?Number(c):null;
  if(x<100||x>4000||y<100||y>4000||z!==null&&(z<1||z>100))return match;
  if(/\d\s*[×xхXХ]\s*$/u.test(whole.slice(0,offset+lead.length)))return match;
  const tail=whole.slice(offset+match.length);
  // The abbreviated or explicit units below cannot describe a tile dimension.
  // Keep source text untouched rather than reinterpret a room, money or quantity.
  if(!unit&&/^\s*(?:мм(?:²|³|2|3)|квадрат[а-я]*|см|cm|м(?:²|³|2|3)?|m(?:²|³|2|3)?|руб(?:лей|ля|ль)?|₽|шт|уп(?:ак|аковок)?|%)(?=$|[^0-9A-Za-zА-Яа-яЁё])/iu.test(tail))return match;
  return lead+russianTileNumber(x)+" на "+russianTileNumber(y)+" "+millimetreWord(y)+(z===null?"":", толщиной "+russianTileNumber(z)+" "+millimetreWord(z));
 });
}
function prepareTileSpeech(text){
 const tile=normalizeTileSpeech(text);
 const normalized=window.MariaSpeechText?.normalize(tile)??tile.replace(/\n/g,". ").trim();
 if(window.MariaSpeechText?.limit)return window.MariaSpeechText.limit(normalized,500);
 if(normalized.length<=500)return normalized;
 const head=normalized.slice(0,500),sentence=Math.max(head.lastIndexOf(". "),head.lastIndexOf("! "),head.lastIndexOf("? "));
 if(sentence>=120)return head.slice(0,sentence+1);
 const cut=head.lastIndexOf(" ");return cut>0?head.slice(0,cut):head;
}
function spokenProductName(p){
 const label=String(p?.name||"");
 // In a brief spoken recommendation the alphanumeric article is not a size.
 // The complete unmodified article remains visible on every card and in text.
 const without=label.replace(/\s+[A-ZА-ЯЁ]{1,6}\d{1,8}[A-ZА-ЯЁ0-9-]*$/u,"").trim();
 // Display exact Latin article/name on cards, avoid incomprehensible TTS of foreign SKU labels.
 if(/[A-Za-z]/.test(without||label))return "этот вариант";
 return without||label;
}
function spokenProductSize(p){return p?.format?spokenProductName(p)+", "+p.format:spokenProductName(p)}
// End speech-only normalization.
function sayStatus(text){$("voiceStatus").textContent=text;const top=$("mariaHeadStatus");if(top)top.textContent=text}
let avatarInView=true,avatarPipDismissed=false,avatarTalking=false;
let initialWelcomeRendering=false,catalogLoading=true,pendingInitialQuestions=[];
let mariaWalkInline=false,mariaWalkSequence=0,lastOfferMotionSignature="";
let mariaPresenceEnabled=false,mariaWalkPersistent=false,mariaPresenceLoop=0,mariaPresenceCycles=0,mariaPresencePreferFrames=false,mariaPresenceForceCanvas=false;
let browseHintTimer=0,lastBrowseHintKey="";
window.mariaPresenceDiagnostics={enabled:mariaPresenceEnabled,completedCycles:0};
const mariaWalkHome=$("mariaWalkOverlay")?.parentElement;
let mariaWalkActive=false,mariaWalkSeen=false,mariaWalkWelcome=false,mariaWalkPendingSpeech=null,mariaWalkTimer=0,mariaWalkGeneration=0,mariaWalkFrameRequest=0,mariaWalkFrameTimer=0,mariaWalkImageTimer=0,mariaWalkFrameMode=false;
let mariaBody=null,mariaBodyCanvas=null,mariaBodyGeneration=0,mariaBodyLoading=null,mariaBodySpeech=false,mariaBodyClock=null;
function setAvatarStatus(text){$("avatarStatus").textContent=mariaPresenceEnabled&&(mariaWalkPersistent||mariaPresenceLoop)?"Записанное движение · живой голос отдельно":text}
function setAvatarTalking(talking){avatarTalking=talking;if(!talking)avatarPipDismissed=false;refreshAvatarPip()}
function refreshAvatarPip(){// Never relocate or enlarge the portrait during speech or scroll.
 speechPanel.classList.remove("is-pip");$("avatarPipClose").hidden=true;layoutMariaWalk();syncMariaBodyMotion()}
function bodyStatus(text){const el=$("bodyStatus");if(el)el.textContent=text}
// A photo projection can respond to audible speech but cannot walk or turn.
function syncMariaBodyMotion(){
 if(!mariaBody)return;
 if(mobileSpeechPolicy()){mariaBody.stop();return}
 const eligible=!mariaWalkActive&&mariaBodySpeech&&typeof mariaBodyClock==="function"&&speechPanel.classList.contains("show-full")&&!document.hidden&&(!window.matchMedia("(max-width:790px)").matches||avatarInView||speechPanel.classList.contains("is-pip"));
 const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 if(eligible&&!reduced){mariaBody.start(mariaBodyClock);bodyStatus("Портрет 2,5D реагирует на звук речи")}
 else{mariaBody.stop();bodyStatus(reduced?"Статичная фигура · уменьшенное движение":"Фигура 2,5D · движение только по звуку")}
}
function setMariaBodySpeech(active,clock=null){
 mariaBodyClock=active&&typeof clock==="function"?clock:null;
 mariaBodySpeech=Boolean(mariaBodyClock);
 syncMariaBodyMotion()
}
function unloadMariaBody(){
 ++mariaBodyGeneration;mariaBodyLoading=null;
 const b=mariaBody,c=mariaBodyCanvas;mariaBody=null;mariaBodyCanvas=null;window.mariaBodyDiagnostics=null;
 if(b)try{b.destroy()}catch{}
 if(c){try{c.remove();c.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext()}catch{}}
}
function loadMariaBody(){
 // Keep the full-height approved photograph stable on a phone, no artificial body deformation.
 if(mobileSpeechPolicy()){if(mariaBody||mariaBodyCanvas)unloadMariaBody();bodyStatus("Фото в полный рост · без искусственной деформации");return}
 if(!speechPanel.classList.contains("show-full"))return;
 if(mariaBody){syncMariaBodyMotion();return}
 if(mariaBodyLoading)return;
 const generation=++mariaBodyGeneration;
 const canvas=document.createElement("canvas");canvas.id="mariaBodyCanvas";canvas.hidden=true;canvas.width=720;canvas.height=1047;
 canvas.setAttribute("aria-hidden","true");speechPanel.insertBefore(canvas,$("soundBars"));mariaBodyCanvas=canvas;
 bodyStatus("Загружаю движения фигуры…");
 const fail=()=>{if(generation!==mariaBodyGeneration)return;unloadMariaBody();bodyStatus("Полный рост · фото, движения недоступны")};
 canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();fail()},{once:true});
 mariaBodyLoading=(async()=>{
  try{
   const m=await import("./assets/maria-body-proof/body.js?v=20261230-pcm-r1");
   const b=await m.mountMariaBody(canvas);
   if(generation!==mariaBodyGeneration||!speechPanel.classList.contains("show-full")){try{b.destroy();canvas.remove();canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext()}catch{}return}
   mariaBody=b;window.mariaBodyDiagnostics={canvas,avatar:b};canvas.hidden=false;syncMariaBodyMotion();
  }catch{fail()}
 })().finally(()=>{if(generation===mariaBodyGeneration)mariaBodyLoading=null})
}
document.addEventListener("visibilitychange",syncMariaBodyMotion);
function setPortraitFull(full,loadBody=true){
 speechPanel.classList.toggle("show-full",full);$("portraitStage").classList.toggle("show-full",full);
 $("portraitMode").setAttribute("aria-pressed",String(full));$("portraitMode").textContent=full?"Крупный план":"В полный рост";
 $("bodyStatus").hidden=!full||mariaWalkActive;
 if(full){if(loadBody)loadMariaBody()}else unloadMariaBody()
}
$("portraitMode").addEventListener("click",()=>{
 const full=!speechPanel.classList.contains("show-full");
 if(mariaWalkActive||mariaWalkPersistent){if(mariaWalkPersistent)setMariaPresenceEnabled(false);else finishMariaWalk("skip",true)}
 setPortraitFull(full)
});
$("avatarPipClose").addEventListener("click",()=>{avatarPipDismissed=true;refreshAvatarPip();if(mariaWalkActive){if(mariaWalkPersistent)setMariaPresenceEnabled(false);else finishMariaWalk("skip",true)}});
if("IntersectionObserver" in window){try{new IntersectionObserver(entries=>{avatarInView=entries[0].intersectionRatio>=.45;refreshAvatarPip()},{threshold:[0,.45,1]}).observe($("portraitStage"))}catch{}}
function switchTo(id){
 for(const element of document.querySelectorAll(".workspace-section"))element.classList.toggle("active",element.id===id);
 for(const button of document.querySelectorAll(".workspace-tabs button")){
  const active=button.dataset.target===id;button.classList.toggle("active",active);button.setAttribute("aria-selected",String(active))
 }
 if(id==="roomSection")drawRoom();
 if(id==="calcSection")calculate();
}
for(const b of document.querySelectorAll(".workspace-tabs button"))b.addEventListener("click",()=>{switchTo(b.dataset.target);if(b.dataset.target==="calcSection")recordViewedEstimate()});
function switchSurface(surface){
 state.surface=surface;
 $("chooseFloor").setAttribute("aria-pressed",String(surface==="floor"));
 $("chooseWall").setAttribute("aria-pressed",String(surface==="wall"));
}
$("chooseFloor").addEventListener("click",()=>{switchSurface("floor");renderProducts();suggestWhileBrowsing()});
$("chooseWall").addEventListener("click",()=>{switchSurface("wall");renderProducts();suggestWhileBrowsing()});
// The mobile catalogue is below the full-height figure. Show a compact,
// first-screen preview of the SAME real shortlist, not another dialogue or
// automatic material choice. All three buttons navigate to their real card.
function hideMariaQuickOffer(){const el=$("mariaQuickOffer");if(el)el.hidden=true}
function showMariaQuickOffer(items){
 const panel=$("mariaQuickOffer"),cards=$("mariaQuickCards");if(!panel||!cards)return;
 cards.replaceChildren();const list=items.slice(0,3).filter(p=>p.surface_photo&&!p.surface_photo_approximate);
 if(!list.length){panel.hidden=true;return}
 for(const p of list){
  const b=document.createElement("button");b.type="button";b.className="maria-quick-tile";b.setAttribute("aria-label","Посмотреть "+p.brand+" "+p.name+" в каталоге");
  const img=new Image();img.src=p.surface_photo;img.alt="";img.width=80;img.height=54;img.onerror=()=>{img.remove()};
  const name=document.createElement("strong");name.textContent=p.name;
  const size=document.createElement("small");size.textContent=p.format||"Формат уточняется";
  b.append(img,name,size);
  b.addEventListener("click",()=>{
   const key=productKey(p);switchTo("catalogSection");
   state.catalogFocus=state.shortlist.map(productKey);$("catalogSearch").value="";$("brandSelect").value="all";state.limit=12;renderProducts();
   const i=state.filtered.findIndex(x=>productKey(x)===key),card=$("products").children[i];
   if(card){card.scrollIntoView({block:"center",behavior:"auto"});card.querySelector("button")?.focus({preventScroll:true})}
  });
  cards.append(b)
 }
 panel.hidden=false
}

const BOBO_COLLECTIONS=Object.freeze([{"name":"Paris","key":"BOBO|Paris","source":"https://ageart.ru/katalog/brand/age-art-slim/paris","members":["AGE ART Slim|Pure Super White PC1","AGE ART Slim|Pure Super Black PC8","AGE ART Slim|Pure Super White C1","AGE ART Slim|Pure Super Black C8","AGE ART Slim|Pure Baby Cream matt C2","AGE ART Slim|Pure Baby Khaki matt C4","AGE ART Slim|Pure Baby Blue matt C25","AGE ART Slim|Pure Baby Pink matt C27","AGE ART Slim|Pure Baby Green matt C29"]},{"name":"Como","key":"BOBO|Como","source":"https://ageart.ru/katalog/brand/age-art-slim/como","members":["AGE ART Slim|Como Granular Beige matt MD09","AGE ART Slim|Como Granular White matt MD10","AGE ART Slim|Como Granular Greige matt MD11"]},{"name":"Volcanics","key":"BOBO|Volcanics","source":"https://ageart.ru/katalog/brand/age-art-slim/volcanics","members":["AGE ART Slim|Volcanics TY1 texture matt","AGE ART Slim|Volcanics TY2 texture matt","AGE ART Slim|Volcanics TY4 texture matt","AGE ART Slim|Volcanics TY5 texture matt","AGE ART Slim|Volcanics MR06 травертин texture matt","AGE ART Slim|Volcanics MR07 травертин texture matt"]},{"name":"Roman","key":"BOBO|Roman","source":"https://ageart.ru/katalog/brand/age-art-slim/roman","members":["AGE ART Slim|Alabastri Light rey PR21","AGE ART Slim|Aproador Ice Gray PR38","AGE ART Slim|Celik Light Beige PR39","AGE ART Slim|Travertino Light PR01","AGE ART Slim|Brown Levanto SR27","AGE ART Slim|Travertino Grey PR04"]},{"name":"Ferrara","key":"BOBO|Ferrara","source":"https://ageart.ru/katalog/pn23","members":["AGE ART Slim|PN23"]},{"name":"Calacatta","key":"BOBO|Calacatta","source":null,"members":[]}]);
const BOBO_KEYS=new Set(BOBO_COLLECTIONS.map(c=>c.key));
function boboCollectionForName(name){return BOBO_COLLECTIONS.find(c=>c.name.toLowerCase()===String(name).toLowerCase())||null}
function boboMemberKeys(collection,products){
 if(!collection)return [];
 const actual=new Set(products.map(p=>p.brand+"|"+p.name));
 return collection.members.filter(key=>actual.has(key))
}
function openBoboCollection(name){
 const c=boboCollectionForName(name);if(!c)return false;
 const keys=boboMemberKeys(c,state.products);
 hideMariaQuickOffer();clearBrowseHint();$("brandSelect").value="all";$("catalogSearch").value="";state.catalogFocus=keys;state.limit=12;renderProducts();switchTo("catalogSection");
 const hint=$("mariaBrowseHint");
 if(hint){hint.hidden=false;hint.textContent=keys.length?"Проверенные варианты коллекции "+c.name+": "+keys.length+". Выберите конкретный артикул.":"Для "+c.name+" пока нет подтверждённого состава коллекции. Уточните артикул у менеджера."}
 return true
}
function renderBoboNavigation(){
 let panel=$("boboCollectionNav");
 if(!panel){panel=document.createElement("section");panel.id="boboCollectionNav";panel.setAttribute("aria-label","Каталог коллекций BOBO");panel.style.margin="12px 0";$("products").before(panel)}
 const show=["all","BOBO"].includes($("brandSelect").value)&&(!$("catalogSearch").value.trim()||$("brandSelect").value==="BOBO");
 panel.hidden=!show;if(!show)return;
 panel.replaceChildren();
 const heading=document.createElement("strong");heading.textContent="Коллекции BOBO — выберите артикул";panel.append(heading);
 const row=document.createElement("div");row.style.display="flex";row.style.flexWrap="wrap";row.style.gap="8px";row.style.marginTop="8px";
 for(const c of BOBO_COLLECTIONS){
  const keys=boboMemberKeys(c,state.products);
  const btn=document.createElement("button");btn.type="button";btn.style.minHeight="44px";btn.textContent=c.name+(keys.length?" · "+keys.length:" · уточнить");btn.dataset.boboCollection=c.name;btn.addEventListener("click",()=>openBoboCollection(c.name));row.append(btn)
 }
 panel.append(row)
}

function renderProducts(){
 const q=latin(norm($("catalogSearch").value).replace(/эйдж арт слим/g,"age art slim").replace(/эйдж арт/g,"age art").replace(/аксима/g,"axima").replace(/бобо/g,"bobo"));
 const b=$("brandSelect").value;
 const words=q.split(" ").filter(Boolean);
 renderBoboNavigation();
 const list=state.products.filter(p=>(!state.catalogFocus||state.catalogFocus.includes(productKey(p)))&&(b==="all"||p.brand===b)&&(!words.length||words.every(w=>latin(p.brand+" "+p.name+" "+p.format).includes(w))));
 if(state.catalogFocus)list.sort((a,b)=>state.catalogFocus.indexOf(productKey(a))-state.catalogFocus.indexOf(productKey(b)));
 state.filtered=list;
 $("catalogueCount").textContent=b==="BOBO"?"6 коллекций; выберите конкретный артикул":"Найдено "+list.length+" из "+state.products.length+" товаров";
 const target=$("products");target.replaceChildren();
 for(const p of list.slice(0,state.limit)){
  const article=document.createElement("article");article.className="tile-card";article.style.cursor="pointer";article.addEventListener("click",e=>{if(!e.target.closest("button"))selectTile(p,state.surface)});
  const img=new Image();img.src=p.surface_photo||"assets/tile-grey.webp";img.alt=p.surface_photo_approximate?"Ориентировочный фрагмент фотографии, перспектива исправлена: "+p.name:p.surface_photo?"Проверенная отдельная фотография поверхности плитки "+p.name:"Фактура "+p.name+" ещё не подтверждена";img.loading="lazy";img.onerror=()=>{img.onerror=null;img.src="assets/tile-grey.webp";img.alt="Фотография поверхности недоступна"};
  if(!p.surface_photo||p.surface_photo_approximate){const notice=document.createElement("small");notice.className="surface-unavailable";notice.textContent=p.surface_photo_approximate?"Ориентировочный фрагмент фото; точное лицо не подтверждено":"Нет подтверждённого фото поверхности";article.append(notice)}
  const body=document.createElement("div");body.className="tile-card-body";
  const name=document.createElement("strong");name.textContent=p.name;
  const meta=document.createElement("small");meta.textContent=p.brand+" · "+(p.format||"Формат уточняется");
  const button=document.createElement("button");button.type="button";button.textContent="Примерить на "+(state.surface==="floor"?"пол":"стены");
  button.setAttribute("aria-label","Примерить "+p.brand+" "+p.name+" на "+(state.surface==="floor"?"пол":"стены"));
  button.addEventListener("click",()=>selectTile(p,state.surface));
  body.append(name,meta,button);article.append(img,body);target.append(article)
 }
 if(!list.length){const empty=document.createElement("p");empty.className="loading";empty.textContent=b==="BOBO"?"Выберите коллекцию выше.":state.catalogFocus&&state.catalogFocus.length===0?"Нет подтверждённых артикулов в этой группе. Уточните у менеджера.":"По запросу ничего не найдено. Измените название или выберите другой бренд.";target.append(empty)}
 $("loadMore").hidden=!state.catalogFocus&&list.length<=state.limit;
 $("loadMore").textContent=state.catalogFocus?"Показать весь каталог":"Показать ещё"
}
// Browsing itself is useful context: give a concise grounded suggestion from
// the current results, without changing filters, selecting a tile, or sending a lead.
function suggestWhileBrowsing(){
 const hint=$("mariaBrowseHint");if(!hint)return;
 clearTimeout(browseHintTimer);
 const target=state.surface,list=state.filtered;if($("brandSelect").value==="BOBO"){hint.hidden=false;hint.textContent="Выберите коллекцию BOBO, затем конкретный артикул.";return}
 if(!list.length){hint.hidden=false;hint.textContent="По этому запросу ничего не найдено. Попробуйте другой оттенок или название.";return}
 const seen=priorOffers(target),fresh=list.filter(p=>!seen.has(productKey(p)));
 if(!fresh.length){hint.hidden=false;hint.textContent="Мария: эти позиции мы уже смотрели. Можно вернуться к ним или изменить фильтр.";return}
 const photographed=fresh.filter(p=>p.surface_photo&&!p.surface_photo_approximate);
 const actual=variedProducts(photographed.length>=2?photographed:fresh,target,2);
 const key=JSON.stringify([$("catalogSearch").value,$("brandSelect").value,target,actual.map(productKey)]);
 const names=actual.map(p=>p.name+" ("+(p.format||"формат уточняется")+")").join("; ");
 const text="Мария: "+(actual.every(p=>p.surface_photo&&!p.surface_photo_approximate)?"Предлагаю сравнить по проверенным фото: ":"Предлагаю посмотреть позиции; не все фото поверхности подтверждены: ")+names+". Что примерим "+surfaceAction(target)+"?";
 hint.hidden=false;hint.textContent=text;
 if(key===lastBrowseHintKey)return;
 browseHintTimer=setTimeout(()=>{
  if(key===lastBrowseHintKey)return;
  lastBrowseHintKey=key;
  const bucket=offerSeen[offerBucket(target)];for(const p of actual)bucket.add(productKey(p));
  ensureMariaPresence();
  if(state.voiceEnabled&&!state.speaking&&state.voiceAbort===null){
   speak("По фильтру нашла "+(actual.length===1?"ещё одну позицию":"ещё две позиции")+". Сравните варианты в подсказке. Что примерим "+surfaceAction(target)+"?")
  }
 },850)
}
function clearBrowseHint(){clearTimeout(browseHintTimer);const hint=$("mariaBrowseHint");if(hint)hint.hidden=true}
$("catalogSearch").addEventListener("input",()=>{hideMariaQuickOffer();state.catalogFocus=null;state.limit=12;renderProducts();suggestWhileBrowsing()});
$("brandSelect").addEventListener("change",()=>{hideMariaQuickOffer();state.catalogFocus=null;state.limit=12;renderProducts();suggestWhileBrowsing()});
$("loadMore").addEventListener("click",()=>{if(state.catalogFocus){state.catalogFocus=null;state.limit=12}else state.limit+=12;renderProducts()});
function loadImage(src){
 if(imgCache.has(src))return imgCache.get(src);
 let resolveImage;
 const promise=new Promise(resolve=>{resolveImage=resolve});imgCache.set(src,promise);
 const im=new Image();let settled=false;
 const finish=value=>{if(settled)return;settled=true;clearTimeout(timer);im.onload=null;im.onerror=null;
  if(!value&&imgCache.get(src)===promise)imgCache.delete(src);resolveImage(value);};
 const timer=setTimeout(()=>finish(null),15000);
 im.onload=()=>finish(im.naturalWidth&&im.naturalHeight?im:null);im.onerror=()=>finish(null);im.src=/^assets\/demo-(?:(?:bathroom|living)\.svg|(?:bedroom|nursery|kitchen|hallway)\.webp)$/.test(src)?src+"?v="+UI_BUILD:src;
 return promise;
}
function selectTile(p,surface){
 if(!p||BOBO_KEYS.has(productKey(p))){reply("Сначала выберите конкретный артикул коллекции BOBO.");return}
 if(state.buyerJourney&&state.buyerOffer){const keep=buyerRetainedOffers(surface).filter(x=>productKey(x.product)!==productKey(p));state.buyerOffer={kind:"pair",items:keep};dlg.guidedFollowup=null}
 salesEvent("consultation_started");
 hideMariaQuickOffer();clearBrowseHint();state.userEngaged=true;activateQuestionVoice();state.dialog.starterOffer=false;if(state.selected[surface]&&productKey(state.selected[surface])!==productKey(p)&&state.designLayouts)state.designLayouts[surface]=null;state.selected[surface]=p;state.dialog.lastProduct=p;state.dialog.activeSurface=surface;state.dialog.pendingChoice=null;state.dialog.awaiting=null;state.dialog.consultation={kind:"selected",products:[p],surface,field:null};state.dialog.nextAction=state.selected.floor&&state.selected.wall?"estimate":"remaining-surface";
 if(state.buyerJourney)$("quoteSection").hidden=true;
 const key=productKey(p);++tileUploadGeneration[surface];state.textures[surface]=null;
 $("floorChosen").textContent=state.selected.floor?state.selected.floor.brand+" · "+state.selected.floor.name:"Не выбран";
 $("wallChosen").textContent=state.selected.wall?state.selected.wall.brand+" · "+state.selected.wall.name:"Не выбраны";
 switchSurface(surface);if($("designerTarget"))$("designerTarget").value=surface;syncDesignerControls();switchTo("roomSection");
 calculate();
 const remaining=buyerRemainingOffer();
 if(remaining)state.dialog.nextAction="confirm-buyer-offer";
 const next=state.selected.floor&&state.selected.wall?(state.buyerJourney?"Обе поверхности готовы. Уточним размеры вашей комнаты и запас?":"Пол и стены выбраны. Рассчитать, сколько понадобится плитки?"):remaining?"Для "+surfaceName(remaining.surface)+" предлагаю "+remaining.product.brand+" «"+remaining.product.name+"». Примерить этот вариант?":surface==="floor"?"Пол уже выбран. Показать подходящие варианты для стен?":"Стены уже выбраны. Подобрать варианты для пола?";
 reply("Выбрала "+p.brand+" «"+p.name+"» для "+(surface==="floor"?"пола":"стен")+". "+(p.surface_photo_approximate?"Использую ориентировочный фрагмент фотографии с исправленной перспективой; точный рисунок заводского лица не подтверждён.":p.surface_photo?"Применяю отдельную фотографию поверхности из галереи товара.":"Фотография поверхности пока не подтверждена: интерьерное фото не накладываю.")+" "+next,false);
 state.buyerOfferConsent=remaining?{surface:remaining.surface,key:productKey(remaining.product),reply:state.lastReply}:null;
 refreshSalesNudge();
 speak("Выбрала "+spokenProductSize(p)+" для "+(surface==="floor"?"пола":"стен")+". "+next)
}
// Preset-specific calibrated geometry; arbitrary photos require owner-marked corners.
let roomLoadId=0,manualGeometry={floor:[],wall:[]},calibration=null;
const tileUploadGeneration={floor:0,wall:0};
const canvas=$("roomPreview");
let roomRenderer=window.OmniRoomRenderer,rendererPromise=null;
function ensureRoomRenderer(){
 if(window.OmniRoomRenderer){roomRenderer=window.OmniRoomRenderer;return Promise.resolve(roomRenderer);}
 if(rendererPromise)return rendererPromise;
 rendererPromise=new Promise(resolve=>{
  const script=document.createElement("script");script.src="room-renderer.js?v=20261231-extra-rooms-r1";script.async=true;
  let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);roomRenderer=window.OmniRoomRenderer||null;if(!roomRenderer)rendererPromise=null;resolve(roomRenderer)};
  const timer=setTimeout(finish,12000);script.onload=finish;script.onerror=finish;document.head.append(script);
 });
 return rendererPromise;
}
let previewStatus=$("roomPreviewStatus");
if(!previewStatus){
 previewStatus=document.createElement("p");previewStatus.id="roomPreviewStatus";previewStatus.className="fineprint";previewStatus.setAttribute("role","status");canvas.parentElement.after(previewStatus);
}
if(!document.querySelector('script[src*="room-renderer.js"]')){
 // A Telegram WebView can retain the previous HTML but load the newer JS.
 // Recover the renderer in-place and offer the coherent full interface.
 const refresh=document.createElement("a"),url=new URL(location.href);url.searchParams.set("v",UI_BUILD);
 refresh.href=url.toString();refresh.textContent="Обновить интерфейс Марии";refresh.className="link-button";
 previewStatus.after(refresh);
 const badge=canvas.parentElement.querySelector(".preview-stamp");
 if(badge){badge.className="fineprint";canvas.parentElement.after(badge);}
}
function previewMessage(text){if(previewStatus)previewStatus.textContent=text;}
state.designLayouts={floor:null,wall:null};
function syncDesignerControls(){
 const target=$("designerTarget"),mode=$("designerMode"),direction=$("designerDirection"),joint=$("designerJoint"),status=$("designerStatus");
 if(!target||!mode||!direction||!joint||!status)return;
 for(const op of target.options)op.disabled=!state.selected[op.value];
 if(!state.selected[target.value])target.value=state.selected.floor?"floor":state.selected.wall?"wall":"floor";
 const type=target.value,p=state.selected[type],fmt=parseFormat(p),layout=state.designLayouts[type];
 const supported=Boolean(fmt);
 target.disabled=!state.selected.floor&&!state.selected.wall;mode.disabled=!supported;if($("designerRecommend"))$("designerRecommend").disabled=!supported;direction.disabled=!supported||!layout;joint.disabled=!supported||!layout;
 mode.querySelector('[value="offset-third"]').disabled=!(fmt&&Math.max(fmt.a,fmt.b)/Math.min(fmt.a,fmt.b)>=1.4);
 mode.value=layout?.mode||"original";direction.value=layout?.turn90?"turn90":"native";joint.value=String(layout?.joint||2);
 status.textContent=!supported?"Выберите плитку с известным форматом.":layout?(type==="floor"?"Пол":"Стены")+": "+(layout.mode==="offset-third"?"со смещением 1/3":"прямая раскладка")+", шов "+layout.joint+" мм. "+(layout.turn90?"Поворот плитки на 90°. ":"")+"Эскиз, согласуйте укладку по образцу.":"Выберите прямую раскладку или смещение. Другие заводские лица не создаются.";
 if(supported&&!p.surface_photo&&!state.textures[type])status.textContent+=" Точная фактура отсутствует; нейтральная схема не показывает цвет артикула.";
}
$("designerTarget")?.addEventListener("change",syncDesignerControls);
function recommendDesigner(type){
 if(type!=="floor"&&type!=="wall")type=state.selected[state.surface]?state.surface:state.selected.floor?"floor":state.selected.wall?"wall":null;
 const p=type&&state.selected[type],fmt=parseFormat(p);
 if(!fmt){reply(p?"Для "+p.brand+" «"+p.name+"» точный формат пока не подтверждён. Нужен размер из карточки производителя или подтверждение менеджера; без него корректную раскладку не рисую.":"Сначала выберите плитку для "+(type==="floor"?"пола":type==="wall"?"стен":"пола или стен")+", чтобы предложить раскладку по реальному формату.");return}
 const ratio=Math.max(fmt.a,fmt.b)/Math.min(fmt.a,fmt.b),mode=ratio>=3?"offset-third":"straight";
 state.designLayouts[type]={mode,turn90:false,joint:2};if($("designerTarget"))$("designerTarget").value=type;
 if($("designerLayout"))$("designerLayout").open=true;
 syncDesignerControls();switchTo("roomSection");drawRoom();
 const explanation=ratio>=3?"Для вытянутого формата предлагаю смещение на треть длины: рисунок швов будет менее монотонным.":ratio<1.4?"Для квадратного формата выбрала прямую сетку — она сохраняет правильные пропорции и спокойный ритм.":"Для крупного прямоугольного формата начнём с прямой укладки — меньше дробности. Смещение на треть можно посмотреть отдельным вариантом.";
 reply("Для "+(type==="floor"?"пола":"стен")+" оставила именно "+p.brand+" «"+p.name+"». "+explanation+(p.surface_photo_approximate&&!state.textures[type]?" Используется только ориентировочная фотография с исправленной перспективой; заводское лицо не подтверждено.":p.surface_photo||state.textures[type]?" Направление исходной фактуры сохраняю; это дизайнерский эскиз, не новые заводские лица.":" Точной фотографии фактуры пока нет. Покажу нейтральную схему расположения плиток, а не цвет или рисунок артикула.")+" Допустимость укладки, смещения и размер шва уточним по образцу.")
}
$("designerRecommend")?.addEventListener("click",()=>recommendDesigner($("designerTarget").value));
function designerChanged(){
 const type=$("designerTarget")?.value,p=state.selected[type],fmt=parseFormat(p),mode=$("designerMode")?.value;
 if(!fmt||!["floor","wall"].includes(type))return;
 if(mode==="original")state.designLayouts[type]=null;
 else if(["straight","offset-third"].includes(mode)){
  const rectangular=Math.max(fmt.a,fmt.b)/Math.min(fmt.a,fmt.b)>=1.4;
  state.designLayouts[type]={mode:mode==="offset-third"&&rectangular?"offset-third":"straight",turn90:$("designerDirection").value==="turn90",joint:Number($("designerJoint").value)===3?3:2};
 }
 syncDesignerControls();drawRoom()
}
for(const id of ["designerMode","designerDirection","designerJoint"])$(id)?.addEventListener("change",designerChanged);syncDesignerControls();
function setCalibrationStatus(text){const el=$("roomCalibrationStatus");if(el)el.textContent=text;}
const demoRooms={"bath":{"id":"bath","cap":"Bathroom","label":"Ванная","gen":"ванной","acc":"ванную","src":"assets/demo-bathroom.svg","dims":[2.2,2,2.5,2]},"living":{"id":"living","cap":"Living","label":"Гостиная","gen":"гостиной","acc":"гостиную","src":"assets/demo-living.svg","dims":[4.5,3.4,2.6,3]},"bedroom":{"id":"bedroom","cap":"Bedroom","label":"Спальня","gen":"спальни","acc":"спальню","dims":[4.2,3.6,2.6,3],"src":"assets/demo-bedroom.webp"},"nursery":{"id":"nursery","cap":"Nursery","label":"Детская","gen":"детской","acc":"детскую","dims":[3.6,3.4,2.6,2.8],"src":"assets/demo-nursery.webp"},"kitchen":{"id":"kitchen","cap":"Kitchen","label":"Кухня","gen":"кухни","acc":"кухню","dims":[3.3,3,2.6,2.8],"src":"assets/demo-kitchen.webp"},"hallway":{"id":"hallway","cap":"Hallway","label":"Прихожая","gen":"прихожей","acc":"прихожую","dims":[3,2.1,2.6,2],"src":"assets/demo-hallway.webp"}};
const roomDimensionsByScene=new Map();
function chooseDemoRoom(id){const room=demoRooms[id];if(!room)return;const previous=Object.values(demoRooms).find(x=>x.src===state.sceneSrc&&x.gen===state.roomName);if(!previous||previous.id!==id){if(previous)roomDimensionsByScene.set(previous.id,{values:["length","width","height","openings"].map(k=>$(k).value),overrides:{...state.areaOverrides}});const saved=roomDimensionsByScene.get(id);["length","width","height","openings"].forEach((k,i)=>$(k).value=(saved?.values||room.dims)[i]);state.areaOverrides=saved?.overrides||{floor:null,wall:null};buyerInvalidateQuote();}state.roomName=room.gen;updateScene(room.src);calculate();}
function setRoomControls(){
 const custom=state.sceneSrc==="custom";
 if(!calibration)canvas.parentElement.style.borderRadius="";
 if($("roomManualControls"))$("roomManualControls").hidden=!custom;
 if(!custom){const bath=state.sceneSrc.endsWith("demo-bathroom.svg");
  const extra=Object.values(demoRooms).find(r=>r.src===state.sceneSrc&&r.id!=="bath"&&r.id!=="living");if(extra)setCalibrationStatus(extra.label+" (демонстрационный интерьер, "+extra.dims.slice(0,3).join(" × ")+" м): плитка на независимых плоскостях пола и стен; белый потолок, мебель и проёмы защищены. Масштаб ориентировочный, шов 2 мм.");else setCalibrationStatus(bath?"Компактная ванная без окна (примерно 2,0 × 2,2 × 2,5 м): плитка от пола до белого потолка. Зеркало, мебель и сантехника защищены от наложения. Масштаб ориентировочный, шов 2 мм.":"Гостиная (примерно 3,4 × 4,5 м): белый потолок, плитка по отдельно выбранным плоскостям. Мебель, окно и балконная дверь защищены. Масштаб ориентировочный, шов 2 мм.");
 }else if(!calibration){
  const named=["floor","wall"].filter(t=>manualGeometry[t].length).map(t=>t==="floor"?"пол":"стены");
  setCalibrationStatus(named.length?"Размечено: "+named.join(", ")+". При необходимости отметьте мебель или предметы как исключения. Масштаб по указанным размерам помещения ориентировочный.":"Отметьте четыре угла пола или стены по фотографии. До разметки плитка не наносится.");
 }
}
async function updateScene(src){
 const id=++roomLoadId;
 calibration=null;manualGeometry={floor:[],wall:[]};state.sceneSrc=src;state.scene=null;
 setRoomControls();
 const im=await loadImage(src);if(id!==roomLoadId)return;
 state.scene=im;drawRoom()
}
let drawToken=0;
async function drawRoom(){
 const token=++drawToken;if($("schematicNotice"))$("schematicNotice").hidden=true;
 const scenePromise=state.scene?Promise.resolve(state.scene):state.sceneSrc==="custom"?Promise.resolve(null):loadImage(state.sceneSrc);
 const floorPromise=state.textures.floor?Promise.resolve(state.textures.floor):state.selected.floor?.surface_photo?loadImage(state.selected.floor.surface_photo):Promise.resolve(null);
 const wallPromise=state.textures.wall?Promise.resolve(state.textures.wall):state.selected.wall?.surface_photo?loadImage(state.selected.wall.surface_photo):Promise.resolve(null);
 const enginePromise=ensureRoomRenderer();
 const selected=[state.selected.floor?.name,state.selected.wall?.name].filter(Boolean);
 previewMessage(selected.length?"Выбрано: "+selected.join(" · ")+". Загружаю фактуру…":"Загружаю фото комнаты…");
 const scene=await scenePromise;if(token!==drawToken)return;
 if(scene){
  const width=scene.naturalWidth||scene.width,height=scene.naturalHeight||scene.height;
  const scale=Math.min(1,1100/width,1100/height);
  canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
  canvas.style.aspectRatio=canvas.width+"/"+canvas.height;
  canvas.getContext("2d").drawImage(scene,0,0,canvas.width,canvas.height);
 }else{
  const ctx=canvas.getContext("2d");ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle="#284359";ctx.fillRect(0,0,canvas.width,canvas.height);
 }
 const [engine,floor,wall]=await Promise.all([enginePromise,floorPromise,wallPromise]);if(token!==drawToken)return;
 if(!scene){previewMessage("Не удалось открыть фото комнаты. Выберите комнату ещё раз или загрузите свою фотографию.");return;}
 if(!engine){previewMessage("Плитка выбрана, но модуль примерки не загрузился. Обновите приложение или повторите выбор комнаты.");return;}
 const geometry=state.sceneSrc==="custom"?manualGeometry:engine.preset(state.sceneSrc);
 const layer=(type,image)=>({image,format:parseFormat(state.selected[type]),sku:state.selected[type]?productKey(state.selected[type]):type,faces:[],layout:state.designLayouts[type],userPhoto:Boolean(state.textures[type]),approximate:Boolean(state.selected[type]?.surface_photo_approximate&&!state.textures[type])});
 const layers={floor:layer("floor",floor),wall:layer("wall",wall)};
 for(const type of ["floor","wall"]){const l=layers[type],p=state.selected[type];if(!l.image&&p&&!p.surface_photo&&!state.textures[type]&&l.format&&l.layout){const c=document.createElement("canvas");c.width=64;c.height=64;const g=c.getContext("2d");g.fillStyle="#b8b8b8";g.fillRect(0,0,64,64);l.image=c;l.schematic=true;}}
 const schemaSurfaces=["floor","wall"].filter(t=>layers[t].schematic&&geometry?.[t]?.length),approxSurfaces=["floor","wall"].filter(t=>layers[t].approximate&&layers[t].image&&geometry?.[t]?.length);if($("schematicNotice")){const notices=[];if(schemaSurfaces.length)notices.push("Схема раскладки — точная фактура отсутствует ("+schemaSurfaces.map(t=>t==="floor"?"пол":"стены").join(", ")+"). Нейтральный фон не является цветом плитки.");if(approxSurfaces.length)notices.push("Ориентировочная фотография — перспектива исправлена ("+approxSurfaces.map(t=>t==="floor"?"пол":"стены").join(", ")+"). Цвет и точное заводское лицо не подтверждены.");$("schematicNotice").hidden=!notices.length;$("schematicNotice").textContent=notices.join(" ")}
 if(engine.loadVerifiedFaces){
  await Promise.all(["floor","wall"].map(async type=>{
   const p=state.selected[type];
   if(layers[type].image&&p?.surface_photo&&!state.textures[type])layers[type].faces=await engine.loadVerifiedFaces(productKey(p),p.surface_photo);
  }));
  if(token!==drawToken)return;
 }
 let failed=false,faceUsage=null;
 try{faceUsage=engine.draw(canvas,scene,layers,geometry);}
 catch(e){const ctx=canvas.getContext("2d");ctx.drawImage(scene,0,0,canvas.width,canvas.height);failed=true;console.warn("Room preview failed",e);}
 if(calibration?.points.length){
  const ctx=canvas.getContext("2d"),w=canvas.width,h=canvas.height;ctx.save();ctx.lineWidth=2;ctx.strokeStyle="#54bfff";ctx.fillStyle="#54bfff";
  ctx.beginPath();calibration.points.forEach(([x,y],i)=>i?ctx.lineTo(x*w,y*h):ctx.moveTo(x*w,y*h));ctx.stroke();
  for(const [x,y] of calibration.points){ctx.beginPath();ctx.arc(x*w,y*h,6,0,Math.PI*2);ctx.fill();}
  ctx.restore();
 }
 state.renderVersion=(state.renderVersion||0)+1;
 const missing=[state.selected.floor&&!layers.floor.image?state.selected.floor.name:null,state.selected.wall&&!layers.wall.image?state.selected.wall.name:null].filter(Boolean);
 if(failed)previewMessage("Не удалось применить фактуру: исходное фото сохранено. Можно повторить выбор.");
 else if(missing.length)previewMessage("Плитка выбрана, но фото фактуры не загрузилось или не подтверждено: "+missing.join(" · ")+". Исходное фото сохранено.");
 else if(state.sceneSrc==="custom"&&!manualGeometry.floor.length&&!manualGeometry.wall.length)previewMessage("Фото открыто. Отметьте четыре угла поверхности перед нанесением плитки.");
 else {syncDesignerControls();const count=["floor","wall"].filter(t=>layers[t].image&&geometry?.[t]?.length).map(t=>{if(layers[t].schematic)return (t==="floor"?"Пол":"Стены")+": схема раскладки, 0 подтверждённых лиц";if(layers[t].userPhoto)return (t==="floor"?"Пол":"Стены")+": ваша фотография; соответствие артикулу и заводское лицо не подтверждены";if(layers[t].approximate)return (t==="floor"?"Пол":"Стены")+": ориентировочная фотография с исправленной перспективой; 0 подтверждённых заводских лиц";const n=faceUsage?.[t]?.available||1,u=faceUsage?.[t]?.used||1;return (t==="floor"?"Пол":"Стены")+": "+(n>1?"проверено лиц — "+n+", в кадре — "+u :"1 фото фактуры; повтор рисунка")+(faceUsage?.[t]?.layout?" · дизайнерская раскладка":"")+(faceUsage?.[t]?.sourceAlignment?.rotated?" · фото согласовано с форматом":"")+(faceUsage?.[t]?.sourceAlignment?.cropped?" · пропорционально кадрировано":"")});previewMessage(selected.length?"Выбрано: "+selected.join(" · ")+". Примерка готова."+(count.length?" "+count.join(" · ")+".":""):"Фото комнаты открыто. Выберите плитку.");state.faceUsage=faceUsage;if(selected.length&&((floor&&geometry?.floor?.length)||(wall&&geometry?.wall?.length)))salesEvent("visualization_completed")}
}
function startCalibration(kind,type){
 if(state.sceneSrc!=="custom")return;
 if(kind==="hole"&&!manualGeometry[type].length){setCalibrationStatus("Сначала отметьте границы поверхности.");return;}
 calibration={kind,type,points:[]};
 canvas.parentElement.style.borderRadius="0";
 canvas.scrollIntoView({block:"center",behavior:"instant"});
 setCalibrationStatus(kind==="surface"?"Коснитесь 4 углов по порядку: дальний левый, дальний правый, ближний правый, ближний левый.":"Отметьте не менее 3 точек контура предмета, затем нажмите «Готово».");drawRoom();
}
function roomMetres(type){
 const l=Number($("length").value),w=Number($("width").value),h=Number($("height").value);
 return type==="floor"?[l,w]:[l,h];
}
function finishCalibration(){
 if(!calibration)return;
 const c=calibration,type=c.type;
 if(c.kind==="surface"){
  const m=roomMetres(type);if(!m.every(x=>Number.isFinite(x)&&x>0&&x<=100)){setCalibrationStatus("Укажите размеры помещения в разделе «Расчёт».");return;}
  const plane=roomRenderer?.makeManual(c.points,m);
  if(!plane){setCalibrationStatus("Углы должны образовывать выпуклый четырёхугольник. Начните разметку снова.");return;}
  manualGeometry[type]=[plane];
 }else{
  if(c.points.length<3){setCalibrationStatus("Для предмета необходимо минимум три точки.");return;}
  manualGeometry[type][0].holes.push(c.points.map(p=>p.slice()));
 }
 calibration=null;setRoomControls();drawRoom();
}
if($("roomMarkFloor"))$("roomMarkFloor").addEventListener("click",()=>startCalibration("surface","floor"));
if($("roomMarkWall"))$("roomMarkWall").addEventListener("click",()=>startCalibration("surface","wall"));
if($("roomMaskFloor"))$("roomMaskFloor").addEventListener("click",()=>startCalibration("hole","floor"));
if($("roomMaskWall"))$("roomMaskWall").addEventListener("click",()=>startCalibration("hole","wall"));
if($("roomFinishMark"))$("roomFinishMark").addEventListener("click",finishCalibration);
if($("roomClearMark"))$("roomClearMark").addEventListener("click",()=>{calibration=null;manualGeometry={floor:[],wall:[]};setRoomControls();drawRoom();});
canvas.addEventListener("click",e=>{
 if(!calibration)return;const r=canvas.getBoundingClientRect();
 const p=[Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))];
 if(calibration.kind==="surface"&&calibration.points.length===4)calibration.points=[];
 if(calibration.points.length>=32)return;
 calibration.points.push(p);if(calibration.kind==="surface"&&calibration.points.length===4){finishCalibration();return;}
 setCalibrationStatus("Точек отмечено: "+calibration.points.length+(calibration.kind==="surface"?" / 4":" · нажмите «Готово» после контура."));drawRoom();
});
if($("roomZoom"))$("roomZoom").addEventListener("click",()=>{
 const button=$("roomZoom"),frame=canvas.parentElement,zoom=button.getAttribute("aria-pressed")!=="true";
 button.setAttribute("aria-pressed",String(zoom));button.textContent=zoom?"Обычный вид":"Увеличить ×2";
 frame.style.overflow=zoom?"auto":"hidden";canvas.style.width=zoom?"200%":"100%";canvas.style.maxWidth=zoom?"none":"100%";
 if(!zoom){frame.scrollLeft=0;frame.scrollTop=0;}
});
setRoomControls();
async function loadUploadedImage(file,cb){
 if(!file)return;
 const invalid=()=>appendMessage("maria","Загрузите JPG, PNG или WebP размером до 8 МБ.");
 if(file.size<12||file.size>8*1024*1024){invalid();return;}
 try{
  // Browser MIME may be empty on iOS. Accept only real still-image signatures.
  const a=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const jpeg=a[0]===255&&a[1]===216&&a[2]===255;
  const png=[137,80,78,71,13,10,26,10].every((v,i)=>a[i]===v);
  const webp=[82,73,70,70].every((v,i)=>a[i]===v)&&[87,69,66,80].every((v,i)=>a[i+8]===v);
  const mime=jpeg?"image/jpeg":png?"image/png":webp?"image/webp":null;
  if(!mime){invalid();return;}
  const reader=new FileReader(),fail=()=>appendMessage("maria","Не удалось открыть изображение. Попробуйте другое фото.");
  reader.onerror=fail;
  reader.onload=()=>{
   const im=new Image();
   im.onload=()=>{if(im.naturalWidth&&im.naturalHeight)cb(im);else fail();};
   im.onerror=fail;
   im.src=String(reader.result);
  };
  reader.readAsDataURL(new Blob([file],{type:mime}));
 }catch{appendMessage("maria","Не удалось прочитать файл фотографии. Попробуйте другое фото.")}
}
$("roomUpload").addEventListener("change",e=>{const id=++roomLoadId;loadUploadedImage(e.target.files?.[0],im=>{if(id!==roomLoadId)return;state.sceneSrc="custom";state.scene=im;manualGeometry={floor:[],wall:[]};calibration=null;setRoomControls();drawRoom();appendMessage("maria","Фотография комнаты добавлена. Отметьте углы пола или стены; без ручной разметки ничего не накладываю.")})});
$("tileUpload").addEventListener("change",e=>{
 const file=e.target.files?.[0];if(!file)return;
 const surface=state.surface;if(surface!=="floor"&&surface!=="wall")return;
 const id=++tileUploadGeneration[surface];
 loadUploadedImage(file,im=>{
  if(id!==tileUploadGeneration[surface])return;
  state.textures[surface]=im;drawRoom();
  appendMessage("maria","Добавила вашу фотографию поверхности плитки на "+(surface==="floor"?"пол":"стену")+". Это предварительная визуализация, не подтверждённое заводское фото выбранного артикула.");
 })
});
for(const room of Object.values(demoRooms))$("demo"+room.cap).addEventListener("click",()=>chooseDemoRoom(room.id));
$("backToCatalog").addEventListener("click",()=>switchTo("catalogSection"));
$("roomChooseWall").addEventListener("click",()=>{switchSurface("wall");switchTo("catalogSection");renderProducts()});
$("roomChooseFloor").addEventListener("click",()=>{switchSurface("floor");switchTo("catalogSection");renderProducts()});
// Convert already validated decimal input numbers to exact numerator/denominator.
// Do not round a binary-float ratio just above an integer into an extra tile/box.
// Equally, a genuine decimal fraction above that boundary must still round up.
function quantityDecimal(value){
 if(!Number.isFinite(value)||value<0)return null;
 const m=String(value).match(/^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i);if(!m)return null;
 const frac=m[2]||"",shift=Number(m[3]||0)-frac.length,n=BigInt(m[1]+frac);
 return shift>=0?[n*10n**BigInt(shift),1n]:[n,10n**BigInt(-shift)]
}
function quantityArea(d,surface){
 if(surface==="floor"?d.floorDirect:d.wallDirect)return quantityDecimal(d[surface]);
 const l=quantityDecimal(d.length),w=quantityDecimal(d.width);if(!l||!w)return null;
 if(surface==="floor")return [l[0]*w[0],l[1]*w[1]];
 const h=quantityDecimal(d.height),o=quantityDecimal(d.openings);if(!h||!o)return null;
 const pn=2n*(l[0]*w[1]+w[0]*l[1]),pd=l[1]*w[1];
 const n=pn*h[0]*o[1]-o[0]*pd*h[1],den=pd*h[1]*o[1];
 return [n>0n?n:0n,den]
}
function areaPieces(p,area,reserve,exactArea){
 if(!p)return null;
 const fmt=parseFormat(p),r=quantityDecimal(reserve);if(!fmt||!exactArea||!r||fmt.a<=0||fmt.b<=0)return null;
 const unit=fmt.a*fmt.b/1e6,
   n=exactArea[0]*(100n*r[1]+r[0])*1000000n,
   den=exactArea[1]*100n*r[1]*BigInt(fmt.a*fmt.b);
 const pieces=Number((n+den-1n)/den),pack=Number(p.pack_pieces||0);
 if(!Number.isSafeInteger(pieces))return null;
 const packages=pack>0?Math.ceil(pieces/pack):null;
 return {format:fmt,unit,area,pieces,packages,orderPieces:packages?packages*pack:pieces,orderArea:(packages?packages*pack:pieces)*unit}
}
function dimensions(){
 const length=Math.max(.1,Number($("length").value)||0);
 const width=Math.max(.1,Number($("width").value)||0);
 const height=Math.max(.1,Number($("height").value)||0);
 const openings=Math.max(0,Number($("openings").value)||0);
 const reserve=Math.min(50,Math.max(0,Number($("reserve").value)||0));
 return {floor:state.areaOverrides.floor??length*width,wall:state.areaOverrides.wall??Math.max(0,(2*length+2*width)*height-openings),reserve,length,width,height,openings,floorDirect:state.areaOverrides.floor!==null,wallDirect:state.areaOverrides.wall!==null}
}
function buyerDimensionSignature(){
 const d=dimensions();return JSON.stringify([state.roomName,d.length,d.width,d.height,d.openings,d.reserve,state.areaOverrides.floor,state.areaOverrides.wall])
}
function buyerDimensionValid(){
 for(const id of ["length","width","height","openings","reserve"]){
  const el=$(id),n=Number(el.value);if(!el.value.trim()||!Number.isFinite(n)||n<Number(el.min)||n>Number(el.max))return false
 }
 const d=dimensions(),f=quantityArea(d,"floor"),w=quantityArea(d,"wall");return Boolean(f&&f[0]>0n&&(!state.selected.wall||w&&w[0]>0n))
}
function buyerDimensionApproval(){
 const a=state.buyerDimensionConsent;return state.buyerJourney&&a?.signature===buyerDimensionSignature()&&buyerDimensionValid()?a:null
}
function buyerInvalidateQuote(){
 if(state.buyerJourney){state.buyerDimensionConsent=null;$("quoteSection").hidden=true;dlg.nextAction=null}
}
function buyerConfirmDimensions(provisional=false){
 if(!state.buyerJourney||!buyerDimensionValid()){reply("Проверьте размеры и запас: нужны положительные площади и допустимые значения.");return false}
 $("quoteSection").hidden=true;
 state.buyerDimensionConsent={signature:buyerDimensionSignature(),provisional:Boolean(provisional)};
 calculationReply(provisional?"Хорошо, оставим предварительные размеры. ":"Хорошо, считаю по вашим размерам. ");return true
}
function buyerAskDimensions(){
 switchTo("calcSection");calculate();dlg.awaiting="dimensions";dlg.nextAction=null;
 reply("Уточним размеры: длину, ширину, высоту, площадь проёмов и запас на подрезку. Можно ввести свои значения или оставить показанные как предварительные. Затем посчитаем и, если хотите, подготовим запрос менеджеру.");
 return false
}
function buyerRemainingOffer(){
 if(!state.buyerJourney)return null;
 const missing=state.selected.floor&&!state.selected.wall?"wall":state.selected.wall&&!state.selected.floor?"floor":null;
 return missing?(state.buyerOffer?.items||[]).find(x=>x.surface===missing&&x.product&&(!state.selected.floor||productKey(x.product)!==productKey(state.selected.floor))&&(!state.selected.wall||productKey(x.product)!==productKey(state.selected.wall)))||null:null
}
function calculate(){
 const d=dimensions(),f=areaPieces(state.selected.floor,d.floor,d.reserve,quantityArea(d,"floor")),w=areaPieces(state.selected.wall,d.wall,d.reserve,quantityArea(d,"wall"));
 $("floorArea").textContent=formatNumber(d.floor)+" м²"+(d.floorDirect?" (задано)":"");
 $("wallArea").textContent=formatNumber(d.wall)+" м²"+(d.wallDirect?" (задано)":"");
 function label(res){
  if(!res)return "Выберите коллекцию для расчёта штук и упаковок.";
  return "С запасом: "+res.pieces+" шт."+ (res.packages!==null?" · "+res.packages+" уп.":"")+" · заказать "+formatNumber(res.orderArea)+" м²";
 }
 $("floorPieces").textContent=label(f);$("wallPieces").textContent=label(w);
 window.MariaRetailUI?.render(state.selected,{floor:f,wall:w});
 return {dimensions:d,floor:f,wall:w}
}
for(const id of ["length","width","height","openings","reserve"])$(id).addEventListener("input",()=>{if(id==="length"||id==="width"){state.areaOverrides.floor=null;state.areaOverrides.wall=null}else if(id==="height"||id==="openings")state.areaOverrides.wall=null;buyerInvalidateQuote();calculate()});
function recordViewedEstimate(){const c=calculate();if((c.floor&&c.floor.pieces>0)||(c.wall&&c.wall.pieces>0))salesEvent("estimate_viewed");return c}
function makeQuote(){
 const approval=buyerDimensionApproval();if(state.buyerJourney&&!approval)return buyerAskDimensions();
 const calc=calculate(),d=calc.dimensions;
 if((calc.floor&&calc.floor.pieces>0)||(calc.wall&&calc.wall.pieces>0))salesEvent("lead_prepared");
 const lines=["Здравствуйте! Прошу подготовить предложение по керамограниту.","",...(approval?[approval.provisional?"Размеры предварительные; уточнить перед заказом.":"Размеры подтверждены покупателем для предварительного расчёта."]:[]),(d.floorDirect||d.wallDirect?"Площади указаны напрямую для "+[d.floorDirect?"пола":null,d.wallDirect?"стен":null].filter(Boolean).join(" и ")+". Для остальных поверхностей используются текущие размеры калькулятора.":"Помещение: "+d.length+" × "+d.width+" м; высота "+d.height+" м; проёмы "+formatNumber(d.openings)+" м²."),"Запас на подрезку: "+d.reserve+"%.",""];
 for(const [key,title] of [["floor","Пол"],["wall","Стены"]]){
  const p=state.selected[key],c=calc[key];
  lines.push(title+": "+(p?p.brand+" — "+p.name+", "+p.format:"коллекция пока не выбрана"));
  lines.push("Площадь: "+formatNumber(d[key])+" м²"+(c?"; с запасом: "+c.pieces+" шт.; "+(c.packages===null?"упаковка уточняется":c.packages+" уп.")+"; к заказу "+formatNumber(c.orderArea)+" м²":""));
 }
 for(const [key,budget] of Object.entries(dlg.budgets||{})){lines.push((key==="floor"?"Бюджет для пола":key==="wall"?"Бюджет для стен":"Бюджет покупателя")+": до "+budgetText(budget)+".")}
 lines.push(...(window.MariaRetailUI?.quoteLines()||[]));
 lines.push("","Прошу подтвердить цену с НДС, наличие, тон и калибр, срок поставки и доставку.","Подбор и изображения предварительные. Заявка сформирована в OMNITITANALEX.");
 const ref=window.TileSales?.leadRef();if(ref)lines.push("Номер запроса: "+ref);
 $("quoteText").value=lines.join("\n");clearManualQuote();$("quoteStatus").textContent=quoteReadyStatus;$("quoteSection").hidden=false;$("quoteSection").scrollIntoView({behavior:state.buyerJourney?"instant":"smooth",block:"start"});return true
}
document.addEventListener("maria-cutting-changed",()=>{$("quoteSection").hidden=true;clearManualQuote()});
$("prepareQuote").addEventListener("click",()=>state.buyerJourney?prepareSalesQuote():makeQuote());
const quoteReadyStatus="Заявка не отправляется автоматически. Укажите телефон, скопируйте готовый запрос и вставьте его в Telegram-бота или воспользуйтесь меню «Поделиться».";
function clearManualQuote(){
 const fallback=$("quoteManualFallback"),manual=$("quoteManualText");if(fallback)fallback.hidden=true;if(manual)manual.value="";
}
// Canonical request identity is controlled by the app, not editable quote text.
 // Keep only the previous transfer text in this private, ephemeral closure for
 // exact revision comparison. No contact/text enters SalesCore, storage, logs,
 // or any network request. Reloading the page starts a new local consultation.
const quoteTransferStamp=(()=>{
 let currentRef=null,lastPayload=null,revision=0;
 return (text,ref)=>{
  if(typeof ref!=="string"||!/^L-[0-9a-f]{32}$/.test(ref))return text;
  if(currentRef!==ref){currentRef=ref;lastPayload=null;revision=0}
  const comparable=text.replace(/\s+/g," ").trim();
  if(lastPayload!==comparable){lastPayload=comparable;revision++}
  return text+"\n\nНомер запроса: "+currentRef+"\nРедакция запроса: "+revision
 }
})();
function quoteUserBody(raw){
 // These two reserved lines are always rebuilt for the actual copy/share.
 // A pasted or edited reference never authorizes a different request.
 return String(raw||"").replace(/\r\n?/g,"\n").split("\n")
  .filter(line=>!/^\s*(?:номер запроса|редакция запроса)\s*[:：-]/iu.test(line))
  .map(line=>line.trimEnd()).join("\n").trim()
}
function quotePayload(){
 clearManualQuote();
 const text=quoteUserBody($("quoteText").value),nameField=$("quoteName"),phoneField=$("quotePhone");
 if(!nameField||!phoneField){$("quoteStatus").textContent="Обновите страницу, чтобы указать контакт для заявки.";return null}
 if(!text){$("quoteStatus").textContent="Заполните текст заявки.";$("quoteText").focus();return null}
 const phone=phoneField.value.trim(),name=nameField.value.trim(),digits=phone.replace(/\D/g,"").length;
 if(!/^\+?[0-9 ()-]{10,20}$/.test(phone)||digits<10||digits>15){$("quoteStatus").textContent="Укажите корректный телефон для обратной связи (от 10 до 15 цифр).";phoneField.focus();return null}
 const canonicalName=name.replace(/\s+/g," "),canonicalPhone=(phone.startsWith("+")?"+":"")+phone.replace(/\D/g,"");
 return quoteTransferStamp(text+"\n\nКонтакт: "+(canonicalName||"Не указан")+"\nТелефон: "+canonicalPhone,window.TileSales?.leadRef());
}
for(const id of ["quoteName","quotePhone","quoteText"])$(id)?.addEventListener("input",()=>{clearManualQuote();$("quoteStatus").textContent=quoteReadyStatus});
$("copyQuote").addEventListener("click",async()=>{
 const text=quotePayload();if(text===null)return;
 try{await navigator.clipboard.writeText(text);salesEvent("lead_copied");$("quoteStatus").textContent="Текст скопирован. Откройте Telegram-бота и вставьте его в диалог — пока он не отправлен."}
 catch{const fallback=$("quoteManualFallback"),manual=$("quoteManualText");if(fallback&&manual){manual.value=text;fallback.hidden=false;manual.focus();manual.select();$("quoteStatus").textContent="Выделена полная заявка с телефоном. Скопируйте её вручную. Заявка пока не отправлена."}else{$("quoteStatus").textContent="Обновите страницу для ручного копирования заявки."}}
});
$("shareQuote").addEventListener("click",async()=>{
 const text=quotePayload();if(text===null)return;
 if(!navigator.share){$("quoteStatus").textContent="На этом устройстве нет системной отправки. Используйте «Скопировать запрос». Заявка пока не отправлена.";return}
 try{await navigator.share({title:"Заявка OMNITITANALEX",text});salesEvent("lead_share_completed");$("quoteStatus").textContent="Системное меню отправки закрыто. Получение заявки менеджером не подтверждено."}
 catch{$("quoteStatus").textContent="Отправка отменена. Заявка не передана."}
});
function appendMessage(kind,text){
 const box=document.createElement("div");box.className="message "+(kind==="user"?"from-user":"from-maria");box.textContent=text;$("chatLog").append(box);
 while($("chatLog").children.length>30)$("chatLog").firstElementChild.remove();
 $("chatLog").scrollTop=$("chatLog").scrollHeight;
 return box
}
const dlg=state.dialog;
const surfaceName=s=>s==="floor"?"пола":s==="wall"?"стен":"пола или стен";
const surfaceAction=s=>s==="floor"?"на пол":"на стены";
const floorRe=/(?:^| )(?:пол(?:а|у|ом|ы)?|напольн[а-я]*)(?: |$)/;
const wallRe=/(?:^| )(?:стен[а-я]*|настенн[а-я]*|фартук[а-я]*)(?: |$)/;
const surfaceOf=q=>floorRe.test(q)&&wallRe.test(q)?"both":floorRe.test(q)?"floor":wallRe.test(q)?"wall":null;
const brandOf=q=>/эйдж арт слим|age art slim/.test(q)?"AGE ART Slim":/эйдж арт|age art/.test(q)?"AGE ART":/аксима|axima/.test(q)?"AXIMA":/бобо|bobo/.test(q)?"BOBO":null;
const roomOf=q=>/ванн|санузл|душев/.test(q)?"ванной":/кухн/.test(q)?"кухни":/гостин|(?:^| )зал(?: |$)/.test(q)?"гостиной":/прихож|коридор/.test(q)?"прихожей":/детск|детей|реб[её]нк/.test(q)?"детской":/спальн/.test(q)?"спальни":null;
const toneRules=[
 ["beige",/(?:^| )(?:беж[а-я]*|крем[а-я]*|песочн[а-я]*|beige|cream|ivory|sand)(?: |$)/,/(?:^| )(?:беж[а-я]*|крем[а-я]*|песочн[а-я]*|beige|cream|ivory|sand)(?: |$)/,"бежевые"],
 ["grey",/(?:^| )(?:сер[а-я]*|grey|gray|grigio)(?: |$)/,/(?:^| )(?:сер[а-я]*|grey|gray|grigio|greige)(?: |$)/,"серые"],
 ["white",/(?:^| )(?:бел[а-я]*|white|bianco)(?: |$)/,/(?:^| )(?:бел[а-я]*|white|bianco)(?: |$)/,"белые"],
 ["dark",/(?:^| )(?:темн[а-я]*|черн[а-я]*|графит[а-я]*|антрацит[а-я]*|dark|black|nero)(?: |$)/,/(?:^| )(?:темн[а-я]*|черн[а-я]*|графит[а-я]*|антрацит[а-я]*|dark|black|nero)(?: |$)/,"тёмные"],
 ["light",/(?:^| )(?:светл[а-я]*|light)(?: |$)/,/(?:^| )(?:светл[а-я]*|бел[а-я]*|light|white|ivory|bianco)(?: |$)/,"светлые"],
 ["brown",/(?:^| )(?:коричнев[а-я]*|кофейн[а-я]*|brown|wenge)(?: |$)/,/(?:^| )(?:коричнев[а-я]*|кофейн[а-я]*|brown|wenge)(?: |$)/,"коричневые"]
];
const styleRules=[
 ["marble",/мрамор|marble|carrara|каррар|calacat|калакат/i,/мрамор|marble|carrara|calacat|statuario/i,"под мрамор"],
 ["concrete",/бетон|concrete|cement/i,/бетон|concrete|cement/i,"под бетон"],
 ["travertine",/травертин|travertin/i,/травертин|travertin/i,"травертин"],
 ["wood",/дерев[оауы]|под дерево|доску|planks|wood/i,/дерев|planks|wood/i,"под дерево"]
];
const tokenSku=s=>norm(s).split(" ").map(t=>/\d/.test(t)?t.replace(/[авсенкморху]/g,c=>({а:"a",в:"b",с:"c",е:"e",н:"h",к:"k",м:"m",о:"o",р:"p",х:"x",у:"y"})[c]):t);
const genericName=new Set(["white","black","light","dark","grey","gray","grigio","beige","cream","ivory","matt","marble","concrete","wood","серый","белый","плитка","керамическая"]);
function matchingProducts(q,brand){
 const query=latin(q),codes=new Set(tokenSku(q).filter(x=>/[a-z]/.test(x)&&/\d/.test(x)&&x.length>=3));
 const qt=new Set(query.split(" "));
 const names=state.products.filter(p=>!brand||p.brand===brand).map(p=>{
  const title=latin(p.name),words=title.split(" ").filter(w=>w.length>3&&!genericName.has(w));
  const productCodes=tokenSku(p.name).filter(t=>/[a-z]/.test(t)&&/\d/.test(t)&&t.length>=3);
  const exactCode=productCodes.some(t=>codes.has(t));
  const explicit=title.length>3&&(" "+query+" ").includes(" "+title+" ");
  const part=words.filter(w=>qt.has(w)&&!/^(?:ser|bel|bezh|svetl|temn|korichnev|plitk|keramichesk)/.test(w));
  return {p,score:(exactCode?(productCodes.length===1?130:100):0)+(explicit?40:0)+part.length*5}
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
 if(names[0]?.score>=40)return names.filter(x=>x.score===names[0].score).slice(0,6).map(x=>x.p);
 return names.slice(0,6).map(x=>x.p)
}
function tileFormat(raw,q){
 const m=String(raw).toLowerCase().replace(/,/g,".").match(/(\d{2,4})\s*(?:на|х|×|x|\*)\s*(\d{2,4})\s*(мм|см)?/);
 if(!m)return null;let a=+m[1],b=+m[2];
 if(m[3]==="см"){a*=10;b*=10}
 else if(!m[3]&&a<100&&b<100){if(!/формат|размер плитк|плитк/.test(q))return null;a*=10;b*=10}
 return a>=100&&b>=100&&a<=4000&&b<=4000?[a,b].sort((x,y)=>x-y).join("x"):null
}
function preferences(q,raw){
 let tone=toneRules.find(x=>x[1].test(q));
 const relative=/посветл|потемн|светлее|темнее|более светл|более темн/.test(q);
 const brightness=/(?:^| )(?:светл[а-я]*|посветл[а-я]*|light)(?: |$)/.test(q)?"light":/(?:^| )(?:темн[а-я]*|потемн[а-я]*|dark)(?: |$)/.test(q)?"dark":null;
 if(relative&&tone&&(tone[0]==="light"||tone[0]==="dark"))tone=null;
 const style=styleRules.find(x=>x[1].test(q));
 const finish=/матов|(?:^| )matt(?: |$)/.test(q)?"matte":/без глянц|не глянц|не полирован/.test(q)?"nonGlossy":/полирован|глянц/.test(q)?"polished":null;
 const fmt=tileFormat(raw,q);
 return { ...(tone?{tone:tone[0]}:{}), ...(brightness&&(relative||tone&&tone[0]!=="light"&&tone[0]!=="dark")?{brightness}:{}), ...(style?{style:style[0]}:{}), ...(finish?{finish}:{}), ...(fmt?{format:fmt}:{}), ...(brandOf(q)?{brand:brandOf(q)}:{}) }
}
function preferenceLabel(p){
 const a=[];if(p.tone)a.push(toneRules.find(x=>x[0]===p.tone)?.[3]);if(p.brightness)a.push(p.brightness==="light"?"светлый оттенок":"тёмный оттенок");if(p.style)a.push(styleRules.find(x=>x[0]===p.style)?.[3]);if(p.finish)a.push(p.finish==="matte"?"с матовым обозначением":p.finish==="nonGlossy"?"без подтверждённого глянца":"с полированной поверхностью в данных");if(p.format)a.push(p.format.replace("x"," × ")+" мм");if(p.brand)a.push(p.brand);return a.filter(Boolean).join(", ")
}
// The current catalogue contains finish/format, but no confirmed use class.
// A matt label can conflict with the finish field. Rank visual choices, never
// assert that a tile is certified for a floor, wet area, or a wall.
const offerSeen={floor:new Set(),wall:new Set(),general:new Set()};
const offerSkipped={floor:new Set(),wall:new Set(),general:new Set()};
function offerBucket(target){return target==="floor"?"floor":target==="wall"?"wall":"general"}
function priorOffers(target,extra=new Set(),cross=true){
 const key=offerBucket(target),out=new Set(extra);
 for(const v of offerSeen[key])out.add(v);
 if(cross&&key!=="general")for(const k of ["floor","wall","general"])if(k!==key)for(const v of offerSeen[k])out.add(v);
 return out
}
function finishEvidence(x){
 const label=/(?:^| )(?:matt|matte|матов[а-я]*)(?: |$)/.test(norm(x.name)),meta=norm(x.surface);
 return {matte:/матов/.test(meta),polished:/полирован/.test(meta),conflict:label&&/полирован/.test(meta)}
}
function collectionFamily(x){
 const words=norm(x.name).split(" ").filter(t=>!/[0-9]/.test(t)&&!genericName.has(t)&&!/^(?:matt|matte|texture|light|dark|beige|white|grey|gray|сер[а-я]*|беж[а-я]*|светл[а-я]*|темн[а-я]*|кофейн[а-я]*|полирован[а-я]*)$/.test(t));
 return x.brand+"|"+(words[0]||norm(x.name))
}
function eligibleProducts(p={},excluded=new Set()){
 return state.products.filter(x=>{
  if(excluded.has(productKey(x)))return false;
  const name=norm(x.name),fmt=parseFormat(x),finish=finishEvidence(x);
  if(p.brand&&x.brand!==p.brand||p.excludeBrand&&x.brand===p.excludeBrand)return false;
  if(p.tone&&!toneRules.find(y=>y[0]===p.tone)?.[2].test(name))return false;
  if(p.brightness&&!toneRules.find(y=>y[0]===p.brightness)?.[2].test(name))return false;
  if(p.style&&!styleRules.find(y=>y[0]===p.style)?.[2].test(name))return false;
  if(p.finish==="matte"&&!finish.matte)return false;
  if(p.finish==="polished"&&!finish.polished)return false;
  if(p.finish==="nonGlossy"&&(!finish.matte||finish.conflict))return false;
  if(p.format&&(!fmt||[fmt.a,fmt.b].sort((a,b)=>a-b).join("x")!==p.format))return false;
  return true
 })
}
function surfaceScore(x,target){
 const f=finishEvidence(x),fmt=parseFormat(x),rect=fmt&&fmt.a!==fmt.b;
 const floorTone=dlg.preferences.floor.tone, floorName=norm(state.selected.floor?.name),quietFloor=["beige","white","light","grey"].includes(floorTone)||toneRules.slice(0,3).some(y=>y[2].test(floorName));
 const quietWall=target==="wall"&&quietFloor&&toneRules.slice(0,3).some(y=>y[2].test(norm(x.name)))?9:0;
 return quietWall+(x.surface_photo?12:0)+(target==="floor"?(f.matte?24:0)+(rect?0:2):target==="wall"?(f.polished?14:0)+(rect?6:0):0)
}
function variedProducts(pool,target,limit=5){
 const sorted=[...pool].sort((a,b)=>surfaceScore(b,target)-surfaceScore(a,target));
 const result=[],families=new Set(),brands=new Set();
 // Diversify after surface ranking: distinct families first, using another
 // brand when its evidence score is comparable. Never substitute constraints.
 while(result.length<limit){
  const avail=sorted.filter(x=>!result.includes(x)&&!families.has(collectionFamily(x)));
  if(!avail.length)break;
  const best=surfaceScore(avail[0],target);
  const x=avail.find(x=>!brands.has(x.brand)&&surfaceScore(x,target)>=best-8)||avail[0];
  result.push(x);families.add(collectionFamily(x));brands.add(x.brand)
 }
 for(const x of sorted){if(result.length>=limit)break;if(!result.includes(x))result.push(x)}
 return result
}
function recommended(p={},excluded=new Set(),target=null){return variedProducts(filterBudgetPool(eligibleProducts(p,excluded),target),target,5)}
function starterProducts(pref={},excluded=new Set(),target=null){
 const pool=filterBudgetPool(eligibleProducts(pref,excluded),target),photo=pool.filter(x=>x.surface_photo&&!x.surface_photo_approximate&&parseFormat(x));
 // For a floor, the matt designation is only a visual preference. If a
 // photographed candidate has contradictory finish metadata, say so in text.
 return variedProducts(photo.length>=3?photo:pool,target,3)
}
function consultStarter(intro,target=null,pref={},excluded=new Set()){
 const combined=priorOffers(target,excluded);
 const items=starterProducts(pref,combined,target);
 showRecommendations(items,intro,target,pref,{starter:true,excluded:combined});
}
function recommendationContext(target,pref,starter=false,items=[]){
 const conflict=items.some(x=>finishEvidence(x).conflict);
 const facts=conflict?"У отдельных позиций обозначение matt в названии расходится с полем поверхности каталога. Финиш уточним. ":"";
 if(target==="floor")return facts+(state.roomName==="ванной"?"Для мокрого пола класс противоскольжения не подтверждён; его и пригодность проверит менеджер. ":"Это визуальный подбор пола; пригодность и класс противоскольжения не подтверждены. ");
 if(target==="wall")return facts+"Это визуальные варианты для стен; пригодность к монтажу подтверждает менеджер. ";
 return facts+(pref.finish?"Тип поверхности уточнит менеджер. ":"")
}
function recommendationReason(p,target){
 const evidence=finishEvidence(p),format=parseFormat(p),reasons=[];
 if(p.surface_photo_approximate)reasons.push("ориентировочная фотография с исправленной перспективой; точное лицо не подтверждено");else if(p.surface_photo)reasons.push("есть отдельное фото фактуры для сравнения; число лиц проверю при примерке");else reasons.push("фото самой поверхности пока не подтверждено");
 if(evidence.conflict)reasons.push("обозначение matt расходится с данными поверхности");
 else if(evidence.matte)reasons.push("матовая поверхность по проверенному источнику");
 else if(evidence.polished)reasons.push("полированная поверхность по каталогу");
 if(format)reasons.push(format.a===format.b?"квадратный формат для сравнения раскладки":"прямоугольный формат для другого рисунка швов");
 return reasons.join("; ")
}
function showRecommendations(items,intro,target=null,pref={},options={}){
 clearBrowseHint();dlg.nextAction=null;dlg.starterOffer=Boolean(options.starter);state.shortlist=items.slice(0,5);const bucket=offerSeen[offerBucket(target)];for(const p of state.shortlist)bucket.add(productKey(p));dlg.shortlistSurface=target;dlg.pendingChoice=null;dlg.awaiting="choice";dlg.consultation={kind:"shortlist",products:[...state.shortlist],surface:target,field:null,pref:{...pref}};
 if(target==="floor"||target==="wall"){const retained=state.buyerJourney?buyerRetainedOffers(target):[];state.buyerOffer={kind:"alternatives",items:state.shortlist.slice(0,2).map(p=>({surface:target,product:p,reason:buyerOfferReason(p,target)})),retained}};
 if(!state.shortlist.length){state.catalogFocus=[];$("catalogSearch").value="";$("brandSelect").value="all";renderProducts();switchTo("catalogSection");reply(intro+(pref.finish?" Больше нет вариантов с подтверждённым типом поверхности по этим условиям. Остальные нужно сверить с источником.":" Новых точных вариантов с этими условиями больше нет.")+" Можем изменить оттенок или формат, либо вернуться к уже показанным.");return}
 const names=state.shortlist.map((p,i)=>(i+1)+". "+p.brand+" · "+p.name+" ("+(p.format||"формат уточняется")+")"+(options.budgetPrice&&window.MariaRetail?.priceInfo(p)?"; "+window.MariaRetail.priceInfo(p).label:"")+" — "+recommendationReason(p,target)+".");
 const warning=recommendationContext(target,pref,options.starter,state.shortlist);
 const next=target?"Какой вариант примерим "+surfaceAction(target)+"? Можно назвать номер или попросить другой оттенок." :(state.roomName?"С чего начнём для "+state.roomName+": пол или стены? Какой оттенок вам ближе — светлый, серый или бежевый?":"Для какой комнаты подбираем? Начнём с пола или стен? Можно назвать оттенок или размер.");
 const toneOfName=p=>{
  const n=norm(p.name);
  const labels=[[/крем|(?:^| )cream(?: |$)/,"кремовый"],[/беж|(?:^| )beige(?: |$)/,"бежевый"],[/бел|(?:^| )(?:white|bianco)(?: |$)/,"белый"],[/сер[а-я]*|(?:^| )(?:grey|gray|grigio)(?: |$)/,"серый"],[/черн|(?:^| )(?:black|nero)(?: |$)/,"чёрный"],[/кофейн|(?:^| )coffee(?: |$)/,"кофейный"],[/син[а-я]*|(?:^| )blue(?: |$)/,"синий"],[/розов|(?:^| )pink(?: |$)/,"розовый"],[/зел[а-я]*|(?:^| )green(?: |$)/,"зелёный"],[/светл|(?:^| )light(?: |$)/,"светлый"],[/темн|(?:^| )dark(?: |$)/,"тёмный"]];
  return labels.find(([re])=>re.test(n))?.[1]||null
 };
 reply(intro+"\n"+names.join("\n")+(warning?"\n"+warning.trim():"")+"\n"+next,false);
 // Product names, SKUs and finish discrepancies remain exact in the cards.
 // Russian speech refers to visible card order and literal colour words only.
 const count=state.shortlist.length,one=toneOfName(state.shortlist[0]),two=count>1?toneOfName(state.shortlist[1]):null;
 const isNew=/другие|ещ[её]|ещё не показывала/i.test(intro);
 const greeting=/^Здравствуйте/i.test(intro)?"Здравствуйте! Я Мария. ":"";
 const firstSentence=isNew?"Вот другие коллекции. ":target==="floor"?"Для пола я собрала отдельные варианты. ":target==="wall"?"Для стен — отдельная подборка. ":"Покажу несколько коллекций. ";
 const colours=one&&two&&one!==two?"По названиям первый вариант — "+one+", второй — "+two+". ":one?"Первый вариант по названию — "+one+". ":"";
 const size=pref.format&&state.shortlist[0].format?"Формат — "+state.shortlist[0].format+". ":"";
 const caveat=target==="floor"?(state.roomName==="ванной"?"Пригодность для мокрого пола уточним. ":"Пригодность для пола ещё нужно проверить. "):"";
 const question=target?"Какой "+(count===1?"вариант":"из вариантов")+" примерим "+surfaceAction(target)+"?":"С чего начнём: с пола или стен?";
 const visualEvidence=state.shortlist.slice(0,2).every(p=>p.surface_photo&&!p.surface_photo_approximate)?"У первых вариантов есть фото фактуры. ":"";
 const spoken=greeting+(options.budgetPrice?"Эти позиции укладываются в заданную розничную цену. Наличие и окончательную стоимость уточним у менеджера. ":firstSentence)+colours+size+visualEvidence+caveat+question;
 state.catalogFocus=state.shortlist.map(productKey);$("catalogSearch").value="";$("brandSelect").value="all";state.limit=12;renderProducts();switchTo("catalogSection");showMariaQuickOffer(state.shortlist);
 // A new meaningful offer gets exactly one reuse of the owner-approved muted
 // recording. Cards stay usable; real voice begins after the recording.
 const signature=JSON.stringify([state.roomName,target,Object.entries(pref).sort(),state.catalogFocus]);
 if(signature!==lastOfferMotionSignature){lastOfferMotionSignature=signature;ensureMariaPresence()}
 speak(spoken)
}
function reply(text,withVoice=true){state.lastReply=text;state.lastSpeech="";appendMessage("maria",text);if(withVoice)speak(text)}
function applySpokenDimensions(raw,explicitSurface){
 const s=String(raw).toLowerCase().replace(/,/g,".").replace(/(\d)\s*(?:метров|метра|метр|м)(?=\s|$)/g,"$1");
 const num="(\\d+(?:\\.\\d+)?)",sep="\\s*(?:на|х|×|x|\\*)\\s*";
 const plan=new RegExp("(?:комнат[аыуе]?|помещени[еяи]|размеры?|габариты?|ванн[аяуыое]*|кухн[яие]|гостин[аяойе]*)\\s*(?:размером|размера|площадью|:)?\\s*"+num+sep+num,"i");
 const bare=new RegExp("^\\s*"+num+sep+num+"(?:\\s|$)","i");
 const m=s.match(plan)||((dlg.awaiting==="dimensions"||state.roomName)&&!tileFormat(raw,norm(raw))?s.match(bare):null);
 const length=s.match(new RegExp("длин[ауы]\\s*(?:равна|:)?\\s*"+num,"i")),width=s.match(new RegExp("ширин[ауы]\\s*(?:равна|:)?\\s*"+num,"i"));
 const height=s.match(new RegExp("(?:высот[ауы]|потолк[аиов]*)\\s*(?:потолков|равна|:)?\\s*"+num,"i"));
 const openings=s.match(new RegExp("(?:про[её]м(?:ов|ы|а)?|двери и окна)\\s*(?:площадью|:)?\\s*"+num,"i"));
 const reserve=s.match(new RegExp("запас(?:ом)?\\s*(?:на|:)?\\s*"+num+"\\s*%","i"));
 const direct=s.match(/(?:площад[ьаи]\s*(?:пола|стен)?\s*(?:равна|:)?\s*|(?:на\s+пол|на\s+стены)\s*)?(\d+(?:\.\d+)?)\s*(?:м\s*(?:2|²)|кв\.?\s*м|квадрат[а-я]*)/i);
 const updates=[];let geometry=false;
 if(m){const l=+m[1],w=+m[2];if(l>=.1&&l<=100&&w>=.1&&w<=100){$("length").value=String(l);$("width").value=String(w);state.areaOverrides.floor=state.areaOverrides.wall=null;updates.push("размеры "+l+" × "+w+" м");geometry=true}}
 if(length&&+length[1]>=.1&&+length[1]<=100){$("length").value=String(+length[1]);state.areaOverrides.floor=state.areaOverrides.wall=null;updates.push("длина "+(+length[1])+" м");geometry=true}
 if(width&&+width[1]>=.1&&+width[1]<=100){$("width").value=String(+width[1]);state.areaOverrides.floor=state.areaOverrides.wall=null;updates.push("ширина "+(+width[1])+" м");geometry=true}
 if(height){const h=+height[1];if(h>=.1&&h<=20){$("height").value=String(h);state.areaOverrides.wall=null;updates.push("высота "+h+" м");geometry=true}}
 if(openings){const a=+openings[1];if(a>=0&&a<=10000){$("openings").value=String(a);state.areaOverrides.wall=null;updates.push("проёмы "+a+" м²");geometry=true}}
 if(reserve&&+reserve[1]>=0&&+reserve[1]<=50){$("reserve").value=String(+reserve[1]);updates.push("запас "+(+reserve[1])+"%")}
 if(direct&&!geometry&&(/площад|(?:^| )на пол|(?:^| )на стены/.test(norm(raw))||dlg.awaiting==="dimensions")){
  const where=explicitSurface==="both"?null:explicitSurface||dlg.activeSurface;
  if(!where)return {updates,needsAreaSurface:true};
  const a=+direct[1];if(a>0&&a<=10000){state.areaOverrides[where]=a;updates.push("площадь "+surfaceName(where)+" "+a+" м²")}
 }
 if(updates.length){buyerInvalidateQuote();calculate()}return {updates,needsAreaSurface:false}
}
function calculationReply(prefix="Открыла расчёт. ",surface=null){
 switchTo("calcSection");const approval=buyerDimensionApproval();const c=state.buyerJourney&&!approval?calculate():recordViewedEstimate(),d=c.dimensions;
 const details=[...(surface!=="wall"?["пол "+formatNumber(d.floor)+" м²"+(c.floor?" — "+c.floor.pieces+" шт."+ (c.floor.packages!==null?", "+c.floor.packages+" уп":""):"")]:[]),...(surface!=="floor"?["стены "+formatNumber(d.wall)+" м²"+(c.wall?" — "+c.wall.pieces+" шт."+(c.wall.packages!==null?", "+c.wall.packages+" уп.":""):"")]:[])];
 dlg.awaiting="dimensions";dlg.consultation={kind:"estimate",products:[],surface,field:null};
 const chosen=Boolean(state.selected.floor||state.selected.wall);
 if(state.buyerJourney&&!approval){dlg.nextAction=null;reply(prefix+"Сейчас расчёт предварительный: "+details.join("; ")+". Запас "+d.reserve+"%. Уточните длину, ширину, высоту и проёмы или подтвердите показанные размеры как примерные.");return}
 dlg.nextAction=chosen?"quote":null;
 reply(prefix+(approval?.provisional?"По предварительным размерам: ":"По текущим данным: ")+details.join("; ")+". Запас "+d.reserve+"%. "+(chosen?"Количество рассчитано для выбранных коллекций, по подтверждённому формату. Подготовить запрос менеджеру на цену и наличие?":"Выберите коллекцию для расчёта штук и упаковок. Могу отдельно подобрать пол и стены.")+" Можно уточнить размеры комнаты или площадь поверхности.")
}
function ordinal(raw,q){
 if(/\d\s*(?:м[²2]|кв|квадрат|см|мм|метр|[.,]\d)|(?:на|х|×|x)\s*\d/.test(raw.toLowerCase()))return null;
 const m=q.match(/^(?:(?:я |нет )?(?:выбираю|выбери|бери|беру|возьмем|возьми|покажи|вариант|номер|давай|лучше)\s+)?([1-5]|один|два|три|четыре|пять|перв[а-я]*|втор[а-я]*|трет[а-я]*|четверт[а-я]*|пят[а-я]*)(?:\s+(?:вариант|коллекци[яю]|плитк[ау]))?(?:\s+на\s+(?:пол|стен[а-я]*))?$/);
 if(!m)return null;const v=m[1];return /^\d$/.test(v)?+v:/^(один|перв)/.test(v)?1:/^(два|втор)/.test(v)?2:/^(три|трет)/.test(v)?3:/^(четыре|четверт)/.test(v)?4:5
}
function chooseReference(p,target){
 if(!p){reply("В предыдущем списке нет такого варианта. Выберите один из показанных номеров.");return}
 if(!target||target==="both"){dlg.pendingChoice=p;dlg.awaiting="surface";reply("Вы выбрали "+p.brand+" «"+p.name+"». Применить на пол или стены?");return}
 selectTile(p,target)
}
// Grounded follow-up consultation. It never writes a selection or sends a lead.
// Every answer comes from the same catalogue and deterministic calculator as the UI.
const distinctProducts=items=>[...new Map(items.filter(Boolean).map(p=>[productKey(p),p])).values()];
const productLabel=p=>p.brand+" «"+p.name+"»";
function explicitConsultationProducts(q){
 const words=latin(q),qs=new Set(tokenSku(q));
 const full=state.products.filter(p=>latin(p.name).length>3&&!genericName.has(latin(p.name))&&(" "+words+" ").includes(" "+latin(p.name)+" "));
 // Longest exact name wins over contained names, e.g. a composite SKU.
 const exact=full.filter(p=>!full.some(x=>x!==p&&latin(x.name).length>latin(p.name).length&&(" "+latin(x.name)+" ").includes(" "+latin(p.name)+" ")));
 const matches=state.products.filter(p=>{const codes=tokenSku(p.name).filter(x=>/[a-z]/.test(x)&&/\d/.test(x)&&x.length>=3);return codes.length===1&&qs.has(codes[0])});
 return distinctProducts([...exact,...matches]);
}
function consultationOrdinals(q){
 const words=[...q.matchAll(/(?:^| )(перв[а-я]*|втор[а-я]*|трет[а-я]*|четверт[а-я]*|пят[а-я]*|[1-5])(?= |$)/g)].map(m=>m[1]);
 return [...new Set(words.map(v=>/^[1-5]$/.test(v)?+v:/^перв/.test(v)?1:/^втор/.test(v)?2:/^трет/.test(v)?3:/^четверт/.test(v)?4:5))];
}
function consultationReference(q,surface,comparison=false){
 const named=explicitConsultationProducts(q);if(named.length)return {items:named,explicit:true,basis:named};
 if(!/\d\s*(?:мм|см|м2|м²|метр|процент|шт|упаков)/.test(q)){
  const ords=consultationOrdinals(q);
  if(ords.length){const list=dlg.consultation?.kind==="comparison"?dlg.consultation.products:dlg.consultation?.kind==="fact"?dlg.consultation.referenceList:(state.shortlist.length?state.shortlist:state.buyerJourney?(state.buyerOffer?.items||[]).map(x=>x.product):[]);return {items:ords.map(i=>list?.[i-1]).filter(Boolean),explicit:true,basis:list||[],invalid:ords.some(i=>!list?.[i-1])}}
 }
 if(surface==="both")return {items:distinctProducts([state.selected.floor,state.selected.wall]),explicit:true};
 if(surface&&state.selected[surface])return {items:[state.selected[surface]],explicit:true};
 if(comparison){
  const last=dlg.consultation;
  if(last?.kind==="comparison"&&last.products.length>1)return {items:last.products,explicit:false,basis:last.products};
  if(last?.kind==="fact"&&last.referenceList?.length>1)return {items:last.referenceList,explicit:false,basis:last.referenceList};
  if(dlg.awaiting==="choice"&&state.shortlist.length)return {items:[...state.shortlist],explicit:false};
  return {items:distinctProducts([state.selected.floor,state.selected.wall]),explicit:false};
 }
 const last=dlg.consultation;
 if(last?.kind==="fact"||last?.kind==="selected")return {items:last.products,explicit:false,basis:last.referenceList||last.products};
 if(dlg.pendingChoice)return {items:[dlg.pendingChoice],explicit:false};
 if(dlg.awaiting==="choice")return {items:[...state.shortlist],explicit:false};
 if(dlg.activeSurface&&state.selected[dlg.activeSurface])return {items:[state.selected[dlg.activeSurface]],explicit:false};
 const selected=distinctProducts([state.selected.floor,state.selected.wall]);
 return {items:selected.length?selected:dlg.lastProduct?[dlg.lastProduct]:[],explicit:false};
}
const spokenFact=(p,k)=>{
 if(k==="thickness"){const c=p.thickness_conflict;if(c&&Number.isFinite(c.supplier_mm)&&Number.isFinite(c.manufacturer_mm))return c.supplier_mm+" мм по карточке поставщика, "+c.manufacturer_mm+" мм по заводскому прайсу; толщину конкретной партии нужно подтвердить";return Number.isFinite(Number(p.thickness_mm))&&Number(p.thickness_mm)>0?p.thickness_mm+" мм":"толщина не указана";}
 if(k==="format")return p.format||"формат не указан";
 if(k==="surface")return p.surface||"тип поверхности не подтверждён";
 if(k==="pack")return Number.isInteger(Number(p.pack_pieces))&&Number(p.pack_pieces)>0?p.pack_pieces+" шт. в упаковке":"фасовка не указана";
 if(k==="photo")return p.surface_photo_approximate?"есть только ориентировочный фрагмент фото с исправленной перспективой; точное заводское лицо не подтверждено":p.surface_photo?"есть подтверждённое отдельное фото поверхности":"подтверждённого фото поверхности нет";
 return "";
};
function consultationField(q,raw){
 if(/толщин|толстая|тонкая|толще|тоньше/.test(q))return "thickness";
 if(/формат|размер[а-я]* плитк|(?:^| )размер[а-я]*$/.test(q)&&(/\?|како[йея]|у какой|у нее|у него|у втор|у перв|расскаж|какие/.test(q+" "+raw)))return "format";
 if(/поверхност|матов|полирован|глянц/.test(q)&&(/\?|како[йея]|у нее|у него|у втор|у перв|какая/.test(q+" "+raw)))return "surface";
 if(/сколько.*(?:в короб|в упаков)|(?:в коробке|в упаковке).*(?:сколько|штук)|фасовк/.test(q))return "pack";
 if(/фотографи[яию].*поверхност|фактур[а-я]* (?:есть|подтвержд)|есть.*фото|фото.*есть/.test(q))return "photo";
 if(/характеристик|расскажи о (?:ней|нем|плитк)|что за плитк/.test(q))return "all";
 return null;
}
// Budget is the customer's preference, not an observed catalogue price.
function statedBudget(raw,q){
 const m=String(raw).match(/(?:до|не\s+дороже|бюджет\s*[:–-]?\s*(?:до\s+)?|максимум|не\s+больше)\s*(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d{2,7})(?:[,.](\d{1,2}))?\s*(?:₽|руб(?:лей|ля|\.)?)(?:\s*(?:за|\/|на)\s*(?:м[²2]|кв\.?\s*м|квадратный\s+метр))?/iu);
 if(!m)return null;
 const amount=Number(m[1].replace(/\s/g,"")+(m[2]?"."+m[2]:""));
 if(!Number.isFinite(amount)||amount<=0||amount>1e7)return null;
 const perArea=/(?:за|\/|на)\s*(?:м[²2]|кв\.?\s*м|квадратный\s+метр)/iu.test(m[0]);
 const total=/(?:общий бюджет|на все|весь бюджет|за все|всего|на всю)/.test(q);
 return {amount,unit:perArea?"area":total?"total":null}
}
function budgetText(b){return formatNumber(b.amount,b.amount%1?2:0)+" ₽"+(b.unit==="area"?"/м²":b.unit==="total"?" всего":" (единица не уточнена)")}

// Exact dated price per m²; no stock or final-price promise.
function budgetCap(target){
 const b=(target==="floor"||target==="wall"?dlg.budgets?.[target]:null)||dlg.budgets?.general;
 return b?.unit==="area"&&Number.isFinite(b.amount)&&b.amount>0?BigInt(Math.round(b.amount*100)):null;
}
function filterBudgetPool(pool,target,cap=budgetCap(target)){
 if(cap===null)return pool;
 const safe=target==="floor"?pool.filter(p=>!/керамическая плитка/i.test(p.name)):pool;
 return window.MariaRetail?.budgetCandidates?.(safe,cap)||[];
}
function showBudgetOptions(q,raw,surface,cap,relative=false){
 const where=surface==="both"?null:surface||dlg.activeSurface;
 if(where!=="floor"&&where!=="wall"){reply("Для какой поверхности подобрать варианты в пределах бюджета: для пола или стен?");return true}
 if(typeof cap!=="bigint"||cap<=0n){reply("Уточните комфортную цену за квадратный метр. Сравню опубликованные розничные цены.");return true}
 if(!window.MariaRetail?.budgetCandidates||!window.MariaRetail?.rub){reply("Розничные цены сейчас недоступны. Сохраню бюджет, но не стану предлагать непроверенные цены.");return true}
 const current={...(dlg.preferences[where]||{}),...preferences(q,raw)};
 const excluded=priorOffers(where);
 if(state.selected[where])excluded.add(productKey(state.selected[where]));
 const opposite=where==="floor"?"wall":"floor";if(state.selected[opposite])excluded.add(productKey(state.selected[opposite]));
 const pool=filterBudgetPool(eligibleProducts(current,excluded),where,cap),fresh=variedProducts(pool,where,5);
 if(!fresh.length){reply("По этим условиям новых вариантов в пределах "+window.MariaRetail.rub(cap)+"/м² с подтверждённой розничной ценой не нашла. Могу сохранить выбранные материалы и показать ранее рассмотренные позиции или уточнить условия.");return true}
 dlg.activeSurface=where;dlg.preferences[where]=current;
 showRecommendations(fresh,(relative?"Нашла более доступные варианты":"В пределах бюджета по розничным ценам сайта от 30.12.2026")+" (до "+window.MariaRetail.rub(cap)+"/м²). Наличие и окончательную цену подтвердит менеджер:",where,current,{budgetPrice:true});return true;
}
function budgetReply(q,raw,surface){
 const budget=statedBudget(raw,q),key=surface&&surface!=="both"?surface:"general";
 if(budget){
  dlg.budgets={...(dlg.budgets||{}),[key]:budget};dlg.budgetPending=budget.unit?null:key;
  if(budget.unit==="area"&&surface!=="both"&&(surface||dlg.activeSurface))return showBudgetOptions(q,raw,surface,BigInt(Math.round(budget.amount*100)));
  reply("Запомнила "+(key==="general"?"ваш бюджет":"бюджет для "+surfaceName(key))+": до "+budgetText(budget)+". "+(budget.unit?"":"Это за квадратный метр или за весь заказ? ")+"Сравним с розничным ориентиром сайта, а действующую цену подтвердит менеджер. Сохраню ограничение для запроса.");return true
 }
 if(dlg.budgetPending&&/^(?:(?:это |да )?за |на )?(?:м2|м|квадратный метр|квадрат|метр|весь заказ|все|всю плитку|всего)$/.test(q)){
  const key=dlg.budgetPending,b=dlg.budgets?.[key];if(!b)return false;
  b.unit=/весь|все|всю|всего/.test(q)?"total":"area";dlg.budgetPending=null;
  if(b.unit==="area"&&(key!=="general"||dlg.activeSurface))return showBudgetOptions(q,raw,key==="general"?null:key,BigInt(Math.round(b.amount*100)));
  reply("Поняла: до "+budgetText(b)+". Сохраню это ограничение для запроса менеджеру. Сейчас точную цену подтвердить не могу.");return true
 }
 if(/^(?:дорого|слишком дорого|подешевле|дешевле|можно дешевле|есть подешевле|а подешевле|а дешевле)(?: |$)/.test(q)&&!/перв|втор|трет|четверт|пят/.test(q)){
  const where=surface==="both"?null:surface||dlg.activeSurface||null;
  const cap=budgetCap(where),item=(where&&state.selected[where])||dlg.lastProduct;
  const ref=(where&&item)?window.MariaRetail?.unitPriceMinor?.(item):null;
  if(where&&(cap!==null||typeof ref==="bigint")){const bound=typeof ref==="bigint"?(cap===null||ref-1n<cap?ref-1n:cap):cap;return showBudgetOptions(q,raw,where,bound,true)}
  const b=dlg.budgets?.[key]||dlg.budgets?.general;
  reply((b?"Помню ограничение: до "+budgetText(b)+". ":"Какой бюджет за квадратный метр вам комфортен? ")+"Могу сравнить розничные цены сайта от 30.12.2026, но действующую цену, наличие и особые условия уточнит менеджер. Предложу варианты после проверки.");return true
 }
 return false
}
// Grounded seller advice for a natural follow-up about an already visible shortlist.
// This is a deterministic catalogue fallback, not an external model or product action.
function shortlistAdvice(q,raw,surface,target){
 if(dlg.awaiting!=="choice"||dlg.consultation?.kind!=="shortlist"||!state.shortlist?.length)return false;
 const request=/^(?:(?:а|ну|так)\s+)*(?:что(?: бы ты| ты| вы)? (?:посоветовал[а-я]*|посоветуешь|порекомендуешь|порекомендуете|выбрала|выбрал|выбрали)|что (?:лучше|выбрать|взять)|ка(?:кой|кая|кое|кую) (?:из (?:них|этих вариантов|показанных вариантов) )?(?:вариант |плитку |коллекцию )?(?:лучше|взять|выбрать|посоветуешь|порекомендуешь)|ка(?:кой|кая|кое|кую) (?:вариант |плитку |коллекцию )?(?:(?:ты|вы) )?(?:бы )?(?:(?:ты|вы) )?выбрал[а-я]*|что бы (?:ты|вы) (?:взял[а-я]*|выбрал[а-я]*))(?: |$)/.test(q);
 if(!request||/сравн|друг[а-я]*|цен[ауые]|стоим|налич|достав|дороже|дешевле|противоскольж|безопас|(?:^| )r(?:9|10|11|12)(?: |$)/.test(q))return false;
 if(Object.keys(preferences(q,raw)).length||consultationOrdinals(q).length||explicitConsultationProducts(q).length)return false;
 // A request for another surface must return to the normal separate-surface route,
 // never apply or recommend the old wall shortlist for the floor (or vice versa).
 const where=dlg.shortlistSurface||null;
 if(surface&&(surface==="both"||where!==surface))return false;
 if(target&&where&&target!==where)return false;
 const pref=dlg.consultation.pref||{},items=state.shortlist;
 const ranked=items.map((p,i)=>{
  const f=finishEvidence(p),fmt=parseFormat(p),exact=Boolean(p.surface_photo&&!p.surface_photo_approximate);
  const actualMatte=!f.conflict&&/матов/.test(norm(p.surface));
  const actualPolished=!f.conflict&&f.polished;
  const desired=pref.finish==="matte"||pref.finish==="nonGlossy"?actualMatte:pref.finish==="polished"?actualPolished:false;
  const score=(exact?8:p.surface_photo_approximate?1:0)+(desired?4:0)+(where==="floor"&&actualMatte?2:0)+(fmt?1:0);
  return {p,i,score,exact,fmt,actualMatte,actualPolished,desired};
 }).sort((a,b)=>b.score-a.score||a.i-b.i);
 const {p,i,exact,fmt,actualMatte,actualPolished,desired}=ranked[0];
 const reasons=[];
 if(exact)reasons.push("есть подтверждённое фото самой плитки, поэтому можно сразу сравнить рисунок в комнате");
 else if(p.surface_photo_approximate)reasons.push("есть ориентировочное фото, но цвет и фактура в нём могут отличаться");
 else reasons.push("точное фото фактуры не подтверждено, поэтому примерка будет схематичной");
 if(actualMatte&&(where==="floor"||desired))reasons.push("в каталоге указана матовая поверхность");
 else if(actualPolished&&desired)reasons.push("в каталоге указана полированная поверхность, как вы просили");
 if(fmt&&pref.format)reasons.push("формат соответствует заданному размеру");
 const reason=reasons.join("; ");
 const caveat=where==="floor"?" Для пола техническую пригодность, особенно во влажной зоне, нужно подтвердить отдельно.":"";
 const ordinalWords=["первого","второго","третьего","четвёртого","пятого"];
 const first="Для первой примерки я бы начала с ";
 const action="Примерим этот вариант или сравним с другим номером?";
 // Preserve visible order, consultation context and selection. Merely advising
 // does not select a product, create a quote, or send an external request.
 reply(first+"варианта №"+(i+1)+": "+productLabel(p)+". Здесь "+reason+"."+caveat+" "+action,false);
 speak(first+(ordinalWords[i]||("варианта номер "+(i+1)))+" варианта. Здесь "+reason+"."+caveat+" "+action);
 return true
}

// Customer-visible, evidence-bound pair: offers are not selected materials.
// Each action carries the exact product key AND the intended surface.
function buyerOfferReason(p,surface){
 const name=norm(p.name),f=finishEvidence(p),fmt=parseFormat(p);
 const tone=[["white","белый"],["beige","бежевый"],["grey","серый"],["light","светлый"]].find(([k])=>toneRules.find(r=>r[0]===k)?.[2].test(name))?.[1];
 const living=state.roomName==="гостиной";
 const title=tone?tone[0].toUpperCase()+tone.slice(1)+" тон по названию":"Фактура";
 const base=surface==="floor"?title+(living&&fmt&&fmt.a*fmt.b>=720000?": спокойная основа крупного формата. ":": спокойная основа. "):title+(living?": мягкое сочетание. ":": визуальный контраст. ");
 const finish=f.conflict?"Финиш уточним.":f.polished?"Полированная по каталогу.":f.matte?"Матовая поверхность по проверенному источнику.":"";
 return (p.surface_photo&&!p.surface_photo_approximate?"":"Точная фактура не подтверждена. ")+base+finish;
}
function buyerPhotoCandidates(surface,blocked=new Set(),limit=1,includePreviouslySeen=false){
 const pref=dlg.preferences[surface]||{},excluded=includePreviouslySeen?new Set(blocked):priorOffers(surface,blocked);
 const pool=filterBudgetPool(eligibleProducts(pref,excluded),surface).filter(p=>p.surface_photo&&!p.surface_photo_approximate&&parseFormat(p));
 const rank=p=>{
  const n=norm(p.name),f=finishEvidence(p),fmt=parseFormat(p);
  const beige=toneRules[0][2].test(n),grey=toneRules[1][2].test(n),white=toneRules[2][2].test(n),light=toneRules[4][2].test(n);
  const living=state.roomName==="гостиной",area=fmt.a*fmt.b,rect=fmt.a!==fmt.b;
  // Stylistic preference by room, not a claim of technical suitability.
  if(surface==="floor")return (living?(grey?28:beige?21:light?10:0)+(rect?18:0)+(area>=720000?8:0):(beige?28:grey?16:light?8:0)+(rect?0:14))+(f.matte&&!f.conflict?30:f.matte?5:0);
  return living?(beige?30:light?24:white?15:grey?8:0)+(rect?8:0)+(area>=720000?6:0):(white?30:light?22:beige?12:grey?5:0)+(rect?8:0)
 };
 const sorted=[...pool].sort((a,b)=>rank(b)-rank(a));
 const result=[],families=new Set();
 for(const p of sorted){if(families.has(collectionFamily(p)))continue;families.add(collectionFamily(p));result.push(p);if(result.length>=limit)break}
 return result
}
function buyerRetainedOffers(surface){
 const plan=state.buyerOffer;return [...new Map([...(plan?.items||[]),...(plan?.retained||[])].filter(x=>x.surface!==surface&&!state.selected[x.surface]).map(x=>[x.surface+"|"+productKey(x.product),x])).values()]
}
function buyerOpenRoom(room){
 if(!state.products.length||!demoRooms[room])return;
 state.userEngaged=true;salesEvent("consultation_started");hideMariaQuickOffer();
 const nextRoom=demoRooms[room].gen;if(state.roomName!==nextRoom){state.buyerDimensionConsent=null;$("quoteSection").hidden=true}
 state.buyerJourney=true;state.buyerOfferConsent=null;dlg.nextAction=null;dlg.guidedFollowup=null;dlg.activeSurface=null;dlg.shortlistSurface=null;dlg.consultation=null;dlg.pendingChoice=null;dlg.awaiting=null;dlg.starterOffer=false;state.shortlist=[];state.catalogFocus=null;$("catalogSearch").value="";$("brandSelect").value="all";state.limit=12;renderProducts();$("demo"+demoRooms[room].cap).click();
 const blocked=new Set([state.selected.floor,state.selected.wall].filter(Boolean).map(productKey)),items=[];
 for(const surface of ["floor","wall"]){
  if(state.selected[surface])continue;
  // Opening a room is not a request for another unseen product. If the
  // exact preference pool is exhausted, explicitly revisit a previously
  // shown matching photo rather than silently leave one surface empty.
  let p=buyerPhotoCandidates(surface,blocked,1)[0],revisited=false;
  if(!p){p=buyerPhotoCandidates(surface,blocked,1,true)[0];revisited=Boolean(p)}
  if(!p)continue;
  blocked.add(productKey(p));offerSeen[offerBucket(surface)].add(productKey(p));items.push({surface,product:p,revisited,reason:(revisited?"Этот подходящий вариант уже показывала. Новых совпадений с вашими условиями пока нет. ":"")+buyerOfferReason(p,surface)});
 }
 state.buyerOffer={kind:"pair",items};
 const prefix="Для "+demoRooms[room].gen;
 const revisitedSurfaces=items.filter(x=>x.revisited).map(x=>x.surface==="floor"?"пола":"стен");
 const revisited=revisitedSurfaces.length>0;
 const text=items.length?prefix+" предлагаю "+items.map(x=>(x.surface==="floor"?"на пол ":"на стены ")+x.product.brand+" «"+x.product.name+"»").join("; ")+". "+(revisited?"Для "+revisitedSurfaces.join(" и ")+" новых точных совпадений пока нет; повторно показываю ранее рассмотренные варианты. ":"")+(items.some(x=>x.surface==="floor")?"Пригодность для пола и противоскольжение подтвердит менеджер. ":"")+"Нажмите на любой вариант, чтобы примерить.":state.selected.floor&&state.selected.wall?"Все выбранные материалы сохранены. Можно перейти к расчёту или посмотреть другие варианты.":"С текущими условиями больше нет вариантов с подтверждёнными фото. Измените оттенок или откройте каталог.";
 reply(text,false);
 speak(items.length?prefix+" предлагаю "+(items.length===2?"сравнить два разных материала: один для пола, другой для стен. ":"вариант для оставшейся поверхности. ")+(revisited?"Ранее показанный вариант можно примерить здесь. ":"")+"Посмотрите фотографии и нажмите «Примерить». "+(items.some(x=>x.surface==="floor")?"Пригодность для пола уточним.":""):state.selected.floor&&state.selected.wall?"Выбранные материалы сохранены. Можем перейти к расчёту.":"Измените условия подбора или откройте каталог.");
 if(state.selected.floor&&state.selected.wall)switchTo("roomSection");
}
function buyerMore(surface){
 if(!state.products.length||!["floor","wall"].includes(surface))return;
 state.userEngaged=true;state.buyerOfferConsent=null;const blocked=new Set([state.selected.floor,state.selected.wall].filter(Boolean).map(productKey));
 const retained=[...new Map([...(state.buyerOffer?.items||[]),...(state.buyerOffer?.retained||[])].filter(x=>x.surface!==surface&&!state.selected[x.surface]).map(x=>[x.surface+"|"+productKey(x.product),x])).values()];
 const items=buyerPhotoCandidates(surface,blocked,2);
 showRecommendations(items,"Посмотрим другие варианты для "+surfaceName(surface)+".",surface,dlg.preferences[surface]||{});
 if(!items.length)state.buyerOffer={kind:"alternatives",items:[]};
 state.buyerOffer.retained=retained;
}
function buyerApplyOffer(surface,key){
 const item=state.buyerOffer?.items?.find(x=>x.surface===surface&&productKey(x.product)===key);
 if(!item||!state.products.some(p=>productKey(p)===key))return false;
 const preserve=[...(state.buyerOffer.items||[]),...(state.buyerOffer.retained||[])];
 const keep=[...new Map(preserve.filter(x=>x.surface!==surface&&productKey(x.product)!==key).map(x=>[x.surface+"|"+productKey(x.product),x])).values()];
 state.buyerOffer={kind:"pair",items:keep};selectTile(item.product,surface);
 return true
}

// Natural buyer corrections use the actual current proposal, not a stale
// catalogue shortlist or the last-selected surface. Ambiguity is resolved
// without changing any material; a new shortlist is only a proposal.
function guidedMaterialFollowup(q,raw,surface,pref,savedNext,price,quantity,relax){
 if(!state.buyerJourney||price||quantity||surface==="both")return false;
 const old=dlg.guidedFollowup;
 const pending=old?.reply===state.lastReply?old:null;
 if(old&&!pending)dlg.guidedFollowup=null;
 const formatQuestion=/друг[а-я]*\s+(?:размер|формат)|(?:крупнее|мельче|поменьше|побольше)/.test(q)&&!pref.format;
 const reject=/не нравится|не этот|не эта|не эту|не такое|друг[а-я]*\s+(?:вариант|коллекци|цвет|оттенок)|еще вариант|покажи еще|покажи другую|не то/.test(q);
 const relative=/светлее|темнее|посветл|потемн/.test(q);
 const hasPref=Object.keys(pref).length>0;
 const explicitSurface=surface==="floor"||surface==="wall"?surface:null;
 const onlySurface=/^(?:(?:на|для) )?(?:пол|стен[а-я]*)(?: пожалуйста)?$/.test(q);
 const request=reject||relative||formatQuestion||(hasPref&&/покаж|хочу|подбер|предлож|посовет|замен|помен|друг|не |нужн/.test(q))||(hasPref&&pending)||(hasPref&&explicitSurface);
 if(!request&&!(pending&&onlySurface))return false;
 // Exact named products still follow the existing explicit product-choice
 // route; do not substitute a another article for the requested SKU.
 if(!reject&&!relative&&!formatQuestion&&!pending&&explicitConsultationProducts(q).length)return false;
 const missing=buyerRemainingOffer(),consent=state.buyerOfferConsent;
 const namedContext=savedNext==="confirm-buyer-offer"&&missing&&consent?.surface===missing.surface&&consent.key===productKey(missing.product)&&consent.reply===state.lastReply;
 const currentPlan=state.buyerOffer;
 const oneSurface=currentPlan?.kind==="alternatives"&&currentPlan.items?.length&&currentPlan.items.every(x=>x.surface===currentPlan.items[0].surface)?currentPlan.items[0].surface:null;
 const target=explicitSurface||pending?.surface||(namedContext?missing.surface:null)||oneSurface;
 const desired={...(pending?.pref||{}),...pref};
 const askFormat=formatQuestion||(pending?.formatQuestion&&!desired.format);
 const isRelative=relative||pending?.relative||Boolean(desired.brightness);
 const skip=reject||pending?.reject;
 if(!target){
  reply("Конечно, посмотрим другие варианты. Уточните: изменить плитку на полу или на стенах?");
  dlg.guidedFollowup={surface:null,pref:desired,formatQuestion:askFormat,relative:isRelative,reject:skip,reply:state.lastReply};return true
 }
 if(askFormat){
  reply("Какой формат плитки нужен "+surfaceAction(target)+"? Напишите размеры в миллиметрах, например 600 × 600 или 1200 × 600. Подберу только точные совпадения.");
  dlg.guidedFollowup={surface:target,pref:desired,formatQuestion:true,relative:isRelative,reject:skip,reply:state.lastReply};return true
 }
 dlg.guidedFollowup=null;state.buyerOfferConsent=null;dlg.activeSurface=target;switchSurface(target);
 const saved=dlg.preferences[target]||{},next={...saved,...desired};
 if(desired.tone&&!desired.brightness)delete next.brightness;
 if(relax&&/любой формат|формат неважен|без ограничени[а-я]*.*формат/.test(q))delete next.format;
 if(relax&&/любой цвет|любой оттенок|цвет неважен|оттенок неважен/.test(q)){delete next.tone;delete next.brightness}
 if(relax&&/любой бренд|бренд неважен|без ограничени[а-я]*.*бренд/.test(q)){delete next.brand;delete next.excludeBrand}
 dlg.preferences[target]=next;
 const shown=[...(currentPlan?.items||[]),...(currentPlan?.retained||[])].map(x=>x.product);
 const excluded=priorOffers(target,new Set([...shown,state.selected.floor,state.selected.wall].filter(Boolean).map(productKey)));
 if(skip)for(const x of currentPlan?.items||[])if(x.surface===target)offerSkipped[offerBucket(target)].add(productKey(x.product));
 const pool=filterBudgetPool(eligibleProducts(next,excluded),target).filter(p=>p.surface_photo&&!p.surface_photo_approximate&&parseFormat(p));
 const items=variedProducts(pool,target,5);
 const where=target==="floor"?"для пола":"для стен";
 const label=preferenceLabel(next),intro="Хорошо, посмотрим другие варианты "+where+(label?" ("+label+")":"")+". "+(isRelative?"Светлоту или темноту ориентировочно беру из названия; сравним реальные фото. ":"")+(state.selected[target==="floor"?"wall":"floor"]?"Другую поверхность оставляю как выбрали. ":"");
 showRecommendations(items,intro,target,next);
 document.dispatchEvent(new CustomEvent("maria-buyer-followup",{detail:{surface:target}}));
 return true
}

function consultationAnswer(q,raw,surface,target){
 // Respect an explicit selection or a fresh material request; read-only inquiry
 // phrases do not become a click, quantity change, quote, or external action.
 if(/^(?:выбери|выбираю|беру|возьми|примерь|примени|подбери|порекомендуй|посоветуй|хочу|найди|открой)(?: |$)/.test(q)||/^(?:покажи|покажите) (?:вариант|каталог|матов|полирован|светл|темн|бел|беж|сер|плитк)/.test(q))return false;
 const compare=/сравн|чем отлич|в чем разниц|како[йея].*лучше|како[йея] из них|что лучше/.test(q);
 const resume=/что мы (?:выбрал|подобрал|решил|уже)|на чем (?:мы )?остановил|напомни.*(?:выбор|подбор|плитк)|что уже (?:выбран|подобран)/.test(q);
 if(resume){
  const d=dimensions(),f=state.selected.floor,w=state.selected.wall;
  const part=(p,t)=>t+": "+(p?productLabel(p)+" ("+(p.format||"формат уточняется")+")":"ещё не выбрано");
  const history=state.roomName?"Подбираем для "+state.roomName+". ":"";
  reply(history+part(f,"Пол")+". "+part(w,"Стены")+". Текущие площади калькулятора: пол "+formatNumber(d.floor)+" м², стены "+formatNumber(d.wall)+" м²; запас "+d.reserve+"%. "+(!f||!w?"Какую из оставшихся поверхностей подберём?":"Можем уточнить характеристики или подготовить расчёт."));
  return true
 }
 if(/(?:заявк|запрос).*(?:отправил|ушел|получил)|(?:отправил|получил|ушел).*(?:заявк|запрос)/.test(q)&&!/^отправь/.test(q)){
  reply("Я могу подготовить текст запроса, но не отправляю его автоматически. Получение менеджером не подтверждено. Если хотите, откройте расчёт и передайте готовый текст через Telegram.");return true
 }
 if(/почему (?:так|столько|[0-9].*(?:шт|упаков))|почему.*(?:столько|получил)|как (?:ты )?посчитал|откуда (?:такое|[0-9]+.*шт)/.test(q)&&dlg.consultation?.kind==="estimate"){
  const c=calculate(),d=c.dimensions,where=surface==="both"?null:surface||dlg.consultation.surface;
  const line=k=>{const title=k==="floor"?"Пол":"Стены",z=c[k];const formula=(k==="floor"?d.floorDirect?"площадь задана напрямую":formatNumber(d.length)+" × "+formatNumber(d.width):d.wallDirect?"площадь задана напрямую":"периметр × высота − проёмы");
   if(!z)return title+": "+formula+" = "+formatNumber(d[k])+" м², коллекция не выбрана.";
   return title+": "+formatNumber(d[k])+" м² + "+d.reserve+"% запаса = "+formatNumber(d[k]*(1+d.reserve/100))+" м²; ÷ "+formatNumber(z.unit)+" м²/шт. = "+z.pieces+" шт. с округлением вверх"+(z.packages!==null?", "+z.packages+" полных уп":"; фасовка уточняется")+".";
  };
  reply((where?line(where):line("floor")+"\n"+line("wall"))+" Это расчёт по текущим данным, итоговые условия подтверждает менеджер.");return true
 }
 let field=consultationField(q,raw);
 if(!field&&/расскаж[а-я]* о /.test(q)&&explicitConsultationProducts(q).length)field="all";
 const shortFollow=/^(?:а )?(?:у|для) (?:перв[а-я]*|втор[а-я]*|трет[а-я]*|четверт[а-я]*|пят[а-я]*|него|нее)$/.test(q);
 if(!field&&shortFollow&&["fact","comparison"].includes(dlg.consultation?.kind)){
  field=dlg.consultation.field;if(!field){reply("Что именно уточнить по этой позиции: толщину, формат, поверхность или фасовку?");return true}
 }
 const suitability=/подойдет ли|подходит ли|можно ли.*(?:ванн|душ|пол|стен|кухн)|(?:в ванную|на пол|на стены).*(?:можно|подойд)/.test(q);
 const commerce=/цен[ауые]|стоим|стоит|налич|достав|скидк|рубл|дороже|дешевле/.test(q);
 const alternative=/(?:^| )(?:не нравится|не этот|не эта|не эту|не такое|не такую|другой вариант|другую(?: пожалуйста)?|другие варианты|другие(?= (?:на|для) (?:пол|стен))|еще варианты|еще вариант|что нибудь другое|другие коллекции|новые варианты|покажи еще)(?: |$)/.test(q);
 if(alternative&&!compare&&!field&&!commerce&&!Object.keys(preferences(q,raw)).length){
  const last=dlg.consultation;
  const t=surface==="both"?null:surface||target||last?.surface;
  if(t){dlg.activeSurface=t;switchSurface(t)}
  const pref=last?.kind==="shortlist"&&last.surface===t?last.pref:t?dlg.preferences[t]:dlg.unassigned;
  const shown=priorOffers(t,new Set(distinctProducts([...state.shortlist,...(last?.products||[]),state.selected[t]]).map(productKey)));
  const current=pref||{},sameSurface=last?.surface===t;
  if(sameSurface)for(const p of last?.products||[])offerSkipped[offerBucket(t)].add(productKey(p));
  // Prefer different collection families while keeping explicit user constraints.
  const pool=filterBudgetPool(eligibleProducts(current,shown),t);
  const families=new Set(sameSurface?(last?.products||[]).map(collectionFamily):[]);
  const newFamilies=pool.filter(p=>!families.has(collectionFamily(p)));
  const items=variedProducts(newFamilies.length?newFamilies:pool,t,dlg.starterOffer?3:5);
  const intro=(sameSurface?"Покажу другие коллекции с теми же условиями":"Подбираю отдельно")+(t?" для "+surfaceName(t):"")+".";
  showRecommendations(items,intro,t,current,{starter:dlg.starterOffer});return true
 }
 if(!compare&&!field&&!suitability&&!(commerce&&(/(?:перв|втор|трет|четверт|пят)[а-я]*|у нее|у него|у этой|у этого/.test(q))))return false;
 const ref=consultationReference(q,surface,compare);const items=ref.items;
 if(ref.invalid){reply("В последнем списке нет такого номера. Назовите номер существующей позиции или её артикул.");return true}
 if(commerce){
  const names=items.length===1?productLabel(items[0]):"";
  const exact=items.length===1?window.MariaRetailUI?.priceSentence(items[0]):"";reply(exact||((names?names+". ":"")+"Для этой позиции подтверждённая розничная цена пока не найдена. Её, наличие и сроки уточнит менеджер; могу рассчитать количество."));return true
 }
 if(!items.length){reply("Сначала выберем конкретную коллекцию. Назовите её или покажите номер из списка — тогда сверю реальные характеристики.");return true}
 if(compare){
  if(items.length!==2){reply(items.length===1?"Есть одна подходящая позиция: "+productLabel(items[0])+". Назовите вторую коллекцию для сравнения.":"По какому из вариантов сравнить? Назовите два номера из последнего списка, например первый и второй.");return true}
  const selectedField=field&&field!=="all"?field:null;
  const facts=p=>selectedField?spokenFact(p,selectedField):[spokenFact(p,"format"),spokenFact(p,"thickness"),spokenFact(p,"surface"),spokenFact(p,"pack")].join(", ");
  dlg.consultation={kind:"comparison",products:[...items],field:selectedField,surface:surface&&surface!=="both"?surface:null};
  reply("Сравним по каталогу:\n1. "+productLabel(items[0])+": "+facts(items[0])+".\n2. "+productLabel(items[1])+": "+facts(items[1])+".\n"+(selectedField?"":"Класс противоскольжения не подтверждён; розничные цены сверим отдельно. ")+"Выбор зависит от нужной поверхности. Назовите номер и поверхность для примерки.");return true
 }
 if(items.length!==1){reply("Уточните, о какой коллекции речь: "+items.slice(0,5).map((p,i)=>(i+1)+". "+productLabel(p)).join("; ")+".");return true}
 const p=items[0];
 if(suitability){
  dlg.consultation={kind:"fact",products:[p],referenceList:[...(ref.basis||items)],surface:target,field:"surface"};
  reply(productLabel(p)+": поверхность по каталогу — "+spokenFact(p,"surface")+". Применимость для влажного пола, класс противоскольжения и конкретный проект должен подтвердить менеджер. Одного названия для такой гарантии недостаточно.");return true
 }
 const labels={thickness:"Толщина",format:"Формат",surface:"Поверхность",pack:"Фасовка",photo:"Фактура"};
 const value=field==="all"?["format","thickness","surface","pack"].map(k=>labels[k]+": "+spokenFact(p,k)).join("; "):labels[field]+": "+spokenFact(p,field);
 dlg.consultation={kind:"fact",products:[p],referenceList:[...(ref.basis||items)],surface:target,field};reply(productLabel(p)+". "+value+". "+(field==="surface"?"Класс противоскольжения уточнит менеджер.":"Это данные именно этой позиции из каталога."));return true
}
function prepareSalesQuote(){
 if(!state.selected.floor&&!state.selected.wall){dlg.nextAction=null;reply("Сначала подберём материал, чтобы запрос не был пустым. Для какой комнаты нужна плитка — начнём с пола или стен?");return}
 dlg.nextAction=null;switchTo("calcSection");if(!makeQuote())return;
 reply("Подготовила запрос по выбранным коллекциям с расчётом. Проверьте количество и укажите телефон в форме. Потом скопируйте запрос в Telegram или воспользуйтесь меню отправки. Заявка ещё не отправлена.")
}
function continueSalesStep(q){
 if(!/^(?:да|давай|давайте|хорошо|конечно|согласен|поехали|продолжай|да конечно|да пожалуйста|да хочу|да давай)$/.test(q))return false;
 const action=dlg.nextAction;
 if(action==="confirm-buyer-offer"){
  const offer=buyerRemainingOffer(),consent=state.buyerOfferConsent;state.buyerOfferConsent=null;
  if(offer&&consent&&consent.surface===offer.surface&&consent.key===productKey(offer.product)&&consent.reply===state.lastReply&&buyerApplyOffer(offer.surface,productKey(offer.product)))return true;
  dlg.nextAction=null;
  if(offer){reply("Уточню: примерить "+offer.product.brand+" «"+offer.product.name+"» "+surfaceAction(offer.surface)+"?");dlg.nextAction="confirm-buyer-offer";state.buyerOfferConsent={surface:offer.surface,key:productKey(offer.product),reply:state.lastReply};return true}
  return false
 }
 if(action==="remaining-surface"){
  const where=state.selected.floor&&!state.selected.wall?"wall":state.selected.wall&&!state.selected.floor?"floor":null;
  if(!where){dlg.nextAction=null;return false}
  dlg.activeSurface=where;switchSurface(where);const pref=dlg.preferences[where]||{};
  const fresh=recommended(pref,priorOffers(where),where);
  if(fresh.length){showRecommendations(fresh,"Подберу отдельные варианты для "+surfaceName(where)+(state.roomName?" "+state.roomName:" вашего интерьера")+".",where,pref);return true}
  // The buyer accepted the invitation to return to an unfinished surface:
  // only explicitly return to earlier, non-skipped matching variants.
  const opposite=where==="floor"?"wall":"floor",excluded=new Set(offerSkipped[where]);
  if(state.selected[opposite])excluded.add(productKey(state.selected[opposite]));
  const earlier=recommended(pref,excluded,where).filter(p=>offerSeen[where].has(productKey(p)));
  if(earlier.length){showRecommendations(earlier,"Вернёмся к ранее показанным вариантам для "+surfaceName(where)+", которые соответствуют вашим условиям. Новых точных совпадений нет.",where,pref);return true}
  showRecommendations([],"Для "+surfaceName(where)+" новых точных совпадений не осталось.",where,pref);return true
 }
 if(action==="estimate"){calculationReply("Посчитаем по размерам комнаты. ");return true}
 if(action==="quote"){prepareSalesQuote();return true}
 return false
}
// Advice about the current combination is read-only. It uses exact catalogue
// labels and distinguishes an aesthetic suggestion from verified suitability.
function selectedPairAdvice(q){
 const ask=/(?:(?:сочета[а-я]*|гармони[а-я]*|смотр[а-я]*).*(?:вместе|между собой|друг с другом)|(?:вместе|между собой|друг с другом).*(?:сочета[а-я]*|гармони[а-я]*|смотр[а-я]*)|(?:пол|стен[а-я]*).*(?:сочета[а-я]*|гармони[а-я]*).*(?:пол|стен[а-я]*)|^(?:(?:а|ну|так) )?(?:(?:они |это |эти плитки )?(?:хорошо |нормально )?(?:сочетаются|сочетается|будут сочетаться)(?: ли)?|сочетаются ли они|хорошо ли они сочетаются|как они сочетаются)$)/.test(q);
 if(!ask||/подбер|покаж|замен|помен|примени|примерь|выбер|цен[ауые]|стоим|налич|достав|скидк|противоскольж|безопас|не скольз|класс|размер|формат|толщин|расчет|посчит|(?:^| )r(?:9|10|11|12)(?: |$)/.test(q))return false;
 if(consultationOrdinals(q).length||explicitConsultationProducts(q).length)return false;
 const f=state.selected.floor,w=state.selected.wall;
 if(!f||!w){reply(f||w?"Пока вижу только "+(f?"пол — "+productLabel(f):"стены — "+productLabel(w))+". Чтобы оценить сочетание, подберём ещё "+(f?"стены":"пол")+".":"Сначала выберем плитку на пол и на стены, затем сравним их вместе в комнате.");return true}
 const color=p=>toneRules.find(rule=>!["light","dark"].includes(rule[0])&&rule[2].test(norm(p.name)))?.[0]||null;
 const a=color(f),b=color(w),exact=p=>Boolean(p.surface_photo&&!p.surface_photo_approximate);
 const tone=(a&&b)?a===b?"По названиям оба оттенка из одной цветовой группы. Я бы начала со спокойной композиции и проверила разницу в тоне на образцах.":"По названиям это разные цветовые группы. Такой контраст может быть интересным; я бы оставила одну поверхность спокойнее, чтобы узоры не спорили.":"По названиям не могу уверенно определить оба оттенка. Лучше сравнить рисунок непосредственно в примерочной.";
 const photo=exact(f)&&exact(w)?"У обоих вариантов есть проверенные фото фактуры.":"Для одной или обеих фактур точное фото не подтверждено, поэтому примерка ориентировочная.";
 const detail=(state.roomName?"Для "+state.roomName+" ":"")+"сейчас выбраны пол — "+productLabel(f)+", стены — "+productLabel(w)+". "+tone+" "+photo+" Реальный тон и пригодность для пола подтвердим на образцах и по назначению.";
 reply(detail,false);
 speak("Я вижу обе выбранные поверхности. "+tone+" "+photo+" Сверим реальный тон на образцах.");
 return true
}
// Logistics is not a catalogue-price query. No live inventory or freight feed
// is connected here; answer before product, room, budget or quote mutations.
function logisticsInquiry(q){
 const delivery=/(?:^| )(?:достав[а-я]*|привез[а-я]*|привоз[а-я]*|перевоз[а-я]*|транспортиров[а-я]*|отгруз[а-я]*|срок[а-я]* (?:поставк[а-я]*|получени[а-я]*))(?: |$)/.test(q);
 const pickup=/(?:^| )(?:самовывоз[а-я]*|забрать (?:сам[а-я]*|со склада|сегодня)|где (?:забрать|склад[а-я]*)|адрес склада)(?: |$)/.test(q);
 const stock=/(?:^| )(?:в наличии|налич(?:ие|ия|ию|ием)|остат(?:ок|ка|ки|ков|ках)|на складе|складские остатки)(?: |$)/.test(q)
  && !/(?:^| )налич(?:ие|ия|ию|ием) (?:фото[а-я]*|изображени[а-я]*|цен[а-я]*|характеристик[а-я]*|фактур[а-я]*)(?: |$)/.test(q);
 if(!delivery&&!pickup&&!stock)return null;
 const parts=[];
 if(stock)parts.push("Актуальных складских остатков у меня нет. Наличие выбранного или указанного артикула, нужное количество, тон и калибр должен подтвердить менеджер.");
 if(delivery)parts.push("Стоимость и срок доставки пока не подтверждены. Для расчёта перевозки нужны город или район, объём заказа и требования к разгрузке.");
 if(pickup)parts.push("Возможность самовывоза, адрес склада, время и готовность заказа уточняет менеджер.");
 return parts.join(" ")+" Текущую примерку и выбор не меняю. Можем продолжить подбор или подготовить отдельный запрос менеджеру.";
}
function handleQuestion(raw){
 const q=norm(raw);if(!q)return;appendMessage("user",raw);
 const logistics=logisticsInquiry(q);if(logistics){reply(logistics);return}
 if(/(?:предлож|подбер|посовет|покаж|сдела|кака[яую]).*раскладк|раскладк.*(?:предлож|подбер|посовет)/.test(q)){const where=surfaceOf(q);if(where==="both"){reply("С какой поверхности начнём: с пола или стен? Раскладку для каждой можно предложить отдельно.");return}recommendDesigner(where||dlg.activeSurface);return}
 if(/(?:^| )(?:bobo|бобо)(?: |$)/.test(q)&&!/[a-zа-я]+\d/i.test(q)){
  const c=BOBO_COLLECTIONS.find(c=>(" "+q+" ").includes(" "+c.name.toLowerCase()+" "));
  if(c){openBoboCollection(c.name);reply(c.members.length?"Показала проверенные артикулы коллекции "+c.name+". Выберите плитку для пола или стен.":"Состав коллекции "+c.name+" ещё не подтверждён. Нужен точный артикул; цену и параметры не выдумываю.");return}
  state.catalogFocus=null;$("brandSelect").value="BOBO";$("catalogSearch").value="";state.limit=12;renderProducts();switchTo("catalogSection");reply("Открыла шесть коллекций BOBO. Выберите коллекцию, затем конкретный артикул.");return
 }
 if(continueSalesStep(q))return;
 if(state.buyerJourney&&/^(?:да )?(?:размеры верны|размеры правильные|подтверждаю размеры|это мои размеры)(?: пожалуйста)?$/.test(q)){buyerConfirmDimensions(false);return}
 if(state.buyerJourney&&/^(?:оставь|оставьте|подтверждаю|давай|давайте)?\s*(?:пока )?(?:примерные размеры|приблизительные размеры)(?: пожалуйста)?$/.test(q)){buyerConfirmDimensions(true);return}
 const savedNext=dlg.nextAction;dlg.nextAction=null;
 if(selectedPairAdvice(q)){dlg.nextAction=savedNext;return}
 if(/(?:скидк|особые условия|отсрочк|кредит|рассрочк|торг)/.test(q)){dlg.nextAction=savedNext;reply("Обычная скидка составляет три процента от двухсот пятидесяти квадратных метров плитки к заказу. Другие условия, дополнительную скидку и оплату согласует менеджер. На резку и доставку эта скидка не распространяется.");return}
 if(/^(?:подготовь|подготовьте|сделай|сделайте|составь|составьте|сформируй|сформируйте|оформи|оформите|давай|давайте) (?:мне )?(?:кп|коммерческое предложение|заявку|запрос)(?: |$)/.test(q)||/^(?:хочу|готов|готова) (?:оформить заявку|заказать|оставить заявку)(?: |$)/.test(q)){prepareSalesQuote();return}
 if(/^(?:покажи(?:те)? (?:себя|как ты (?:ходишь|идешь|двигаешься)|видеоприветствие|видео марии|мария в движении)|пройдись|покажись в движении)(?: пожалуйста)?$/.test(q)){
  mariaWalkWelcome=false;reply("Покажу записанную сцену в шоуруме. После неё снова можем подбирать и примерять плитку.",false);playMariaWalk();return
 }
 const room=roomOf(q),newRoom=Boolean(room&&state.roomName&&room!==state.roomName);
 // A named room in an informational question is not consent to replace the
 // selected scene or reset its dimensions/quote. Explicit room navigation
 // still uses the established demo-room path.
 const explicitRoomSwitch=/(?:^| )(?:переключи(?:те)?|перейдем|перейти|открой(?:те)?|выбери(?:те)?|меняем|сменим)(?: |$)/.test(q);
 const roomInquiry=/(?:^| )(?:сколько|стоимость|цена|цену|стоит|дороже|дешевле|подойдет|подходит|можно ли|какой|какая|какие|какую|что лучше|что посоветуешь)(?: |$)/.test(q);
 if(newRoom&&roomInquiry&&!explicitRoomSwitch){
  dlg.nextAction=savedNext;
  reply("Сейчас оставляю примерку для "+state.roomName+" без изменений. "+(/сколько|стоим|цен[ауые]|стоит|дороже|дешевле/.test(q)?"Для "+room+" нужен отдельный расчёт: скажите площадь пола или стен и какую коллекцию хотите посчитать.":"Могу отдельно обсудить плитку для "+room+".")+" Если хотите посмотреть другой интерьер, скажите «Покажи "+(Object.values(demoRooms).find(x=>x.gen===room)?.acc||"другую комнату")+"».");
  return
 }
 if(room){const chosen=Object.values(demoRooms).find(x=>x.gen===room);if(chosen&&state.sceneSrc!=="custom"&&state.sceneSrc!==chosen.src)chooseDemoRoom(chosen.id);else state.roomName=room}
 const surface=surfaceOf(q);if(newRoom&&!surface)dlg.activeSurface=null;
 const target=surface==="both"?null:surface||dlg.activeSurface;
 const price=/цен[ауые]|стоим|стоит|налич|достав|купить|скидк|рубл/.test(q);
 const quantity=/рас+ч|посчит|сколько.*плитк|сколько.*(?:штук|упаков|заказ)|колич|площад|квадрат|метр|упаков|короб|поддон/.test(q)&&!(price&&/сколько.*(?:стоит|стоим)|цен[ауые]|стоимость/.test(q));
 const priorBudgetShortlist=state.shortlist;
 if(budgetReply(q,raw,surface)){if(state.shortlist===priorBudgetShortlist)dlg.nextAction=savedNext;return}
 if(/^(?:спасибо(?: большое)?|большое спасибо|благодарю|понятно|ясно|ок|отлично)$/.test(q)){
  dlg.nextAction=savedNext;reply("Пожалуйста! "+(savedNext==="estimate"?"Можем посчитать количество, когда будете готовы.":savedNext==="remaining-surface"?"Можем подобрать плитку на оставшуюся поверхность.":"Если нужно, продолжим подбор."));return
 }
 const beforeConsultation=dlg.consultation;
 const correction=q.match(/(?:^| )не .+? а (.+)$/),fq=correction?correction[1]:q;
 const pref=preferences(fq,raw),specificPref=Object.keys(pref).some(k=>k!=="brand");
 const clearBrand=/любой бренд|бренд неважен|без ограничени[а-я]*.*бренд/.test(q),clearFormat=/любой формат|формат неважен|без ограничени[а-я]*.*формат/.test(q),clearTone=/любой цвет|любой оттенок|цвет неважен|оттенок неважен/.test(q),relax=clearBrand||clearFormat||clearTone;
 if(!newRoom&&guidedMaterialFollowup(q,raw,surface,pref,savedNext,price,quantity,relax))return;
 if(!newRoom&&shortlistAdvice(q,raw,surface,target)){dlg.nextAction=savedNext;return;}
 if(consultationAnswer(q,raw,surface,target)){if(dlg.consultation?.kind!=="shortlist"||dlg.consultation===beforeConsultation)dlg.nextAction??=savedNext;return;}
 const changes=applySpokenDimensions(raw,surface);if(changes.needsAreaSurface){dlg.awaiting="dimensions";reply("Уточните, эта площадь относится к полу или стенам? Например: «площадь пола 12 м²».");return}
 const prefix=changes.updates.length?"Записала: "+changes.updates.join(", ")+". ":"";
 if(/противоскольж|r10|r11|не скольз/.test(q)){reply(prefix+"В каталоге нет подтверждённого класса противоскольжения для каждой позиции. Для влажного пола его нужно проверить у менеджера; не буду обещать безопасность по одному названию.");return}
 if(surface==="both"&&specificPref){
  const parts=[{surface:"floor",index:floorRe.exec(q)?.index},{surface:"wall",index:wallRe.exec(q)?.index}].sort((a,b)=>a.index-b.index);
  const specs=parts.map((p,i)=>({surface:p.surface,pref:preferences(q.slice(p.index,parts[i+1]?.index??q.length),q.slice(p.index,parts[i+1]?.index??q.length))}));
  if(specs.every(p=>Object.keys(p.pref).some(k=>k!=="brand"))){
   for(const p of specs)dlg.preferences[p.surface]={...dlg.preferences[p.surface],...p.pref};
   dlg.pendingPlan=true;state.shortlist=[];dlg.shortlistSurface=null;dlg.pendingChoice=null;dlg.awaiting="surface";
   reply(prefix+"Запомнила отдельно: пол — "+preferenceLabel(dlg.preferences.floor)+"; стены — "+preferenceLabel(dlg.preferences.wall)+". С чего начнём?");return
  }
  dlg.unassigned={...dlg.unassigned,...pref};dlg.pendingPlan=true;state.shortlist=[];dlg.shortlistSurface=null;dlg.pendingChoice=null;dlg.awaiting="surface";reply(prefix+"Пол и стены подбираю отдельно. Чтобы не применить оттенок не туда, начнём с пола или стен?");return
 }
 if(surface&&surface!=="both"){dlg.activeSurface=surface;switchSurface(surface)}
 const number=ordinal(raw,q);
 if(number!==null&&["comparison","fact"].includes(dlg.consultation?.kind)){
  const list=dlg.consultation.kind==="comparison"?dlg.consultation.products:dlg.consultation.referenceList;const choice=list?.[number-1];if(!choice){reply("В последнем обсуждении нет такого номера. Назовите существующую позицию или артикул.");return}
  const sameList=list.length===state.shortlist.length&&list.every((p,i)=>productKey(p)===productKey(state.shortlist[i]));
  dlg.pendingPlan=false;chooseReference(choice,surface||(sameList?dlg.shortlistSurface:dlg.consultation.kind==="comparison"?dlg.consultation.surface:null)||null);return
 }
 if(number!==null&&state.shortlist.length){chooseReference(state.shortlist[number-1],surface||dlg.shortlistSurface||null);return}
 const onlySurface=surface&&surface!=="both"&&!specificPref&&!pref.brand&&!quantity&&!price&&!room&&(/^(?:(?:а|теперь|давай|лучше)\s+)*(?:на\s+)?(?:пол|стен[а-я]*)(?:\s+пожалуйста)?$/.test(q)||/(?:подбер[а-я]*|покаж[а-я]*|предлож[а-я]*|посовет[а-я]*|выбер[а-я]*|хочу плитк|какую плитк)/.test(q));
 if(onlySurface&&dlg.pendingPlan){dlg.pendingPlan=false;const next={...dlg.unassigned,...dlg.preferences[surface]};dlg.preferences[surface]=next;dlg.unassigned={};showRecommendations(recommended(next,priorOffers(surface),surface),"Подбираю для "+surfaceName(surface)+": "+(preferenceLabel(next)||"варианты каталога")+".",surface,next);return}
 if(onlySurface&&dlg.pendingChoice){selectTile(dlg.pendingChoice,surface);return}
 if(/(?:этот|эту|тот же|такой же|такую же|ее|его)(?: |$)/.test(q)&&surface&&surface!=="both"&&!specificPref){
  const same=/тот же|такой же|такую же/.test(q);
  if(!same&&dlg.awaiting==="choice"&&state.shortlist.length>1&&!dlg.pendingChoice){reply("Уточните номер из последнего списка, чтобы не применить другую коллекцию.");return}
  chooseReference(dlg.pendingChoice||(same?dlg.lastProduct:null)||(state.shortlist.length===1&&dlg.awaiting==="choice"?state.shortlist[0]:null)||dlg.lastProduct,surface);return
 }
 if(onlySurface&&dlg.awaiting==="choice"&&state.shortlist.length){
  const previousSurface=dlg.shortlistSurface;
  const shared={...dlg.unassigned,...dlg.preferences[surface]};dlg.preferences[surface]=shared;dlg.unassigned={};
  if(previousSurface!==surface||dlg.starterOffer){
   consultStarter("Для "+surfaceName(surface)+" покажу отдельные коллекции"+(state.roomName?" для "+state.roomName:"")+".",surface,shared);return
  }
  if(state.shortlist.length===1){reply("Есть один показанный вариант для "+surfaceName(surface)+". Примерим его? Назовите «первый» или попросите другую коллекцию.");return}
  reply("Выберите один из вариантов для "+surfaceName(surface)+". "+recommendationContext(surface,shared,false,state.shortlist));return}
 if(changes.updates.length&&!specificPref&&!pref.brand){calculationReply(prefix,target);return}
 const names=matchingProducts(fq,pref.brand);
 if(/резк[аиуе]|фаск[аиуе]|плинтус|подступен|ступен[ьи]|мозаик/.test(q)&&/цен|стоим|прайс|резк[аиуе]/.test(q)&&!quantity){switchTo("calcSection");$("cuttingEstimate").open=true;$("cuttingEstimate").scrollIntoView({block:"start",behavior:"instant"});reply("Открою ориентировочный прайс услуг резки. Выберите операцию и укажите объём в погонных метрах или штуках. Минимальный заказ — три тысячи рублей. Итог и возможность обработки уточним с менеджером.");return}
 if(price&&!quantity&&!specificPref){switchTo("calcSection");const item=names.length===1?names[0]:dlg.lastProduct;dlg.nextAction=savedNext||(state.selected.floor||state.selected.wall?"quote":null);reply(prefix+(item&&window.MariaRetailUI?.priceSentence(item)?window.MariaRetailUI.priceSentence(item)+" ":"Актуальные цены, наличие, тон и калибр подтверждает менеджер. ")+(item?"Позиция: "+item.brand+" «"+item.name+"». ":"")+(dlg.nextAction==="remaining-surface"?"Продолжим подбор на оставшуюся поверхность?":dlg.nextAction==="estimate"?"Рассчитать количество по выбранным материалам?":dlg.nextAction==="quote"?"Подготовить запрос по выбранным материалам?":"Могу сначала примерить материал и рассчитать количество для вашего помещения.") );return}
 if(names.length&&(/коллекц|артикул|найд|покажи|хочу|выб|плит|axima|аксима|age|эйдж|slim|слим|bobo|бобо/.test(q)||surface||tokenSku(q).some(t=>/[a-z]/.test(t)&&/\d/.test(t)))){
  if(names.length===1&&target&&(!specificPref||!pref.finish)){selectTile(names[0],target);return}
  showRecommendations(names,prefix+"Нашла позиции по названию или артикулу:",target,pref);return
 }
 if(specificPref||relax||(/другой бренд|другого производител|другие вариант|еще вариант/.test(q)&&target)){
  const saved=target?dlg.preferences[target]:dlg.unassigned;
  const next={...saved,...pref};if(pref.tone&&!pref.brightness)delete next.brightness;
  if(clearBrand){delete next.brand;delete next.excludeBrand}if(clearFormat)delete next.format;if(clearTone){delete next.tone;delete next.brightness}
  if(/другой бренд|другого производител/.test(q)){if(saved.brand)next.excludeBrand=saved.brand;delete next.brand}
  if(pref.brand)delete next.excludeBrand;
  if(target)dlg.preferences[target]=next;else dlg.unassigned=next;
  const context=(state.roomName?"Для "+state.roomName+" ":"")+ (target?"на "+(target==="floor"?"пол":"стены"):"");
  showRecommendations(recommended(next,priorOffers(target),target),prefix+(context?context.trim()+": ":"")+"По каталогу подобрала "+(preferenceLabel(next)||"другие")+" варианты.",target,next);return
 }
 if(pref.brand&&/покажи|открой|каталог|плитк|бренд|производител/.test(q)){
  if(target)dlg.preferences[target].brand=pref.brand;
  state.catalogFocus=null;$("brandSelect").value=pref.brand;$("catalogSearch").value="";state.limit=12;renderProducts();switchTo("catalogSection");
  reply(prefix+"Открыла каталог "+pref.brand+". Выберите коллекцию и нажмите «Примерить на пол» или «Примерить на стены».");return
 }
 if(quantity){calculationReply(prefix||"Открыла расчёт. ",target);return}
 if(price){switchTo("calcSection");reply("Цену и наличие подтверждает менеджер. Подготовлю текст запроса по выбранным товарам без выдуманных условий.");return}
 if(room||onlySurface||surface==="both"){
  const where=surface==="both"?null:target;
  dlg.starterOffer=true;
  const saved=where?dlg.preferences[where]:dlg.unassigned;
  consultStarter(room?"Для "+room+" предложу несколько вариантов, которые можно сравнить на настоящих фото плитки.":"Начнём с "+surfaceName(where)+". Вот несколько вариантов с фото.",where,saved);return
 }
 if(/каталог|ассортимент|бренд|производител/.test(q)){state.catalogFocus=null;renderProducts();switchTo("catalogSection");reply("В каталоге представлены AXIMA, AGE ART, AGE ART Slim и отдельные коллекции BOBO. Введите название, артикул или оттенок. Выбирайте плитку отдельно для пола и стен.");return}
 if(/пример|интерьер|комнат|визуал|фото|изображен/.test(q)){switchTo("roomSection");reply("Открыла примерку. Можно выбрать готовую комнату или загрузить свою фотографию. Выберите коллекцию на пол и на стены — я покажу предварительный эскиз.");return}
 if(/заявк|коммерческ|предложен|менеджер/.test(q)){prepareSalesQuote();return}
 if(/^(?:нет|нет спасибо|спасибо не надо|не надо|не сейчас|пока не нужно|пока)$/i.test(q)){dlg.nextAction=null;dlg.starterOffer=false;reply("Конечно, не тороплю. Каталог и расчёт остаются под рукой, когда захотите продолжить.");return}
 if(/^(?:привет[а-я]*|здравств[а-я]*|добрый (?:день|вечер)|доброе утро|здравия)(?: |$)/.test(q)||/что умеешь|помоги|помощ|как работа|что (?:можешь )?предложить|что посоветуешь|что порекомендуешь|покажи что нибудь|нужна плитка|хочу плитку/.test(q)){
  if(!/что (?:можешь )?предложить|что посоветуешь|что порекомендуешь|покажи что нибудь/.test(q)&&(state.selected.floor||state.selected.wall||state.roomName&&state.shortlist.length)){reply("Я рядом. "+(state.roomName?"Продолжим подбор для "+state.roomName+". ":"")+"Можем посмотреть другой оттенок, примерить материал на оставшуюся поверхность или рассчитать количество. Что удобнее?");return}
  if(state.welcomeShown&&dlg.starterOffer&&state.shortlist.length){
   if(/^(?:привет[а-я]*|здравств[а-я]*|добрый (?:день|вечер)|доброе утро|здравия)(?: )?$/.test(q)){reply("Рада видеть вас! Для какой комнаты подбираем плитку? Начнём с пола или стен?");return}
   const previous=new Set(state.shortlist.map(productKey));
   consultStarter("Конечно, предложу ещё несколько коллекций с фотографиями.",target,{},previous);return
  }
  dlg.starterOffer=true;consultStarter((/^(?:привет|здравств|добрый|доброе)/.test(q)?"Здравствуйте! Я Мария. ":"")+"Давайте начнём с нескольких коллекций с настоящими фото поверхности. Помогу примерить понравившуюся и рассчитать количество.");return
 }
 if(/спасибо|благодар/.test(q)){reply("Пожалуйста! Если захотите, сравним другие коллекции или посчитаем, сколько плитки нужно.");return}
 reply((state.roomName?"Продолжим подбор для "+state.roomName+". ":"")+"Уточните оттенок, коллекцию, артикул или размеры. Пол и стены могу подобрать отдельно.")
}
function refreshSalesNudge(){
 const row=$("mariaNudgeActions"),label=$("mariaNudgeText");if(!row||!label||!state.products.length)return;
 const both=state.selected.floor&&state.selected.wall;
 label.textContent=both?"Можем сравнить более спокойные сочетания, не меняя выбранные материалы, или рассчитать плитку.":state.selected.floor?"Пол выбран. Предлагаю подобрать спокойные светлые стены для контраста.":state.selected.wall?"Стены выбраны. Предлагаю сравнить нейтральный матовый пол.":"Предлагаю начать с нейтрального пола и светлых стен; сравним реальные фактуры из каталога.";
 row.replaceChildren();
 const actions=[];
 if(!state.selected.floor||both)actions.push(["Нейтральный пол","Подбери бежевый матовый керамогранит на пол"]);
 if(!state.selected.wall||both)actions.push(["Светлые стены","Подбери светлую плитку для стен"]);
 if(both)actions.push(["Рассчитать","Рассчитать плитку"]);
 for(const [caption,question] of actions){const b=document.createElement("button");b.type="button";b.className="video-button";b.style.cssText="font-size:12px;padding:7px 9px";b.textContent=caption;b.addEventListener("click",()=>submitQuestion(question));row.append(b)}
}
function syncVoiceButton(){
 const label=state.voiceEnabled?"🔈 Выключить голос":"🔊 Включить голос Марии";
 $("toggleVoice").setAttribute("aria-pressed",String(state.voiceEnabled));$("toggleVoice").textContent=label;
 const headVoice=$("mariaHeadVoice");if(headVoice){headVoice.setAttribute("aria-pressed",String(state.voiceEnabled));headVoice.textContent=state.voiceEnabled?"🔈 Выключить голос Марии":"🔊 Начать консультацию с голосом"}
 const quickVoice=$("mariaQuickVoice");if(quickVoice){quickVoice.setAttribute("aria-pressed",String(state.voiceEnabled));quickVoice.textContent=state.voiceEnabled?"🔈 Выключить голос":"🔊 Включить голос"}
 const walkVoice=$("mariaWalkVoice");if(walkVoice){walkVoice.setAttribute("aria-pressed",String(state.voiceEnabled));walkVoice.textContent=state.voiceEnabled?"🔈 Голос включён":"🔊 Включить голос"}
}
function showLiveConsultant(){if(mariaPresenceEnabled||mariaWalkActive||mariaWalkPersistent){setMariaPresenceEnabled(false)}}
function activateQuestionVoice(){if(state.voiceEnabled){showLiveConsultant();unlockAudio()}}
function submitQuestion(raw){
 if(!raw||!raw.trim())return;
 salesEvent("consultation_started");
 hideMariaQuickOffer();clearBrowseHint();state.userEngaged=true;
 if(mariaWalkActive&&!mariaWalkPersistent)finishMariaWalk("cancel",false);
 mariaWalkWelcome=false;
 activateQuestionVoice();
 if(catalogLoading){pendingInitialQuestions.push(raw);sayStatus("Загружаю каталог, затем отвечу на ваш вопрос");return}
 try{handleQuestion(raw)}catch(e){mariaWalkWelcome=false;reply("Не удалось обработать вопрос. Попробуйте сформулировать его чуть иначе.",false);sayStatus("Не удалось обработать вопрос; можно повторить.")}
}
$("sendQuestion").addEventListener("click",()=>{const raw=$("chatQuestion").value.trim();if(!raw)return;$("chatQuestion").value="";submitQuestion(raw)});
$("chatQuestion").addEventListener("keydown",e=>{if(e.key==="Enter")$("sendQuestion").click()});
for(const b of document.querySelectorAll("[data-say]"))b.addEventListener("click",()=>submitQuestion(b.dataset.say));
let mariaLiveInit=null,mariaHeavyAsked=null;
function avatarReadyLabel(avatar=window.mariaLiveDiagnostics){
 return avatar?.isPrepared()?"Точная мимика готова к речи":"Лёгкая мимика по звуку готова";
}
function avatarUnavailableLabel(){
 const m=window.mariaAvatarLastError?.message||"";
 if(m.includes("WEBGL2_REQUIRED"))return "Голос без мимики · WebGL2 недоступен";
 if(m.includes("WEBGL_CONTEXT_LOST"))return "Голос без мимики · 3D-контекст потерян";
 if(m.includes("RIG_"))return "Голос без мимики · 3D-модель недоступна";
 return m?"Голос без мимики · ошибка загрузки 3D":"Голос без мимики · лицо ещё загружается";
}
function loadMariaLive(ctx){
 if(!ctx)return Promise.reject(Error("AudioContext unavailable"));
 if(!mariaLiveInit){
  setAvatarStatus("Загружаю 3D-лицо…");
  mariaLiveInit=(async()=>{
   const p=$("mariaPortraitBox"),canvas=document.createElement("canvas");canvas.id="mariaLiveCanvas";canvas.width=720;canvas.height=1047;
   canvas.style.cssText="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;z-index:1";p.appendChild(canvas);
   try{
    const m=await import("./assets/maria-live/live.js?v=20270101-pico-duration-r3");
    const avatar=await m.mountMariaAvatar(canvas,{gentle:mobileSpeechPolicy(),onContextLost:()=>{
     window.mariaAvatarLastError={name:"Error",message:"WEBGL_CONTEXT_LOST"};window.mariaLiveDiagnostics=null;mariaLiveInit=null;canvas.remove();if(typeof state.activeAudioFaceLost==="function")state.activeAudioFaceLost(canvas);setAvatarTalking(false);setAvatarStatus(avatarUnavailableLabel())
    }});
    window.mariaLiveDiagnostics=avatar;window.mariaAvatarLastError=null;
    if(!state.speaking)setAvatarStatus(state.deviceVoicePreferred&&!state.localVoicePreferred?"Голос устройства · без мимики":avatarReadyLabel(avatar));
    return avatar
   }catch(e){canvas.remove();window.mariaAvatarLastError={name:String(e?.name||"Error"),message:String(e?.message||e).slice(0,180)};setAvatarStatus(avatarUnavailableLabel());throw e}
  })().catch(e=>{mariaLiveInit=null;throw e});
 }
 return mariaLiveInit
}
// Full phoneme/viseme model is optional and never gates the first audio-driven face.
// Warm it after a completed speech, not alongside the cold local voice/model.
function warmMariaHeavy(avatar,ctx){
 if(mobileSpeechPolicy())return;
 if(!avatar?.isUsable()||avatar.isPrepared()||mariaHeavyAsked===avatar||state.speaking)return;
 mariaHeavyAsked=avatar;
 if(!state.speaking)setAvatarStatus("Лёгкая мимика готова · точная загружается");
 avatar.prepare(ctx).then(ok=>{
  if(ok&&window.mariaLiveDiagnostics===avatar){window.mariaLipLastError=null;if(!state.speaking)setAvatarStatus(avatarReadyLabel(avatar))}
 }).catch(e=>{
  window.mariaLipLastError={name:String(e?.name||"Error"),message:String(e?.message||e).slice(0,180)};
  if(window.mariaLiveDiagnostics===avatar&&!state.speaking)setAvatarStatus("Лёгкая мимика готова · точная недоступна")
 })
}
function stopSpeechRoute(){
 if(state.liveAvatarFinish){clearTimeout(state.liveAvatarFinish);state.liveAvatarFinish=0}
 if(state.liveAvatarRoute){try{state.liveAvatarRoute.stop()}catch{}state.liveAvatarRoute=null}
}
function unlockAudio(){
 try{if(!state.audioContext){const C=window.AudioContext||window.webkitAudioContext;if(C)state.audioContext=new C()}
  if(state.audioContext?.state==="suspended")state.audioContext.resume().catch(()=>{});if(state.voiceEnabled&&state.audioContext&&!state.localVoicePreferred)loadMariaLive(state.audioContext).catch(()=>{}) // Do not initialize two neural runtimes concurrently on the first local-voice request; speak() loads the avatar after WAV is ready.
 }catch{}
}
function stopSpeech(){
 if(mariaWalkActive&&!mariaWalkPersistent)finishMariaWalk("cancel",false);
 state.voiceRequest++;state.activeAudioFaceLost=null;state.activeAudioFaceCanvas=null;setMariaBodySpeech(false);stopSpeechRoute();setAvatarTalking(false);if(window.mariaLiveDiagnostics)setAvatarStatus(avatarReadyLabel());
 if(state.voiceAbort){state.voiceAbort.abort();state.voiceAbort=null}
 if(state.deviceWatchdog){clearTimeout(state.deviceWatchdog);state.deviceWatchdog=0}
 if(state.deviceUtterance){try{window.speechSynthesis.cancel()}catch{}state.deviceUtterance=null}
 $("retryVoice").hidden=true;
 if(state.audioSource){try{state.audioSource.stop()}catch{}state.audioSource.disconnect();state.audioSource=null}
 if(state.audio){state.audio.pause();state.audio=null}
 if(state.lipFrame)cancelAnimationFrame(state.lipFrame);
 state.lipFrame=0;state.speaking=false;
 for(const b of soundBars)b.style.height="4px";
 window.mariaAudioPlaybackDiagnostics={status:"stopped",contextState:state.audioContext?.state||"unavailable",voiceRequest:state.voiceRequest};
 sayStatus("Озвучка остановлена")
}
function deviceRussianVoice(){try{return (window.speechSynthesis?.getVoices()||[]).find(v=>v.localService===true&&/^ru(?:[-_]|$)/i.test(v.lang))||null}catch{return null}}
function speakDevice(text,id){
 const voice=deviceRussianVoice(),synth=window.speechSynthesis,U=window.SpeechSynthesisUtterance;
 if(!voice||!synth||!U||id!==state.voiceRequest||!state.voiceEnabled)return false;
 const u=new U(prepareTileSpeech(text));u.voice=voice;u.lang=voice.lang;u.rate=.94;state.deviceUtterance=u;
 const valid=()=>id===state.voiceRequest&&state.deviceUtterance===u;
 const failed=()=>{if(!valid())return;clearTimeout(state.deviceWatchdog);state.deviceWatchdog=0;state.deviceUtterance=null;state.speaking=false;setMariaBodySpeech(false);$("retryVoice").hidden=false;sayStatus("Не удалось включить голос устройства. Нажмите «Повторить звук».")};
 u.onstart=()=>{if(valid()){clearTimeout(state.deviceWatchdog);state.deviceWatchdog=0;state.speaking=true;setAvatarStatus("Голос устройства · без мимики");sayStatus("Мария говорит голосом устройства · без мимики");window.mariaAudioPlaybackDiagnostics={status:"device-playing",engine:"local-device",route:"speech-synthesis",receiverMeasured:false};setMariaBodySpeech(true);if(speechPanel.classList.contains("show-full"))loadMariaBody()}};
 u.onend=()=>{if(valid()){clearTimeout(state.deviceWatchdog);state.deviceWatchdog=0;state.deviceUtterance=null;state.speaking=false;setMariaBodySpeech(false);sayStatus("Ответ завершён · голос устройства");window.mariaAudioPlaybackDiagnostics={status:"device-ended",engine:"local-device",route:"speech-synthesis",receiverMeasured:false}}};
 u.onerror=failed;
 try{sayStatus("Подключаю русский голос устройства…");synth.speak(u);if(valid()&&!state.speaking){state.deviceWatchdog=setTimeout(()=>{if(valid()&&!state.speaking){try{synth.cancel()}catch{}failed()}},4000)};return true}catch{failed();return false}
}
try{window.speechSynthesis?.getVoices()}catch{}
$("retryVoice").addEventListener("click",()=>{
 state.voiceEnabled=true;state.voiceOptedOut=false;syncVoiceButton();showLiveConsultant();unlockAudio();
 const text=state.activeSpeechText||state.lastSpeech||state.lastReply||"Здравствуйте! Я Мария.",ready=state.readySpeech;
 if(ready&&ready.text===text){stopSpeech();const id=state.voiceRequest;playReadyMariaAudio(ready.data,id).catch(()=>{if(id===state.voiceRequest)markAudioBlocked("Нажмите «Повторить звук». Готовый ответ пока не воспроизводится.")});return}
 state.deviceVoicePreferred=false;speak(text)
});
$("localVoice").addEventListener("click",()=>{
 state.localVoicePreferred=true;state.deviceVoicePreferred=false;
 state.voiceEnabled=true;state.voiceOptedOut=false;syncVoiceButton();showLiveConsultant();unlockAudio();
 $("localVoice").setAttribute("aria-pressed","true");$("localVoice").textContent="Повторить локальным голосом";
 speak(state.activeSpeechText||state.lastSpeech||state.lastReply||"Здравствуйте! Я Мария. Помогу подобрать плитку для вашего интерьера.")
});
// The retry is a separate recovery action, visible next to the only primary consent control.
if($("mariaTalkTop")&&$("retryVoice"))$("mariaTalkTop").appendChild($("retryVoice"));
function markAudioBlocked(message){
 window.mariaAudioPlaybackDiagnostics={status:"blocked",contextState:state.audioContext?.state||"unavailable"};
 state.speaking=false;$("retryVoice").hidden=false;$("retryVoice").textContent="▶ Повторить звук";sayStatus(message)
}
async function playReadyMariaAudio(data,id){
 if(id!==state.voiceRequest||!state.voiceEnabled)return;
 const isLocal=data.engine==="tiny-voca-ru",bytes=Uint8Array.from(atob(data.audio),c=>c.charCodeAt(0));
 if(state.audioContext){
  const ctx=state.audioContext;
  if(ctx.state!=="running"){
   await Promise.race([ctx.resume().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,2000))]);
   if(id!==state.voiceRequest||!state.voiceEnabled)return;
   if(ctx.state!=="running")throw Error("AUDIO_CONTEXT_LOCKED")
  }
  // The first local WAV previously started before the cold face even began
  // loading. After synthesis, mount the existing lightweight rig while decoding.
  // Never load the heavy viseme model or play a fabricated movement here.
  const faceStarted=performance.now();
  let facePromise=null,faceTimer=0,faceWait="ready";const phone=mobileSpeechPolicy();
  if(!window.mariaLiveDiagnostics?.isUsable()){
   faceWait="loading";
   facePromise=loadMariaLive(ctx).then(a=>({avatar:a}),()=>({error:true}));
   if(!phone)sayStatus("Синхронизирую голос и лицо…");
  }
  const buffer=await ctx.decodeAudioData(bytes.buffer.slice(0));
  if(id!==state.voiceRequest||!state.voiceEnabled)return;
  let avatar=window.mariaLiveDiagnostics;
  if(facePromise&&!avatar?.isUsable()&&!phone){
   const remaining=Math.max(0,3500-(performance.now()-faceStarted));
   const outcome=await Promise.race([facePromise,new Promise(resolve=>{faceTimer=setTimeout(()=>resolve({timeout:true}),remaining)})]);
   clearTimeout(faceTimer);
   if(id!==state.voiceRequest||!state.voiceEnabled)return;
   if(outcome.avatar?.isUsable()){avatar=outcome.avatar;faceWait="ready"}
   else faceWait=outcome.timeout?"timeout":"unavailable";
  }else if(avatar?.isUsable())faceWait="ready";else if(phone&&facePromise)faceWait="mobile-no-wait";
  if(id!==state.voiceRequest||!state.voiceEnabled)return;
  if(ctx.state!=="running")throw Error("AUDIO_CONTEXT_LOCKED");
  const source=ctx.createBufferSource();source.buffer=buffer;
  let route=null,direct=false,start=ctx.currentTime;
  // The Pico client has already verified optional timing against exact WAV bytes.
  // Same audible clock and request lifecycle, no extra audio route or model.
  const durationTiming=data.engine==='kitten-pico-olga-native'&&data.durationCues?data.durationCues:null;
  const durationClock=()=>({audibleTime:ctx.currentTime-start-(route?.delay||0),active:id===state.voiceRequest&&state.voiceEnabled&&state.audioSource===source&&state.speaking,contextRunning:ctx.state==='running',voiceRequest:state.voiceRequest,expectedVoiceRequest:id});
  const attachReady=(a,full)=>{
   if(!a?.isUsable())return null;
   const canUseTiming=Boolean(durationTiming&&a.canUsePicoDuration?.());
   if(!canUseTiming&&full&&a.isPrepared()){try{return a.connect(source)}catch(e){window.mariaLipLastError={name:String(e?.name||"Error"),message:String(e?.message||e).slice(0,180)}}}
   try{return a.connectBasic(source,ctx,canUseTiming?{timing:durationTiming,clock:durationClock}:null)}catch{return null}
  };
  route=attachReady(avatar,!phone);
  if(!route){source.connect(ctx.destination);direct=true}
  state.liveAvatarRoute=route;state.audioSource=source;state.speaking=true;
  setAvatarStatus(route?.timingEligible?"Мимика по длительностям речи · эксперимент, резерв по звуку":route?.mode==="full"?"Живая мимика · синхронно с речью":route?.mode==="basic"?"Лёгкая мимика по звуку · не точная артикуляция":faceWait==="timeout"?"Голос без мимики · лицо не успело загрузиться":avatarUnavailableLabel());
  setAvatarTalking(Boolean(route));
  window.mariaAudioPlaybackDiagnostics={status:"playing",contextState:ctx.state,engine:data.engine||"server",samples:buffer.length,sampleRate:buffer.sampleRate,route:route?.mode||"direct",durationTimingEligible:Boolean(route?.timingEligible),faceWait,faceWaitMs:Math.round(performance.now()-faceStarted),startedAt:performance.now()};
   if(window.mariaVoiceTiming?.request===id)window.mariaVoiceTiming={...window.mariaVoiceTiming,startedMs:Math.round(performance.now()-window.mariaVoiceTiming.requestAt),engine:data.engine||"server",faceWait};
  state.activeAudioFaceCanvas=route?$("mariaLiveCanvas"):null;
  state.activeAudioFaceLost=canvas=>{
   if(id!==state.voiceRequest||state.audioSource!==source||!state.speaking||state.activeAudioFaceCanvas!==canvas)return;
   // live.js disconnects the failed analyser and keeps the exact source audible.
   // Do not connect it again (would risk double playback). The remaining clock
   // now follows the directly audible source rather than a stale viseme delay.
   route=null;direct=true;state.liveAvatarRoute=null;state.activeAudioFaceCanvas=null;
   window.mariaAudioPlaybackDiagnostics={...window.mariaAudioPlaybackDiagnostics,route:"direct-context-lost",faceWait:"context-lost"};sayStatus("Мария говорит · без мимики");
  };
  source.onended=()=>{
   const finish=()=>{if(id===state.voiceRequest&&state.audioSource===source){setMariaBodySpeech(false);state.activeAudioFaceLost=null;state.activeAudioFaceCanvas=null;stopSpeechRoute();state.audioSource=null;state.speaking=false;setAvatarTalking(false);if(window.mariaLiveDiagnostics)setAvatarStatus(avatarReadyLabel());sayStatus("Ответ завершён");window.mariaAudioPlaybackDiagnostics={...window.mariaAudioPlaybackDiagnostics,status:"ended"};for(const b of soundBars)b.style.height="4px";if(avatar&&!avatar.isPrepared()&&!route?.timingEligible)setTimeout(()=>{if(id===state.voiceRequest&&!state.speaking)warmMariaHeavy(avatar,ctx)},150)}};
   if(route?.delay)state.liveAvatarFinish=setTimeout(finish,Math.ceil(route.delay*1000)+80);else finish()
  };
  try{start=ctx.currentTime;source.start(start)}catch(e){stopSpeechRoute();state.audioSource=null;state.speaking=false;throw e}
  // Same decoded PCM and audible route clock; no independent wall-clock animation.
  const pcmChannels=Array.from({length:buffer.numberOfChannels},(_,channel)=>buffer.getChannelData(channel));
  const speechClock=()=>{
   if(id!==state.voiceRequest||!state.voiceEnabled||state.audioSource!==source||!state.speaking||ctx.state!=="running")return null;
   return {channels:pcmChannels,sampleRate:buffer.sampleRate,time:ctx.currentTime-start-(route?.delay||0)};
  };
  setMariaBodySpeech(true,speechClock);
  if(speechPanel.classList.contains("show-full"))loadMariaBody();
  // Audible PCM is already playing. A cold or blocked face must never delay it.
  if(!route&&faceWait==="timeout"&&facePromise)facePromise.then(outcome=>{
   if(id!==state.voiceRequest||state.audioSource!==source||!state.speaking||!outcome.avatar)return;
   const a=outcome.avatar;avatar=a;const next=attachReady(a,false);
   if(!next)return;
   if(direct){try{source.disconnect(ctx.destination);direct=false}catch{next.stop();return}}
   route=next;state.liveAvatarRoute=route;state.activeAudioFaceCanvas=$("mariaLiveCanvas");setAvatarTalking(true);setAvatarStatus(route.timingEligible?"Мимика по длительностям речи · эксперимент, резерв по звуку":"Лёгкая мимика по звуку · не точная артикуляция");
   window.mariaAudioPlaybackDiagnostics={...window.mariaAudioPlaybackDiagnostics,route:route.mode,durationTimingEligible:Boolean(route.timingEligible)};sayStatus("Мария говорит · мимика по звуку")
  }).catch(()=>{if(id===state.voiceRequest&&state.speaking)setAvatarStatus(avatarUnavailableLabel())});
  const animate=()=>{if(id!==state.voiceRequest||state.audioSource!==source)return;const t=Math.max(0,ctx.currentTime-start-(route?.delay||0));const cue=data.cues[Math.min(data.cues.length-1,Math.max(0,Math.floor(t/.04)))];const openness=Number(cue?.open||0);soundBars.forEach((b,i)=>b.style.height=(4+Math.round(openness*(11+(i%3)*2)))+"px");state.lipFrame=requestAnimationFrame(animate)};
  animate();sayStatus(route?(isLocal?"Мария говорит резервным голосом":"Мария говорит"):"Мария говорит · без мимики")
 }else{
  const audio=new Audio("data:audio/wav;base64,"+data.audio);state.audio=audio;await audio.play();if(id!==state.voiceRequest){audio.pause();return}state.speaking=true;setMariaBodySpeech(true);sayStatus(isLocal?"Мария говорит локальным голосом · без мимики":"Мария говорит · без мимики");setAvatarTalking(false);setAvatarStatus("Голос без мимики · аудиоконтекст недоступен");
  window.mariaAudioPlaybackDiagnostics={status:"playing",contextState:"html-audio",engine:data.engine||"server",route:"html-audio",faceWait:"no-audio-context"};
  audio.onended=()=>{if(id===state.voiceRequest){setMariaBodySpeech(false);state.audio=null;state.speaking=false;sayStatus("Ответ завершён");window.mariaAudioPlaybackDiagnostics={...window.mariaAudioPlaybackDiagnostics,status:"ended"}}}
 }
}
async function speak(text){
 text=conciseMobileSpeech(prepareTileSpeech(text));if(initialWelcomeRendering)return;state.lastSpeech=text;
 // Initial catalog offers are text only. Only explicit consent begins audio; this prevents
 // a late catalog render cancelling the short dynamically generated greeting.
 // The first automatically rendered offer must never interrupt the recorded greeting.
 if(initialWelcomeRendering&&mariaWalkActive&&!mariaWalkPersistent){mariaWalkPendingSpeech=state.voiceEnabled&&text?text:null;return}
 // R11 shortlist rendering deliberately sends written reply and spoken copy separately.
 // Intercept the real spoken copy exactly once instead of interrupting it from reply().
 if(mariaWalkWelcome){
  mariaWalkWelcome=false;
  if(!mariaWalkSeen&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){playMariaWalk(state.voiceEnabled&&text?text:null);return}
 }
 if(!state.voiceEnabled||!text)return;
 stopSpeech();state.readySpeech=null;state.activeSpeechText=text;const id=state.voiceRequest;unlockAudio();sayStatus(mobileSpeechPolicy()?"Ответ на экране · включаю звук…":"Мария готовит ответ…");
 window.mariaVoiceTiming={request:id,requestAt:performance.now(),mobile:mobileSpeechPolicy()};
 if(!picoServerPreview&&!state.localVoicePreferred&&state.deviceVoicePreferred&&speakDevice(text,id))return;
 const controller=new AbortController();state.voiceAbort=controller;let timer=0,mobileWaitTimer=0,mobileWaitExpired=false;
 // Bound the entire mobile *preparation* path, including cold worker startup,
 // dynamic imports and both server routes. Text is already visible.
 // Abort only this request: a slow older result may never start playback later.
 if(mobileSpeechPolicy())mobileWaitTimer=setTimeout(()=>{
  if(id!==state.voiceRequest||!state.voiceEnabled||controller.signal.aborted)return;
  mobileWaitExpired=true;controller.abort();
  if(state.voiceAbort===controller)state.voiceAbort=null;
  window.mariaVoiceFailure={...window.mariaVoiceFailure,backup:"MOBILE_PREPARATION_TIMEOUT"};
  state.deviceVoicePreferred=true;
  if(!speakDevice(text,id))markAudioBlocked("Ответ уже на экране. Голос ещё не готов. Нажмите «Повторить звук».");
 },8000);
 try{
  let data=mobileSpeechPolicy()?mobileSpeechCache.get(text)||null:null;
  if(!data&&picoServerPreview&&(!mobileSpeechPolicy()||performance.now()>=picoRetryAfter)){
   try{
    const {tryPicoServerSpeech}=await import("./assets/maria-voice/maria-pico-server.mjs?v=20270101-pico-duration-r3");
    data=await tryPicoServerSpeech(text,{endpoint:voiceEndpoint+"/api/maria/speech",signal:controller.signal,timeoutMs:mobileSpeechPolicy()?5000:15000});
   }catch(e){window.mariaVoiceFailure={stage:"pico-preview",code:"optional-unavailable"}}
   if(controller.signal.aborted||id!==state.voiceRequest||!state.voiceEnabled)return;
   if(!data){if(mobileSpeechPolicy())picoRetryAfter=performance.now()+60000;sayStatus("Включаю резервный голос…")}
  }
  if(!data&&state.localVoicePreferred){
   try{
    const {synthesizeMariaVoice}=await import("./assets/maria-voice/voice-local.js?v=20261230-local-r2");
    data=await synthesizeMariaVoice(text,{signal:controller.signal,onStatus:message=>{if(!controller.signal.aborted&&id===state.voiceRequest&&state.voiceEnabled)sayStatus(message)}});
   }catch(e){
    if(controller.signal.aborted||id!==state.voiceRequest||!state.voiceEnabled)return;
    window.mariaVoiceFailure={stage:"local",code:String(e?.message||e).slice(0,120)};
    sayStatus("Локальный голос недоступен · проверяю резервный звук…");
   }
  }
  if(controller.signal.aborted||id!==state.voiceRequest||!state.voiceEnabled)return;
  if(!data){
   if(!mobileWaitTimer)timer=setTimeout(()=>controller.abort(),20000);
   const res=await fetch(voiceEndpoint+"/api/maria/speech",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:String(text).slice(0,500)}),signal:controller.signal});
   if(!res.ok)throw Error("Speech HTTP "+res.status);
   data=await res.json();
   clearTimeout(timer);timer=0;
  }
  if(controller.signal.aborted||id!==state.voiceRequest||!state.voiceEnabled)return;
  if(!data.audio||!Array.isArray(data.cues))throw Error("Invalid speech");
  clearTimeout(mobileWaitTimer);mobileWaitTimer=0;
  state.readySpeech={data,text};
  if(mobileSpeechPolicy()){mobileSpeechCache.set(text,data);if(mobileSpeechCache.size>6)mobileSpeechCache.delete(mobileSpeechCache.keys().next().value)}
  try{await playReadyMariaAudio(data,id)}catch{if(id===state.voiceRequest&&state.voiceEnabled)markAudioBlocked("Ответ готов. Браузер не разрешил звук — нажмите «Повторить звук».")}
 }catch(e){if(!mobileWaitExpired&&id===state.voiceRequest&&state.voiceEnabled){window.mariaVoiceFailure={...window.mariaVoiceFailure,backup:String(e?.message||e).slice(0,120)};state.deviceVoicePreferred=true;if(!speakDevice(text,id)){markAudioBlocked("Голос временно недоступен. Ответ доступен текстом; можно повторить звук.")}}}
 finally{clearTimeout(timer);clearTimeout(mobileWaitTimer);if(state.voiceAbort===controller)state.voiceAbort=null}
}
function toggleMariaVoice(){
 if(!state.voiceEnabled)salesEvent("consultation_started");
 state.voiceEnabled=!state.voiceEnabled;state.voiceOptedOut=!state.voiceEnabled;syncVoiceButton();
 if(state.voiceEnabled){
  showLiveConsultant();unlockAudio();
  // Start dynamically generated short Russian greeting even before catalog readiness.
  const text=state.userEngaged?(state.lastSpeech||state.lastReply):null;
  speak(text||"Здравствуйте! Я Мария. Чем вам помочь?")
 }else if(mariaWalkActive&&!mariaWalkPersistent){mariaWalkPendingSpeech=null;sayStatus("Видеоприветствие без звука")}
 else stopSpeech()
}
$("toggleVoice").addEventListener("click",toggleMariaVoice);
$("mariaHeadVoice")?.addEventListener("click",toggleMariaVoice);
$("mariaWalkVoice")?.addEventListener("click",toggleMariaVoice);
$("mariaQuickVoice")?.addEventListener("click",toggleMariaVoice);
$("microphone").addEventListener("click",()=>{
 const R=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!R){reply("Голосовой ввод недоступен в этом браузере. Напишите вопрос в поле ниже.");return}
 activateQuestionVoice();const recognition=new R();recognition.lang="ru-RU";recognition.interimResults=false;recognition.maxAlternatives=1;
 $("microphone").disabled=true;$("microphone").textContent="🔴";
 const done=()=>{$("microphone").disabled=false;$("microphone").textContent="🎙"};
 recognition.onresult=e=>{const text=e.results?.[0]?.[0]?.transcript?.trim();done();if(text)submitQuestion(text)};
 recognition.onerror=()=>{done();sayStatus("Не удалось распознать речь. Можно написать вопрос.")};
 recognition.onend=done;try{recognition.start()}catch{done()}
});
// A recorded welcome clip is never represented as live speech or continuously walking.
function renderMariaWalkCompactStatus(){
 const label=$("mariaWalkProgress"),box=$("mariaWalkOverlay");if(!label||!box)return;
 const full=label.dataset.fullText||"Записанное движение";let short=full;
 if(box.classList.contains("is-mini")){
  const seconds=full.match(/(\d+) из 5 секунд/),frame=full.match(/кадр (\d+) из 124/);
  if(seconds)short="Видео "+seconds[1]+"/5 с";
  else if(frame)short="Кадр "+frame[1]+"/124";
  else if(/не загруз|ошибка/i.test(full))short="Запись не загрузилась";
  else if(/загруж|запуск|задерж/i.test(full))short="Загрузка записи";
  else short=box.classList.contains("is-keyboard")?"Запись движения":"Запись · голос отдельно";
 }
 label.textContent=short;label.title=full;
}
function setMariaWalkProgress(text,brief=text){
 const status=$("walkStatus"),overlay=$("mariaWalkProgress"),quick=$("mariaQuickMotionStatus");
 if(status){status.hidden=false;status.textContent=text}
 if(overlay){overlay.dataset.fullText=text;renderMariaWalkCompactStatus()}
 if(quick)quick.textContent=brief;
}
// Keep the real media element at the body root for the entire recording.
// A fixed child of a transformed/backdrop-filtered portrait can be clipped on
// iOS. Position from the current visual viewport rather than a 45% visibility
// heuristic; never display a half-offscreen full-height recording.
// Do not cover an active text input when Telegram's keyboard resizes only
// the visual viewport (and sometimes reports viewport height separately).
// The same-origin embedded consultant reads only this numeric viewport capability.
function mariaViewportBridge(){
 try{
  if(window.parent!==window&&new URLSearchParams(location.search).get("embedded")==="1"&&window.parent.location.origin===location.origin&&window.frameElement?.tagName==="IFRAME"){
   const b=window.parent.omniTitanTelegramViewport;if(typeof b?.getHeight==="function"&&typeof b?.subscribe==="function")return b
  }
 }catch{}
 return null
}
function mariaTelegramHeight(){
 try{
  const bridge=mariaViewportBridge();
  if(bridge){const h=bridge.getHeight(),offset=Math.max(0,window.frameElement.getBoundingClientRect().top);const available=Number.isFinite(h)?h-offset:null;return Number.isFinite(available)&&available>60?available:null}
  const h=Number(window.Telegram?.WebApp?.viewportHeight);return Number.isFinite(h)&&h>60&&h<10000?h:null
 }catch{return null}
}
function mariaTelegramViewportSource(){try{return mariaViewportBridge()?"parent-shell":window.Telegram?.WebApp?"local-sdk":"browser"}catch{return "browser"}}
function layoutMariaWalk(){
 const overlay=$("mariaWalkOverlay"),portrait=$("portraitStage");if(!overlay||!portrait||!mariaWalkInline)return;
 const v=window.visualViewport,vx=v?.offsetLeft||0,vy=v?.offsetTop||0,vw=v?.width||innerWidth;
 const tgH=mariaTelegramHeight(),baseH=v?.height||innerHeight;
 const vh=Number.isFinite(tgH)&&tgH>60?Math.min(baseH,tgH):baseH;
 const safe=8,r=portrait.getBoundingClientRect(),active=document.activeElement;
 const input=active instanceof HTMLElement&&active.matches("input:not([type=button]):not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]")?active:null;
 const protect=input?(input.closest(".chat-composer,.search-bar")||input).getBoundingClientRect():null;
 const typing=Boolean(protect&&protect.bottom>vy&&protect.top<vy+vh);
 const fits=!typing&&r.top>=vy+safe&&r.left>=vx+safe&&r.bottom<=vy+vh-safe&&r.right<=vx+vw-safe;
 let w=fits?r.width:Math.min(vw*.42,168,Math.max(72,vw-2*safe)),h=fits?r.height:Math.min(vh*.48,255,Math.max(80,vh-2*safe));
 let x=fits?r.left:vx+vw-w-safe,y=fits?r.top:vy+safe,tooSmall=false;
 if(typing){
  const spaceAbove=Math.max(0,Math.min(vh,protect.top-vy)-2*safe);
  const spaceBelow=Math.max(0,vy+vh-Math.max(vy,protect.bottom)-2*safe);
  const useAbove=spaceAbove>=spaceBelow,available=useAbove?spaceAbove:spaceBelow;
  h=Math.min(h,available);w=Math.min(w,Math.max(72,h*.74));
  x=vx+vw-w-safe;y=useAbove?vy+safe:Math.max(vy,protect.bottom)+safe;
  // When there is literally no room, give typing priority. Motion resumes
  // visibly when keyboard closes; never hide the customer's input.
  if(h<100){
   const leftGap=Math.max(0,protect.left-vx-2*safe),rightGap=Math.max(0,vx+vw-protect.right-2*safe);
   if(Math.max(leftGap,rightGap)>=90){
    const useLeft=leftGap>=rightGap;w=Math.min(Math.max(leftGap,rightGap),168,vw*.42);h=Math.min(vh-2*safe,255,w*1.55);
    x=useLeft?vx+safe:protect.right+safe;y=vy+safe
   }
  }
  tooSmall=h<70||w<60;
 }
 overlay.classList.toggle("is-mini",!fits);overlay.classList.toggle("is-keyboard",typing);overlay.classList.toggle("is-keyboard-tiny",tooSmall);
 overlay.style.setProperty("--maria-walk-x",Math.round(x)+"px");overlay.style.setProperty("--maria-walk-y",Math.round(y)+"px");
 overlay.style.setProperty("--maria-walk-w",Math.floor(w)+"px");overlay.style.setProperty("--maria-walk-h",Math.floor(h)+"px");
 renderMariaWalkCompactStatus();if(tooSmall&&$("mariaQuickMotionStatus"))$("mariaQuickMotionStatus").textContent="Движение свёрнуто на время ввода; вернётся после клавиатуры"
}
// Layout updates do not depend on requestAnimationFrame: keyboard/low-power
// WebViews may throttle it to a few callbacks or suspend it while typing.
function scheduleMariaWalkLayout(){layoutMariaWalk()}
window.addEventListener("scroll",scheduleMariaWalkLayout,{passive:true,capture:true});window.addEventListener("resize",scheduleMariaWalkLayout,{passive:true});
window.visualViewport?.addEventListener("resize",scheduleMariaWalkLayout,{passive:true});window.visualViewport?.addEventListener("scroll",scheduleMariaWalkLayout,{passive:true});
document.addEventListener("focusin",scheduleMariaWalkLayout);document.addEventListener("focusout",()=>setTimeout(scheduleMariaWalkLayout,0));
let mariaTelegramViewportEvents=0,releaseMariaTelegramViewport=null;
const onMariaTelegramViewport=()=>{mariaTelegramViewportEvents++;scheduleMariaWalkLayout()};
try{
 const bridge=mariaViewportBridge();
 if(bridge)releaseMariaTelegramViewport=bridge.subscribe(onMariaTelegramViewport);
 else{const tg=window.Telegram?.WebApp;tg?.onEvent?.("viewportChanged",onMariaTelegramViewport);releaseMariaTelegramViewport=()=>{try{tg?.offEvent?.("viewportChanged",onMariaTelegramViewport)}catch{}}}
}catch{}
function releaseMariaTelegramViewportBinding(){try{releaseMariaTelegramViewport?.()}catch{}releaseMariaTelegramViewport=null}
window.addEventListener("pagehide",releaseMariaTelegramViewportBinding,{once:true});
window.mariaTelegramViewportDiagnostics=Object.freeze({get source(){return mariaTelegramViewportSource()},get height(){return mariaTelegramHeight()},get events(){return mariaTelegramViewportEvents}});
function setMariaWalkPresentation(inline){
 const overlay=$("mariaWalkOverlay");if(!overlay)return;
 if(overlay.parentElement!==mariaWalkHome)mariaWalkHome?.append(overlay);
 mariaWalkInline=inline;overlay.classList.toggle("is-inline",inline);
 if(inline){overlay.setAttribute("role","region");overlay.removeAttribute("aria-modal");layoutMariaWalk()}
 else{overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.classList.remove("is-mini","is-keyboard","is-keyboard-tiny");for(const k of ["x","y","w","h"])overlay.style.removeProperty("--maria-walk-"+k)}
}
function syncMariaMotionButtons(){
 const active=mariaPresenceEnabled;
 for(const id of ["mariaQuickMotion","playIntro"]){const b=$(id);if(b){b.setAttribute("aria-pressed",String(active));b.textContent=active?"■ Остановить запись":"▶ Посмотреть запись движения"}}
 const skip=$("mariaWalkSkip");if(skip)skip.textContent=mariaWalkPersistent?"Остановить":"Пропустить";
 window.mariaPresenceDiagnostics.enabled=active;window.mariaPresenceDiagnostics.completedCycles=mariaPresenceCycles
}
function ensureMariaPresence(){
 if(window.matchMedia("(max-width:790px)").matches)return; // mobile recording is explicit once-only, never a viewport-following loop
 if(!catalogLoading&&mariaPresenceEnabled&&!document.hidden&&!mariaWalkActive&&!mariaPresenceLoop)playMariaWalk(null,true,true)
}
function setMariaPresenceEnabled(enabled){
 mariaPresenceEnabled=Boolean(enabled);
 if(!mariaPresenceEnabled){
  if(mariaPresenceLoop){clearTimeout(mariaPresenceLoop);mariaPresenceLoop=0}
  if(mariaWalkActive||mariaWalkPersistent)finishMariaWalk("pause",false);
  else setMariaWalkProgress("Движение остановлено. Можно включить по желанию.","Движение выключено")
 }else{mariaPresencePreferFrames=false;mariaPresenceForceCanvas=false;ensureMariaPresence()}
 syncMariaMotionButtons()
}
function toggleMariaPresence(){if(window.matchMedia("(max-width:790px)").matches){if(mariaWalkActive)finishMariaWalk("skip",false);else playMariaWalk(null,false,false);return}setMariaPresenceEnabled(!mariaPresenceEnabled)}
document.addEventListener("visibilitychange",()=>{
 if(document.hidden&&mariaWalkPersistent){if(mariaPresenceLoop){clearTimeout(mariaPresenceLoop);mariaPresenceLoop=0}finishMariaWalk("background",false)}
 else if(!document.hidden)ensureMariaPresence()
});
function finishMariaWalk(reason,resume){
 if(!mariaWalkActive&&!mariaWalkPersistent)return;
 const persistent=mariaWalkPersistent;
 ++mariaWalkGeneration;mariaWalkActive=false;
 if(mariaWalkTimer){clearInterval(mariaWalkTimer);mariaWalkTimer=0}
 if(mariaWalkFrameRequest){cancelAnimationFrame(mariaWalkFrameRequest);mariaWalkFrameRequest=0}
 if(mariaWalkFrameTimer){clearTimeout(mariaWalkFrameTimer);mariaWalkFrameTimer=0}
 if(mariaWalkImageTimer){clearTimeout(mariaWalkImageTimer);mariaWalkImageTimer=0}
 const image=$("mariaNativeRecordedAnimation");if(image){image.onload=image.onerror=null;image.hidden=true;image.removeAttribute("src")}
 const diag=window.mariaRecordedWalkDiagnostics;
 if(diag){diag.complete=reason==="end";diag.reason=reason}
 const video=$("mariaIntroVideo"),pending=mariaWalkPendingSpeech;mariaWalkPendingSpeech=null;
 if(persistent&&reason==="end"&&mariaPresenceEnabled&&!document.hidden){
  mariaPresenceCycles++;window.mariaPresenceDiagnostics.completedCycles=mariaPresenceCycles;
  if(diag?.mode==="recorded-frames")mariaPresencePreferFrames=true;
  // Keep the last real recorded frame visible between replays; no voice,
  // catalogue state or browsing interaction is reset at a loop boundary.
  try{video.pause()}catch{}
  setMariaWalkProgress("Записанное движение повторяется · живой голос отдельно","Мария в движении · голос отдельно");
  mariaPresenceLoop=setTimeout(()=>{mariaPresenceLoop=0;ensureMariaPresence()},120);
  syncMariaMotionButtons();refreshAvatarPip();return
 }
 mariaWalkPersistent=false;
 if(persistent&&reason==="error")mariaPresenceEnabled=false;
 mariaWalkFrameMode=false;
 try{video.pause();video.removeAttribute("src");video.load()}catch{}
 video.hidden=false;$("mariaRecordedFrames").hidden=true;
 $("mariaWalkOverlay").hidden=true;setMariaWalkPresentation(false);
 speechPanel.classList.remove("video-playing");
 $("playIntro").textContent="▶ Мария в движении";
 const finished=reason==="error"?"Запись не загрузилась. Подбор остаётся доступным; включите движение для повторной попытки.":reason==="background"?"Движение приостановлено, пока страница скрыта.":"Записанное движение остановлено.";
 setMariaWalkProgress(finished,finished);syncMariaMotionButtons();
 $("bodyStatus").hidden=!speechPanel.classList.contains("show-full");avatarPipDismissed=false;refreshAvatarPip();
 if(window.mariaLiveDiagnostics)setAvatarStatus(avatarReadyLabel());
 else setAvatarStatus("Живая мимика загрузится при озвучке");
 if(speechPanel.classList.contains("show-full"))loadMariaBody();
 if(resume&&pending&&state.voiceEnabled)speak(pending);
 else if(reason!=="cancel"&&!state.speaking)sayStatus(reason==="error"?"Подбор доступен · можно повторить движение":"Коллекции готовы · включите голос или выберите карточку")
}
// Only real decoded consecutive frames from the owner-approved 124-frame, 24-fps MP4.
// A stalled native decoder is replaced once; no generated pose or fake speaking.
// The native animated image is an exact lossless conversion of the 124
// existing approved frame-sheet crops. Its browser image animation does not
// depend on JS rAF or on HTMLVideoElement autoplay policy.
function startMariaNativeAnimation(id,cause="native-error"){
 if(!mariaWalkPersistent||mariaPresenceForceCanvas){startMariaRecordedFrames(id,cause);return}
 if(!mariaWalkActive||id!==mariaWalkGeneration||mariaWalkFrameMode)return;
 mariaWalkFrameMode=true;if(mariaWalkTimer){clearInterval(mariaWalkTimer);mariaWalkTimer=0}
 const video=$("mariaIntroVideo"),canvas=$("mariaRecordedFrames"),img=$("mariaNativeRecordedAnimation"),diag=window.mariaRecordedWalkDiagnostics;
 if(!img){mariaWalkFrameMode=false;startMariaRecordedFrames(id,cause);return}
 try{video.pause();video.removeAttribute("src");video.load()}catch{}
 setMariaWalkProgress("Загружаю записанную анимацию без звука…","Загружаю записанную анимацию");
 diag.mode="native-animated-loading";diag.fallbackCause=cause;diag.fallbackAtMs=performance.now()-diag.requestedAt;diag.sourceFrameCount=124;diag.framesDrawn=null;
 const active=()=>mariaWalkActive&&mariaWalkPersistent&&id===mariaWalkGeneration;
 const ok=()=>{if(!active())return;if(mariaWalkImageTimer){clearTimeout(mariaWalkImageTimer);mariaWalkImageTimer=0}
  if(img.naturalWidth!==192||img.naturalHeight!==280){fail();return}
  diag.mode="native-animated-webp";diag.nativeImageLoaded=true;diag.actualFrameCounterAvailable=false;window.mariaPresenceDiagnostics.nativeAnimationLoaded=true;
  video.hidden=true;canvas.hidden=true;img.hidden=false;setMariaWalkProgress("Записанная анимация · голос звучит отдельно","Мария показывает записанное движение");layoutMariaWalk()
 };
 const fail=()=>{if(!active())return;if(mariaWalkImageTimer){clearTimeout(mariaWalkImageTimer);mariaWalkImageTimer=0}
  img.onload=img.onerror=null;img.hidden=true;img.removeAttribute("src");mariaWalkFrameMode=false;mariaPresenceForceCanvas=true;diag.nativeImageLoaded=false;startMariaRecordedFrames(id,"animated-image-unavailable")
 };
 img.onload=ok;img.onerror=fail;img.hidden=true;img.removeAttribute("src");img.src="assets/maria-approved-walk-native-20261227.webp?v=exact-r1";
 mariaWalkImageTimer=setTimeout(fail,7000);
}
// Last fallback: advance according to monotonic elapsed time, not one frame
// per rAF callback. If a battery-saving WebView throttles timers, skip only
// overdue recorded frames and report the actual number displayed (never 124
// unless 124 really were displayed).
async function startMariaRecordedFrames(id,cause="native-error"){
 if(!mariaWalkActive||id!==mariaWalkGeneration||mariaWalkFrameMode)return;
 mariaWalkFrameMode=true;if(mariaWalkTimer){clearInterval(mariaWalkTimer);mariaWalkTimer=0}
 const video=$("mariaIntroVideo"),canvas=$("mariaRecordedFrames"),ctx=canvas.getContext("2d",{alpha:false});
 if(!ctx){finishMariaWalk("error",true);return}
 try{video.pause();video.removeAttribute("src");video.load()}catch{}
 setMariaWalkProgress("Загружаю сохранённые кадры · можно остановить.","Загружаю сохранённые кадры");
 const diag=window.mariaRecordedWalkDiagnostics;
 diag.fallbackCause=cause;diag.fallbackAtMs=performance.now()-diag.requestedAt;diag.mode="recorded-frames";diag.framesDrawn=0;diag.lastFrame=-1;diag.skippedFrames=0;diag.peakDecodedSheets=0;
 const cache=new Map(),period=1000/24,active=()=>mariaWalkActive&&mariaWalkFrameMode&&id===mariaWalkGeneration;
 let started=0,last=-1;
 function getSheet(i){
  if(cache.has(i))return cache.get(i);
  const p=new Promise((resolve,reject)=>{
   const img=new Image(),timer=setTimeout(()=>{img.onload=img.onerror=null;reject(Error("recorded-frame-timeout"))},7000);
   img.onload=()=>{clearTimeout(timer);if(img.naturalWidth!==1536||img.naturalHeight!==1120){reject(Error("recorded-frame-size"));return}resolve(img)};
   img.onerror=()=>{clearTimeout(timer);reject(Error("recorded-frame-unavailable"))};
   img.src="assets/maria-approved-walk-frames/frame-"+String(i+1).padStart(2,"0")+".webp"
  });
  p.catch(()=>{});cache.set(i,p);diag.peakDecodedSheets=Math.max(diag.peakDecodedSheets,cache.size);return p
 }
 const failed=()=>{if(active()){cache.clear();finishMariaWalk("error",true)}};
 const schedule=delay=>{if(active())mariaWalkFrameTimer=setTimeout(tick,Math.max(1,delay))};
 async function tick(){
  mariaWalkFrameTimer=0;if(!active()){cache.clear();return}
  if(last===123){cache.clear();finishMariaWalk("end",true);return}
  const i=started===0?0:Math.min(123,Math.max(last+1,Math.floor((performance.now()-started)/period)));
  const si=Math.floor(i/8),slot=i%8;
  try{
   for(const key of cache.keys())if(key!==si&&key!==si+1)cache.delete(key);
   const sheet=await getSheet(si);if(!active())return;
   if(si<15)getSheet(si+1);
   ctx.drawImage(sheet,(slot%4)*384,Math.floor(slot/4)*560,384,560,0,0,384,560);
   if(started===0){started=performance.now();video.hidden=true;canvas.hidden=false;diag.startedAt=started}
   diag.skippedFrames+=Math.max(0,i-last-1);last=i;diag.framesDrawn++;diag.lastFrame=i;
   if(i===0||Math.floor(i/24)!==Math.floor((i-1)/24)||i===123)setMariaWalkProgress("Записанное движение · кадр "+(i+1)+" из 124","Мария показывает записанное движение");
   if(i===123){diag.finishedDrawingAt=performance.now();schedule(period);return}
   schedule(started+(i+1)*period-performance.now())
  }catch{failed()}
 }
 setTimeout(()=>{if(active()&&diag.framesDrawn===0)setMariaWalkProgress("Кадры ещё загружаются. Можно остановить.","Кадры ещё загружаются")},4000);
 tick()
}
async function playMariaWalk(afterSpeech=null,inline=false,persistent=false){
 if(mariaWalkActive){if(!persistent)finishMariaWalk("skip",true);return}
 mariaWalkSeen=true;if(!persistent)stopSpeech();mariaWalkPersistent=persistent;
 const video=$("mariaIntroVideo"),id=++mariaWalkGeneration;
 mariaWalkActive=true;mariaWalkFrameMode=false;mariaWalkPendingSpeech=afterSpeech;avatarPipDismissed=false;
 // Explicit recording is separate and never changes the chosen portrait framing.
 setMariaWalkPresentation(window.matchMedia("(max-width:790px)").matches?false:inline);$("mariaWalkOverlay").hidden=false;refreshAvatarPip();
 $("playIntro").textContent="■ Пропустить видео";
 setMariaWalkProgress("Запускаю записанное движение · голос отдельно","Запускаю записанное движение");syncMariaMotionButtons();
 setAvatarStatus("Записанное движение · голос отдельно");if(!state.speaking)sayStatus(state.voiceEnabled?"Мария готова предложить варианты голосом":"Мария показывает записанное движение · включите голос");
 $("mariaRecordedFrames").hidden=true;$("mariaNativeRecordedAnimation").hidden=true;video.hidden=false;
 video.muted=true;video.defaultMuted=true;video.volume=0;video.loop=false;video.playsInline=true;
 window.mariaRecordedWalkDiagnostics={mode:"native",inline,persistent,sequence:++mariaWalkSequence,requestedAt:performance.now(),nativeLast:0,framesDrawn:0,complete:false,reason:null};
 window.mariaPresenceDiagnostics.lastSequence=mariaWalkSequence;
 let last=0,lastAt=performance.now(),startAt=lastAt,lastShown=-1;
 if(persistent&&mariaPresencePreferFrames){startMariaNativeAnimation(id,"recorded-repeat");return}
 video.src=video.dataset.walkSrc;
 mariaWalkTimer=setInterval(()=>{
  if(!mariaWalkActive||id!==mariaWalkGeneration||mariaWalkFrameMode)return;
  const now=performance.now(),t=video.currentTime;
  if(document.hidden){lastAt=now;startAt=now;return}
  if(t>last+.035){last=t;lastAt=now;window.mariaRecordedWalkDiagnostics.nativeLast=t;const seconds=Math.floor(t);if(seconds!==lastShown){lastShown=seconds;setMariaWalkProgress("Записанное движение · "+seconds+" из 5 секунд","Мария показывает записанное движение")}}
  if((video.readyState>=2&&now-lastAt>900)||now-lastAt>2000)startMariaNativeAnimation(id,"native-stall");
  else if(last===0&&now-startAt>800)setMariaWalkProgress("Запуск видео задерживается. Можно пропустить.","Запуск движения задерживается")
 },200);
 try{await video.play()}catch{if(id===mariaWalkGeneration)startMariaNativeAnimation(id,"play-rejected")}
}
$("playIntro").addEventListener("click",toggleMariaPresence);
$("mariaQuickMotion")?.addEventListener("click",toggleMariaPresence);
$("mariaWalkRestart")?.addEventListener("click",()=>{if(window.matchMedia("(max-width:790px)").matches){if(mariaWalkActive)finishMariaWalk("restart",false);playMariaWalk(null,false,false);return}const wasImage=window.mariaRecordedWalkDiagnostics?.mode==="native-animated-webp";if(mariaPresenceLoop){clearTimeout(mariaPresenceLoop);mariaPresenceLoop=0}if(mariaWalkActive||mariaWalkPersistent)finishMariaWalk("restart",false);mariaPresenceEnabled=true;mariaPresencePreferFrames=true;mariaPresenceForceCanvas=wasImage;ensureMariaPresence();syncMariaMotionButtons()});
$("mariaWalkSkip").addEventListener("click",()=>{if(mariaWalkPersistent)setMariaPresenceEnabled(false);else finishMariaWalk("skip",true)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&mariaWalkActive){if(mariaWalkPersistent)setMariaPresenceEnabled(false);else finishMariaWalk("skip",true)}});
$("mariaIntroVideo").addEventListener("playing",()=>{if(mariaWalkActive&&!mariaWalkFrameMode)setMariaWalkProgress("Записанное движение · видео","Мария показывает записанное движение")});
$("mariaIntroVideo").addEventListener("ended",()=>{if(mariaWalkActive&&!mariaWalkFrameMode){window.mariaRecordedWalkDiagnostics.nativeLast=$("mariaIntroVideo").currentTime;finishMariaWalk("end",true)}});
$("mariaIntroVideo").addEventListener("error",()=>{if(mariaWalkActive&&!mariaWalkFrameMode)startMariaNativeAnimation(mariaWalkGeneration,"native-error")});
let pendingShowroomContext=null;
function importShowroomSelection(input){
 if(!input||typeof input!=="object")return;
 if(!state.products.length){pendingShowroomContext=input;return}
 const surfaces=["floor","wall"];
 for(const type of surfaces){const key=input[type];if(typeof key!=="string"||key.length>250)continue;
  const product=state.products.find(p=>productKey(p)===key);if(!product)continue;
  if(state.selected[type]&&productKey(state.selected[type])!==key)state.designLayouts[type]=null;state.selected[type]=product;++tileUploadGeneration[type];state.textures[type]=null;
 }
 const allowed={length:[.1,100],width:[.1,100],height:[.1,20],openings:[0,300],reserve:[0,50]};
 for(const [id,[min,max]] of Object.entries(allowed)){const raw=input.dimensions?.[id];if(typeof raw!=="string"||!raw.trim())continue;const n=Number(raw);if(Number.isFinite(n)&&n>=min&&n<=max)$(id).value=String(n)}
 if(surfaces.includes(input.surface)){switchSurface(input.surface);state.dialog.activeSurface=input.surface;state.dialog.lastProduct=state.selected[input.surface]}
 $("floorChosen").textContent=state.selected.floor?state.selected.floor.brand+" · "+state.selected.floor.name:"Не выбран";
 $("wallChosen").textContent=state.selected.wall?state.selected.wall.brand+" · "+state.selected.wall.name:"Не выбраны";
 if(state.selected.floor||state.selected.wall){switchTo("roomSection");reply("Вижу выбранные материалы из примерочной: "+surfaces.filter(t=>state.selected[t]).map(t=>(t==="floor"?"пол":"стены")+" — "+state.selected[t].name).join("; ")+". Предлагаю сравнить более спокойные сочетания или рассчитать количество. Исходная примерка сохранена отдельно.",false);refreshSalesNudge()}
 renderProducts();calculate();drawRoom()
}
async function init(){
 try{
  const files=["data/official-axima-catalog.json","data/official-china-catalog.json"];
  const data=await Promise.all(files.map(async url=>{const r=await fetch(url,{cache:"no-cache"});if(!r.ok)throw Error(url+" HTTP "+r.status);return r.json()}));
  const all=data.flatMap(d=>Array.isArray(d.products)?d.products:[]).map(p=>({...p,surface:window.MariaFinishEvidence?.verified(p)||null}));
  if(!all.length)throw Error("Пустой каталог");
  const tileInfo=await fetch("data/tile-surface-gallery.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).catch(()=>null);
  const map=tileInfo?.products||{};
  const review=await fetch("data/tile-gallery-reviewed.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).catch(()=>null);
  const approved=new Set(review?.approved||[]);
  for(const p of all){const key=productKey(p),entry=map[key];if(approved.has(key)&&entry?.status==="gallery_surface_candidate"&&/^assets\/tile-surfaces\/[a-f0-9]{16}\.(?:jpg|png)$/.test(entry.path)){p.surface_photo=entry.path;p.surface_photo_approximate=entry.source_kind==="showroom_slab_rectified";state.tileSurfaceStatus[key]=entry}}
  state.products=all.filter(p=>!BOBO_KEYS.has(productKey(p)));
  if(pendingShowroomContext){const ctx=pendingShowroomContext;pendingShowroomContext=null;importShowroomSelection(ctx)}
  $("catalogCountTop").textContent=state.products.length+" товаров · 6 коллекций BOBO";refreshSalesNudge();
  renderProducts();calculate();drawRoom();catalogLoading=false;
  $("mariaInitialLoading")?.remove();
  if(pendingInitialQuestions.length){const questions=pendingInitialQuestions.splice(0);for(const raw of questions)submitQuestion(raw)}
  else if(!state.userEngaged&&!state.selected.floor&&!state.selected.wall){
   // A muted real clip can autoplay; sound remains opt-in via a user gesture.
   // Never autoplay if reduced-motion is requested. Do not change any video asset.
   if(mariaPresenceEnabled)ensureMariaPresence();
   else if(!mariaWalkActive){setMariaWalkProgress("Записанная сцена доступна по нажатию. Мимика и движения фигуры подключаются к голосу.","Запись доступна отдельно · включите голос")}
   syncMariaMotionButtons();
   state.welcomeShown=true;initialWelcomeRendering=true;
   try{consultStarter("Здравствуйте! Я Мария. Для какой комнаты выбираем плитку? Начнём с пола и стен, сравним фотографии и посчитаем количество.")}
   finally{initialWelcomeRendering=false}
  }
 }catch{
  catalogLoading=false;pendingInitialQuestions=[];$("mariaInitialLoading")?.remove();
  $("catalogueCount").textContent="Каталог временно недоступен";
  $("catalogCountTop").textContent="Каталог не загрузился";
  $("products").textContent="Проверьте интернет-соединение и обновите страницу.";
  appendMessage("maria","Каталог пока не загрузился. Можно задать вопрос или попробовать обновить страницу.")
 }
}
window.mariaApp={state,switchTo,switchSurface,calculate,handleQuestion,stopSpeech,releaseTelegramViewport:releaseMariaTelegramViewportBinding,importShowroomSelection,buyerOpenRoom,buyerMore,buyerApplyOffer,buyerRemainingOffer,buyerDimensionApproval,buyerDimensionValid,buyerConfirmDimensions};
setPortraitFull(true,false);syncVoiceButton();syncMariaMotionButtons();init();
})();
// Release: verified photo upload surface identity and provenance.
