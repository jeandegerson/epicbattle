'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
function setup(team,unit='knight'){
 let tick=0,id=0,step,seed=87;
 const math=Object.create(Math);math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(source+`
 floorAt=()=>0;damageVariationRoll=()=>.5;
 ({players,commanders,minds,recruit,outposts,woundedRankOrder,recoverFighters,clock:n=>{battleTick=n;}})
 `,{self:{setInterval:f=>step=f,postMessage(){}},Math:math,Date:{now:()=>40000+tick*1000/30},
 crypto:{randomUUID:()=>String(++id)}});
 const dir=team===0?1:-1,own={team,gold:300},foe={team:1-team,gold:300};
 a.commanders.set({},own);a.commanders.set({},foe);
 for(const post of a.outposts)post.hp=0;
 function add(c,kind,x){
  a.recruit(c,kind);
  const q=[...a.players.values()].at(-1);
  Object.assign(q,{x:2100+dir*x,y:0,grounded:true,inv:0,face:c===own?dir:-dir});
  return q;
 }
 const p=add(own,unit,0),cover=add(own,'spearman',-72),front=add(foe,'knight',145);
 p.hp=31;cover.bot=front.bot=false;
 a.clock(410);p.lastCombatTick=410;
 return {...a,dir,p,cover,front,addFoe:(x)=>add(foe,'knight',x),step(){
  tick++;
  for(const q of a.players.values())if(!q.bot)q.last=40000+tick*1000/30;
  step();
 }};
}
for(const team of [0,1]){
 test('field infantry stop a planned withdrawal into a live flanker, team '+team,()=>{
  for(const unit of ['knight','spearman','axeman']){
   const a=setup(team,unit);
   a.step();
   const mind=a.minds.get(a.p.id),until=mind.woundedReady;
   assert.ok(mind.woundedRally);
   assert.ok(a.p.input.axis*a.dir<0);
   a.addFoe(-85).bot=false;
   a.step();
   assert.equal(mind.woundedRally,null);
   assert.equal(a.p.woundedRallyUntil,0);
   assert.equal(mind.woundedReady,until);
  }
 });
 test('an ally falling down does not end useful recovery if there is still room, team '+team,()=>{
  const a=setup(team);
  a.step();a.cover.down=1.2;
  const m=a.minds.get(a.p.id);
  let recovering=false,rejoined=false;
  for(let i=0;i<280;i++){
   a.step();if(a.p.hp>37&&m.woundedRally)recovering=true;
   if(!m.woundedRally){rejoined=true;break;}
  }
  assert.ok(recovering&&rejoined&&a.p.hp>=45);
 });
}
test('a prone or high enemy, or one beyond the planned refuge, does not cancel shelter',()=>{
 const a=setup(0),m=a.minds.get(a.p.id);
 a.step();
 const near=a.addFoe(-80);
 const run=()=>a.woundedRankOrder(a.p,[a.p,a.cover],near,null,m);
 near.down=1;assert.ok(run());
 near.down=0;near.y=100;assert.ok(run());
 near.y=0;near.x=1900;assert.ok(run());
 near.x=2020;assert.equal(run(),null);
});
