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
 // Use the nominal midpoint for the exact-damage assertions in this fixture.
 vm.runInContext(script+'\ndamageVariationRoll=()=>.5; globalThis.api={players,castles,outposts,commanders,recruit,arrows,resetConquest,floorAt,fireTower,watchHit,resolveWatchStrikes,arrowWatchHit,resolveGateStrikes,gateStrikeReach,armyDecision,minds};',ctx);
 const a=ctx.api,command=[{team:0,gold:900},{team:1,gold:900}];
 command.forEach(c=>a.commanders.set({},c));
 return {...a,tick(n=1){while(n--){clock+=1000/30;step()}},deploy(t,role,x){
  a.recruit(command[t],role);const p=[...a.players.values()].at(-1);p.x=x;p.y=a.floorAt(x);p.inv=0;return p;
 }};
}

test('two lancers attack a gate over a nearby front-rank spearman on both sides',()=>{
 for(const team of [0,1]){
  const a=game(),dir=team===0?1:-1,castle=a.castles[1-team],x=castle.door;
  for(const c of a.castles)c.towers=[];
  const spear=a.deploy(team,'spearman',x-dir*18);
  const first=a.deploy(team,'cavalry',x-dir*94),second=a.deploy(team,'cavalry',x-dir*140);
  const far=a.deploy(team,'knight',x-dir*184);
  for(const p of [spear,first,second,far])if(p.horse)Object.assign(p.horse,{x:p.x,y:p.y});
  const hit=new Map();
  for(let i=0;i<125;i++){a.tick();for(const p of [spear,first,second])if(p.gateHit&&!hit.has(p.id))hit.set(p.id,(x-p.x)*dir);}
  assert.ok(hit.has(first.id)&&hit.has(second.id),'both mounted rear ranks must swing');
  assert.ok(hit.get(first.id)>76&&hit.get(second.id)>76,'both hit from beyond the old point-blank radius');
  assert.ok(castle.gate<300);
 }
});
test('a blocked lancer waits without walking into the line if the gate is beyond its reach',()=>{
 const a=game(),castle=a.castles[1],x=castle.door;
 const p=a.deploy(0,'cavalry',x-205),friend=a.deploy(0,'cavalry',x-174);
 const action=a.armyDecision(p,[p,friend],[],[],a.minds.get(p.id),null);
 assert.equal(action.axis,0);
 assert.equal(action.hit,undefined);
});
test('gate hits need an active swing and range and cannot repeat per swing',()=>{
 const a=game(),c=a.castles[1], x=c.door;
 const rider=a.deploy(0,'cavalry',x-150);
 Object.assign(rider,{face:1,attack:1,attackTotal:1.20,windup:.24,swing:.20,power:2});
 a.resolveGateStrikes(c,[rider],[],1);
 assert.equal(c.gate,360);
 rider.attack=.90;
 a.resolveGateStrikes(c,[rider],[],1);
 assert.equal(c.gate,340);
 a.resolveGateStrikes(c,[rider],[],1);
 assert.equal(c.gate,340);
 rider.gateHit=false;rider.attack=.67;
 a.resolveGateStrikes(c,[rider],[],1);
 assert.equal(c.gate,340);
 rider.attack=.90;rider.face=-1;
 a.resolveGateStrikes(c,[rider],[],1);
 assert.equal(c.gate,340);
 rider.face=1;rider.x=x-190;
 a.resolveGateStrikes(c,[rider],[],1);
 assert.equal(c.gate,340);
});
test('defenders in the courtyard do not make the closed gate immune from outside',()=>{
 const a=game(),c=a.castles[1],x=c.door;
 const rider=a.deploy(0,'cavalry',x-113),guard=a.deploy(1,'knight',x+40);
 Object.assign(rider,{face:1,attack:.9,attackTotal:1.2,windup:.24,swing:.2,power:2});
 a.resolveGateStrikes(c,[rider],[guard],1);
 assert.equal(c.gate,340);
 rider.gateHit=false;guard.x=x-58;
 a.resolveGateStrikes(c,[rider],[guard],1);
 assert.equal(c.gate,340);
});
test('unchanged swords and archers do not get mounted lance reach',()=>{
 const a=game(),c=a.castles[1],x=c.door;
 const sword=a.deploy(0,'knight',x-113),archer=a.deploy(0,'archer',x-15);
 for(const p of [sword,archer])Object.assign(p,{face:1,attack:.9,attackTotal:1.2,windup:.24,swing:.2,power:2});
 a.resolveGateStrikes(c,[sword,archer],[],1);
 assert.equal(c.gate,360);
 sword.x=x-61;
 a.resolveGateStrikes(c,[sword,archer],[],1);
 assert.equal(c.gate,340);
});
