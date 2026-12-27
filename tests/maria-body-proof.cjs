const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict'), fs=require('node:fs'), crypto=require('node:crypto');
const dir='qa-body';fs.mkdirSync(dir,{recursive:true});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
for(const [name,engine,opts] of [['chromium',chromium,{viewport:{width:900,height:1100}}],['webkit-mobile',webkit,devices['iPhone 13']]]){
 const browser=await engine.launch({headless:true});
 const ctx=await browser.newContext(opts); const page=await ctx.newPage();
 const external=[],errors=[];page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:18763/'))external.push(r.url())});page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:18763/assets/maria-body-proof/gl.html');await page.waitForFunction(()=>window.renderReady);
 assert.equal(await page.evaluate(()=>avatar.triangles),2546);
 const canvas=page.locator('canvas');
 const stats=await page.evaluate(()=>{
  let c=document.querySelector('canvas'),g=c.getContext('webgl2'), W=c.width,H=c.height;
  function grab(t){avatar.render(t);g.finish();let p=new Uint8Array(W*H*4);g.readPixels(0,0,W,H,g.RGBA,g.UNSIGNED_BYTE,p);return p}
  const base=grab(0),mid=grab(.5),end=grab(1);
  const compare=(a,b)=>{
   let face=0,outer=0,body=0,total=0;
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    let i=((H-y-1)*W+x)*4;
    if(a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2]&&a[i+3]===b[i+3])continue;
    total++;if(x>=286&&x<430&&y<181)face++;
    if(x<185||x>=560||y<10||y>=1044)outer++;
    if(x>=200&&x<550&&y>=185&&y<1035)body++;
   }
   return{face,outer,body,total}
  };
  const result={neutral_mid:compare(base,mid),neutral_end:compare(base,end),mid_end:compare(mid,end)};avatar.render(0);return result;
 });
 for(const s of Object.values(stats)){assert.equal(s.face,0,name+' FACE_CHANGED');assert.equal(s.outer,0,name+' BG_CHANGED');assert(s.body>10000,name+' BODY_NOT_MOVING')}
 const screenshots=[];for(const t of [0,.5,1]){await page.evaluate(t=>avatar.render(t),t);let b=await canvas.screenshot({path:dir+'/'+name+'-pose-'+t+'.png'});screenshots.push(hash(b))}
 assert.equal(new Set(screenshots).size,3,name+' SCREENSHOT_POSES_NOT_DISTINCT');
 await page.evaluate(()=>{avatar.stop();avatar.start()});await page.waitForTimeout(700);
 const moving=hash(await canvas.screenshot({path:dir+'/'+name+'-moving.png'}));assert.notEqual(moving,screenshots[0]);
 await page.evaluate(()=>avatar.stop()); const stopped=hash(await canvas.screenshot());assert.equal(stopped,screenshots[0],name+' STOP_NOT_RESET');
 await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>avatar.start());await page.waitForTimeout(700);
 assert.equal(hash(await canvas.screenshot()),screenshots[0],name+' REDUCED_MOTION_FAILED');
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 console.log('BODY_GPU_PASS',name,JSON.stringify(stats),'SCREENSHOT_DISTINCT_START_STOP_REDUCED_MOTION_NO_EXTERNAL_PASS');
 await browser.close();
}
})().catch(e=>{console.error(e);process.exit(1)});
