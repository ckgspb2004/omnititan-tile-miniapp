const {chromium,webkit}=require('playwright');
const assert=(v,m)=>{if(!v)throw Error(m)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const local='https://ckgspb2004.github.io/omnititan-tile-miniapp';
(async()=>{
  for(const [name,engine,opts] of [
    ['chromium',chromium,{viewport:{width:1340,height:940}}],
    ['webkit',webkit,{viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true}]
  ].filter(([n])=>n===process.env.ENGINE)){
    const browser=await engine.launch({headless:true,...(name==='chromium'?{args:['--no-sandbox']}:{})});
    const page=await browser.newPage(opts);
    const jsErrors=[],blocked=[];page.on('pageerror',e=>jsErrors.push(String(e)));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.href.startsWith(local+'/'))return route.continue();
      if(u.pathname==='/api/maria/speech')return route.fulfill({status:503,contentType:'application/json',body:'{"error":"offline QA fixture"}'});
      blocked.push(u.origin+u.pathname);return route.abort();
    });
    const res=await page.goto(local+'/maria.html?v=20261230-faces-r17-pcm-seller-r1',{waitUntil:'networkidle'});
    assert(res.status()===200,name+' HTTP '+res.status());
    await page.waitForFunction(()=>window.mariaApp?.state?.products?.length===193,{timeout:20000});
    const skip=page.locator('#mariaWalkSkip');
    async function dismiss(){if(await skip.isVisible().catch(()=>false))await skip.click({timeout:3000}).catch(()=>{});}
    async function say(q){
      await dismiss();
      await page.locator('#chatQuestion').fill(q);
      await page.locator('#sendQuestion').click();
      await page.waitForFunction(t=>window.mariaApp?.state?.lastReply&&document.querySelector('#chatLog')?.innerText.includes(t),q,{timeout:5000});
    }
    const state=()=>page.evaluate(()=>{
      const s=window.mariaApp.state;const k=p=>p?p.brand+'|'+p.name:null;
      return {shortlist:s.shortlist.map(k),selected:{floor:k(s.selected.floor),wall:k(s.selected.wall)},surface:s.dialog.shortlistSurface,kind:s.dialog.consultation?.kind,active:s.dialog.activeSurface,reply:s.lastReply,spoken:s.lastSpeech};
    });
    await say('Подбери плитку для ванной на пол');
    await page.waitForFunction(()=>window.mariaApp.state.dialog.shortlistSurface==='floor'&&window.mariaApp.state.shortlist.length>0);
    const before=await state();
    assert(before.selected.floor===null&&before.selected.wall===null,name+' selected before buyer chooses');
    await say('Что посоветуешь?');
    const after=await state();
    assert(after.reply.includes('Для первой примерки я бы начала с варианта №'),name+' grounded seller advice missing: '+after.reply);
    assert(same(before.shortlist,after.shortlist)&&same(before.selected,after.selected)&&after.surface==='floor'&&after.kind==='shortlist',name+' advice replaced existing list or selected product');
    assert(after.reply.includes('Примерим этот вариант')&&after.reply.includes('техническую пригодность'),name+' no consent/safety caveat');
    const n=Number(after.reply.match(/варианта №([1-5])/)[1]);
    assert(after.reply.includes(after.shortlist[n-1].split('|')[1]),name+' advice references wrong card');
    console.log(name+' FLOOR_ADVICE_PASS '+JSON.stringify({shortlist:after.shortlist,index:n,reply:after.reply}));
    await say(String(n));
    await page.waitForFunction(k=>{const p=window.mariaApp.state.selected.floor;return p&&p.brand+'|'+p.name===k},after.shortlist[n-1]);
    const chosen=await state();
    assert(chosen.selected.floor===after.shortlist[n-1]&&chosen.selected.wall===null,name+' explicit confirmation incorrect');
    await say('А на стены?');
    await page.waitForFunction(()=>window.mariaApp.state.dialog.shortlistSurface==='wall'&&window.mariaApp.state.shortlist.length>0);
    const wall=await state();
    assert(wall.selected.floor===chosen.selected.floor&&wall.selected.wall===null&&!wall.shortlist.includes(chosen.selected.floor),name+' wall reused floor candidate or changed selection');
    await say('Какая лучше?');
    const advice=await state();
    assert(advice.reply.includes('Для первой примерки я бы начала с варианта №')&&advice.reply.includes('Примерим этот вариант'),name+' wall advice missing');
    assert(same(wall.shortlist,advice.shortlist)&&same(wall.selected,advice.selected)&&advice.surface==='wall'&&!advice.reply.includes('Для пола техническую пригодность'),name+' wall advice crossed surfaces or auto-selected');
    assert(!jsErrors.length,name+' JS errors '+jsErrors.join(' | '));
    console.log(name+' WALL_ADVICE_AND_EXPLICIT_CONSENT_PASS '+JSON.stringify({shortlist:advice.shortlist,selected:advice.selected,reply:advice.reply,externalBlocked:blocked.length}));
    await browser.close();
  }
  console.log('MARIA_SHORTLIST_ACTUAL_COMBINED_PASS');
})().catch(e=>{console.error(e);process.exit(1)});
