/* Invite-only friend sessions on Supabase Broadcast. Solo matches stay local.
 * The inviting browser runs the original battle engine in a Web Worker. */
(()=>{
 'use strict';
 const cfg=window.ARMED_PAGES_CONFIG;
 const modes=new Set(['arena','conquest']);
 const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
 const validToken=s=>typeof s==='string'&&/^[a-f0-9]{48}$/.test(s);
 function readInvite(){
  const [mode,room,...rest]=location.hash.slice(1).split('=');
  return !rest.length&&modes.has(mode)&&validToken(room)?{mode,room}:null;
 }
 function inviteAddress(mode,room){
  const url=new URL(location.href);url.hash=mode+'='+room;return url.href;
 }
 // Supabase Realtime JSON protocol v1, broadcast only; no data API or service key.
 function relay(topic,onReady,onMessage,onClose){
  const url=new URL('/realtime/v1/websocket',cfg.url);
  url.protocol='wss:';url.searchParams.set('apikey',cfg.key);url.searchParams.set('vsn','1.0.0');
  const ws=new WebSocket(url),joined='1';
  let serial=1,isJoined=false,stopping=false,beat=0;
  function wire(target,event,payload,ref=String(++serial)){
   if(ws.readyState===1)ws.send(JSON.stringify({topic:target,event,payload,ref,join_ref:target===topic?joined:null}));
  }
  ws.onopen=()=>wire(topic,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},private:false}},joined);
  ws.onmessage=e=>{
   if(typeof e.data!=='string')return;
   let v;try{v=JSON.parse(e.data)}catch{return}
   if(v.topic!==topic)return;
   if(v.event==='phx_reply'&&v.ref===joined){
    if(v.payload?.status!=='ok'){onClose();return;}
    if(isJoined)return;isJoined=true;
    beat=setInterval(()=>wire('phoenix','heartbeat',{}),24000);
    onReady();return;
   }
   if(v.event==='phx_error'||v.event==='phx_close'){onClose();return;}
   if(v.event==='broadcast'&&v.payload?.event==='battle')onMessage(v.payload);
  };
  ws.onclose=ws.onerror=()=>{if(!stopping)onClose()};
  return {send(payload){if(isJoined&&ws.bufferedAmount<32000)wire(topic,'broadcast',{type:'broadcast',event:'battle',payload})},
   close(){stopping=true;clearInterval(beat);ws.close()}};
 }
 function socketFor(mode,{practice=false}={}){
  const incoming=readInvite();
  const online=mode==='conquest'||(mode==='arena'&&!practice);
  const isGuest=online&&incoming?.mode===mode;
  const room=online?(isGuest?incoming.room:token()):null;
  const identity=online?token():null;
  const sock={readyState:0,invite:online&&!isGuest?inviteAddress(mode,room):null,error:''};
  let worker,channel,channelReady=!online,workerReady=isGuest,heartbeat,lastSeen=0,handshake=null;
  let peer=null,host=null,welcome=[],confirmed=false,gotYou=false,gotMode=mode==='arena',frames=0,lastInput=0,pendingInput=null;
  const emit=data=>sock.onmessage?.({data});
  const send=(kind,extra={})=>{
   if(channelReady&&sock.readyState===1)channel.send({kind,from:identity,...extra});
  };
  function close(reason=''){
   if(sock.readyState===3)return;
   sock.readyState=3;sock.error=reason;clearInterval(heartbeat);
   worker?.terminate();channel?.close();sock.onclose?.();
  }
  sock.close=close;
  function opened(){
   if(sock.readyState!==0||!channelReady||!workerReady)return;
   sock.readyState=1;lastSeen=performance.now();sock.onopen?.();
  }
  function receive({payload:p}){
   if(!p||!validToken(p.from)||p.from===identity||sock.readyState!==1)return;
   const now=performance.now();
   if(isGuest){
    if(p.to!==identity)return;
    if(p.kind==='full'&&!host){close('This match already has two players. Ask for a new invite.');return;}
    if(p.kind!=='frame'||typeof p.data!=='string'||p.data.length>240000)return;
    if(host&&p.from!==host)return;
    let message;try{message=JSON.parse(p.data)}catch{return}
    host=p.from;lastSeen=now;
    gotYou=gotYou||typeof message.you==='string';gotMode=gotMode||message.conquest===true;
    if(gotYou&&gotMode)confirmed=true;
    emit(p.data);return;
   }
   if(p.kind==='hello'){
    if(peer&&peer!==p.from){send('full',{to:p.from});return}
    if(typeof p.data!=='string'||p.data.length>2048)return;
    let data;try{data=JSON.parse(p.data)}catch{return}
    if(data?.mode!==mode||typeof data.name!=='string')return;
    lastSeen=now;
    if(peer){for(const frame of welcome)send('frame',{to:peer,data:frame});return}
    peer=p.from;frames=0;welcome=[];
    worker.postMessage({type:'open',seat:'guest'});
    worker.postMessage({type:'input',seat:'guest',data:p.data});
    return;
   }
   if(peer!==p.from)return;
   if(p.kind==='pulse'){lastSeen=now;return}
   if(p.kind!=='input'||typeof p.data!=='string'||p.data.length>2048)return;
   lastSeen=now;
   worker.postMessage({type:'input',seat:'guest',data:p.data});
  }
  function ship(data){
   if(sock.readyState!==1||typeof data!=='string'||data.length>2048)return;
   if(!isGuest){worker.postMessage({type:'input',seat:'local',data});return}
   if(!handshake){handshake=data;send('hello',{data});return}
   if(!confirmed)return;
   if(mode==='arena'){
    let input;try{input=JSON.parse(data)}catch{return}
    if(!input.addAI){pendingInput=data;return}
   }
   send('input',{data});
  }
  sock.send=ship;
  queueMicrotask(()=>{
   try{
    if(!isGuest){
     worker=new Worker('./pages-battle-worker.js?v=0.2.83');
     worker.onmessage=({data:m})=>{
      if(m?.type==='ready'){
       worker.postMessage({type:'open',seat:'local'});workerReady=true;opened();return;
      }
      if(m?.type==='closed'){if(m.seat==='local')close('The match closed.');return;}
      if(m?.type!=='frame')return;
      if(m.seat==='local'){emit(m.data);return;}
      if(!peer)return;
      const data=JSON.parse(m.data);
      if(data.you||data.conquest||data.error){welcome.push(m.data);send('frame',{to:peer,data:m.data});return;}
      // 15 updates/s, while the engine and the host view still run at 30 Hz.
      if(++frames%2===0)send('frame',{to:peer,data:m.data});
     };
     worker.onerror=e=>{e.preventDefault();close('The local battle engine could not start.')};
    }
    if(online){
     if(!cfg?.url||!cfg.key)throw Error('Online service is unavailable. Try an AI match.');
     channel=relay('realtime:armed-man-v1:'+room,()=>{channelReady=true;opened()},receive,
      ()=>close('Could not connect to the online match. Try again.'));
    }
    let pulsed=0;
    const begin=performance.now();
    heartbeat=setInterval(()=>{
     const now=performance.now();
     if(sock.readyState===0&&now-begin>14000){close('The match could not start. Try again.');return}
     if(sock.readyState!==1||!online)return;
     if(isGuest){
      if(now-lastSeen>17000){close('The host is no longer reachable. Ask for a fresh invite.');return}
      if(now-pulsed>1400){pulsed=now;if(confirmed)send('pulse');else if(handshake)send('hello',{data:handshake});}
      if(pendingInput&&confirmed&&now-lastInput>=64){lastInput=now;send('input',{data:pendingInput});pendingInput=null;}
     }else if(peer&&now-lastSeen>15000){
      worker.postMessage({type:'close',seat:'guest'});peer=null;welcome=[];
     }
    },20);
   }catch(error){close(error.message||'Unable to start a match.')}
  });
  return sock;
 }
 window.ArmedPages={socketFor,readInvite};
})();
