'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.resolve(__dirname,'../pages-battle-worker.js'),'utf8');
function match(){
 let step,t=100000,id=0,seed=181;
 const math=Object.create(Math);math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 const ctx=vm.createContext({Math:math,Date:{now:()=>t},crypto:{randomUUID:()=>String(++id)},self:{setInterval(fn){step=fn},postMessage(){}}});
 vm.runInContext(src+'\nglobalThis.a={players,castles,commanders,horses,outposts,arrows,recruit,awardDefeat,refreshRunawayTargets,runawayHorseOrder,meleeLooseHorses,resolveArrowImpact,floorAt,fireTower,resetConquest,wounds};',ctx);
 const a=ctx.a,c=[{team:0,gold:1000},{team:1,gold:1000}];c.forEach(v=>a.commanders.set({},v));
 for(const o of a.outposts)o.hp=0;
 for(const castle of a.castles)castle.towers=[];
 return {...a,c,tick(n=1){while(n--){t+=1000/30;step();}},unit(team,role,x,face,bot=false){
  a.recruit(c[team],role);const p=[...a.players.values()].at(-1);
  Object.assign(p,{x,y:a.floorAt(x),inv:0,last:1e8,bot,face});
  if(p.horse)Object.assign(p.horse,{x,y:p.y,face});
  return p;
 }};
}
for(const team of [0,1])test('losing a rider from rest starts a self-propelled gallop, facing '+team,()=>{
 const a=match(),dir=team===0?1:-1,p=a.unit(team,'cavalry',2450,dir),h=p.horse;
 assert.equal(h.vx,0);a.awardDefeat(p,null,1-team);a.tick(4);
 assert.equal(h.rider,null);assert.ok(h.hp>0);
 assert.ok(Math.abs(h.vx)>100);
 const x=h.x;a.tick(22);
 assert.ok(Math.abs(h.x-x)>170);assert.equal(h.y,a.floorAt(h.x));
});
test('a runaway keeps existing arrow vulnerability, can collapse, and grants no army bounty',()=>{
 const a=match(),r=a.unit(0,'cavalry',2380,1),h=r.horse,e=a.unit(1,'archer',2550,-1);
 a.awardDefeat(r,null,1);a.tick();
 const before=a.c[1].gold,owner=e.kills, x=h.x,y=h.y+40;
 h.hp=13;
 assert.ok(a.resolveArrowImpact({id:'shot',owner:e.id,team:1,x:x-54,y,vx:-900,damage:22},x+55,y));
 assert.equal(h.hp,0);assert.ok(h.dead>0&&Math.abs(h.fallV)>0);
 assert.equal(e.kills,owner);assert.equal(a.c[1].gold,before);
 assert.equal(a.wounds.at(-1).lost,13);
});
test('enemy swords can catch a loose horse without striking friendly horses or awarding hero stars',()=>{
 const a=match(),r=a.unit(0,'cavalry',2380,1),h=r.horse,e=a.unit(1,'knight',2449,-1);
 a.awardDefeat(r,null,1);a.tick();a.refreshRunawayTargets();
 h.hp=21;e.power=1;e.hitIds=[];
 const c={x:h.x,y:h.y+43};
 a.meleeLooseHorses({...e,team:0},[c]);assert.equal(h.hp,21);
 a.meleeLooseHorses(e,[c]);assert.equal(h.hp,0);assert.equal(e.kills,0);
});
test('both field archers and tower guards aim at loose horses when no closer troops threaten',()=>{
 const a=match(),r=a.unit(0,'cavalry',2410,1),h=r.horse,e=a.unit(1,'archer',2670,-1,true);
 a.awardDefeat(r,null,1);a.tick();a.refreshRunawayTargets();
 const mind={};
 const input=a.runawayHorseOrder(e,mind,null);assert.equal(mind.runawayHorse,h.id);assert.equal(input.hit,true);
 assert.equal(a.runawayHorseOrder(e,mind,{x:e.x-80}),null);
 const guard={team:1,id:'test-tower',x:2570,perch:105,face:-1,nextShot:0,offset:0};
 a.fireTower(guard,[],{range:590,damage:12,delay:100});
 assert.ok(a.arrows.some(s=>s.owner===guard.id&&s.vx<0));
 a.tick(130);assert.ok(e.attack>0||a.arrows.some(s=>s.owner===e.id)||h.hp<160);
});
test('a loose horse cannot gallop through a closed enemy gate and disappears on rematch',()=>{
 const a=match(),r=a.unit(0,'cavalry',4372,1),h=r.horse;
 r.vx=h.vx=430;a.awardDefeat(r,null,1);
 a.tick(30);assert.ok(h.x<a.castles[1].door);assert.ok(h.vx<0);
 a.resetConquest();assert.equal(a.horses.length,0);
});
