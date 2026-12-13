/* The queue matches active Conquest players. The existing online socket
 * takes over only once the database has assigned both seats. */
(()=>{
 'use strict';
 const cfg=window.ARMED_PAGES_CONFIG;
 const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
 const roomToken=/^[a-f0-9]{48}$/;
 const offerToken=/^[a-f0-9]{64}$/;
 function find(name,{onState,onMatch}){
  const endpoint=new URL('/functions/v1/conquest-queue',cfg.url);
  const headers={'content-type':'application/json',apikey:cfg.key};
  let stopped=false,epoch=0,ticket=null,joinedAt=0,request=null,timer=0,accepted=null;
  let recentlyMatched=false,failures=0;
  const visible=()=>!document.hidden&&navigator.onLine!==false;
  function requestBody(action,extra={}){return JSON.stringify({ticket,action,...extra})}
  function tell(state,extra={}){onState?.({state,elapsed:ticket?Date.now()-joinedAt:0,...extra})}
  function cancelWork(leave){
   const old=ticket;ticket=null;accepted=null;epoch++;clearTimeout(timer);timer=0;
   request?.abort();request=null;
   if(leave&&old)fetch(endpoint,{method:'POST',headers,body:JSON.stringify({ticket:old,action:'leave'}),keepalive:true}).catch(()=>{});
  }
  function end(leave=true){
   if(stopped)return;
   stopped=true;cancelWork(leave);
   document.removeEventListener('visibilitychange',visibility);
   for(const event of ['online','offline'])window.removeEventListener(event,visibility);
   window.removeEventListener('pagehide',pageHide);window.removeEventListener('pageshow',visibility);
  }
  function schedule(action,delay,extra={}){
   clearTimeout(timer);
   const step=epoch;
   timer=setTimeout(()=>{timer=0;if(step===epoch)poll(action,extra)},delay);
  }
  function reopen(text){
   cancelWork(false);ticket=token();joinedAt=Date.now();recentlyMatched=false;failures=0;
   tell('waiting',text?{message:text}:{});
   schedule('join',0,{name});
  }
  function visibility(){
   if(stopped)return;
   if(!visible()){
    cancelWork(true);
    tell(document.hidden?'paused':'offline');
    return;
   }
   if(!ticket)reopen();
  }
  function pageHide(){if(!stopped){cancelWork(true);tell('paused')}}
  async function poll(action,extra){
   if(stopped||!ticket||!visible()){visibility();return}
   const step=epoch, controller=new AbortController();
   const cutoff=setTimeout(()=>controller.abort(),6800);request=controller;
   try{
    const response=await fetch(endpoint,{method:'POST',headers,body:requestBody(action,extra),signal:controller.signal,cache:'no-store'});
    if(!response.ok)throw Error('Queue request failed');
    const data=await response.json();
    if(stopped||step!==epoch||!visible())return;
    failures=0;
    if(data?.state==='waiting'){
     tell('waiting',recentlyMatched?{message:'Opponent left. You kept your place in line.'}:{});
     accepted=null;recentlyMatched=false;schedule('poll',2100);return;
    }
    if(data?.state==='offer'&&offerToken.test(data.offer)){
     tell('matching',{opponent:data.opponent});recentlyMatched=true;
     if(accepted===data.offer)schedule('poll',1000);
     else{accepted=data.offer;schedule('ready',0,{offer:data.offer})}
     return;
    }
    if(data?.state==='countdown'&&Number.isFinite(data.wait_ms)){
     tell('countdown',{opponent:data.opponent,seconds:Math.max(1,Math.ceil(data.wait_ms/1000))});
     recentlyMatched=true;schedule('poll',Math.max(260,Math.min(800,data.wait_ms)));return;
    }
    if(data?.state==='start'&&roomToken.test(data.room)&&(data.seat===0||data.seat===1)){
     end(false);onMatch?.({room:data.room,seat:data.seat});return;
    }
    if(data?.state==='expired'||data?.state==='cancelled'){reopen('Connection restored. Looking for an opponent…');return}
    if(data?.state==='busy'){tell('busy');schedule('join',4200,{name});return}
    throw Error('Unexpected queue reply');
   }catch{
    if(stopped||step!==epoch)return;
    if(!visible()){visibility();return}
    failures++;tell('retry');
    // Retrying the same ready/join is idempotent. A lost heartbeat will
    // expire the lease instead of leaving a player stranded in the queue.
    schedule(action,Math.min(5200,850*2**Math.min(failures,3)),extra);
   }finally{
    clearTimeout(cutoff);if(request===controller)request=null;
   }
  }
  document.addEventListener('visibilitychange',visibility);
  for(const event of ['online','offline'])window.addEventListener(event,visibility);
  window.addEventListener('pagehide',pageHide);window.addEventListener('pageshow',visibility);
  queueMicrotask(visibility);
  return {cancel:()=>end(true)};
 }
 window.ArmedMatchmaking={find};
})();
