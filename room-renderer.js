/* Calibrated preview, not automatic photo segmentation. Pixel-space inverse homography. */
(function(root){
"use strict";
const P=(xy,w,h)=>xy.map(([x,y])=>[x/w,y/h]);
function plane(w,h,quad,mask,holes=[],metres=[4,3]){
 return {quad:P(quad,w,h),mask:P(mask,w,h),holes:holes.map(p=>P(p,w,h)),metres};
}
const living={floor:[
 plane(1600,592,[[350,374],[1450,344],[2050,592],[-490,592]],
 [[0,456],[347,415],[350,425],[349,477],[481,508],[704,512],[889,472],[890,431],[1269,445],[1370,440],[1384,430],[1384,374],[1440,369],[1491,367],[1500,374],[1531,365],[1544,367],[1600,369],[1600,592],[0,592]],[],[5.4,3.2])
 ],wall:[
 plane(1600,592,[[10,0],[445,0],[445,410],[10,451]],[[10,0],[444,0],[444,176],[411,188],[379,218],[341,244],[319,290],[10,290]],[],[2.7,2.9]),
 plane(1600,592,[[880,55],[1237,45],[1237,300],[880,302]],[[882,56],[954,48],[954,91],[1045,91],[1160,80],[1236,75],[1236,280],[1191,299],[1111,290],[1056,297],[991,290],[885,297]],[],[2.4,2.1])
 ]};
const bath={floor:[
 plane(650,750,[[0,653],[514,650],[897,750],[-227,750]],
 [[0,748],[70,735],[186,724],[295,700],[337,694],[347,697],[516,660],[552,669],[650,685],[650,750],[0,750]],[
 [[340,688],[349,689],[524,735],[522,742],[340,697]],
 [[515,660],[523,660],[523,738],[515,736]]
 ],[2.2,1.25])
 ],wall:[
 plane(650,750,[[0,0],[345,54],[345,511],[0,530]],[[0,0],[345,54],[344,508],[322,507],[319,498],[300,496],[295,477],[278,478],[276,500],[267,498],[267,463],[241,456],[227,453],[220,476],[210,492],[200,494],[175,495],[173,468],[0,468]],[
 [[0,112],[29,119],[57,139],[84,169],[103,205],[116,245],[119,275],[114,310],[101,347],[82,375],[58,393],[27,403],[0,405]],
 [[14,415],[27,415],[28,420],[52,420],[52,431],[29,431],[29,469],[14,469]]
 ],[2.1,2.5]),
 plane(650,750,[[350,56],[519,105],[519,659],[350,695]],[[351,58],[516,107],[516,657],[351,688],[351,624],[389,612],[389,512],[351,509]],[
 [[397,386],[410,386],[431,402],[450,397],[451,363],[487,361],[489,419],[451,425],[430,410],[414,421],[411,443],[397,443]]
 ],[1.2,2.5]),
 plane(650,750,[[525,106],[650,70],[650,684],[525,659]],[[525,108],[650,72],[650,683],[525,658]],[],[1.2,2.5])
 ]};
const photoRooms={"living":{"w":1536,"h":1024,"back":[[477,240],[1098,237],[1098,704],[477,704]],"floor":[[477,704],[1098,704],[1488,1024],[6,1024]],"fm":[[477,704],[1098,704],[1454,992],[1454,1024],[85,1024],[85,977]],"left":[[85,-24],[477,240],[477,704],[85,977]],"lm":[[85,0],[121,0],[477,240],[477,704],[85,977]],"right":[[1098,237],[1455,-59],[1454,992],[1098,704]],"rm":[[1098,237],[1385,0],[1455,0],[1454,992],[1098,704]],"metres":[3.4,3.5,2.6],"holes":[[[531,604],[575,580],[601,575],[604,535],[616,531],[1014,532],[1024,536],[1029,558],[1043,567],[1042,578],[1093,600],[1099,608],[1099,748],[1091,752],[1089,762],[1059,762],[1058,752],[572,752],[572,761],[540,761],[540,751],[532,750]],[[118,91],[442,264],[442,731],[420,731],[362,774],[357,783],[350,783],[350,618],[119,670],[119,655],[128,650],[128,155],[118,148]],[[176,681],[354,626],[361,640],[361,779],[192,862],[191,914],[175,916],[175,882],[160,879],[159,850],[175,849]]]},"bath":{"w":1536,"h":1024,"back":[[470,146],[1059,146],[1059,762],[470,762]],"floor":[[470,762],[1059,762],[1286,1024],[235,1024]],"fm":[[470,762],[1059,762],[1286,1024],[235,1024]],"left":[[0,-397],[470,146],[470,762],[0,1295]],"lm":[[0,0],[343,0],[470,146],[470,762],[235,1024],[0,1024]],"right":[[1059,146],[1536,-399],[1536,1312],[1059,762]],"rm":[[1059,146],[1188,0],[1536,0],[1536,1024],[1286,1024],[1059,762]],"metres":[2,1.7,2.5],"holes":[[[180,64],[187,63],[361,184],[360,513],[355,516],[184,548],[179,546]],[[181,652],[269,615],[287,605],[322,600],[338,591],[475,596],[478,613],[471,628],[471,782],[377,910],[183,910],[181,905]],[[282,551],[316,550],[322,553],[316,565],[302,568],[304,572],[354,568],[357,571],[357,580],[350,584],[309,584],[310,620],[281,620]],[[470,606],[1058,605],[1133,657],[1134,846],[421,846],[470,782]],[[438,220],[458,220],[465,225],[464,412],[476,331],[484,308],[493,282],[489,278],[489,267],[500,258],[512,251],[521,254],[526,266],[519,281],[502,287],[492,316],[480,342],[479,383],[482,446],[494,516],[502,551],[522,557],[525,572],[513,576],[509,646],[500,655],[488,653],[482,642],[481,610],[479,580],[448,581],[435,582],[430,574],[431,563],[440,556],[440,428],[438,423]]]}};
Object.assign(photoRooms,{"bedroom":{"w":768,"h":512,"back":[[223,83],[578,83],[578,322],[223,322]],"floor":[[223,322],[578,322],[921,512],[-107,512]],"fm":[[223,322],[578,322],[768,431],[768,512],[0,512],[0,451]],"left":[[0,-87],[223,83],[223,322],[0,451]],"lm":[[0,0],[117,0],[223,83],[223,322],[0,451]],"right":[[578,83],[768,-85],[768,431],[578,322]],"rm":[[578,83],[673,0],[768,0],[768,431],[578,322]],"holes":[[[284,79],[530,79],[530,325],[478,325],[478,257],[335,257],[335,281],[284,282]],[[73,230],[215,225],[216,254],[242,273],[368,277],[414,278],[447,292],[464,325],[476,358],[480,374],[474,411],[456,411],[455,413],[127,413],[127,447],[10,447],[10,349],[29,340],[24,263],[38,246],[64,251],[74,248]],[[366,262],[463,262],[463,315],[366,315]]],"metres":[3.6,4.2,2.6]},"nursery":{"w":768,"h":512,"back":[[211,83],[584,83],[584,327],[211,327]],"floor":[[211,327],[584,327],[914,512],[-132,512]],"fm":[[211,327],[584,327],[768,430],[768,512],[0,512],[0,432]],"left":[[0,-86],[211,83],[211,327],[0,432]],"lm":[[0,0],[110,0],[211,83],[211,327],[0,432]],"right":[[584,83],[768,-82],[768,430],[584,327]],"rm":[[584,83],[674,0],[768,0],[768,430],[584,327]],"holes":[[[329,103],[487,103],[487,252],[329,252]],[[362,263],[460,264],[460,318],[362,318]],[[37,295],[78,294],[78,266],[110,264],[110,292],[118,292],[118,245],[146,244],[146,266],[136,268],[136,295],[183,294],[179,385],[164,395],[160,410],[80,418],[37,414]],[[183,259],[187,226],[207,226],[221,239],[221,259],[242,259],[244,223],[256,223],[256,259],[282,259],[281,306],[296,308],[300,324],[299,346],[261,352],[257,340],[183,339]],[[304,286],[329,281],[340,291],[351,321],[348,339],[305,342]],[[530,289],[551,289],[549,273],[575,271],[589,282],[613,281],[614,270],[644,270],[649,297],[691,313],[743,330],[759,339],[759,429],[617,430],[615,410],[530,351]]],"metres":[3.4,3.6,2.6]},"kitchen":{"w":768,"h":512,"back":[[256,69],[580,69],[580,331],[256,331]],"floor":[[256,331],[580,331],[867,512],[26,512]],"fm":[[256,331],[580,331],[768,447],[768,512],[0,512],[0,471]],"left":[[0,-151],[256,69],[256,331],[0,471]],"lm":[[0,112],[77,132],[77,111],[133,132],[133,155],[238,179],[238,248],[272,252],[272,278],[0,323]],"right":[[580,69],[768,-102],[768,447],[580,331]],"rm":[[580,69],[654,0],[768,0],[768,447],[580,331]],"holes":[[[335,91],[491,91],[492,250],[334,250]],[[365,262],[468,262],[468,320],[365,320]],[[239,126],[273,126],[291,139],[291,331],[281,356],[270,359],[270,256],[239,251]],[[0,279],[75,280],[75,268],[95,266],[99,219],[113,217],[137,233],[136,267],[147,267],[149,230],[173,225],[174,257],[181,257],[181,208],[203,205],[208,222],[206,253],[270,254],[270,358],[87,512],[0,512]],[[0,0],[78,0],[78,99],[132,123],[132,150],[236,179],[236,0]]],"metres":[3,3.3,2.6]},"hallway":{"w":768,"h":512,"back":[[234,61],[548,61],[548,349],[234,349]],"floor":[[234,349],[548,349],[768,512],[51,512]],"fm":[[234,349],[548,349],[768,512],[0,512]],"left":[[0,-148],[234,61],[234,349],[0,512]],"lm":[[0,0],[186,0],[234,61],[234,349],[0,512]],"right":[[548,61],[768,-135],[768,512],[548,349]],"rm":[[548,61],[600,0],[768,0],[768,512],[548,349]],"holes":[[[329,102],[455,102],[455,349],[329,349]],[[301,221],[314,221],[314,233],[301,233]],[[571,101],[578,103],[580,92],[593,87],[598,94],[605,90],[615,77],[622,79],[628,93],[640,76],[642,82],[641,100],[616,117],[614,190],[618,214],[607,227],[592,221],[591,270],[577,273],[563,262],[558,233]],[[526,296],[568,293],[635,308],[669,328],[671,345],[665,441],[598,443],[596,412],[559,390],[527,378]]],"metres":[2.1,3,2.6]}});
function demoRoom(type){
 const {w,h,back,floor,fm,left,lm,right,rm,metres,holes,preserve}=photoRooms[type];
 const make=(quad,mask,metric)=>plane(w,h,quad,mask,holes,metric);
 const rear=make(back,back,[metres[0],metres[2]]);
 if(preserve)rear.preserveDark=preserve.map(p=>({rect:[p.rect[0]/w,p.rect[1]/h,p.rect[2]/w,p.rect[3]/h],threshold:p.threshold,fade:p.fade}));
 return {floor:[make(floor,fm,[metres[0],metres[1]])],wall:[
  rear, make(left,lm,[metres[1],metres[2]]),make(right,rm,[metres[1],metres[2]])
 ]};
}
const photoLiving=demoRoom("living"),photoBath=demoRoom("bath");
const extraRooms=Object.fromEntries(["bedroom","nursery","kitchen","hallway"].map(id=>[id,demoRoom(id)]));
function preset(src){const extra=String(src||"").match(/demo-(bedroom|nursery|kitchen|hallway)\.webp$/);if(extra)return extraRooms[extra[1]];return src&&src.endsWith("demo-living.svg")?photoLiving:src&&src.endsWith("demo-bathroom.svg")?photoBath:src&&src.endsWith("hero-interior.webp")?living:src&&src.endsWith("bathroom-preview.webp")?bath:null;}
function cross(a,b,c){return (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);}
function validQuad(q){if(q.length!==4)return false;const c=q.map((p,i)=>cross(p,q[(i+1)%4],q[(i+2)%4]));return c.every(v=>v>.0004)||c.every(v=>v<-.0004);}
function solve(matrix,b){
 const rows=matrix.map((r,i)=>[...r,b[i]]),n=b.length;
 for(let i=0;i<n;i++){
  let pivot=i;for(let j=i+1;j<n;j++)if(Math.abs(rows[j][i])>Math.abs(rows[pivot][i]))pivot=j;
  if(Math.abs(rows[pivot][i])<1e-10)return null;
  [rows[i],rows[pivot]]=[rows[pivot],rows[i]];
  const z=rows[i][i];for(let k=i;k<=n;k++)rows[i][k]/=z;
  for(let j=0;j<n;j++){if(j===i)continue;const f=rows[j][i];for(let k=i;k<=n;k++)rows[j][k]-=f*rows[i][k];}
 }
 return rows.map(r=>r[n]);
}
function inverseHomography(quad){
 if(!validQuad(quad))return null;
 const m=[],b=[],uv=[[0,0],[1,0],[1,1],[0,1]];
 quad.forEach(([x,y],i)=>{const [u,v]=uv[i];m.push([x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]);b.push(u,v)});
 return solve(m,b);
}
function mapUV(h,x,y){const d=h[6]*x+h[7]*y+1;return Math.abs(d)<1e-8?null:[(h[0]*x+h[1]*y+h[2])/d,(h[3]*x+h[4]*y+h[5])/d];}
function context(w,h){const c=document.createElement("canvas");c.width=w;c.height=h;return c.getContext("2d",{willReadFrequently:true});}
function path(ctx,poly,w,h){for(let i=0;i<poly.length;i++){const p=poly[i];if(i===0)ctx.moveTo(p[0]*w,p[1]*h);else ctx.lineTo(p[0]*w,p[1]*h)}ctx.closePath();}
const imageDataCache=new WeakMap();
function sample(im){
 if(imageDataCache.has(im))return imageDataCache.get(im);
 const x=context(Math.max(1,Math.min(512,im.naturalWidth||im.width)),Math.max(1,Math.min(512,im.naturalHeight||im.height)));
 x.drawImage(im,0,0,x.canvas.width,x.canvas.height);
 const data=x.getImageData(0,0,x.canvas.width,x.canvas.height);imageDataCache.set(im,data);return data;
}
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
// Align actual slab raster to physical SKU aspect. A portrait slab photo is
// routinely supplied for a landscape 1200x600 designation. Rotate the raster
// axes before sampling; any remaining aspect difference is cropped proportionally
// around the centre, never stretched. Layout orientation is applied separately.
function sourceFit(image,fmt){
 const w=Number(image?.naturalWidth||image?.width),h=Number(image?.naturalHeight||image?.height),target=Number(fmt?.a)/Number(fmt?.b);
 if(!(w>0&&h>0&&target>0))return {rotate90:false,cropX:1,cropY:1};
 const native=w/h,rotate90=Math.abs(Math.log((1/native)/target))+1e-10<Math.abs(Math.log(native/target)),oriented=rotate90?1/native:native;
 const cropX=oriented>target?target/oriented:1,cropY=oriented<target?oriented/target:1;
 return {rotate90,cropX,cropY,sourceWidth:w,sourceHeight:h,physicalAspect:target};
}
function sourceUV(fit,tx,ty){
 const x=(tx-.5)*fit.cropX+.5,y=(ty-.5)*fit.cropY+.5;
 return fit.rotate90?[y,1-x]:[x,y]
}
// Each grid cell belongs to exactly one actual source face. Parity creates
// disjoint adjacent palettes; the seeded coordinate hash varies choices within
// each palette. No rotated/cropped copy counts as another source.
function hashString(s){let h=2166136261;for(let i=0;i<String(s).length;i++)h=Math.imul(h^String(s).charCodeAt(i),16777619);return h>>>0}
function cellHash(col,row,seed){let h=(seed^Math.imul(col|0,0x9e3779b1)^Math.imul(row|0,0x85ebca77))>>>0;h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);return (h^(h>>>16))>>>0}
function faceIndex(col,row,n,seed=0){
 if(n<=1)return 0;
 const parity=((col+row+(seed&1))&1),split=Math.ceil(n/2),offset=parity?split:0,size=parity?n-split:split;
 return offset+cellHash(col,row,seed)%size
}
function validLayout(fmt,layout){
 if(!layout||!fmt||!["straight","offset-third"].includes(layout.mode))return null;
 const rectangular=Math.max(fmt.a,fmt.b)/Math.min(fmt.a,fmt.b)>=1.4;
 return {mode:layout.mode==="offset-third"&&rectangular?"offset-third":"straight",turn90:layout.turn90===true,joint:layout.joint===3?3:2};
}
function renderPlane(dst,light,faces,fmt,p,scenePixels,seed,used,layout){
 const {width:w,height:h}=dst,hom=inverseHomography(p.quad);if(!hom||!fmt||fmt.a<1||fmt.b<1)return;
 const mx=Number(p.metres[0]),my=Number(p.metres[1]);if(!(mx>0&&my>0))return;
 const mask=context(w,h);mask.fillStyle="#fff";mask.beginPath();path(mask,p.mask,w,h);mask.fill();
 mask.globalCompositeOperation="destination-out";for(const hole of p.holes||[]){mask.beginPath();path(mask,hole,w,h);mask.fill();}
 const md=mask.getImageData(0,0,w,h).data;
 let sum=0,weight=0;
 for(let i=0;i<md.length;i+=4)if(md[i+3]>200){sum+=light[i]*.2126+light[i+1]*.7152+light[i+2]*.0722;weight++;}
 const mean=sum/Math.max(1,weight);
 const design=validLayout(fmt,layout),jointWidth=design?.joint||2,a=design?.turn90?fmt.b:fmt.a,b=design?.turn90?fmt.a:fmt.b;
 const pitchX=a+jointWidth,pitchY=b+jointWidth;
 const mod=(v,d)=>((v%d)+d)%d;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(y*w+x);let alpha=md[i+3]/255;if(!alpha)continue;
  // Only fine dark branches inside the known plant footprint are retained; the light wall beneath remains tiled.
  for(const detail of p.preserveDark||[]){const [x1,y1,x2,y2]=detail.rect;if(x/w>=x1&&x/w<=x2&&y/h>=y1&&y/h<=y2){const l=scenePixels[i]*.2126+scenePixels[i+1]*.7152+scenePixels[i+2]*.0722;alpha*=clamp((l-detail.threshold)/detail.fade,0,1);}}
  if(!alpha)continue;
  const uv=mapUV(hom,(x+.5)/w,(y+.5)/h);if(!uv)continue;
  let gx=uv[0]*mx*1000,gy=uv[1]*my*1000;
  if(design?.mode==="offset-third"){
   // Shift along the long edge, not a distorted or stretched source photo.
   if(a>=b)gx-=mod(Math.floor(gy/pitchY),3)*pitchX/3;
   else gy-=mod(Math.floor(gx/pitchX),3)*pitchY/3;
  }
  const ax=mod(gx,pitchX),ay=mod(gy,pitchY);
  // 2 mm nominal joint; lightly filtered coverage avoids a one-pixel jagged seam.
  const dx=Math.min(ax,pitchX-ax),dy=Math.min(ay,pitchY-ay);
  const ux=mapUV(hom,(x+1.5)/w,(y+.5)/h)||uv,uy=mapUV(hom,(x+.5)/w,(y+1.5)/h)||uv;
  const footX=Math.min(150,Math.max(.3,Math.abs(ux[0]-uv[0])*mx*1000,Math.abs(uy[0]-uv[0])*mx*1000));
  const footY=Math.min(150,Math.max(.3,Math.abs(ux[1]-uv[1])*my*1000,Math.abs(uy[1]-uv[1])*my*1000));
  const joint=1-clamp(Math.min((dx-Math.max(jointWidth/2,footX*.40))/footX+.5,(dy-Math.max(jointWidth/2,footY*.40))/footY+.5),0,1);
  let tx=clamp((ax-jointWidth/2)/a,0,.99999),ty=clamp((ay-jointWidth/2)/b,0,.99999);
  const col=Math.floor(gx/pitchX),row=Math.floor(gy/pitchY);
  const index=faceIndex(col,row,faces.length,seed),face=faces[index],tex=face.data,td=tex.data;used.add(index);
  // Existing single-image fallback keeps its prior visual layout; actual faces
  // keep native orientation unless the source review explicitly permits rotation.
  if(!design&&face.orientation==="rotate180"&&((col+row)&1)){tx=1-tx;ty=1-ty;}
  if(design?.turn90){const x0=tx;tx=ty;ty=1-x0;}
  const fx=face.fit.cropX===1?tx:(tx-.5)*face.fit.cropX+.5,fy=face.fit.cropY===1?ty:(ty-.5)*face.fit.cropY+.5;
  if(face.fit.rotate90){tx=fy;ty=1-fx;}else{tx=fx;ty=fy;}
  const px=Math.min(tex.width-1,Math.floor(tx*tex.width)),py=Math.min(tex.height-1,Math.floor(ty*tex.height)),ti=4*(py*tex.width+px);
  const lum=light[i]*.2126+light[i+1]*.7152+light[i+2]*.0722;
  const shade=clamp(1+(lum-mean)/180,.72,1.22);
  const grout=(td[ti]*.2126+td[ti+1]*.7152+td[ti+2]*.0722)*.58;
  const prev=dst.data[i+3]/255,combined=alpha+prev*(1-alpha);
  for(let k=0;k<3;k++){const c=clamp((td[ti+k]*(1-joint*.72)+grout*joint*.72)*shade,0,255);dst.data[i+k]=Math.round((c*alpha+dst.data[i+k]*prev*(1-alpha))/combined);}
  dst.data[i+3]=Math.round(combined*255);
 }
}
function draw(canvas,scene,layers,geometry){
 const ctx=canvas.getContext("2d",{willReadFrequently:true}),w=canvas.width,h=canvas.height;
 const summary={floor:{available:0,used:0},wall:{available:0,used:0}};
 ctx.clearRect(0,0,w,h);
 if(!scene){ctx.fillStyle="#284359";ctx.fillRect(0,0,w,h);return summary;}
 ctx.drawImage(scene,0,0,w,h);
 if(!geometry||!["floor","wall"].some(type=>layers[type]?.image&&layers[type]?.format&&geometry[type]?.length))return summary;
 const overlay=context(w,h),out=overlay.createImageData(w,h);
 const small=context(48,Math.max(16,Math.round(48*h/w)));small.drawImage(scene,0,0,small.canvas.width,small.canvas.height);
 const full=context(w,h);full.imageSmoothingEnabled=true;full.drawImage(small.canvas,0,0,w,h);
 const light=full.getImageData(0,0,w,h).data,scenePixels=ctx.getImageData(0,0,w,h).data;
 for(const type of ["wall","floor"]){
  const layer=layers[type];if(!layer?.image||!layer.format)continue;
  const available=Array.isArray(layer.faces)&&layer.faces.length>1?layer.faces.filter(f=>f.image&&["fixed","rotate180"].includes(f.orientation)):[];
  const distinct=available.length>1?available:[{image:layer.image,orientation:"rotate180"}];
  const faces=distinct.map(f=>({data:sample(f.image),orientation:f.orientation,fit:sourceFit(f.image,layer.format)})),used=new Set();
  summary[type].available=layer.schematic||layer.approximate?0:faces.length;
  (geometry[type]||[]).forEach((plane,i)=>renderPlane(out,light,faces,layer.format,plane,scenePixels,hashString((layer.sku||type)+"|"+type+"|"+i),used,layer.layout));
  summary[type].used=layer.schematic||layer.approximate?0:used.size;summary[type].schematic=Boolean(layer.schematic);summary[type].approximate=Boolean(layer.approximate);summary[type].layout=validLayout(layer.format,layer.layout);summary[type].sourceAlignment={rotated:faces.filter(f=>f.fit.rotate90).length,cropped:faces.filter(f=>f.fit.cropX<.9999||f.fit.cropY<.9999).length};
 }
 overlay.putImageData(out,0,0);ctx.drawImage(overlay.canvas,0,0);return summary;
}
function makeManual(q,metres,holes=[]){return validQuad(q)?{quad:q.map(p=>p.slice()),mask:q.map(p=>p.slice()),holes:holes.map(poly=>poly.map(p=>p.slice())),metres}:null;}
// Source admission: only locally hosted, individually reviewed source photos,
// exact SKU key and existing primary, exact SHA256, distinct paths/bytes/source
// URLs. Nothing is fetched from a manufacturer at runtime.
const facePath=/^assets\/tile-surfaces\/[a-f0-9]{16}\.(?:jpg|png)$/;
const faceDigest=/^[a-f0-9]{64}$/;
let manifestPromise=null;
const faceLoadCache=new Map();
function isBoardCrop(r){return r?.source_kind==="factory_board_crop"}
function allowedFaceRecord(r){
 const ordinary=r&&facePath.test(r.path)&&faceDigest.test(r.sha256)&&r.review==="visual-slab-photo"&&r.rights==="approved"&&/^(?:fixed|rotate180)$/.test(r.orientation)&&typeof r.source_image==="string"&&r.source_image.startsWith("https://")&&typeof r.product_source==="string"&&r.product_source.startsWith("https://");
 if(!ordinary)return false;
 if(!r.source_kind)return true;
 if(!isBoardCrop(r)||!facePath.test(r.source_asset)||!faceDigest.test(r.source_sha256)||r.path===r.source_asset||!["assets/tile-surfaces/"+r.sha256.slice(0,16)+".jpg","assets/tile-surfaces/"+r.sha256.slice(0,16)+".png"].includes(r.path)||r.orientation!=="fixed")return false;
 const box=r.source_crop;
 return Array.isArray(box)&&box.length===4&&box.every(v=>Number.isSafeInteger(v)&&v>=0&&v<=20000)&&box[2]-box[0]>=20&&box[3]-box[1]>=20;
}
function cropsOverlap(a,b){return Math.max(a[0],b[0])<Math.min(a[2],b[2])&&Math.max(a[1],b[1])<Math.min(a[3],b[3]);}
function approvedFaceRecords(manifest,key,primary){
 if(manifest?.version!==1||!Object.prototype.hasOwnProperty.call(manifest.products||{},key)||!facePath.test(primary))return [];
 const rows=manifest.products[key]?.faces;
 if(!Array.isArray(rows)||rows.length<2||rows.length>32||rows[0]?.path!==primary||!rows.every(allowedFaceRecord))return [];
 for(const field of ["path","sha256"])if(new Set(rows.map(r=>r[field])).size!==rows.length)return [];
 // A manufacturer can publish multiple separate panels in one contact board.
 // Repeated URL is allowed only for explicitly verified non-overlapping crops
 // of the same exact board, never a duplicate whole photo.
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j],sameURL=a.source_image===b.source_image;
  const sameBoard=isBoardCrop(a)&&isBoardCrop(b)&&(a.source_asset===b.source_asset||a.source_sha256===b.source_sha256);
  if(sameURL||sameBoard){
   if(!isBoardCrop(a)||!isBoardCrop(b)||a.source_asset!==b.source_asset||a.source_sha256!==b.source_sha256||a.source_image!==b.source_image||a.product_source!==b.product_source||cropsOverlap(a.source_crop,b.source_crop))return [];
  }
 }
 return rows;
}
function faceManifest(){
 if(!manifestPromise)manifestPromise=fetch("data/tile-faces-reviewed.json",{cache:"no-cache"}).then(r=>r.ok?r.json():null).catch(()=>null);
 return manifestPromise;
}
async function verifiedImage(record){
 if(!root.crypto?.subtle)return null;
 const response=await fetch(record.path,{cache:"force-cache"});
 if(!response.ok)return null;
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength===0||bytes.byteLength>8*1024*1024)return null;
 const digest=[...new Uint8Array(await root.crypto.subtle.digest("SHA-256",bytes))].map(n=>n.toString(16).padStart(2,"0")).join("");
 if(digest!==record.sha256)return null;
 const url=URL.createObjectURL(new Blob([bytes],{type:record.path.endsWith(".png")?"image/png":"image/jpeg"}));
 try{
  const im=await new Promise(resolve=>{const img=new Image();let done=false;const finish=x=>{if(done)return;done=true;clearTimeout(timer);img.onload=null;img.onerror=null;resolve(x)};const timer=setTimeout(()=>finish(null),8000);img.onload=()=>finish(img.naturalWidth&&img.naturalHeight?img:null);img.onerror=()=>finish(null);img.src=url});
  if(im&&isBoardCrop(record)){const [l,t,r,b]=record.source_crop;if(im.naturalWidth!==r-l||im.naturalHeight!==b-t)return null}
  return im?{image:im,orientation:record.orientation,sha256:record.sha256}:null;
 }finally{URL.revokeObjectURL(url)}
}
async function loadVerifiedFaces(key,primary){
 if(!primary)return [];
 const cacheKey=key+"|"+primary;
 if(faceLoadCache.has(cacheKey))return faceLoadCache.get(cacheKey);
 const task=(async()=>{
  try{
   const records=approvedFaceRecords(await faceManifest(),key,primary);
   if(!records.length)return [];
   const faces=[];
   // Sequential decode limits memory and network bursts on an ordinary phone.
   // Reject the entire pack on any missing or changed member; retain the
   // previously approved single-image fallback rather than silently mixing.
   for(const record of records){const face=await verifiedImage(record);if(!face)return [];faces.push(face)}
   return faces;
  }catch{return []}
 })();
 faceLoadCache.set(cacheKey,task);
 while(faceLoadCache.size>4)faceLoadCache.delete(faceLoadCache.keys().next().value);
 return task;
}
const api={preset,validQuad,inverseHomography,mapUV,draw,makeManual,faceIndex,approvedFaceRecords,loadVerifiedFaces,validLayout,sourceFit,sourceUV};
root.OmniRoomRenderer=api;if(typeof module!=="undefined")module.exports=api;
})(typeof window!=="undefined"?window:globalThis);