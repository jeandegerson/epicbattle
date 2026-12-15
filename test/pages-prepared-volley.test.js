'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const worker=require('node:fs').readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
let step,id=0;
const a=vm.runInNewContext(worker+`
({preparedVolley,armyDecision,preparedSpearPlans,players,commanders,minds,recruit,arrows,outposts,floorAt,
clock:n=>{battleTick=n;},castles})`,{
 self:{setInterval:f=>{step=f},postMessage(){}},Date:{now:()=>14000},
 crypto:{randomUUID:()=>String(++id)}
});
function setup(team,unit='crossbowman'){
 const dir=team===0?1:-1,x=2100,y=a.floorAt(x),bow={id:'bow',team,role:'archer',unit,x,y,
  face:dir,st:80,grounded:true,vx:0},front={id:'front',x:x+dir*145,y},reserve={id:'reserve',x:x-dir*35,y};
 const rider={id:'rider',x:x+dir*360,y,vx:-dir*200,face:-dir,mounted:true};
 const plan={dir,threat:rider.id,until:456,slots:new Map([[front.id,{reserve:false}],[reserve.id,{reserve:true}]])};
 a.clock(410);
 return {dir,bow,front,reserve,rider,plan,mind:{}};
}
for(const team of [0,1]) for(const unit of ['crossbowman']){
 test(`${unit} covers the actual front rank from behind, team ${team}`,()=>{
  const {bow,front,reserve,rider,plan,mind}=setup(team,unit);
  const input=a.preparedVolley(bow,[front,reserve],[rider],plan,null,mind);
  assert.equal(input.hit,true);
  assert.equal(input.axis,0);
  assert.equal(mind.preparedVolleyTarget,rider.id);
  assert.ok(Number.isFinite(input.aimY)&&input.aimX>.9);
  bow.charging=true;bow.charge=.45;
  assert.equal(a.preparedVolley(bow,[front,reserve],[rider],plan,null,mind).hit,false);
 });
}
test('does not start just because a reserve is nearby, a horse withdraws, or a watch screens it',()=>{
 const {bow,front,reserve,rider,plan,mind}=setup(0);
 assert.equal(a.preparedVolley(bow,[reserve],[rider],plan,null,mind),undefined);
 assert.equal(a.preparedVolley(bow,[front],[{...rider,vx:160}],plan,null,mind),undefined);
 assert.equal(a.preparedVolley(bow,[front],[rider],plan,{x:rider.x-40},mind),undefined);
 front.down=1;
 assert.equal(a.preparedVolley(bow,[front],[rider],plan,null,mind),undefined);
});
test('immediate danger, reloading, broken morale and existing unrelated shots have priority',()=>{
 const {bow,front,rider,plan,mind}=setup(0,'crossbowman');
 assert.equal(a.preparedVolley(bow,[front],[rider,{x:bow.x-70,y:bow.y}],plan,null,mind),undefined);
 for(const field of [{crossbowReloadUntil:411},{moraleRetreat:true},{charging:true,charge:.21}]){
  assert.equal(a.preparedVolley({...bow,...field},[front],[rider],plan,null,mind),undefined);
 }
});
test('cancels only its own draw when cover disappears; expires immediately once the threat is gone',()=>{
 const {bow,front,rider,plan,mind}=setup(0);
 assert.ok(a.preparedVolley(bow,[front],[rider],plan,null,mind));
 Object.assign(bow,{charging:true,charge:.2});
 assert.equal(a.preparedVolley(bow,[],[rider],plan,null,mind),undefined);
 assert.equal(bow.charging,false);
 assert.equal(bow.charge,0);
 a.clock(457);
 assert.equal(a.preparedVolley(bow,[front],[rider],plan,null,mind),undefined);
 Object.assign(bow,{charging:true,charge:.2});
 assert.equal(a.preparedVolley(bow,[front],[],null,null,mind),undefined);
 assert.equal(bow.charge,.2);
});

test('a Conquest tick can fire a real covered bolt in either direction',()=>{
 for(const team of [0,1]){
  const d=team===0?1:-1;
  a.players.clear();a.commanders.clear();a.minds.clear();a.arrows.length=0;
  a.preparedSpearPlans.fill(null);
  for(const t of a.outposts)t.hp=0;
  const own={team,gold:350},other={team:1-team,gold:350};
  a.commanders.set({},own);a.commanders.set({},other);
  const add=(side,unit,x)=>{
   a.recruit(side,unit);
   const p=[...a.players.values()].at(-1);
   Object.assign(p,{x,y:a.floorAt(x),face:side===own?d:-d,grounded:true,inv:0});
   return p;
  };
  const front=add(own,'spearman',1900);
  add(own,'spearman',1900-d*35);
  add(own,'spearman',1900-d*70);
  const crossbow=add(own,'crossbowman',1900-d*130);
  const rider=add(other,'cavalry',1900+d*250);rider.vx=-d*180;
  a.clock(410);step();
  assert.equal(a.minds.get(crossbow.id).preparedVolleyTarget,rider.id);
  assert.equal(crossbow.charging,true);
  assert.equal(a.minds.get(front.id).preparedSpear,undefined);
  // Continue from a committed draw at the point of release, still with cover.
  crossbow.charge=.5;
  rider.vx=-d*180;rider.face=-d;
  step();
  const fired=a.arrows.find(p=>p.owner===crossbow.id);
  assert.ok(fired?.fieldBolt);
  assert.equal(Math.sign(fired.vx),d);
  assert.equal(fired.damage,42);
 }
});
