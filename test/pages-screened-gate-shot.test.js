'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
function scenario(team,guardDepth=17){
 let tick=0,id=0,step;
 const a=vm.runInNewContext(source+`
 floorAt=()=>0;criticalState=118;variationState=207;
 ({players,commanders,castles,outposts,recruit,minds,arrows,screenedGateShot,tick:()=>battleTick})
 `,{self:{setInterval:f=>step=f,postMessage(){}},Date:{now:()=>20000+tick*1000/30},crypto:{randomUUID:()=>String(++id)}});
 const dir=team===0?1:-1,own={team,gold:300},foe={team:1-team,gold:300},castle=a.castles[foe.team];
 a.commanders.set({},own);a.commanders.set({},foe);
 for(const t of a.outposts)t.hp=0;
 for(const post of castle.towers)for(const q of post.archers){q.dead=true;q.hp=0;}
 function add(s,unit,x){
  a.recruit(s,unit);
  const p=[...a.players.values()].at(-1);
  Object.assign(p,{x:castle.door+dir*x,y:0,grounded:true,inv:0,face:s===own?dir:-dir});
  return p;
 }
 const bow=add(own,'crossbowman',-102),guard=add(foe,'knight',guardDepth);
 guard.bot=false;guard.input={};
 return {...a,c:castle,dir,bow,guard,step(){tick++;guard.last=20000+tick*1000/30;step()}};
}
for(const team of [0,1]){
 test('a close defender behind solid timber does not force a retreat, side '+team,()=>{
  const a=scenario(team),start=a.bow.x,hp=a.guard.hp;
  for(let i=0;i<85;i++){a.step();assert.ok(Math.abs(a.bow.x-start)<1);}
  assert.ok(a.c.gate<360);
  assert.equal(a.guard.hp,hp);
  assert.ok(a.minds.get(a.bow.id).screenedGateTick>0);
 });
 test('the same defender still forces movement when actually outside, side '+team,()=>{
  const a=scenario(team,-35),before=a.bow.x;
  for(let i=0;i<22;i++)a.step();
  assert.ok(a.dir*(a.bow.x-before)<-20);
  assert.equal(a.minds.get(a.bow.id).screenedGateTick,undefined);
 });
}
test('an intact watch, open gate or exposed target prevents the stationary siege shot',()=>{
 const a=scenario(0);
 const shot=(targets,watch=null)=>a.screenedGateShot(a.bow,targets,a.c,watch,a.dir);
 assert.equal(shot([a.guard])?.hit,true);
 assert.equal(shot([a.guard],{hp:20}),undefined);
 assert.equal(shot([a.guard,{...a.guard,x:a.c.door-20}]),undefined);
 assert.equal(shot([{...a.guard,y:85}]),undefined);
 a.c.gate=0;
 assert.equal(shot([a.guard]),undefined);
});
test('crossbow reload and ordinary shots stay unchanged',()=>{
 const a=scenario(0);
 a.bow.crossbowReloadUntil=a.tick()+30;
 const order=a.screenedGateShot(a.bow,[a.guard],a.c,null,a.dir);
 assert.equal(order.axis,0);
 assert.equal(order.hit,undefined);
});
