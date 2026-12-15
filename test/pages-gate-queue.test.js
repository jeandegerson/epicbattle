'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const worker=require('node:fs').readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
function game(team){
 let tick=0,id=0,step,state=87;
 const MathSeed=Object.create(Math);MathSeed.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(worker+`
 floorAt=()=>0;damageVariationRoll=()=>.5;
 ({players,commanders,castles,outposts,recruit,minds,armyDecision,gateStrikeReach,resolveGateStrikes})
 `,{self:{setInterval:f=>step=f,postMessage(){}},Math:MathSeed,Date:{now:()=>20000+tick*1000/30},crypto:{randomUUID:()=>String(++id)}});
 const dir=team===0?1:-1,own={team,gold:400},foe={team:1-team,gold:400},c=a.castles[foe.team];
 a.commanders.set({},own);a.commanders.set({},foe);
 for(const tower of a.outposts)tower.hp=0;
 for(const post of c.towers)for(const archer of post.archers)archer.dead=true;
 const add=(unit,d,side=own)=>{
  a.recruit(side,unit);
  const p=[...a.players.values()].at(-1);
  Object.assign(p,{x:c.door+dir*d,y:0,grounded:true,inv:0,face:side===own?dir:-dir});
  if(p.horse)Object.assign(p.horse,{x:p.x,y:p.y});
  return p;
 };
 return {...a,dir,c,own,foe,add,step(){tick++;step()}};
}
for(const team of [0,1]){
 for(const unit of ['knight','spearman','cavalry','axeman']){
  test(`${unit} steps past a fallen ally in a clear approach, side ${team}`,()=>{
   const a=game(team),p=a.add(unit,-103);
   const reach=a.gateStrikeReach(p);
   p.x=a.c.door-a.dir*(reach+31);
   const front=a.add(unit,-(reach-1));front.bot=false;front.down=1.5;
   const start=p.x;
   a.step();a.step();a.step();
   assert.ok(a.dir*(p.x-start)>2);
   assert.equal(a.minds.get(p.id).gateQueueSince,null);
   let hit=false;
   for(let tick=0;tick<45;tick++){a.step();if(p.gateHit)hit=true;}
   assert.equal(hit,true);
   assert.ok(a.c.gate<360);
   assert.ok(a.dir*(p.x-a.c.door)<=-17.99);
  });
 }
 test('a standing ally or live exterior defender keeps the normal queue, side '+team,()=>{
  const a=game(team),p=a.add('spearman',-152),front=a.add('spearman',-120);
  const order=(enemies=[])=>a.armyDecision(p,[p,front],enemies,[],a.minds.get(p.id),null);
  assert.equal(order().axis,0);
  front.down=1.5;
  const actualGuard=a.add('knight',-35,a.foe);
  assert.equal(order([actualGuard]).axis,0);
  actualGuard.x=a.c.door+25*a.dir;
  assert.ok(order([actualGuard]).axis*a.dir>0);
 });
}
