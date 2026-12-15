/* Supabase Broadcast is a replaceable transport. The host's tab owns the
 * match, the Worker owns its state, and neither is tied to one connection. */
(()=>{
 'use strict';
 const cfg=window.ARMED_PAGES_CONFIG;
 const modes=new Set(['arena','conquest']);
 const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
 const validToken=s=>typeof s==='string'&&/^[a-f0-9]{48}$/.test(s);
 const lobbyKey='armed-conquest-invite',guestKey='armed-conquest-guest';
 function readInvite(){
  const [mode,room,...rest]=location.hash.slice(1).split('=');
  return !rest.length&&modes.has(mode)&&validToken(room)?{mode,room}:null;
 }
 function readLobby(){
  try{
   const p=JSON.parse(sessionStorage.getItem(lobbyKey));
   return p&&validToken(p.room)&&validToken(p.identity)&&p.expires>Date.now()&&typeof p.name==='string'?p:null;
  }catch{return null}
 }
 function storeLobby(p){try{sessionStorage.setItem(lobbyKey,JSON.stringify(p))}catch{}}
 function clearLobby(room){try{if(readLobby()?.room===room)sessionStorage.removeItem(lobbyKey)}catch{}}
 function guestIdentity(room){
  let stored;try{stored=JSON.parse(sessionStorage.getItem(guestKey))}catch{}
  if(stored?.room===room&&stored.expires>Date.now()&&validToken(stored.identity))return stored.identity;
  const identity=token();
  try{sessionStorage.setItem(guestKey,JSON.stringify({room,identity,expires:Date.now()+4*3600e3}))}catch{}
  return identity;
 }
 function inviteAddress(mode,room){
  const url=new URL(location.href);url.hash=mode+'='+room;return url.href;
 }
 // Supabase Realtime JSON protocol v1, broadcast only. A join/heartbeat
 // watchdog also handles half-open sockets that never report a close.
 function relay(topic,onReady,onMessage,onClose){
  const url=new URL('/realtime/v1/websocket',cfg.url);
  url.protocol='wss:';url.searchParams.set('apikey',cfg.key);url.searchParams.set('vsn','1.0.0');
  const ws=new WebSocket(url),joined='1';
  let serial=1,isJoined=false,stopped=false,beat=0,beatRef=0;
  let watchdog=setTimeout(failed,8500);
  function wire(target,event,payload,ref=String(++serial)){
   if(!stopped&&ws.readyState===1)ws.send(JSON.stringify({topic:target,event,payload,ref,join_ref:target===topic?joined:null}));
  }
  function close(){
   if(stopped)return;
   stopped=true;clearTimeout(watchdog);clearInterval(beat);
   ws.onopen=ws.onmessage=ws.onclose=ws.onerror=null;
   try{ws.close()}catch{}
  }
  function failed(){if(stopped)return;close();onClose()}
  ws.onopen=()=>wire(topic,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},private:false}},joined);
  ws.onmessage=e=>{
   if(typeof e.data!=='string')return;
   let v;try{v=JSON.parse(e.data)}catch{return}
   if(v.topic==='phoenix'&&v.event==='phx_reply'&&v.ref===beatRef){clearTimeout(watchdog);return}
   if(v.topic!==topic)return;
   if(v.event==='phx_reply'&&v.ref===joined){
    if(v.payload?.status!=='ok'){failed();return}
    if(isJoined)return;
    isJoined=true;clearTimeout(watchdog);
    beat=setInterval(()=>{
     beatRef=String(++serial);wire('phoenix','heartbeat',{},beatRef);
     clearTimeout(watchdog);watchdog=setTimeout(failed,7500);
    },24000);
    onReady();return;
   }
   if(v.event==='phx_error'||v.event==='phx_close'){failed();return}
   if(v.event==='broadcast'&&v.payload?.event==='battle')onMessage(v.payload);
  };
  ws.onclose=ws.onerror=failed;
  return {send(payload){if(isJoined&&ws.bufferedAmount<32000)wire(topic,'broadcast',{type:'broadcast',event:'battle',payload})},close};
 }
 function socketFor(mode,{practice=false,assignment}={}){
  const match=mode==='conquest'&&validToken(assignment?.room)&&(assignment.seat===0||assignment.seat===1)?assignment:null;
  const incoming=readInvite(),online=mode==='conquest'||(mode==='arena'&&!practice);
  const isGuest=online&&(match?match.seat===1:incoming?.mode===mode);
  const saved=mode==='conquest'&&!isGuest&&!match?readLobby():null;
  const room=online?(match?.room||(isGuest?incoming.room:saved?.room||token())):null;
  const identity=online?(isGuest&&mode==='conquest'&&!match?guestIdentity(room):saved?.identity||token()):null;
  const sock={readyState:0,invite:online&&!isGuest&&!match?inviteAddress(mode,room):null,error:'',online,
   connected:!online,status:''};
  let worker,channel,channelReady=!online,workerReady=isGuest,heartbeat,retry,attempt=0,epoch=0;
  let peer=null,peerClosing=false,host=null,welcome=[],confirmed=false,gotYou=false,gotMode=mode==='arena',frames=0;
  let lastSeen=0,handshake=null,peerPaused=false,hiddenAt=null,lastPulse=0,lastInput=0,pendingInput=null;
  let workerPaused=false,matchStarted=false,waitingSince=0;
  const emit=data=>sock.onmessage?.({data});
  const send=(kind,extra={})=>{
   if(channelReady&&sock.readyState!==3)channel.send({kind,from:identity,...extra});
  };
  function publishStatus(){
   const ready=!online||channelReady&&(isGuest?confirmed&&!peerPaused:!!peer&&!peerPaused);
   const message=!online?'':!channelReady?'Reconnecting to the invite…':
    isGuest?(!ready?'Waiting for the host to return…':''):
    peerPaused?'Waiting for your friend to reconnect…':!peer?'Waiting for your friend':'';
   if(sock.connected===ready&&sock.status===message)return;
   sock.connected=ready;sock.status=message;sock.onstate?.();
  }
  function pause(paused){
   if(mode!=='conquest'||isGuest||!workerReady||workerPaused===paused)return;
   workerPaused=paused;worker.postMessage({type:'pause',paused});
  }
  function updatePause(){
   pause(!!peer&&(!channelReady||peerPaused||document.hidden));
  }
  function stopChannel(){
   epoch++;clearTimeout(retry);retry=0;
   channelReady=false;channel?.close();channel=null;
  }
  function close(reason='',explicit=false){
   if(sock.readyState===3)return;
   if(explicit){
    if(isGuest){send('bye');if(mode==='conquest')try{sessionStorage.removeItem(guestKey)}catch{}}
    else{if(peer)send('host-left',{to:peer});if(sock.invite&&mode==='conquest')clearLobby(room)}
   }
   sock.readyState=3;sock.error=reason;clearInterval(heartbeat);stopChannel();
   if(online){
    document.removeEventListener('visibilitychange',visibility);window.removeEventListener('online',restore);
    window.removeEventListener('offline',offline);window.removeEventListener('pageshow',restore);
   }
   worker?.terminate();sock.onclose?.();
  }
  sock.close=reason=>close(reason,!reason);
  function opened(){
   // A host can copy or share the invite before joining the relay.
   if(sock.readyState!==0||!workerReady||isGuest&&!channelReady)return;
   sock.readyState=1;sock.onopen?.();publishStatus();
  }
  function pulse(){
   if(!isGuest||!handshake||!channelReady)return;
   lastPulse=performance.now();
   if(confirmed&&!peerPaused)send('pulse');
   else send('hello',{data:handshake,deltaSupport:1});
  }
  function openChannel(){
   if(sock.readyState===3||document.hidden||navigator.onLine===false)return;
   stopChannel();const current=epoch;
   try{
    channel=relay('realtime:armed-man-v1:'+room,()=>{
     if(current!==epoch)return;
     channelReady=true;attempt=0;lastSeen=performance.now();waitingSince=0;
     if(isGuest){peerPaused=true;opened();pulse()}
     else if(peer){peerPaused=true;send('wake',{to:peer})}
     updatePause();publishStatus();
    },m=>{if(current===epoch)receive(m)},()=>{if(current===epoch)disconnected()});
   }catch{disconnected()}
  }
  function disconnected(){
   stopChannel();
   if(isGuest||peer)peerPaused=true;
   pendingInput=null;updatePause();publishStatus();
   if(!document.hidden&&navigator.onLine!==false){
    const delay=Math.min(8000,400*2**Math.min(attempt++,5));
    retry=setTimeout(openChannel,delay);
   }
  }
  function restore(){
   if(!online||document.hidden)return;
   if(!channelReady||hiddenAt!==null&&Date.now()-hiddenAt>=4000)openChannel();
   else if(isGuest&&handshake){peerPaused=true;pulse()}
   else if(peer)send('wake',{to:peer});
   hiddenAt=null;updatePause();publishStatus();
  }
  function offline(){disconnected()}
  function visibility(){
   if(document.hidden){
    hiddenAt=Date.now();pendingInput=null;clearTimeout(retry);retry=0;
    updatePause();
   }else restore();
  }
  // Each delta is relative to a periodic full keyframe, never another delta.
  let wireBytes=0,wireStart=performance.now();
  function countWire(payload){wireBytes+=JSON.stringify(payload).length;const now=performance.now();if(now-wireStart>=1000){sock.wireKbps=(wireBytes/(now-wireStart)).toFixed(1);wireBytes=0;wireStart=now;}}
  let peerDelta=false,sendBase=null,receiveBase=null,baseId=0,receiveId=0,lastKey=0;
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function encodeFrame(data,raw){
   const now=performance.now();
   if(!sendBase||now-lastKey>1500){sendBase=data;lastKey=now;return {data:raw,key:++baseId};}
   const patch={};
   for(const k of Object.keys(data)){
    if(k==='players'&&Array.isArray(data.players)&&Array.isArray(sendBase.players)){
     const old=new Map(sendBase.players.map(p=>[p.id,p])),changes=[];
     for(const p of data.players){const b=old.get(p.id);if(!b){changes.push(p);continue;}const d={id:p.id};for(const f of Object.keys(p))if(f!=='id'&&!same(p[f],b[f]))d[f]=p[f];const removed=Object.keys(b).filter(f=>!(f in p));if(removed.length)d._removed=removed;changes.push(d);}
     patch.players=changes;
    }else if(!same(data[k],sendBase[k]))patch[k]=data[k];
   }
   const encoded=JSON.stringify(patch);
   if(encoded.length>=raw.length){sendBase=data;lastKey=now;return {data:raw,key:++baseId};}
   return {data:encoded,delta:baseId};
  }
  function decodeFrame(p){
   const data=JSON.parse(p.data);
   if(p.key){receiveBase=data;receiveId=p.key;return data;}
   if(!p.delta)return data;
   if(!receiveBase||receiveId!==p.delta)return null;
   const result={...receiveBase,...data};
   if(data.players){const old=new Map((receiveBase.players||[]).map(q=>[q.id,q]));result.players=data.players.map(q=>{const {_removed,...fields}=q;const v={...old.get(q.id),...fields};for(const f of _removed||[])delete v[f];return v;});}
   return result;
  }
  function receive({payload:p}){
   if(!p||!validToken(p.from)||p.from===identity||sock.readyState!==1)return;
   const now=performance.now();
   if(isGuest){
    if(p.to!==identity||host&&p.from!==host)return;
    if(p.kind==='full'&&!host){close('This match already has two players. Ask for a new invite.');return}
    if(p.kind==='wake'){peerPaused=true;pulse();publishStatus();return}
    if(p.kind==='host-left'&&host){close('The host ended the match.');return}
    if(p.kind!=='frame'||typeof p.data!=='string'||p.data.length>240000)return;
    let message;try{message=decodeFrame(p)}catch{return}if(!message)return;
    countWire(p);
    host=p.from;lastSeen=now;
    gotYou=gotYou||typeof message.you==='string';gotMode=gotMode||message.conquest===true;
    if(gotYou&&gotMode){confirmed=true;peerPaused=false}
    // A retry can replay the welcome. Don't reset the camera/controls on a
    // routine reconnect to the same engine seat.
    if((message.you&&sock.you===message.you)||(message.conquest&&!message.error&&sock.you&&sock.lastConquestSeat===sock.you)) {
     publishStatus();return;
    }
    if(message.you)sock.you=message.you;
    if(message.conquest)sock.lastConquestSeat=sock.you;
    emit(p.delta?JSON.stringify(message):p.data);publishStatus();return;
   }
   if(document.hidden||peerClosing)return;
   if(p.kind==='hello'){
    if(peer&&peer!==p.from){send('full',{to:p.from});return}
    if(typeof p.data!=='string'||p.data.length>2048)return;
    let data;try{data=JSON.parse(p.data)}catch{return}
    if(data?.mode!==mode||typeof data.name!=='string')return;
    lastSeen=now;waitingSince=0;peerPaused=false;
    sendBase=null;peerDelta=p.deltaSupport===1;
    if(peer){for(const frame of welcome)send('frame',{to:peer,data:frame})}
    else{
     peer=p.from;frames=0;welcome=[];
     worker.postMessage({type:'open',seat:'guest'});
     worker.postMessage({type:'input',seat:'guest',data:p.data});
    }
    updatePause();publishStatus();return;
   }
   if(peer!==p.from)return;
   if(p.kind==='bye'){releasePeer();return}
   if(p.kind==='pulse'){lastSeen=now;waitingSince=0;peerPaused=false;updatePause();publishStatus();return}
   if(p.kind!=='input'||typeof p.data!=='string'||p.data.length>2048)return;
   lastSeen=now;waitingSince=0;peerPaused=false;updatePause();publishStatus();
   if(!document.hidden)worker.postMessage({type:'input',seat:'guest',data:p.data});
  }
  function releasePeer(){
   if(!peer)return;
   peerClosing=true;worker.postMessage({type:'close',seat:'guest'});
   peer=null;welcome=[];waitingSince=0;peerPaused=false;updatePause();publishStatus();
  }
  function ship(data){
   if(sock.readyState!==1||typeof data!=='string'||data.length>2048)return;
   if(!isGuest){
    if(online&&!handshake){
     handshake=data;
     if(sock.invite&&mode==='conquest'){
      try{const name=JSON.parse(data).name;storeLobby({room,identity,name,expires:Date.now()+4*3600e3})}catch{}
     }
    }else if(online&&!sock.connected&&mode==='conquest')return;
    worker.postMessage({type:'input',seat:'local',data});return;
   }
   if(!handshake){handshake=data;pulse();return}
   if(!sock.connected)return;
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
     worker=new Worker('./pages-battle-worker.js?v=0.3.78');
     worker.onmessage=({data:m})=>{
      if(m?.type==='ready'){
       worker.postMessage({type:'open',seat:'local'});workerReady=true;opened();return;
      }
      if(m?.type==='closed'){
       if(m.seat==='local')close('The match closed.');
       else{peerClosing=false;if(peer){peer=null;welcome=[];peerPaused=false;updatePause();publishStatus()}}
       return;
      }
      if(m?.type!=='frame')return;
      if(m.seat==='local'){
       if(sock.invite&&mode==='conquest'&&!matchStarted&&JSON.parse(m.data).war?.ready){
        matchStarted=true;clearLobby(room);
       }
       emit(m.data);return;
      }
      if(!peer)return;
      const data=JSON.parse(m.data);
      if(data.you||data.conquest||data.error){welcome.push(m.data);send('frame',{to:peer,data:m.data});return}
      // Limit large snapshots to 10 Hz; small battles retain 15 Hz.
      const stride=m.data.length>48000?4:m.data.length>24000?3:2;
      if(++frames%stride===0){const payload={to:peer,...(mode==='conquest'&&peerDelta?encodeFrame(data,m.data):{data:m.data})};countWire(payload);send('frame',payload);}
     };
     worker.onerror=e=>{e.preventDefault();close('The local battle engine could not start.')};
    }
    if(online){
     if(!cfg?.url||!cfg.key)throw Error('Online service is unavailable. Try an AI match.');
     document.addEventListener('visibilitychange',visibility);window.addEventListener('online',restore);
     window.addEventListener('offline',offline);window.addEventListener('pageshow',restore);
     openChannel();publishStatus();
    }
    const begin=performance.now();
    heartbeat=setInterval(()=>{
     const now=performance.now();
     if(!isGuest&&sock.readyState===0&&now-begin>14000){close('The match engine could not start. Try again.');return}
     if(sock.readyState!==1||!online||!channelReady||document.hidden)return;
     if(isGuest){
      if(confirmed&&now-lastSeen>5000&&!peerPaused){peerPaused=true;pendingInput=null;publishStatus()}
      if(now-lastPulse>1400)pulse();
      if(pendingInput&&sock.connected&&now-lastInput>=64){
       lastInput=now;send('input',{data:pendingInput});pendingInput=null;
      }
     }else if(peer&&now-lastSeen>6000){
      peerPaused=true;
      if(!waitingSince)waitingSince=now;
      if(now-waitingSince>180000)releasePeer();
      else{updatePause();publishStatus()}
     }
    },20);
   }catch(error){close(error.message||'Unable to start a match.')}
  });
  return sock;
 }
 window.ArmedPages={socketFor,readInvite,readLobby};
})();
