const {webkit,devices}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=process.cwd();fs.mkdirSync("room-qa-evidence",{recursive:true});
(async()=>{
 const browser=await webkit.launch({headless:true}),context=await browser.newContext({...devices["iPhone 13 Pro"],viewport:{width:390,height:844}});
 const page=await context.newPage(),errors=[],external=[];
 page.on("pageerror",e=>errors.push(String(e)));
 await page.route("**/*",async r=>{
  const u=new URL(r.request().url());if(u.protocol==="data:"||u.protocol==="blob:"){await r.continue();return;}
  if(u.hostname!=="omni-local.test"){external.push(u.origin);await r.abort();return;}
  const f=path.join(root,u.pathname.replace(/^\//,""));if(!fs.existsSync(f)||!fs.statSync(f).isFile()){await r.fulfill({status:404,body:"not available"});return;}
  const mime={".html":"text/html",".js":"text/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp",".jpg":"image/jpeg",".png":"image/png",".mp4":"video/mp4"};
  await r.fulfill({body:fs.readFileSync(f),contentType:mime[path.extname(f)]||"application/octet-stream"});
 });
 await page.goto("https://omni-local.test/maria.html");
 await page.waitForFunction(()=>window.mariaApp?.state.products.length===193);
 assert.equal(await page.evaluate(()=>Object.keys(mariaApp.state.tileSurfaceStatus).length),150);
 await page.locator("#catalogSearch").fill("Alicante коричневый");await page.getByRole("button",{name:"Примерить AXIMA Alicante коричневый на пол"}).click();
 await page.waitForFunction(()=>mariaApp.state.selected.floor?.name==="Alicante коричневый"&&mariaApp.state.renderVersion>0);
 const before=await page.evaluate(()=>mariaApp.state.renderVersion);
 await page.locator("#roomUpload").setInputFiles(path.join(root,"assets/hero-interior.webp"));
 await page.waitForFunction(n=>mariaApp.state.sceneSrc==="custom"&&mariaApp.state.scene&&mariaApp.state.renderVersion>n,before).catch(async e=>{console.error("CUSTOM_UPLOAD_STATE",await page.evaluate(()=>({file:document.querySelector("#roomUpload").files[0]?.type,scene:mariaApp.state.sceneSrc,chat:document.querySelector("#chatLog").innerText.slice(-300)})),external);throw e;});
 console.log("WEBKIT_ACTUAL_LOCAL_PHOTO_UPLOAD_PASS");
 const baseline=await page.evaluate(()=>{
  const c=document.querySelector("#roomPreview"),ctx=c.getContext("2d"),w=c.width,h=c.height,im=mariaApp.state.scene;
  const before=ctx.getImageData(0,0,w,h).data;ctx.clearRect(0,0,w,h);ctx.drawImage(im,0,0,w,h);
  const after=ctx.getImageData(0,0,w,h).data;let max=0,n=0;for(let i=0;i<before.length;i++){const d=Math.abs(before[i]-after[i]);max=Math.max(max,d);if(d>1)n++;}
  window._roomBaseline=Array.from(after);return {max,n,width:w,height:h,ratio:w/h};
 });
 console.log("WEBKIT_NO_AUTOMATIC_PAINT",JSON.stringify(baseline));assert.ok(baseline.max<=1&&baseline.n===0);
 await page.locator("#roomPreview").screenshot({path:"room-qa-evidence/webkit-manual-original.jpg",type:"jpeg",quality:75});
 await page.locator("#roomMarkFloor").click();const c=page.locator("#roomPreview"),dim=await c.boundingBox();
 for(const [x,y] of [[.05,.85],[.22,.85],[.2,.98],[.01,.98]])await c.click({position:{x:dim.width*x,y:dim.height*y}});
 await page.waitForFunction(()=>document.querySelector("#roomCalibrationStatus").textContent.includes("Размечено: пол"));
 await page.waitForTimeout(250);
 const marked=await page.evaluate(()=>{
  const c=document.querySelector("#roomPreview"),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data,a=window._roomBaseline;
  const diff=(x,y)=>{const i=4*(Math.floor(y*c.height)*c.width+Math.floor(x*c.width));return Math.abs(d[i]-a[i])+Math.abs(d[i+1]-a[i+1])+Math.abs(d[i+2]-a[i+2]);};
  return {inside:diff(.12,.92),outside:[diff(.5,.5),diff(.65,.62),diff(.8,.93)]};
 });
 console.log("WEBKIT_EDGE_CORNERS_ACTUAL_PASS",JSON.stringify(marked));assert.ok(marked.inside>8&&marked.outside.every(d=>d<=1));
 await c.screenshot({path:"room-qa-evidence/webkit-manual-marked.jpg",type:"jpeg",quality:75});
 await page.locator("#roomMaskFloor").click();const dim2=await c.boundingBox();
 for(const [x,y] of [[.09,.88],[.15,.88],[.15,.95],[.09,.95]])await c.click({position:{x:dim2.width*x,y:dim2.height*y}});
 await page.locator("#roomFinishMark").click();await page.waitForTimeout(250);
 const hole=await page.evaluate(()=>{const c=document.querySelector("#roomPreview"),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data,a=window._roomBaseline;const i=4*(Math.floor(.92*c.height)*c.width+Math.floor(.12*c.width));return Math.abs(d[i]-a[i])+Math.abs(d[i+1]-a[i+1])+Math.abs(d[i+2]-a[i+2])});
 console.log("WEBKIT_MANUAL_OCCLUSION_PASS",hole);assert.ok(hole<=1);
 await c.screenshot({path:"room-qa-evidence/webkit-manual-occlusion.jpg",type:"jpeg",quality:75});
 await page.locator("#roomUpload").setInputFiles({name:"unsupported.heic",mimeType:"image/heic",buffer:Buffer.from("0000ftypheic00000000")});
 await page.waitForFunction(()=>document.querySelector("#chatLog").textContent.includes("Загрузите JPG, PNG или WebP"));
 assert.equal(await page.evaluate(()=>mariaApp.state.sceneSrc),"custom");assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log("WEBKIT_LOCAL_ONLY_MANUAL_GEOMETRY_AND_UNSUPPORTED_FORMAT_PASS");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});