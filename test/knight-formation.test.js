'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'),vm=require('node:vm');
const {EventEmitter}=require('node:events');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(process.env.BASELINE_SOURCE||path.join(root,'server.js'),'utf8');
function game(){
 let step,clock=100000,id=0,seed=378031;
 const math=Object.create(Math);
 math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/0x100000000);
 const ctx=vm.createContext({Date:{now:()=>clock},Math:math,process:{env:{}},__dirname:root,
  setInterval:f=>{step=f},require:mod=>{
   if(mod==='node:http')return {createServer:()=>({listen(){}})};
   if(mod==='ws')return {WebSocketServer:EventEmitter};
   if(mod==='node:crypto')return {randomUUID:()=>String(++id).padStart(6,'0')};
   return require(mod.startsWith('./')?path.join(root,mod):mod);
  }});
 vm.runInContext(source+'\n globalThis.api={players,commanders,castles,outposts,arrows,minds,spawn,floorAt,recruit,armyDecision,squadPlans};',ctx);
 const api=ctx.api;
 const command=[0,1].map(team=>({team,gold:2500,order:'advance',next:0}));
 command.forEach(c=>api.commanders.set({readyState:0},c));
 api.outposts.forEach(t=>t.hp=0);
 for(const c of api.castles)c.towers=[];
 function knight(team,x,bot=true){
  api.recruit(command[team],'knight');
  const p=[...api.players.values()].at(-1);
  if(x!==undefined)Object.assign(p,{x,y:api.floorAt(x),grounded:true});
  if(!bot)Object.assign(p,{bot:false,input:{},last:1e8,inv:0});
  return p;
 }
 return {...api,knight,tick(n=1){while(n--){clock+=1000/30;step()}}};
}
test('a full army recruits and marches without rear knights repeatedly turning',()=>{
 for(const team of [0,1]){
  const a=game(),units=[],dir=team===0?1:-1;
  for(let n=0;n<14;n++){units.push(a.knight(team));a.tick(5)}
  assert.equal(new Set(units.map(p=>p.id)).size,14);
  const previous=units.map(p=>p.face),turns=units.map(()=>0);
  for(let t=0;t<820;t++){
   a.tick();
   units.forEach((p,i)=>{if(p.face!==previous[i]){turns[i]++;previous[i]=p.face}});
  }
  assert.ok(Math.max(...turns)<=1,'March has no repeated turning: '+turns);
  const progress=units.map(p=>dir*(p.x-a.castles[team].door));
  assert.ok(Math.min(...progress)>2200,'Rear ranks continue across the map instead of waiting indefinitely');
 }
});
test('a small backwards slot correction keeps the knight facing the front',()=>{
 for(const team of [0,1]){
  const a=game(),dir=team===0?1:-1,p=a.knight(team,2400);
  const m=a.minds.get(p.id),order={orders:new Map([[p.id,{follow:true,position:p.x-dir*62}]])};
  const input=a.armyDecision(p,[p],[],[],m,order);
  assert.ok(input.axis*dir<0,'steps back to the slot');
  assert.ok(input.aimY<-.12,'uses a facing-preserving backstep');
  order.orders.get(p.id).position=p.x;
  assert.equal(a.armyDecision(p,[p],[],[],m,order).axis,0,'settled knight holds instead of marching out of its slot');
 }
});
test('knights still turn promptly to engage a threat coming up behind them',()=>{
 for(const team of [0,1]){
  const a=game(),dir=team===0?1:-1,p=a.knight(team,2400);
  a.knight(team,2400+dir*82);
  const foe=a.knight(1-team,2400-dir*77,false);
  let turned=false,engaged=false;
  for(let t=0;t<65;t++){
   a.tick();
   if(t<23&&p.face===-dir)turned=true;
   if(p.face===-dir&&(p.charging||p.attack))engaged=true;
  }
  assert.ok(turned,'knight responds to the real reversal');
  assert.ok(engaged||foe.hp<100,'rear threat is engaged');
 }
});
