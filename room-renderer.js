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
const photoRooms={"living":{"w":1536,"h":1024,"back":[[232,148],[1384,148],[1384,625],[232,625]],"floor":[[232,625],[1384,625],[2074,1024],[-690,1024]],"fm":[[232,625],[1384,625],[1536,678],[1536,1024],[0,1024],[0,725]],"left":[[0,-45],[232,148],[232,625],[0,725]],"lm":[[0,0],[54,0],[232,148],[232,625],[0,725]],"right":[[1384,148],[1536,-9],[1536,678],[1384,625]],"rm":[[1384,148],[1526,0],[1536,0],[1536,678],[1384,625]],"metres":[4.5,3.4,2.7],"holes":[[[526,476],[548,478],[589,480],[599,474],[620,481],[654,477],[762,478],[767,483],[770,478],[875,481],[927,478],[930,474],[944,477],[1016,475],[1012,489],[1003,514],[1040,517],[1046,525],[1046,610],[1042,619],[1036,621],[1036,648],[1024,648],[1024,621],[1011,621],[1011,630],[1001,630],[1001,621],[541,621],[540,630],[530,630],[530,621],[527,621],[526,648],[515,648],[516,621],[511,621],[506,614],[506,529],[510,518],[532,513],[535,502]],[[657,250],[872,250],[872,433],[657,433]],[[1097,182],[1335,182],[1335,517],[1097,517]]]},"bath":{"w":1536,"h":1024,"back":[[309,118],[1330,118],[1330,620],[309,620]],"floor":[[309,620],[1330,620],[2724,1024],[-699,1024]],"fm":[[309,620],[1330,620],[1536,680],[1536,1024],[0,1024],[0,744]],"left":[[0,-160],[309,118],[309,620],[0,744]],"lm":[[0,0],[178,0],[309,118],[309,620],[0,744]],"right":[[1330,118],[1536,-22],[1536,680],[1330,620]],"rm":[[1330,118],[1505,0],[1536,0],[1536,680],[1330,620]],"metres":[3.6,2.5,2.5],"holes":[[[29,0],[53,0],[239,95],[239,598],[29,659]],[[418,222],[719,222],[719,410],[418,410]],[[335,481],[752,481],[752,581],[336,581]],[[472,455],[640,455],[642,460],[641,480],[637,486],[472,486]],[[553,422],[569,422],[569,457],[553,457]],[[400,431],[410,431],[410,441],[419,446],[425,456],[425,472],[420,481],[413,485],[393,485],[386,478],[386,456],[391,448],[400,441]],[[873,501],[906,498],[1160,497],[1287,498],[1323,502],[1324,520],[1318,552],[1310,579],[1299,607],[1285,631],[1278,640],[1260,646],[1246,648],[967,648],[939,646],[921,642],[909,637],[900,627],[892,608],[884,582],[879,554],[875,525]],[[1066,496],[1066,420],[1070,409],[1076,400],[1084,395],[1092,396],[1098,402],[1103,412],[1103,425],[1097,425],[1096,414],[1092,404],[1086,401],[1081,406],[1077,418],[1077,452],[1093,452],[1093,434],[1098,434],[1098,499]]],"preserve":[{"rect":[329,340,468,447],"threshold":152,"fade":24}]}};
function demoRoom(type){
 const {w,h,back,floor,fm,left,lm,right,rm,metres,holes,preserve}=photoRooms[type];
 const make=(quad,mask,metric)=>plane(w,h,quad,mask,holes,metric);
 const rear=make(back,back,[metres[0],metres[2]]);
 if(preserve)rear.preserveDark=preserve.map(p=>({rect:[p.rect[0]/w,p.rect[1]/h,p.rect[2]/w,p.rect[3]/h],threshold:p.threshold,fade:p.fade}));
 return {floor:[make(floor,fm,[metres[0],metres[1]])],wall:[
  rear, make(left,lm,[metres[1]*.57,metres[2]]),make(right,rm,[metres[1]*.57,metres[2]])
 ]};
}
const photoLiving=demoRoom("living"),photoBath=demoRoom("bath");
function preset(src){return src&&src.endsWith("demo-living.svg")?photoLiving:src&&src.endsWith("demo-bathroom.svg")?photoBath:src&&src.endsWith("hero-interior.webp")?living:src&&src.endsWith("bathroom-preview.webp")?bath:null;}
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
function renderPlane(dst,light,tex,fmt,p,scenePixels){
 const {width:w,height:h}=dst,hom=inverseHomography(p.quad);if(!hom||!fmt||fmt.a<1||fmt.b<1)return;
 const mx=Number(p.metres[0]),my=Number(p.metres[1]);if(!(mx>0&&my>0))return;
 const mask=context(w,h);mask.fillStyle="#fff";mask.beginPath();path(mask,p.mask,w,h);mask.fill();
 mask.globalCompositeOperation="destination-out";for(const hole of p.holes||[]){mask.beginPath();path(mask,hole,w,h);mask.fill();}
 const md=mask.getImageData(0,0,w,h).data,td=tex.data;
 let sum=0,weight=0;
 for(let i=0;i<md.length;i+=4)if(md[i+3]>200){sum+=light[i]*.2126+light[i+1]*.7152+light[i+2]*.0722;weight++;}
 const mean=sum/Math.max(1,weight);
 const pitchX=fmt.a+2,pitchY=fmt.b+2;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(y*w+x);let alpha=md[i+3]/255;if(!alpha)continue;
  // Only fine dark branches inside the known plant footprint are retained; the light wall beneath remains tiled.
  for(const detail of p.preserveDark||[]){const [x1,y1,x2,y2]=detail.rect;if(x/w>=x1&&x/w<=x2&&y/h>=y1&&y/h<=y2){const l=scenePixels[i]*.2126+scenePixels[i+1]*.7152+scenePixels[i+2]*.0722;alpha*=clamp((l-detail.threshold)/detail.fade,0,1);}}
  if(!alpha)continue;
  const uv=mapUV(hom,(x+.5)/w,(y+.5)/h);if(!uv)continue;
  const ax=((uv[0]*mx*1000%pitchX)+pitchX)%pitchX;
  const ay=((uv[1]*my*1000%pitchY)+pitchY)%pitchY;
  // 2 mm nominal joint; lightly filtered coverage avoids a one-pixel jagged seam.
  const dx=Math.min(ax,pitchX-ax),dy=Math.min(ay,pitchY-ay);
  const ux=mapUV(hom,(x+1.5)/w,(y+.5)/h)||uv,uy=mapUV(hom,(x+.5)/w,(y+1.5)/h)||uv;
  const footX=Math.min(150,Math.max(.3,Math.abs(ux[0]-uv[0])*mx*1000,Math.abs(uy[0]-uv[0])*mx*1000));
  const footY=Math.min(150,Math.max(.3,Math.abs(ux[1]-uv[1])*my*1000,Math.abs(uy[1]-uv[1])*my*1000));
  const joint=1-clamp(Math.min((dx-Math.max(1,footX*.40))/footX+.5,(dy-Math.max(1,footY*.40))/footY+.5),0,1);
  let tx=clamp((ax-1)/fmt.a,0,.99999),ty=clamp((ay-1)/fmt.b,0,.99999);
  // Alternate 180-degree orientation; every face remains the same verified SKU image.
  const col=Math.floor(uv[0]*mx*1000/pitchX),row=Math.floor(uv[1]*my*1000/pitchY);
  if((col+row)&1){tx=1-tx;ty=1-ty;}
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
 ctx.clearRect(0,0,w,h);
 if(!scene){ctx.fillStyle="#284359";ctx.fillRect(0,0,w,h);return;}
 ctx.drawImage(scene,0,0,w,h);
 if(!geometry||!["floor","wall"].some(type=>layers[type]?.image&&layers[type]?.format&&geometry[type]?.length))return;
 const overlay=context(w,h),out=overlay.createImageData(w,h);
 const small=context(48,Math.max(16,Math.round(48*h/w)));small.drawImage(scene,0,0,small.canvas.width,small.canvas.height);
 const full=context(w,h);full.imageSmoothingEnabled=true;full.drawImage(small.canvas,0,0,w,h);
 const light=full.getImageData(0,0,w,h).data,scenePixels=ctx.getImageData(0,0,w,h).data;
 for(const type of ["wall","floor"]){
  const layer=layers[type];if(!layer?.image||!layer.format)continue;
  const t=sample(layer.image);for(const plane of geometry[type]||[])renderPlane(out,light,t,layer.format,plane,scenePixels);
 }
 overlay.putImageData(out,0,0);ctx.drawImage(overlay.canvas,0,0);
}
function makeManual(q,metres,holes=[]){return validQuad(q)?{quad:q.map(p=>p.slice()),mask:q.map(p=>p.slice()),holes:holes.map(poly=>poly.map(p=>p.slice())),metres}:null;}
const api={preset,validQuad,inverseHomography,mapUV,draw,makeManual};
root.OmniRoomRenderer=api;if(typeof module!=="undefined")module.exports=api;
})(typeof window!=="undefined"?window:globalThis);