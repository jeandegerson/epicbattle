'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
const {run}=require('../bench/rear-reserve-handoff.cjs');
for(const team of [0,1]){
 test('one healthy reserve takes over in the existing time window, side '+team,()=>{
  for(const seed of [87,17402])for(const fixture of ['knocked','killed']){
   const r=run(source,team,fixture,seed);
   assert.deepEqual(r.changes,[['first',5],['backup',10]]);
   assert.equal(r.untilAfter,r.initialUntil);
   assert.equal(r.frontMarked,0);
  }
 });
 test('do not replace a healthy knight, thin the front, or chase a withdrawn enemy, side '+team,()=>{
  for(const fixture of ['healthy','thin','fled']){
   const r=run(source,team,fixture,87);
   assert.deepEqual(r.changes,[['first',5]],fixture);
   assert.equal(r.frontMarked,0);
  }
 });
}
test('a second disabled knight does not create a chain of replacements',()=>{
 let id=0;
 const a=vm.runInNewContext(source+'\n({planRearReserve,commanders,recruit,players})',{
  self:{setInterval(){},postMessage(){}},Date:{now:()=>40000},crypto:{randomUUID:()=>String(++id)}});
 const home={team:0,gold:400},away={team:1,gold:400};a.commanders.set({},home);a.commanders.set({},away);
 const add=(team,unit,x)=>{
  a.recruit(team,unit);const p=[...a.players.values()].at(-1);
  Object.assign(p,{x,y:0,vx:0,grounded:true,face:1,inv:0});
  if(unit==='knight')p.role='knight';
  return p;
 };
 const bow=add(home,'archer',2150),foe=add(away,'axeman',2110);
 foe.charging=true;
 const first=add(home,'knight',2240),backup=add(home,'knight',2275),extra=add(home,'knight',2310);
 const front=add(home,'spearman',2375),forward=add(home,'knight',2435);
 const field=[bow,first,backup,extra,front,forward];
 const opening=a.planRearReserve(0,field,[foe],null,5);
 first.down=1;
 const handoff=a.planRearReserve(0,field,[foe],opening,10);
 assert.equal(handoff.guard,backup);
 assert.equal(handoff.handedOff,true);
 backup.down=1;
 const second=a.planRearReserve(0,field,[foe],handoff,15);
 assert.equal(second.guard,undefined);
 assert.equal(second.retry,opening.retry);
});
