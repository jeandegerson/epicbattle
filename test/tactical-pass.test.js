'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {EventEmitter}=require('node:events');
const root=path.join(__dirname,'..');
const script=fs.readFileSync(path.join(root,'server.js'),'utf8');
function game(){
 let step,clock=100000,id=0;
 const ctx=vm.createContext({Date:{now:()=>clock},Math,process:{env:{}},__dirname:root,
  setInterval:f=>{step=f},require:mod=>{
   if(mod==='node:http')return {createServer:()=>({listen(){}})};
   if(mod==='ws')return {WebSocketServer:EventEmitter};
   if(mod==='node:crypto')return {randomUUID:()=>String(++id)};
   return require(mod.startsWith('./')?path.join(root,mod):mod);
  }});
 vm.runInContext(script+'\n globalThis.api={players,castles,outposts,commanders,recruit,arrows,resetConquest,floorAt,fireTower,watchHit,resolveWatchStrikes,arrowWatchHit,resolveGateStrikes,gateStrikeReach,armyDecision,minds,chooseBodyPasses};',ctx);
 const a=ctx.api,command=[{team:0,gold:900},{team:1,gold:900}];
 command.forEach(c=>a.commanders.set({},c));
 return {...a,tick(n=1){while(n--){clock+=1000/30;step()}},deploy(t,role,x){
  a.recruit(command[t],role);const p=[...a.players.values()].at(-1);p.x=x;p.y=a.floorAt(x);p.inv=0;return p;
 }};
}


function move(a,p,axis,pass=false){
 p.bot=false;p.input={axis,pass};p.last=1e8;
 if(p.horse){p.horse.x=p.x;p.horse.y=p.y;}
}
test('ordinary contact keeps the fighters ordered, but deliberate passing works against allies and enemies',()=>{
 for(const team of [0,1])for(const roles of [['knight','knight'],['spearman','cavalry'],['archer','archer']]){
  for(const intent of [false,true]){
   if(!intent&&roles[1]==='cavalry')continue; // friendly mounted lane or existing enemy breakthrough
   const a=game();a.outposts.forEach(t=>t.hp=0);
   const p=a.deploy(0,roles[0],2300),q=a.deploy(team,roles[1],2375);
   move(a,p,.76,intent);move(a,q,0);
   a.tick(29);
   assert.equal(p.x>q.x,intent,JSON.stringify({team,roles,intent,px:p.x,qx:q.x}));
  }
 }
});
test('mounted fighters can deliberately pass friendly and enemy cavalry',()=>{
 for(const target of [0,1]){
  const a=game();a.outposts.forEach(t=>t.hp=0);
  const rider=a.deploy(0,'cavalry',2300),other=a.deploy(target,'cavalry',2390);
  move(a,rider,.75,true);move(a,other,0);
  a.tick(22);
  assert.ok(rider.x>other.x+18);
 }
});
test('a bot caught in a formation clears bodies after sustained blocked movement',()=>{
 const a=game(),p={x:2360,y:50,team:0,bot:true,role:'knight',bodyMove:.75,input:{axis:.75}},
  q={x:2385,y:50,team:0,bot:true,role:'knight',bodyMove:0,input:{}};
 for(let i=0;i<6;i++){a.tick();a.chooseBodyPasses([p,q]);}
 assert.ok(!p.bodyPassUntil);
 a.tick();a.chooseBodyPasses([p,q]);
 assert.ok(p.bodyPassUntil>0);
 assert.ok(!q.bodyPassUntil);
});
test('holding Pass leaves bow hits and closed gates active',()=>{
 const a=game();a.outposts.forEach(t=>t.hp=0);for(const c of a.castles)c.towers=[];
 const p=a.deploy(0,'knight',2270),e=a.deploy(1,'archer',2470);
 move(a,p,.8,true);move(a,e,0);
 a.arrows.push({id:'arrow',owner:e.id,team:1,x:p.x+40,y:p.y+37,vx:-900,vy:0,damage:15,life:2});
 a.tick(5);
 assert.ok(p.hp<100);
 p.x=a.castles[1].door-36;p.y=a.floorAt(p.x);p.vx=0;p.inv=0;
 a.tick(30);
 assert.ok(p.x<=a.castles[1].door-18);
 assert.equal(a.castles[1].gate,360);
});
