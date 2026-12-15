'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
function game(team){
 let step,id=0,tick=0,state=87;
 const M=Object.create(Math);M.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const api=vm.runInNewContext(source+`
 floorAt=()=>0;criticalState=118;variationState=207;
 ({players,commanders,castles,outposts,courtyardEntry,recruit,minds,won:()=>victory})`,{
  self:{setInterval:f=>step=f,postMessage(){}},Math:M,Date:{now:()=>20000+tick*1000/30},crypto:{randomUUID:()=>String(++id)}
 });
 const dir=team===0?1:-1,own={team,gold:2200},enemy={team:1-team,gold:2200};
 const c=api.castles[1-team],home=api.castles[team];
 api.commanders.set({},own);api.commanders.set({},enemy);
 for(const watch of api.outposts)watch.hp=0;
 for(const tower of c.towers)for(const archer of tower.archers){archer.hp=0;archer.dead=true;};
 c.gate=0;
 return {...api,c,home,dir,own,enemy,step(){tick++;step()},add(unit,depth,side=own){
  api.recruit(side,unit);
  const q=[...api.players.values()].at(-1);
  Object.assign(q,{x:c.door+dir*depth,y:0,grounded:true,face:side===own?dir:-dir,inv:0});
  return q;
 }};
}
for(const team of [0,1]){
 test('quiet broken gate: five real troops walk in and take the objective, side '+team,()=>{
  const a=game(team);
  const banner=a.add('knight',-175);banner.role='standard';
  for(const [i,unit] of ['archer','crossbowman','archer','crossbowman'].entries())a.add(unit,-170+i*22);
  let enough;
  for(let tick=1;tick<=525&&a.won()===null;tick++){
   a.step();
   if(a.c.occupants>=5)enough??=tick;
  }
  assert.ok(enough&&enough<135,JSON.stringify({enough,current:a.c.occupants}));
  assert.equal(a.won(),team);
  assert.ok(a.c.capture>=10);
 });
 test('banner gets an interior rally position without taking command of other units, side '+team,()=>{
  const a=game(team),banner=a.add('knight',-125),spear=a.add('spearman',-95),bow=a.add('archer',-150);
  banner.role='standard';
  const order=p=>a.courtyardEntry(p,[banner,spear,bow],[],a.c,null,a.dir);
  assert.ok(order(banner).axis*a.dir>0);
  assert.equal(order(spear),undefined);
  assert.equal(order(bow),undefined);
  a.step();
  assert.ok(Number.isFinite(a.minds.get(banner.id).occupationTick));
  assert.equal(a.minds.get(spear.id).occupationTick,undefined);
 });
}
test('a standing watch, closed gate, nearby defender, morale retreat or committed attack blocks entry advice',()=>{
 const a=game(0),p=a.add('knight',-135);p.role='standard';
 const input=(enemies=[],watch=null)=>a.courtyardEntry(p,[p],enemies,a.c,watch,a.dir);
 assert.ok(input()?.axis>0);
 assert.equal(input([],{hp:100}),undefined);
 a.c.gate=1;assert.equal(input(),undefined);a.c.gate=0;
 const defender=a.add('knight',15,a.enemy);
 assert.equal(input([defender]),undefined);
 p.moraleRetreat=true;assert.equal(input(),undefined);p.moraleRetreat=false;
 p.attack=.4;assert.equal(input(),undefined);
});
test('four friendly bodies cannot take the castle through this order',()=>{
 const a=game(0);
 for(const [i,unit] of ['archer','knight','spearman','crossbowman'].entries())a.add(unit,-105+i*18);
 for(let i=0;i<600;i++)a.step();
 assert.equal(a.c.occupants,4);
 assert.equal(a.c.capture,0);
 assert.equal(a.won(),null);
});
