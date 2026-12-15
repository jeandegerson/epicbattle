'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../pages-battle-worker.js'),'utf8');
function game(){
 let step,id=0,tick=1,seed=87;
 const M=Object.create(Math);
 M.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const ctx=vm.createContext({self:{setInterval:f=>step=f,postMessage(){}},crypto:{randomUUID:()=>String(++id)},Math:M,Date:{now:()=>tick*1000/30}});
 // Use the nominal midpoint for the exact-damage assertions in this fixture.
 vm.runInContext(source+'\ndamageVariationRoll=()=>.5;globalThis.engine={players,commanders,castles,outposts,recruit,cpuKey,marchLimit,nextEnemyWatch,watchHit,resolveGateStrikes,resolveArrowImpact,conquestTick,resetConquest,floorAt,won:()=>victory};',ctx);
 const a=ctx.engine,teams=[{team:0,gold:3000},{team:1,gold:3000}];
 for(const c of teams)a.commanders.set({},c);
 return {...a,teams,step(){tick++;step()},add(team,role,x){a.recruit(teams[team],role);const q=[...a.players.values()].at(-1);q.x=x;q.y=a.floorAt(x);q.inv=0;return q}};
}
for(const team of [0,1]){
 const dir=team===0?1:-1;
 test('an enemy beyond the first tower cannot lure the march past it, team '+team,()=>{
  const a=game(),first=a.nextEnemyWatch(team);
  const second=a.outposts.find(t=>t.team===1-team&&t!==first),castle=a.castles[1-team];
  const defenders=[a.add(1-team,'knight',first.x+dir*205),a.add(1-team,'knight',second.x+dir*240)];
  for(const p of defenders){p.bot=false;p.last=1e8;}
  const ranks=['cavalry','axeman','axeman','knight','spearman','archer'].map((role,i)=>a.add(team,role,first.x-dir*(170+i*24)));
  let firstAt=null,secondAt=null,gateAt=null;
  for(let i=1;i<=2600;i++){
   const objective=a.nextEnemyWatch(team);
   a.step();
   if(objective?.hp>0)for(const p of ranks.filter(p=>!p.dead&&!p.hurled&&!p.wizardCaught))
    assert.ok(dir*(p.x-objective.x)<=-23.99,'an active ground soldier ran past a standing objective');
   if(!first.hp)firstAt??=i;
   if(!second.hp)secondAt??=i;
   if(castle.gate<360){gateAt=i;break;}
  }
  assert.ok(firstAt&&secondAt&&gateAt,JSON.stringify({firstAt,secondAt,gateAt,hp:[first.hp,second.hp],ranks:ranks.map(q=>[q.unit,q.x,q.hp])}));
  assert.ok(firstAt<secondAt&&secondAt<gateAt);
 });
 test('rear watch, gate damage and occupation cannot skip standing objectives, team '+team,()=>{
  const a=game(),first=a.nextEnemyWatch(team),rear=a.outposts.find(t=>t.team===1-team&&t!==first),castle=a.castles[1-team];
  const p=a.add(team,'knight',castle.door-dir*49);
  Object.assign(p,{face:dir,attack:.8,attackTotal:1,windup:.20,swing:.26,power:2});
  assert.equal(a.watchHit(rear,999,team),false);
  const arrow={x:castle.door+dir*28,y:a.floorAt(castle.door)+55,vx:800*dir,vy:0,damage:29,team,owner:'test'};
  const shoot=()=>a.resolveArrowImpact(arrow,castle.door-dir*28,arrow.y);
  a.resolveGateStrikes(castle,[p],[],dir);shoot();
  assert.equal(castle.gate,360);
  const balances=a.teams.map(c=>c.gold);
  assert.ok(a.watchHit(first,999,team));
  assert.deepEqual(a.teams.map(c=>c.gold),balances);
  a.resolveGateStrikes(castle,[p],[],dir);shoot();
  assert.equal(castle.gate,360);
  assert.ok(a.watchHit(rear,999,team));
  assert.deepEqual(a.teams.map(c=>c.gold),balances);
  a.resolveGateStrikes(castle,[p],[],dir);
  assert.equal(castle.gate,340);
  shoot();assert.ok(castle.gate<340);
  a.resetConquest();
  castle.gate=0;
  for(let i=0;i<5;i++)a.add(team,'knight',castle.door+dir*(90+i*20));
  castle.capture=9.99;a.conquestTick();
  assert.equal(castle.capture,0);assert.equal(a.won(),null);
 });
}
