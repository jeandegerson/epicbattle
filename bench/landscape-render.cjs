const {chromium,devices}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
// Start one static HTML server per checkout. Pass baseline URL and checkout,
 // then candidate URL and checkout. Chromium and Playwright are optional dev tools.
const [baseUrl,baseDir,candidateUrl,candidateDir]=process.argv.slice(2,6);
if(!baseUrl||!baseDir||!candidateUrl||!candidateDir){
 console.error('Usage: node bench/landscape-render.cjs <base-url> <base-checkout> <candidate-url> <candidate-checkout>');
 process.exit(2);
}
const routes=[['baseline',baseUrl,baseDir],['redesign',candidateUrl,candidateDir]];
const seeds=[4055616904,1013904226,3041712678,3668339987,1401181143,2654435761];
const names=['woodland','rocky uplands','open grassland','orchard','river valley','village countryside'];
(async()=>{
 const bin=process.env.SPARTICUZ_CHROMIUM==='1'?(await import('@sparticuz/chromium')).default:null;
 const browser=await chromium.launch({executablePath:bin?await bin.executablePath():process.env.CHROMIUM_EXECUTABLE,args:bin?.args});
 const results=[];
 for(const i of [0,2,5]){
  for(const [kind,url,path] of routes){
   const profile=i===2?devices['Pixel 7']:devices['iPhone 13'];
   const context=await browser.newContext(profile);
   const page=await context.newPage();
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const body=fs.readFileSync(path+'/pages-battle-worker.js','utf8').replace('terrainSeed=(Math.random()*4294967296)>>>0','terrainSeed='+seeds[i]);
   await page.route('**/pages-battle-worker.js?*',route=>route.fulfill({contentType:'application/javascript',body}));
   await page.goto(url,{waitUntil:'load'});
   await page.locator('[data-menu=conquest]').click();
   await page.locator('#conquestName').fill('Frame Fixture');
   await page.locator('[data-play=conquest-cpu]').click();
   await page.waitForFunction(()=>war?.ready);
   await page.keyboard.press('1');await page.keyboard.press('2');
   await page.evaluate(()=>{const p=document.querySelector('#warCamera');p.value=1050;p.dispatchEvent(new Event('input'));});
   await page.waitForTimeout(1150);
   const row={kind,seed:seeds[i],profile:profile.defaultBrowserType==='webkit'?'iPhone 13 Chromium emulation':'Pixel 7 Chromium emulation'};
   for(const mode of ['rest','pan']){
    row[mode]=await page.evaluate(async mode=>{
     let costs=[],gaps=[],last,frames=0;
     const original=drawBattlefield;
     drawBattlefield=function(...args){
      const t=performance.now();
      try{return original(...args);}
      finally{costs.push(performance.now()-t);}
     };
     const e=document.querySelector('#warCamera');
     const measure=performance.now();
     try{await new Promise(resolve=>{
      function step(now){
       if(last!==undefined)gaps.push(now-last);last=now;frames++;
       const age=performance.now()-measure;
       if(age>=2600){resolve();return;}
       if(mode==='pan'){e.value=Math.round(360+age/2600*3790);e.dispatchEvent(new Event('input'));}
       requestAnimationFrame(step);
      }requestAnimationFrame(step);
     });}finally{drawBattlefield=original;}
     const p=(arr,n)=>{const s=[...arr].sort((a,b)=>a-b);return Math.round((s[Math.ceil(s.length*n)-1]||0)*100)/100;};
     return {paints:costs.length,mean: Math.round(costs.reduce((v,n)=>v+n,0)/Math.max(1,costs.length)*100)/100,p95:p(costs,.95),rAFp95:p(gaps,.95),
      browserFrames:frames,resolution:[c.width,c.height],scale:renderScale,targetFPS,family:landscapeStyle?.family,units:ps.length};
    },mode);
   }
   if(kind==='redesign')assert.equal(row.pan.family,names[i]);
   assert.equal(errors.length,0);
   results.push(row);console.log(JSON.stringify(row));
   await context.close();
  }
 }
 if(process.env.LANDSCAPE_BENCH_OUTPUT)fs.writeFileSync(process.env.LANDSCAPE_BENCH_OUTPUT,JSON.stringify(results,null,2));
 await browser.close();
})().catch(e=>{console.error(String(e));process.exit(1)});
