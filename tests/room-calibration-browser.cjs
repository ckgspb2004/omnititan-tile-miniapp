const {chromium,webkit,devices}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root=process.cwd(),proof=path.join(root,"room-qa-evidence");
fs.mkdirSync(proof,{recursive:true});
const renderer=require("../room-renderer.js");
for(const src of ["hero-interior.webp","bathroom-preview.webp"]){
 const g=renderer.preset(src);for(const type of ["floor","wall"])for(const p of g[type]){
  const H=renderer.inverseHomography(p.quad);assert.ok(H);
  for(let i=0;i<4;i++){
   const exp=[[0,0],[1,0],[1,1],[0,1]][i],v=renderer.mapUV(H,...p.quad[i]);
   assert.ok(Math.abs(v[0]-exp[0])<1e-8&&Math.abs(v[1]-exp[1])<1e-8);
  }
 }
}
assert.equal(renderer.makeManual([[0,0],[1,1],[1,0],[0,1]],[3,4]),null);
async function run(name,engine){
 const browser=await engine.launch({headless:true});
 const context=await browser.newContext({...devices["iPhone 13 Pro"],viewport:{width:390,height:844}});
 const page=await context.newPage(),errors=[],external=[];
 page.on("pageerror",e=>errors.push(String(e)));
 await page.route("**/*",async r=>{
  const u=new URL(r.request().url());
  if(u.hostname!=="omni-local.test"){external.push(u.origin);await r.abort();return;}
  const f=path.join(root,u.pathname.replace(/^\//,""));
  if(!fs.existsSync(f)||!fs.statSync(f).isFile()){await r.fulfill({status:404,body:"not available"});return;}
  const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp",".jpg":"image/jpeg",".png":"image/png",".mp4":"video/mp4",".svg":"image/svg+xml"};
  await r.fulfill({body:fs.readFileSync(f),contentType:mime[path.extname(f)]||"application/octet-stream"});
 });
 await page.goto("https://omni-local.test/maria.html");await page.waitForFunction(()=>window.mariaApp?.state.products.length===193);
 assert.equal(await page.evaluate(()=>Object.keys(mariaApp.state.tileSurfaceStatus).length),150);
 const initial=await page.evaluate(()=>mariaApp.state.renderVersion||0);
 await page.locator("#catalogSearch").fill("Alicante коричневый");
 await page.getByRole("button",{name:"Примерить AXIMA Alicante коричневый на пол"}).click();
 await page.waitForFunction(n=>mariaApp.state.renderVersion>n&&mariaApp.state.selected.floor?.name==="Alicante коричневый",initial);
 async function capture(label,button,unchanged,changed){
  const before=await page.evaluate(()=>mariaApp.state.renderVersion);
  if(button){await page.locator(button).click();await page.waitForFunction(n=>mariaApp.state.renderVersion>n,before);}
  const result=await page.evaluate(({unchanged,changed})=>{
   const c=document.querySelector("#roomPreview"),orig=mariaApp.state.scene,base=document.createElement("canvas");
   base.width=c.width;base.height=c.height;const ctx=base.getContext("2d");ctx.drawImage(orig,0,0,c.width,c.height);
   const a=ctx.getImageData(0,0,c.width,c.height).data,b=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
   const diff=([x,y])=>{const i=4*(Math.floor(y*c.height)*c.width+Math.floor(x*c.width));return Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])};
   return {w:c.width,h:c.height,sourceRatio:orig.naturalWidth/orig.naturalHeight,ratio:c.width/c.height,unchanged:unchanged.map(diff),changed:changed.map(diff),overflow:document.documentElement.scrollWidth>innerWidth+2};
  },{unchanged,changed});
  console.log(name,label,JSON.stringify(result));assert.ok(Math.abs(result.ratio-result.sourceRatio)<.01);assert.ok(!result.overflow);
  assert.ok(result.unchanged.every(d=>d===0));assert.ok(result.changed.every(d=>d>8));
  await page.locator("#roomPreview").screenshot({path:path.join(proof,name+"-"+label+".png")});
  await page.locator("#roomPreview").screenshot({path:path.join(proof,name+"-"+label+".jpg"),type:"jpeg",quality:72,scale:"css"});
  await page.locator("#roomSection").screenshot({path:path.join(proof,name+"-"+label+"-mobile.png")});
 }
 await capture("bath-floor","#demoBathroom",[[.3,.75],[.65,.43],[.2,.3],[.795,.95]],[[.91,.965],[.38,.985]]);
 await capture("living-floor","#demoLiving",[[.65,.62],[.38,.78],[.15,.2],[.5,.58]],[[.1,.93],[.86,.91]]);
 await page.locator("#roomChooseWall").click();await page.locator("#catalogSearch").fill("Barcelona кофейная");
 await page.getByRole("button",{name:"Примерить AXIMA Barcelona кофейная на стены"}).click();
 await page.waitForFunction(()=>mariaApp.state.selected.wall?.name==="Barcelona кофейная");
 await capture("living-both","#demoLiving",[[.65,.62],[.38,.78],[.38,.18]],[[.1,.93],[.11,.17]]);
 await capture("bath-both","#demoBathroom",[[.3,.75],[.65,.43],[.09,.35],[.795,.95]],[[.91,.965],[.31,.28]]);
 assert.equal(await page.evaluate(()=>mariaApp.state.selected.floor.name),"Alicante коричневый");
 await page.locator("#roomUpload").setInputFiles(path.join(root,"assets/hero-interior.webp"));
 await page.waitForFunction(()=>mariaApp.state.sceneSrc==="custom"&&mariaApp.state.scene);
 await page.waitForTimeout(200);
 const deltaBefore=await page.evaluate(()=>{const c=document.querySelector("#roomPreview"),q=document.createElement("canvas");q.width=c.width;q.height=c.height;q.getContext("2d").drawImage(mariaApp.state.scene,0,0,c.width,c.height);return c.toDataURL()===q.toDataURL()});
 assert.equal(deltaBefore,true);
 await page.locator("#roomMarkFloor").click();const c=page.locator("#roomPreview");const dim=await c.boundingBox();
 for(const [x,y] of [[.05,.85],[.22,.85],[.2,.98],[.01,.98]])await c.click({position:{x:dim.width*x,y:dim.height*y}});
 await page.waitForTimeout(200);
 assert.match(await page.locator("#roomCalibrationStatus").textContent(),/Размечено: пол/);
 await c.screenshot({path:path.join(proof,name+"-manual.png")});
 assert.deepEqual(errors,[]);console.log("ROOM_BROWSER_PASS",name,"catalog193 textures150 independent surfaces custom manual boundary no page errors",external);
 await browser.close();
}
(async()=>{await run("chromium",chromium);await run("webkit",webkit);})().catch(e=>{console.error(e);process.exit(1)});