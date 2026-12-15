const assert=require('node:assert/strict');
const {chromium,devices}=require('playwright-core');
(async()=>{
 const bin=process.env.SPARTICUZ_CHROMIUM==='1'?(await import('@sparticuz/chromium')).default:null;
 const browser=await chromium.launch({executablePath:bin?await bin.executablePath():process.env.CHROMIUM_EXECUTABLE,
  args:[...(bin?.args||[]),'--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']});
 const context=await browser.newContext(devices['iPhone 13']);
 const other=await browser.newContext(devices['Pixel 7']);
 const h=await context.newPage(),p=await other.newPage();
 const base=process.argv[2]||'http://127.0.0.1:8000/';
 const errors=[],signals={host:{joined:0,frames:0,delta:0},guest:{joined:0,frames:0,delta:0}};
 for(const [seat,page] of [['host',h],['guest',p]]){
  page.on('pageerror',e=>errors.push(seat+' '+e.message));
  page.on('websocket',ws=>{
   ws.on('socketerror',error=>errors.push(seat+' socket: '+String(error).replace(/https?:\/\/\S+/g,'<url>')));
   ws.on('framereceived',({payload})=>{
    try{const msg=JSON.parse(payload);
     if(msg.event==='phx_reply'&&msg.ref==='1'&&msg.payload.status==='ok')signals[seat].joined++;
     if(msg.event==='broadcast'&&msg.payload?.payload?.kind==='frame'){
      signals[seat].frames++;
      if(msg.payload.payload.delta)signals[seat].delta++;
     }
    }catch{}
   });
  });
 }
 const emulate=process.env.TEST_RELAY==='local', bridge=process.env.TEST_RELAY==='bridge';
 const relayFrames={broadcasts:0,delta:0,joins:0};
 if(emulate){
  const peers=new Map();
  for(const client of [h,p])await client.routeWebSocket(/\/realtime\/v1\/websocket/,socket=>{
   socket.onMessage(raw=>{
    const m=JSON.parse(raw);
    if(m.event==='phx_join'){
     relayFrames.joins++;
     peers.set(socket,m.topic);
     socket.send(JSON.stringify({topic:m.topic,event:'phx_reply',ref:m.ref,payload:{status:'ok',response:{}}}));
    }else if(m.event==='heartbeat'){
     socket.send(JSON.stringify({topic:'phoenix',event:'phx_reply',ref:m.ref,payload:{status:'ok',response:{}}}));
    }else if(m.event==='broadcast'){
     relayFrames.broadcasts++;
     if(m.payload?.payload?.delta)relayFrames.delta++;
     for(const [peer,topic] of peers)if(peer!==socket&&topic===m.topic){
      peer.send(JSON.stringify({topic,event:'broadcast',payload:m.payload}));
     }
    }
   });
   socket.onClose(()=>peers.delete(socket));
  });
 }
 if(bridge){
  const WebSocket=require('ws');
  const {HttpsProxyAgent}=require('https-proxy-agent');
  const agent=new HttpsProxyAgent(process.env.HTTPS_PROXY);
  for(const [seat,client] of [['host',h],['guest',p]])await client.routeWebSocket(/\/realtime\/v1\/websocket/,socket=>{
   const remote=new WebSocket(socket.url(),{agent,origin:new URL(base).origin,handshakeTimeout:9000});
   const queue=[];
   socket.onMessage(raw=>{if(remote.readyState===WebSocket.OPEN)remote.send(raw);else if(queue.length<32)queue.push(raw);});
   remote.on('open',()=>{for(const raw of queue)remote.send(raw);});
   remote.on('message',(data)=>{
    const raw=data.toString();
    try{const m=JSON.parse(raw);
     if(m.event==='phx_reply'&&m.ref==='1'&&m.payload.status==='ok')signals[seat].joined++;
     if(m.event==='broadcast'&&m.payload?.payload?.kind==='frame'){
      signals[seat].frames++;
      if(m.payload.payload.delta)signals[seat].delta++;
     }
    }catch{}
    socket.send(raw);
   });
   remote.on('error',e=>errors.push(seat+' upstream: '+e.code));
   remote.on('close',()=>socket.close());
   socket.onClose(()=>remote.close());
  });
 }
 try{
  await h.goto(base,{waitUntil:'load'});
  await h.locator('[data-menu=conquest]').click();
  await h.locator('#conquestName').fill('Grove Test');
  await h.locator('[data-play=conquest]').click();
  await h.locator('#pagesInvite').click();
  const url=await h.locator('#inviteUrl').inputValue();
  assert.match(new URL(url).hash,/^#conquest=[a-f0-9]{48}$/);
  await h.locator('#closeInvite').click();
  await p.goto(url,{waitUntil:'load'});
  await p.locator('#conquestName').fill('Meadow Test');
  await p.locator('[data-play=conquest]').click();
  for(const seat of [h,p])await seat.waitForFunction(()=>war?.ready&&ws?.connected,{},{timeout:19000});
  const shared=page=>page.evaluate(()=>({team:war.team,names:war.names,family:war.landscapeFamily,seed:war.terrainSeed,ground:war.terrain,roots:war.landscapeTrees,tick:war.tick,towers:war.outposts.length,castles:war.castles.length}));
  const host=await shared(h),guest=await shared(p);
  assert.notEqual(host.team,guest.team);
  for(const k of ['names','family','seed','ground','roots','towers','castles'])assert.deepEqual(host[k],guest[k]);
  assert.deepEqual(host.names,['Grove Test','Meadow Test']);
  assert.equal(host.towers,4);assert.equal(host.castles,2);
  await h.keyboard.press('1');await p.keyboard.press('2');
  for(const seat of [h,p])await seat.waitForFunction(()=>ps.some(x=>x.team===0&&['knight','banner'].includes(x.unit))&&ps.some(x=>x.team===1&&x.unit==='archer'),{},{timeout:9000});
  assert.ok(emulate?relayFrames.delta>0:signals.guest.delta>0);
  console.log(JSON.stringify({family:host.family||null,seed:host.seed,rootCount:host.roots?.length||null,signals,relayFrames,emulate,bridge,
   battlefield:host.ground.length,towers:host.towers,castles:host.castles,units:'red knight and blue archer visible on both clients',errors}));
  await p.evaluate(()=>ws.close());await h.evaluate(()=>ws.close());
 }catch(e){
  const views=await Promise.all([h,p].map(page=>page.evaluate(()=>({status:typeof ws==='object'?ws?.status:null,connected:typeof ws==='object'?ws?.connected:null,ready:typeof war==='object'?war?.ready:null})).catch(()=>null)));
  console.error(JSON.stringify({error:String(e),signals,errors,views}));process.exitCode=1;
 }finally{await browser.close();}
})().catch(e=>{console.error(String(e));process.exit(1)});
