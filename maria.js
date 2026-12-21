"use strict";
(()=>{
const $=id=>document.getElementById(id);
const formatNumber=(n,d=2)=>Number(n||0).toLocaleString("ru-RU",{minimumFractionDigits:d,maximumFractionDigits:d});
const state={products:[],filtered:[],limit:12,tileSurfaceStatus:{},surface:"floor",selected:{floor:null,wall:null},textures:{floor:null,wall:null},scene:null,sceneSrc:"assets/bathroom-preview.webp",room:null,voiceEnabled:false,audio:null,audioSource:null,audioContext:null,voiceRequest:0,lipFrame:0,speaking:false,shortlist:[],roomName:"",lastReply:"",lastAudioResult:""};
const voiceEndpoint=window.MARIA_SPEECH_ENDPOINT||"https://ageart.com.ru/omnititan-maria";
const speechPanel=$("mariaPortraitBox"),soundBars=[...document.querySelectorAll("#soundBars i")];
const imgCache=new Map();
const norm=s=>String(s||"").toLocaleLowerCase("ru").replaceAll("ё","е").replace(/[×хx]/gi,"x").replace(/[^а-яa-z0-9]+/g," ").trim();
const translit={а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"kh",ц:"ts",ч:"ch",ш:"ch",щ:"sch",ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya"};
const latin=s=>norm(s).replace(/[а-я]/g,c=>translit[c]||c);
const productKey=p=>p.brand+"|"+p.name;
const parseFormat=p=>{const m=String(p?.format||"").match(/(\d{2,4})\s*[×xх*]\s*(\d{2,4})/i);return m?{a:+m[1],b:+m[2]}:null};
function sayStatus(text){$("voiceStatus").textContent=text}
function switchTo(id){
 for(const element of document.querySelectorAll(".workspace-section"))element.classList.toggle("active",element.id===id);
 for(const button of document.querySelectorAll(".workspace-tabs button")){
  const active=button.dataset.target===id;button.classList.toggle("active",active);button.setAttribute("aria-selected",String(active))
 }
 if(id==="roomSection")drawRoom();
 if(id==="calcSection")calculate();
}
for(const b of document.querySelectorAll(".workspace-tabs button"))b.addEventListener("click",()=>switchTo(b.dataset.target));
function switchSurface(surface){
 state.surface=surface;
 $("chooseFloor").setAttribute("aria-pressed",String(surface==="floor"));
 $("chooseWall").setAttribute("aria-pressed",String(surface==="wall"));
}
$("chooseFloor").addEventListener("click",()=>switchSurface("floor"));
$("chooseWall").addEventListener("click",()=>switchSurface("wall"));
function renderProducts(){
 const q=latin(norm($("catalogSearch").value).replace(/эйдж арт слим/g,"age art slim").replace(/эйдж арт/g,"age art").replace(/аксима/g,"axima").replace(/бобо/g,"bobo"));
 const b=$("brandSelect").value;
 const words=q.split(" ").filter(Boolean);
 const list=state.products.filter(p=>(b==="all"||p.brand===b)&&(!words.length||words.every(w=>latin(p.brand+" "+p.name+" "+p.format).includes(w))));
 state.filtered=list;
 $("catalogueCount").textContent="Найдено "+list.length+" из "+state.products.length;
 const target=$("products");target.replaceChildren();
 for(const p of list.slice(0,state.limit)){
  const article=document.createElement("article");article.className="tile-card";
  const img=new Image();img.src=p.surface_photo||"assets/tile-grey.webp";img.alt=p.surface_photo?"Проверенная отдельная фотография поверхности плитки "+p.name:"Фактура "+p.name+" ещё не подтверждена";img.loading="lazy";img.onerror=()=>{img.onerror=null;img.src="assets/tile-grey.webp";img.alt="Фотография поверхности недоступна"};
  if(!p.surface_photo){const notice=document.createElement("small");notice.className="surface-unavailable";notice.textContent="Нет подтверждённого фото поверхности";article.append(notice)}
  const body=document.createElement("div");body.className="tile-card-body";
  const name=document.createElement("strong");name.textContent=p.name;
  const meta=document.createElement("small");meta.textContent=p.brand+" · "+(p.format||"Формат уточняется");
  const button=document.createElement("button");button.type="button";button.textContent="Примерить на "+(state.surface==="floor"?"пол":"стены");
  button.setAttribute("aria-label","Примерить "+p.brand+" "+p.name+" на "+(state.surface==="floor"?"пол":"стены"));
  button.addEventListener("click",()=>selectTile(p,state.surface));
  body.append(name,meta,button);article.append(img,body);target.append(article)
 }
 if(!list.length){const empty=document.createElement("p");empty.className="loading";empty.textContent="По запросу ничего не найдено. Измените название или выберите другой бренд.";target.append(empty)}
 $("loadMore").hidden=list.length<=state.limit
}
$("catalogSearch").addEventListener("input",()=>{state.limit=12;renderProducts()});
$("brandSelect").addEventListener("change",()=>{state.limit=12;renderProducts()});
$("loadMore").addEventListener("click",()=>{state.limit+=12;renderProducts()});
function loadImage(src){if(imgCache.has(src))return imgCache.get(src);const promise=new Promise(resolve=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>resolve(null);im.src=src});imgCache.set(src,promise);return promise}
function selectTile(p,surface){
 state.selected[surface]=p;
 const key=productKey(p);state.textures[surface]=null;
 $("floorChosen").textContent=state.selected.floor?state.selected.floor.brand+" · "+state.selected.floor.name:"Не выбран";
 $("wallChosen").textContent=state.selected.wall?state.selected.wall.brand+" · "+state.selected.wall.name:"Не выбраны";
 switchSurface(surface);switchTo("roomSection");
 drawRoom();calculate();
 appendMessage("maria","Выбрала "+p.brand+" «"+p.name+"» для "+(surface==="floor"?"пола":"стен")+". "+(p.surface_photo?"Применяю отдельную фотографию поверхности из галереи товара.":"Фотография поверхности пока не подтверждена: интерьерное фото не накладываю.")+" Можем подобрать вторую поверхность или перейти к расчёту.");
 speak("Выбрала "+p.name+" для "+(surface==="floor"?"пола":"стен")+". Можем подобрать вторую поверхность или рассчитать количество.")
}
async function updateScene(src){
 state.sceneSrc=src;state.scene=await loadImage(src);drawRoom()
}
const canvas=$("roomPreview"),ctx=canvas.getContext("2d");
function drawRegion(points,texture,defaultColor){
 const W=canvas.width,H=canvas.height;
 ctx.save();ctx.beginPath();ctx.moveTo(points[0][0]*W,points[0][1]*H);
 for(const point of points.slice(1))ctx.lineTo(point[0]*W,point[1]*H);
 ctx.closePath();ctx.clip();ctx.globalAlpha=.69;
 if(texture){
  const cell=105;
  const ratio=texture.width/Math.max(texture.height,1);
  const tw=ratio>1.5?cell*1.55:cell,th=ratio<.7?cell*1.4:cell;
  for(let y=-th;y<H+th;y+=th)for(let x=-tw;x<W+tw;x+=tw)ctx.drawImage(texture,x,y,tw,th)
 }else{ctx.fillStyle=defaultColor;ctx.fillRect(0,0,W,H)}
 ctx.restore();
 ctx.save();ctx.lineWidth=2;ctx.strokeStyle="#fff9";ctx.beginPath();ctx.moveTo(points[0][0]*W,points[0][1]*H);
 for(const point of points.slice(1))ctx.lineTo(point[0]*W,point[1]*H);
 ctx.closePath();ctx.stroke();ctx.restore()
}
let drawToken=0;
async function drawRoom(){
 const token=++drawToken;
 const scene=state.scene||await loadImage(state.sceneSrc);
 const floor=state.textures.floor||(state.selected.floor?.surface_photo?await loadImage(state.selected.floor.surface_photo):null);
 const wall=state.textures.wall||(state.selected.wall?.surface_photo?await loadImage(state.selected.wall.surface_photo):null);
 if(token!==drawToken)return;
 ctx.clearRect(0,0,canvas.width,canvas.height);
 if(scene)ctx.drawImage(scene,0,0,canvas.width,canvas.height);
 else{ctx.fillStyle="#284359";ctx.fillRect(0,0,canvas.width,canvas.height)}
 // Never paint an invented gray tile when an authentic product surface is absent.
 if(wall)drawRegion([[.06,.07],[.43,.07],[.43,.66],[.06,.66]],wall,"#5b6974");
 if(floor)drawRegion([[.06,.7],[.73,.7],[.99,.99],[.01,.99]],floor,"#4a5561");
 state.renderVersion=(state.renderVersion||0)+1;
}
function loadUploadedImage(file,cb){
 if(!file)return;
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024*1024){appendMessage("maria","Загрузите JPG, PNG или WebP размером до 8 МБ.");return}
 const url=URL.createObjectURL(file);
 const im=new Image();im.onload=()=>{cb(im);URL.revokeObjectURL(url)};im.onerror=()=>{URL.revokeObjectURL(url);appendMessage("maria","Не удалось открыть изображение. Попробуйте другое фото.")};im.src=url
}
$("roomUpload").addEventListener("change",e=>loadUploadedImage(e.target.files?.[0],im=>{state.scene=im;drawRoom();appendMessage("maria","Фотография комнаты добавлена. Границы нанесения предварительные: для точного проекта потребуется ручная корректировка.")}));
$("tileUpload").addEventListener("change",e=>loadUploadedImage(e.target.files?.[0],im=>{state.textures[state.surface]=im;drawRoom();appendMessage("maria","Добавила вашу фотографию поверхности плитки на "+(state.surface==="floor"?"пол":"стену")+". Это предварительная визуализация.")}));
$("demoBathroom").addEventListener("click",()=>updateScene("assets/bathroom-preview.webp"));
$("demoLiving").addEventListener("click",()=>updateScene("assets/hero-interior.webp"));
$("backToCatalog").addEventListener("click",()=>switchTo("catalogSection"));
$("roomChooseWall").addEventListener("click",()=>{switchSurface("wall");switchTo("catalogSection");renderProducts()});
$("roomChooseFloor").addEventListener("click",()=>{switchSurface("floor");switchTo("catalogSection");renderProducts()});
function areaPieces(p,area,reserve){
 if(!p)return null;
 const fmt=parseFormat(p);if(!fmt)return null;
 const unit=fmt.a*fmt.b/1e6,required=area*(1+reserve/100);
 const pieces=Math.ceil(required/unit),pack=Number(p.pack_pieces||0);
 const packages=pack>0?Math.ceil(pieces/pack):null;
 return {format:fmt,unit,area,pieces,packages,orderPieces:packages?packages*pack:pieces,orderArea:(packages?packages*pack:pieces)*unit}
}
function dimensions(){
 const length=Math.max(.1,Number($("length").value)||0);
 const width=Math.max(.1,Number($("width").value)||0);
 const height=Math.max(.1,Number($("height").value)||0);
 const openings=Math.max(0,Number($("openings").value)||0);
 const reserve=Math.min(50,Math.max(0,Number($("reserve").value)||0));
 return {floor: length*width,wall:Math.max(0,(2*length+2*width)*height-openings),reserve,length,width,height,openings}
}
function calculate(){
 const d=dimensions(),f=areaPieces(state.selected.floor,d.floor,d.reserve),w=areaPieces(state.selected.wall,d.wall,d.reserve);
 $("floorArea").textContent=formatNumber(d.floor)+" м²";
 $("wallArea").textContent=formatNumber(d.wall)+" м²";
 function label(res){
  if(!res)return "Выберите коллекцию для расчёта штук и упаковок.";
  return "С запасом: "+res.pieces+" шт."+ (res.packages!==null?" · "+res.packages+" уп.":"")+" · заказать "+formatNumber(res.orderArea)+" м²";
 }
 $("floorPieces").textContent=label(f);$("wallPieces").textContent=label(w);
 return {dimensions:d,floor:f,wall:w}
}
for(const id of ["length","width","height","openings","reserve"])$(id).addEventListener("input",calculate);
function makeQuote(){
 const calc=calculate(),d=calc.dimensions;
 const lines=["Здравствуйте! Прошу подготовить предложение по керамограниту.","","Помещение: "+d.length+" × "+d.width+" м; высота "+d.height+" м; проёмы "+formatNumber(d.openings)+" м².","Запас на подрезку: "+d.reserve+"%.",""];
 for(const [key,title] of [["floor","Пол"],["wall","Стены"]]){
  const p=state.selected[key],c=calc[key];
  lines.push(title+": "+(p?p.brand+" — "+p.name+", "+p.format:"коллекция пока не выбрана"));
  lines.push("Площадь: "+formatNumber(d[key])+" м²"+(c?"; с запасом: "+c.pieces+" шт.; "+(c.packages===null?"упаковка уточняется":c.packages+" уп.")+"; к заказу "+formatNumber(c.orderArea)+" м²":""));
 }
 lines.push("","Прошу подтвердить цену с НДС, наличие, тон и калибр, срок поставки и доставку.","Подбор и изображения предварительные. Заявка сформирована в OMNITITANALEX.");
 $("quoteText").value=lines.join("\n");$("quoteSection").hidden=false;$("quoteSection").scrollIntoView({behavior:"smooth",block:"start"})
}
$("prepareQuote").addEventListener("click",makeQuote);
$("copyQuote").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("quoteText").value);$("quoteStatus").textContent="Текст скопирован. Откройте Telegram-бота и вставьте его в диалог — пока он не отправлен."}catch{$("quoteText").focus();$("quoteText").select();$("quoteStatus").textContent="Выделите и скопируйте текст вручную. Заявка пока не отправлена."}});
$("shareQuote").addEventListener("click",async()=>{if(!navigator.share){$("quoteStatus").textContent="На этом устройстве нет системной отправки. Используйте «Скопировать запрос».";return}try{await navigator.share({title:"Заявка OMNITITANALEX",text:$("quoteText").value});$("quoteStatus").textContent="Системное меню отправки закрыто. Получение заявки менеджером не подтверждено."}catch{$("quoteStatus").textContent="Отправка отменена. Заявка не передана."}});
function appendMessage(kind,text){
 const box=document.createElement("div");box.className="message "+(kind==="user"?"from-user":"from-maria");box.textContent=text;$("chatLog").append(box);
 while($("chatLog").children.length>30)$("chatLog").firstElementChild.remove();
 $("chatLog").scrollTop=$("chatLog").scrollHeight;
 return box
}
function matchingProducts(q){
 const query=latin(q);
 const names=state.products.map(p=>{
  const title=latin(p.name),words=title.split(" ").filter(w=>w.length>2);
  const explicit=title.length>3&&query.includes(title);
  const part=words.filter(w=>w.length>3&&query.includes(w));
  const score=(explicit?20:0)+part.length*3;
  return {p,score}
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
 const unique=new Set();
 return names.filter(x=>{const key=productKey(x.p);if(unique.has(key))return false;unique.add(key);return true}).slice(0,6).map(x=>x.p)
}
function showRecommendations(items,intro){
 state.shortlist=items.slice(0,5);
 const names=state.shortlist.map((p,i)=>(i+1)+". "+p.brand+" · "+p.name+" ("+p.format+")");
 reply(intro+"\n"+names.join("\n")+"\nУкажите номер варианта и напишите «на пол» или «на стены».",false);
 switchTo("catalogSection");
 if(items.length){$("catalogSearch").value="";$("brandSelect").value="all";state.limit=12;renderProducts()}
}
function reply(text,withVoice=true){state.lastReply=text;appendMessage("maria",text);if(withVoice)speak(text.replace(/\n/g,". ").slice(0,490))}
function applySpokenDimensions(raw){
 const s=String(raw).toLowerCase().replace(/,/g,".").replace(/(\d)\s*(?:метров|метра|метр|м)(?=\s|$)/g,"$1");
 const num="(\\d+(?:\\.\\d+)?)";
 const plan=new RegExp("(?:комнат[аыуе]?|помещени[еяи]|размеры?|габариты?)\\s*(?:размером|размера|площадью|:)?\\s*"+num+"\\s*(?:на|х|×|x|\\*)\\s*"+num,"i");
 const m=s.match(plan);
 const height=s.match(new RegExp("(?:высот[ауы]|потолк[аиов]*)\\s*(?:потолков|равна|:)?\\s*"+num,"i"));
 const area=s.match(new RegExp("(?:про[её]м(?:ов|ы|а)?|двери и окна)\\s*(?:площадью|:)?\\s*"+num,"i"));
 const updates=[];
 if(m){
  const l=Number(m[1]),w=Number(m[2]);
  if(l>=0.1&&l<=100&&w>=0.1&&w<=100){$("length").value=String(l);$("width").value=String(w);updates.push("размеры "+l+" × "+w+" м")}
 }
 if(height){const h=Number(height[1]);if(h>=0.1&&h<=20){$("height").value=String(h);updates.push("высота "+h+" м")}}
 if(area){const a=Number(area[1]);if(a>=0&&a<=10000){$("openings").value=String(a);updates.push("проёмы "+a+" м²")}}
 if(updates.length)calculate();
 return updates
}
function handleQuestion(raw){
 const q=norm(raw);
 if(!q)return;
 appendMessage("user",raw);
 const dimensionsUpdated=applySpokenDimensions(raw);
 if(dimensionsUpdated.length){
  switchTo("calcSection");
  const totals=calculate();
  reply("Записала: "+dimensionsUpdated.join(", ")+". Площадь пола "+formatNumber(totals.dimensions.floor)+" м², стен "+formatNumber(totals.dimensions.wall)+" м². "+(state.selected.floor||state.selected.wall?"Количество плитки пересчитано для выбранных коллекций.":"Выберите коллекции для пола и стен, и я рассчитаю количество плитки."));
  return
 }
 const surface=/стен|фартук/.test(q)?"wall":/(?:^| )пол(?: |$)|напольн|полы|пола|полу/.test(q)?"floor":null;
 if(surface)switchSurface(surface);
 const quantity=/рас+ч|посчит|сколько плит|колич|площад|квадрат|метр|упаков|короб|поддон/.test(q);
 const price=/цен|стоим|стоит|налич|достав|купить|заказ|скидк|рубл/.test(q);
 if(quantity){switchTo("calcSection");reply("Открыла расчёт. Введите длину, ширину, высоту, площадь проёмов и запас. Пол и стены посчитаю отдельно. Если коллекция ещё не выбрана, сначала подберём подходящую.");return}
 if(price){switchTo("calcSection");reply("Актуальные цены, наличие, тон и калибр подтверждает менеджер. Я могу сформировать запрос с выбранными коллекциями и количеством. Нажмите «Подготовить запрос менеджеру».");return}
 const selected=q.match(/^(?:выбираю |вариант |номер |беру |покажи )?([1-5])(?: |$)/);
 if(selected&&state.shortlist.length){
  const p=state.shortlist[Number(selected[1])-1];
  if(!p){reply("В нашем списке нет такого номера. Выберите один из показанных вариантов.");return}
  const where=surface||state.surface;
  selectTile(p,where);return
 }
 if(surface&&state.shortlist.length===1&&!/подбери|найди|покажи|хочу/.test(q)){selectTile(state.shortlist[0],surface);return}
 const names=matchingProducts(q);
 if(names.length&&(/коллекц|артикул|найд|покажи|хочу|выб|плит|axima|аксима|age|эйдж|slim|слим|bobo|бобо/.test(q)||surface)){
  if(names.length===1&&surface){selectTile(names[0],surface);return}
  showRecommendations(names,"Нашла подходящие позиции в каталоге:");return
 }
 const room=/ванн|санузл|душев/.test(q)?"ванной":/кухн/.test(q)?"кухни":/гостин|зал/.test(q)?"гостиной":/прихож|коридор/.test(q)?"прихожей":null;
 if(room){state.roomName=room;reply("Для "+room+" можно сочетать разные коллекции на стенах и полу. Какой оттенок предпочитаете: светлый, бежевый, серый или тёмный? Подберу конкретные артикулы.");return}
 const colors=[["светл","светл"],["беж","беж"],["сер","сер"],["мрамор","мрамор"],["бетон","бетон"],["графит","графит"],["темн","тёмн"],["травертин","travertino"]];
 const tone=colors.find(x=>q.includes(x[0]));
 if(tone){
  const items=state.products.filter(p=>norm(p.name).includes(tone[1])||latin(p.name).includes(latin(tone[1]))).slice(0,5);
  if(items.length){showRecommendations(items,"Подобрала варианты по вашему оттенку:");return}
 }
 const foundBrand=/эйдж арт слим|age art slim/.test(q)?"AGE ART Slim":/эйдж арт|age art/.test(q)?"AGE ART":/аксима|axima/.test(q)?"AXIMA":/бобо|bobo/.test(q)?"BOBO":null;
 if(foundBrand&&/покажи|открой|каталог|плитк|бренд|производител/.test(q)){
  $("brandSelect").value=foundBrand;$("catalogSearch").value="";state.limit=12;renderProducts();switchTo("catalogSection");
  reply("Открыла каталог "+foundBrand+". Выберите коллекцию и нажмите «Примерить на пол» или «Примерить на стены».");return
 }
 if(/каталог|ассортимент|бренд|производител/.test(q)){
  switchTo("catalogSection");reply("В каталоге представлены AXIMA, AGE ART, AGE ART Slim и BOBO. Введите название, артикул или оттенок. Выбирайте плитку отдельно для пола и стен.");return
 }
 if(/пример|интерьер|комнат|визуал|фото|изображен/.test(q)){
  switchTo("roomSection");reply("Открыла примерку. Можно выбрать готовую комнату или загрузить свою фотографию. Выберите коллекцию на пол и на стены — я покажу предварительный эскиз.");return
 }
 if(/заявк|коммерческ|предложен|менеджер/.test(q)){switchTo("calcSection");reply("Откройте расчёт и нажмите «Подготовить запрос менеджеру». Сформирую готовый текст с артикулами, количеством и условиями для проверки.");return}
 if(/что умеешь|помоги|помощ|как работа/.test(q)){reply("Я подбираю плитку по коллекции, оттенку и помещению, показываю предварительную примерку на стенах и полу, рассчитываю штуки, упаковки и площадь к заказу и формирую запрос менеджеру. Начнём с помещения?");return}
 if(/привет|здравств|добрый/.test(q)){reply("Здравствуйте! Подберём плитку. Скажите, для какой комнаты выбираете материал, или назовите понравившуюся коллекцию.");return}
 if(/спасибо|благодар/.test(q)){reply("Рада помочь! Можем сравнить другие коллекции или рассчитать материал к заказу.");return}
 reply("Уточните, пожалуйста, что подобрать: плитку для пола или стен? Можно написать название коллекции, артикул, желаемый цвет или размеры комнаты. Я предложу конкретные варианты из каталога.")
}
$("sendQuestion").addEventListener("click",()=>{unlockAudio();const raw=$("chatQuestion").value.trim();if(!raw)return;$("chatQuestion").value="";handleQuestion(raw)});
$("chatQuestion").addEventListener("keydown",e=>{if(e.key==="Enter")$("sendQuestion").click()});
for(const b of document.querySelectorAll("[data-say]"))b.addEventListener("click",()=>{unlockAudio();handleQuestion(b.dataset.say)});
function unlockAudio(){
 try{if(!state.audioContext){const C=window.AudioContext||window.webkitAudioContext;if(C)state.audioContext=new C()}
  if(state.audioContext?.state==="suspended")state.audioContext.resume().catch(()=>{})
 }catch{}
}
function stopSpeech(){
 state.voiceRequest++;
 if(state.audioSource){try{state.audioSource.stop()}catch{}state.audioSource.disconnect();state.audioSource=null}
 if(state.audio){state.audio.pause();state.audio=null}
 if(state.lipFrame)cancelAnimationFrame(state.lipFrame);
 state.lipFrame=0;state.speaking=false;
 for(const b of soundBars)b.style.height="4px";
 sayStatus("Озвучка остановлена")
}
async function speak(text){
 if(!state.voiceEnabled||!text)return;
 stopSpeech();const id=state.voiceRequest;unlockAudio();sayStatus("Мария готовит ответ…");
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),35000);
 try{
  const res=await fetch(voiceEndpoint+"/api/maria/speech",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:String(text).slice(0,500)}),signal:controller.signal});
  if(!res.ok)throw Error("Speech HTTP "+res.status);
  const data=await res.json();if(!data.audio||!Array.isArray(data.cues))throw Error("Invalid speech");
  if(id!==state.voiceRequest||!state.voiceEnabled)return;
  const bytes=Uint8Array.from(atob(data.audio),c=>c.charCodeAt(0));
  if(state.audioContext){
   if(state.audioContext.state!=="running")await state.audioContext.resume();
   const buffer=await state.audioContext.decodeAudioData(bytes.buffer.slice(0));
   if(id!==state.voiceRequest||!state.voiceEnabled)return;
   const source=state.audioContext.createBufferSource();source.buffer=buffer;source.connect(state.audioContext.destination);
   state.audioSource=source;state.speaking=true;const start=state.audioContext.currentTime;source.start();
   source.onended=()=>{if(id===state.voiceRequest){state.audioSource=null;state.speaking=false;sayStatus("Ответ завершён");for(const b of soundBars)b.style.height="4px"}};
   const animate=()=>{if(id!==state.voiceRequest||state.audioSource!==source)return;const t=state.audioContext.currentTime-start;const cue=data.cues[Math.min(data.cues.length-1,Math.max(0,Math.floor(t/.04)))];const openness=Number(cue?.open||0);soundBars.forEach((b,i)=>b.style.height=(4+Math.round(openness*(11+(i%3)*2)))+"px");state.lipFrame=requestAnimationFrame(animate)};
   animate();sayStatus("Мария говорит · нажмите для остановки")
  }else{
   const audio=new Audio("data:audio/wav;base64,"+data.audio);state.audio=audio;await audio.play();state.speaking=true;sayStatus("Мария говорит");audio.onended=()=>{state.audio=null;state.speaking=false;sayStatus("Ответ завершён")}
  }
 }catch{if(id===state.voiceRequest)sayStatus("Не удалось воспроизвести голос. Ответ доступен текстом.")}
 finally{clearTimeout(timer)}
}
$("toggleVoice").addEventListener("click",()=>{
 if(state.speaking){stopSpeech();return}
 state.voiceEnabled=!state.voiceEnabled;$("toggleVoice").setAttribute("aria-pressed",String(state.voiceEnabled));
 $("toggleVoice").textContent=state.voiceEnabled?"🔈 Выключить голос":"🔊 Озвучивать ответы";
 if(state.voiceEnabled){unlockAudio();speak(state.lastReply||"Здравствуйте! Я Мария. Помогу подобрать плитку для вашего интерьера.")}else stopSpeech()
});
$("microphone").addEventListener("click",()=>{
 const R=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!R){reply("Голосовой ввод недоступен в этом браузере. Напишите вопрос в поле ниже.");return}
 unlockAudio();const recognition=new R();recognition.lang="ru-RU";recognition.interimResults=false;recognition.maxAlternatives=1;
 $("microphone").disabled=true;$("microphone").textContent="🔴";
 const done=()=>{$("microphone").disabled=false;$("microphone").textContent="🎙"};
 recognition.onresult=e=>{const text=e.results?.[0]?.[0]?.transcript?.trim();done();if(text)handleQuestion(text)};
 recognition.onerror=()=>{done();sayStatus("Не удалось распознать речь. Можно написать вопрос.")};
 recognition.onend=done;try{recognition.start()}catch{done()}
});
$("playIntro").addEventListener("click",async()=>{
 const video=$("mariaIntroVideo");
 if(!video.paused){video.pause();speechPanel.classList.remove("video-playing");$("playIntro").textContent="▶ Посмотреть приветствие";return}
 stopSpeech();video.currentTime=0;video.muted=false;
 try{await video.play();speechPanel.classList.add("video-playing");$("playIntro").textContent="■ Остановить видео"}catch{sayStatus("Видео не воспроизводится. Можно продолжить подбор текстом.")}
});
$("mariaIntroVideo").addEventListener("ended",()=>{speechPanel.classList.remove("video-playing");$("playIntro").textContent="▶ Посмотреть приветствие"});
$("mariaIntroVideo").addEventListener("error",()=>{speechPanel.classList.remove("video-playing");sayStatus("Видеоприветствие недоступно — текстовый консультант работает")});
async function init(){
 try{
  const files=["data/official-axima-catalog.json","data/official-china-catalog.json"];
  const data=await Promise.all(files.map(async url=>{const r=await fetch(url,{cache:"no-cache"});if(!r.ok)throw Error(url+" HTTP "+r.status);return r.json()}));
  const all=data.flatMap(d=>Array.isArray(d.products)?d.products:[]);
  if(!all.length)throw Error("Пустой каталог");
  const tileInfo=await fetch("data/tile-surface-gallery.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).catch(()=>null);
  const map=tileInfo?.products||{};
  const review=await fetch("data/tile-gallery-reviewed.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).catch(()=>null);
  const approved=new Set(review?.approved||[]);
  for(const p of all){const key=productKey(p),entry=map[key];if(approved.has(key)&&entry?.status==="gallery_surface_candidate"&&/^assets\/tile-surfaces\/[a-f0-9]{16}\.jpg$/.test(entry.path)){p.surface_photo=entry.path;state.tileSurfaceStatus[key]=entry}}
  state.products=all;
  $("catalogCountTop").textContent=all.length+" коллекций и артикулов";
  renderProducts();calculate();drawRoom()
 }catch{
  $("catalogueCount").textContent="Каталог временно недоступен";
  $("catalogCountTop").textContent="Каталог не загрузился";
  $("products").textContent="Проверьте интернет-соединение и обновите страницу.";
  appendMessage("maria","Каталог пока не загрузился. Можно задать вопрос или попробовать обновить страницу.")
 }
}
window.mariaApp={state,switchTo,switchSurface,calculate,handleQuestion,stopSpeech};
init();
})();