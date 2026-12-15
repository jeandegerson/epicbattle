const {chromium,devices}=require('playwright-core');
const fs=require('node:fs');
(async()=>{
 const [beforeUrl,beforeDir,afterUrl,afterDir]=process.argv.slice(2,6);
 if(!afterDir)throw Error('Usage: node bench/landscape-raster.cjs <before-url> <before-checkout> <after-url> <after-checkout>');
 const bin=process.env.SPARTICUZ_CHROMIUM==='1'?(await import(require.resolve('@sparticuz/chromium'))).default:null;
 const browser=await chromium.launch({executablePath:bin?await bin.executablePath():process.env.CHROMIUM_EXECUTABLE,args:[...(bin?.args||[]),'--disable-gpu']});
 const cases=[['before',beforeUrl,beforeDir],['after',afterUrl,afterDir]];
 for(const [name,url,dir] of [...cases,...cases.slice().reverse()]){
  const page=await browser.newPage(devices['iPhone 13']);
  const body=fs.readFileSync(dir+'/pages-battle-worker.js','utf8').replace('terrainSeed=(Math.random()*4294967296)>>>0','terrainSeed=2654435761');
  await page.route('**/pages-battle-worker.js?*',r=>r.fulfill({contentType:'application/javascript',body}));
  await page.goto(url,{waitUntil:'load'});
  await page.locator('[data-menu=conquest]').click();await page.locator('#conquestName').fill('Marcel');
  await page.locator('[data-play=conquest-cpu]').click();
  await page.waitForFunction(()=>war?.ready&&villageAtlas?.naturalWidth>0&&outdoorAtlas.naturalWidth>0);
  const r=await page.evaluate(()=>{
    const w=675,h=1150,base=930,d=1.25;
    const canvas=document.createElement('canvas');canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
    const p=canvas.getContext('2d',{willReadFrequently:true}),og=g;
    const points=Array.from({length:112},(_,i)=>600+i*27.5);
    p.setTransform(d,0,0,d,0,0);g=p;
    let all=[];
    try{
     for(let pass=0;pass<4;pass++){
      const batch=[];
      for(const camera of points){
       const t=performance.now();
       folioField(w,h,conquestGroundLine(base,camera,w),camera,folioSkyStart+1000,base);
       // Force completion of the software raster; don't time only queued draws.
       p.getImageData(100,100,1,1);
       batch.push(performance.now()-t);
      }
      if(pass>0)all.push(batch.sort((a,b)=>a-b));
     }
    }finally{g=og;}
    const pctl=(p)=>all.map(a=>Math.round(a[Math.ceil(a.length*p)-1]*100)/100);
    return {p50:pctl(.5),p95:pctl(.95),backing:[canvas.width,canvas.height]};
  });
  console.log(JSON.stringify({name,...r}));await page.close();
 }
 await browser.close();
})().catch(e=>{console.error(String(e));process.exit(1)});
