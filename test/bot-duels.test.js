'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {EventEmitter}=require('node:events');
const {createMind,decide}=require('../bot-ai');
const script=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');

function rng(seed){
 return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}
function arena(seed){
 let now=100000,step,id=0;
 const M=Object.create(Math);M.random=rng(seed);
 const ctx=vm.createContext({Math:M,Date:{now:()=>now},process:{env:{}},__dirname:__dirname+'/..',
  setInterval:f=>{step=f},require:mod=>{
   if(mod==='node:http')return {createServer:()=>({listen(){}})};
   if(mod==='ws')return {WebSocketServer:EventEmitter};
   if(mod==='node:crypto')return {randomUUID:()=>String(++id)};
   if(mod==='./squad-ai')return require('../squad-ai');
   if(mod==='./name-policy')return require('../name-policy');
   if(mod==='./bot-ai')return {createMind:(_,profile)=>createMind(M.random,profile),decide,PROFILES:require('../bot-ai').PROFILES};
   return require(mod);
  }});
 vm.runInContext(script+'\n globalThis.api={players,spawn,addBot,wss,minds,arrows,wounds,floorAt};',ctx);
 const api=ctx.api;
 return {...api,tick(){now+=1000/30;step()},addHuman(x=4240){
  const ws=new EventEmitter(),s=[];
  ws.readyState=1;ws.bufferedAmount=0;ws.send=raw=>s.push(JSON.parse(raw));ws.close=()=>{};
  api.wss.emit('connection',ws);
  ws.emit('message',JSON.stringify({name:'Viewer'}));
  const p=api.players.get(ws);p.x=x;p.y=api.floorAt(x);p.inv=0;
  return {ws,p,s};
 }};
}
function rig(seed,roles,start){
 const a=arena(seed),viewer=a.addHuman(start);
 for(let j=0;j<roles.length;j++){
  a.addBot(viewer.p);
  for(let i=0;i<10;i++)a.tick();
 }
 const bots=[...a.players.values()].filter(p=>p.bot);
 viewer.p.x=4750;viewer.p.y=a.floorAt(4750);
 bots.forEach((p,i)=>{
   p.role=roles[i];a.spawn(p);p.x=start+i*143;p.y=a.floorAt(p.x);p.inv=0;p.face=i? -1:1;
 });
 return {a,bots,viewer};
}

test('existing Add AI command gives clients a shared, balanced roster without automatic bots',()=>{
 const a=arena(112),{ws,p,s}=a.addHuman(1150);
 for(let i=0;i<30;i++)a.tick();
 assert.equal(s.at(-1).players.filter(q=>q.bot).length,0);
 for(let j=0;j<3;j++){
  ws.emit('message',JSON.stringify({addAI:true}));
  for(let i=0;i<24;i++)a.tick();
 }
 const bots=s.at(-1).players.filter(q=>q.bot);
 assert.equal(bots.length,3);
 assert.equal(new Set(bots.map(q=>q.role)).size,3);
 assert.equal(new Set(bots.map(q=>q.temperament)).size,3);
 for(let i=0;i<8;i++)ws.emit('message',JSON.stringify({addAI:true}));
 a.tick();assert.equal(s.at(-1).players.filter(q=>q.bot).length,4);
 assert(p.chosen);
 ws.emit('close');a.tick();assert.equal(a.minds.size,0);
});

test('bots exchange damaging hits across roles, terrain and different random seeds',()=>{
 const setups=[
  [['knight','knight'],1130],
  [['knight','spearman'],1510],
  [['knight','archer'],1030],
  [['archer','spearman'],970],
  [['knight','spearman','archer'],1045],
  [['knight','knight'],1720],
 ];
 const results=[];
 for(let j=0;j<setups.length;j++){
  for(const seed of [11,42,107]){
   const [roles,start]=setups[j],{a,bots,viewer}=rig(seed+j*4,roles,start);
   let n=0,mark=0,shotCount=0,chips=0,targetSwitches=0,walkBackFrames=0;const plans=new Set(),lastTarget={};
   const prices=[];
   for(let frame=0;frame<30*34;frame++){
    a.tick();
    for(const w of a.wounds)if(w.id>mark){mark=w.id;n++;if(w.chip)chips++;else prices.push(w.lost)}
    shotCount=Math.max(shotCount,a.arrows.length);
    for(const p of bots){
     const m=a.minds.get(p.id);plans.add(m.mode);
     if(p.input.axis*p.face<-.15)walkBackFrames++;
     if(lastTarget[p.id]!==undefined&&lastTarget[p.id]!==m.target)targetSwitches++;
     lastTarget[p.id]=m.target;
     assert(Number.isFinite(p.x)&&Number.isFinite(p.y));
    }
    viewer.s.length=0;
   }
   results.push({roles:roles.join('-'),seed,hits:n,bodyHits:prices.length,plans:[...plans].sort(),shotCount,chips,targetSwitches,walkBackFrames,kills:bots.reduce((a,b)=>a+b.kills,0)});
  }
 }
 const productive=results.filter(x=>x.bodyHits>=2);
 console.log('Bouts with multiple clean hits:', productive.length+'/'+results.length, '| Distinct plans:', new Set(results.flatMap(r=>r.plans)).size);
 assert(productive.length>=15,'too many stalled or purely defensive bouts');
 assert(results.some(x=>x.kills>0&&x.targetSwitches>0));
 assert(new Set(results.slice(0,3).map(x=>x.bodyHits+':'+x.chips)).size>=2);
 assert(results.some(x=>x.shotCount>0&&x.walkBackFrames>0));
 assert(new Set(results.flatMap(r=>r.plans)).size>=9);
});

test('terrain lookup preserves slope interpolation at the 1-unit cliff steps',()=>{
 const a=arena(5);
 const terrain=vm.runInNewContext(script.match(/const terrain=(\[\[.*?\]\])/)[1]);
 const oldFloor=x=>{
  for(let j=1;j<terrain.length;j++){
   const [l,y]=terrain[j-1],[r,z]=terrain[j];
   if(x<=r)return y+(z-y)*Math.max(0,(x-l)/(r-l));
  }
  return 0;
 };
 for(let x=-1;x<=4801;x+=.23)assert.equal(a.floorAt(x),oldFloor(x));
 for(const [x] of terrain)assert.equal(a.floorAt(x),oldFloor(x));
});

test('crowded-arena snapshots omit bookkeeping and keep the combat presentation data',()=>{
 const {a,bots,viewer}=rig(91,Array(10).fill(['knight','archer','spearman']).flat().slice(0,10),1000);
 let maximum=0;
 for(let i=0;i<210;i++){
  a.tick();const packet=viewer.s.at(-1);maximum=Math.max(maximum,Buffer.byteLength(JSON.stringify(packet)));
  assert.equal(packet.players.length,bots.length+1);
  assert(packet.players.every(p=>p.id&&p.name&&Number.isFinite(p.x)&&Number.isFinite(p.hp)));
  assert(packet.players.every(p=>!('lastCombat' in p)&&!('hitIds' in p)&&!('input' in p)));
  assert(Array.isArray(packet.wounds)&&Array.isArray(packet.arrows));
 }
 assert(maximum<9500,'snapshot budget exceeded');
});
