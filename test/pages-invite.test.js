'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../pages-online.js'),'utf8');
function room(href='https://example.com/thearmedman/',stored=new Map()){
 let clock=1000,entropy=0;
 const window=new EventTarget(),document=new EventTarget();document.hidden=false;
 window.ARMED_PAGES_CONFIG={url:'https://example.com',key:'publishable'};
 const sockets=[],workers=[],tasks=[],timers=new Map();
 const env={window,document,navigator:{onLine:true},location:new URL(href),URL,
  Date:{now:()=>clock},performance:{now:()=>clock},crypto:{getRandomValues(a){a.fill(++entropy);return a}},
  sessionStorage:{getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k)},
  queueMicrotask:f=>tasks.push(f),setTimeout:(fn,ms)=>{const id={};timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id),
  setInterval:(fn,ms)=>{const id={};timers.set(id,{fn,ms});return id},clearInterval:id=>timers.delete(id),
  WebSocket:class{
   constructor(){this.readyState=0;this.bufferedAmount=0;this.sent=[];sockets.push(this)}
   send(p){this.sent.push(JSON.parse(p))}
   close(){this.readyState=3;this.onclose?.()}
   join(){
    this.readyState=1;this.onopen();
    this.topic=this.sent.at(-1).topic;
    this.onmessage({data:JSON.stringify({topic:this.topic,event:'phx_reply',ref:'1',payload:{status:'ok'}})});
   }
   hear(payload){this.onmessage({data:JSON.stringify({topic:this.topic,event:'broadcast',payload:{event:'battle',payload}})});}
  },
  Worker:class{
   constructor(){workers.push(this);this.sent=[];this.terminated=false}
   postMessage(m){this.sent.push(m)}
   terminate(){this.terminated=true}
   emit(m){this.onmessage({data:m})}
  }};
 vm.runInNewContext(source,env);
 return {api:window.ArmedPages,stored,sockets,workers,flush(){while(tasks.length)tasks.shift()()},hidden(value,advance=0){
  clock+=advance;document.hidden=value;document.dispatchEvent(new Event('visibilitychange'));
 },advanceClock(ms){clock+=ms;for(const t of [...timers.values()])if(t.ms===20)t.fn();}};
}
const join=JSON.stringify({name:'Red',mode:'conquest'});
test('host can share before relay join and retains the exact room across an offline lobby reload',()=>{
 const old=room(),sock=old.api.socketFor('conquest');
 sock.onopen=()=>sock.send(join);old.flush();old.workers[0].emit({type:'ready'});
 assert.equal(sock.readyState,1);
 assert.match(sock.invite,/#conquest=[a-f0-9]{48}$/);
 assert.equal(old.api.readLobby().name,'Red');
 old.hidden(true);old.sockets[0].close();
 assert.equal(sock.readyState,1);
 assert.equal(old.workers[0].terminated,false);
 old.hidden(false,26000);
 assert.equal(old.sockets.length,2);
 old.sockets[1].join();
 assert.equal(old.workers.length,1);
 assert.equal(old.sockets[0].sent.length,0);
 const reloaded=room('https://example.com/thearmedman/',old.stored);
 assert.equal(reloaded.api.socketFor('conquest').invite,sock.invite);
});
test('the guest keeps waiting past the old timeout; visibility recovery retains its seat ticket',()=>{
 const url='https://example.com/thearmedman/#conquest='+'a'.repeat(48),r=room(url),s=r.api.socketFor('conquest');
 s.onopen=()=>s.send(join);r.flush();r.sockets[0].join();
 const first=r.sockets[0].sent.find(x=>x.payload?.payload?.kind==='hello').payload.payload.from;
 r.advanceClock(25000);
 assert.equal(s.readyState,1);
 assert.match(s.status,/waiting for the host/i);
 const again=room(url,r.stored),next=again.api.socketFor('conquest');
 next.onopen=()=>next.send(join);again.flush();again.sockets[0].join();
 assert.equal(again.sockets[0].sent.find(x=>x.payload?.payload?.kind==='hello').payload.payload.from,first);
});
test('suspending the host pauses an existing battle until the same guest returns',()=>{
 const r=room(),s=r.api.socketFor('conquest');s.onopen=()=>s.send(join);
 r.flush();const w=r.workers[0];w.emit({type:'ready'});r.sockets[0].join();
 const guest='d'.repeat(48);
 r.sockets[0].hear({kind:'hello',from:guest,data:join});
 assert.equal(s.connected,true);
 assert.equal(w.sent.filter(x=>x.type==='open'&&x.seat==='guest').length,1);
 r.hidden(true);assert.equal(w.sent.at(-1).paused,true);
 r.sockets[0].close();r.hidden(false,20000);r.sockets[1].join();
 assert.equal(s.connected,false);
 r.sockets[1].hear({kind:'hello',from:guest,data:join});
 assert.equal(s.connected,true);assert.equal(w.sent.at(-1).paused,false);
 assert.equal(w.sent.filter(x=>x.type==='open'&&x.seat==='guest').length,1);
});

test('Host instead leaves the guest session, clears the guest hash, and enters as host',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const chosen=html.slice(html.indexOf('function hostFromGuest('),html.indexOf('hostFromInvite.onclick'));
 const trace=[],env={
  URL,location:{href:'https://example.com/thearmedman/?v=0.2.85#conquest='+'a'.repeat(48)},
  history:{replaceState(_state,_title,href){trace.push('clear');env.location.href=href;}},
  pageInvite:{mode:'conquest'},war:{ready:false},active:true,showInviteOnHostOpen:false,
  ws:{close(){trace.push('leave')}},
  setConquestInviteLabels(){trace.push('labels')},menuPage(p){trace.push(p)},
  requireCommanderName(){return 'Red'},friendCard:{click(){assert.equal(new URL(env.location.href).hash,'');trace.push('host');}},
 };
 const switchRole=vm.runInNewContext(chosen+'\nhostFromGuest',env);
 env.war.ready=true;switchRole();assert.deepEqual(trace,[]);
 env.war.ready=false;switchRole();
 assert.deepEqual(trace,['clear','leave','labels','conquest','host']);
 assert.equal(env.showInviteOnHostOpen,true);
 assert.equal(env.pageInvite,null);
});
