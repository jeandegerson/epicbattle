'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../pages-matchmaking.js'),'utf8');
function room(replies){
 let tm=0,seq=0,calls=[],timers=new Map(),micro=[];
 const window=new EventTarget(),document=new EventTarget();
 document.hidden=false;
 window.ARMED_PAGES_CONFIG={url:'https://example.com',key:'publishable'};
 const env={window,document,navigator:{onLine:true},URL,AbortController,
  crypto:{getRandomValues(a){a.fill(++seq);return a}},Date:{now:()=>tm},
  queueMicrotask:fn=>micro.push(fn),setTimeout:(fn,ms)=>{const id={};timers.set(id,{fn,at:tm+ms});return id},
  clearTimeout:id=>timers.delete(id),fetch:async (_,{body})=>{
   const v=JSON.parse(body);calls.push(v);return {ok:true,json:async()=>v.action==='leave'?{state:'cancelled'}:replies.shift()};
  }};
 vm.runInNewContext(source,env);
 return {api:window.ArmedMatchmaking,calls,visible(value){document.hidden=!value;document.dispatchEvent(new Event('visibilitychange'))},
  async next(){while(micro.length)micro.shift()();const t=[...timers.entries()].sort((a,b)=>a[1].at-b[1].at)[0];if(!t)return;
   timers.delete(t[0]);tm=t[1].at;t[1].fn();for(let i=0;i<5;i++)await Promise.resolve();}
 };
}
test('an active player accepts only the current offer, waits for the countdown, and launches one assigned seat',async()=>{
 const offer='a'.repeat(64),code='c'.repeat(48),calls=[],states=[];
 const r=room([{state:'waiting'},{state:'offer',offer,opponent:'Blue'},{state:'countdown',wait_ms:3200,opponent:'Blue'},
  {state:'start',room:code,seat:0}]);
 r.api.find('Red',{onState:s=>states.push(s.state),onMatch:m=>calls.push(m)});
 for(let i=0;i<4;i++)await r.next();
 assert.deepEqual(r.calls.map(v=>v.action),['join','poll','ready','poll']);
 assert.equal(r.calls[2].offer,offer);assert.equal(calls.length,1);assert.equal(calls[0].room,code);assert.equal(calls[0].seat,0);
 assert(states.includes('countdown'));
});
test('backgrounding leaves the old ticket; foregrounding searches again and cancellation stops all polling',async()=>{
 const a=room([{state:'waiting'},{state:'waiting'}]);
 const queue=a.api.find('Red',{});
 await a.next();a.visible(false);assert.equal(a.calls.at(-1).action,'leave');
 assert.equal(a.calls[0].ticket,a.calls.at(-1).ticket);
 a.visible(true);await a.next();
 assert.equal(a.calls.at(-1).action,'join');
 assert.notEqual(a.calls[0].ticket,a.calls.at(-1).ticket);
 queue.cancel();await a.next();
 assert.deepEqual(a.calls.map(v=>v.action),['join','leave','join','leave']);
});
