const {chromium,webkit}=require('playwright'),http=require('http'),fs=require('fs'),assert=require('assert');
const base=process.cwd();fs.mkdirSync('room-proof',{recursive:true});
const server=http.createServer((req,res)=>{
 if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end('<canvas id="scene"></canvas><script src="/room-renderer.js"></script>')}
 if(!['/room-renderer.js','/assets/demo-bathroom.svg','/assets/demo-living.svg'].includes(req.url)){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',req.url.endsWith('.svg')?'image/svg+xml':'text/javascript');res.end(fs.readFileSync(base+req.url));
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
for(const [name,b,dim] of [['chromium',chromium,[960,640]],['webkit',webkit,[390,260]]]){
 const br=await b.launch();const pg=await br.newPage({viewport:{width:dim[0],height:dim[1]}});await pg.goto(url);
 for(const type of ['bathroom','living']){
 const obj=await pg.evaluate(async({type,dim})=>{
 const src='assets/demo-'+type+'.svg';const im=new Image();im.src=src;await im.decode();
 const canvas=document.querySelector('#scene');canvas.width=dim[0];canvas.height=dim[1];const ctx=canvas.getContext('2d',{willReadFrequently:true});const geo=OmniRoomRenderer.preset(src);
 const origins=new Image();origins.src=src;await origins.decode();
 const mk=(rgb)=>{const c=document.createElement('canvas');c.width=c.height=64;const q=c.getContext('2d');q.fillStyle=rgb;q.fillRect(0,0,64,64);return c};
 const layer=(rgb)=>({image:mk(rgb),format:{a:600,b:600}});
 const snapshots={};for(const [id,layers] of [['base',{}],['floor',{floor:layer('#235f9f')}],['wall',{wall:layer('#ad5425')}],['both',{floor:layer('#235f9f'),wall:layer('#ad5425')}]]){OmniRoomRenderer.draw(canvas,im,layers,geo);snapshots[id]=ctx.getImageData(0,0,...dim).data}
 const compare=(a,b,rect)=>{let n=0,k=0;for(let y=Math.ceil(rect[1]*dim[1]/1024);y<rect[3]*dim[1]/1024;y++)for(let x=Math.ceil(rect[0]*dim[0]/1536);x<rect[2]*dim[0]/1536;x++){let i=(y*dim[0]+x)*4;n++;if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])k++;}return k/n};
 const fixtures=type==='bathroom'?[[210,205,335,485],[200,690,335,860],[550,695,1000,810],[720,14,820,70]]:[[140,210,205,560],[366,308,397,648],[210,705,320,825],[620,550,970,730],[650,50,900,150]];
 const floor=type==='bathroom'?[550,880,1010,1005]:[600,815,1000,1000],wall=type==='bathroom'?[610,150,970,550]:[530,245,1025,490];
 return {fixtures:fixtures.map(r=>compare(snapshots.base,snapshots.both,r)),floor:compare(snapshots.base,snapshots.floor,floor),wall:compare(snapshots.base,snapshots.wall,wall),floorOnWall:compare(snapshots.base,snapshots.floor,wall),wallOnFloor:compare(snapshots.base,snapshots.wall,floor),ceilingWhite: snapshots.base[(Math.floor(55*dim[1]/1024)*dim[0]+Math.floor(750*dim[0]/1536))*4],img:canvas.toDataURL('image/png'),baseImg:(()=>{OmniRoomRenderer.draw(canvas,im,{},geo);return canvas.toDataURL('image/png')})()};
 },{type,dim});const {img,baseImg,...m}=obj;fs.writeFileSync('room-proof/'+name+'-'+type+'-both.png',Buffer.from(img.split(',')[1],'base64'));fs.writeFileSync('room-proof/'+name+'-'+type+'-base.png',Buffer.from(baseImg.split(',')[1],'base64'));console.log(name,type,JSON.stringify(m));assert(m.floor>.98 && m.wall>.98 && m.floorOnWall===0 && m.wallOnFloor===0 && m.fixtures.every(x=>x===0),JSON.stringify(m));
 }
 await br.close();
}
server.close();})().catch(e=>{console.error(e);server.close();process.exit(1)});
