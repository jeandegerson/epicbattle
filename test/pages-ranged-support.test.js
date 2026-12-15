'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../pages-battle-worker.js'),'utf8');
function match(team,seed=100){
 let step,id=0,tick=0;
 const rng=Object.create(Math);rng.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 const self={setInterval(f){step=f;},postMessage(){}};
 const ctx=vm.createContext({self,Math:rng,Date:{now:()=>tick*1000/30},crypto:{randomUUID:()=>String(++id)}});
 vm.runInContext(source+'\ncriticalState=118;variationState=207;globalThis.a={players,commanders,outposts,castles,arrows,minds,recruit,floorAt,resetConquest,rangedSupportOrder,watchRangedNeed,watchRecruits};',ctx);
 const a=ctx.a,commands=[{team:0,gold:900},{team:1,gold:900}];
 commands.forEach(c=>a.commanders.set({},c));a.resetConquest();
 const d=team===0?1:-1, origin=team===0?2170:2630;
 return {...a,d,origin,add(side,kind,x,stationary=false){
  a.recruit(commands[side],kind);
  const p=[...a.players.values()].at(-1);p.x=x;p.y=a.floorAt(x);p.grounded=true;p.face=side===0?1:-1;p.inv=0;
  if(stationary){p.bot=false;p.last=1e8;p.input={};}
  return p;
 },tick(n=1){while(n--){tick++;step();}},plan(p,own,foes,options={}){
   const m=a.minds.get(p.id),result=a.rangedSupportOrder(p,own,foes,[],m,{stage:'press'},undefined,options.watches);
   return {intent:m.rangedIntent,result};
 }};
}
for(const team of [0,1]){
 for(const unit of ['archer','crossbowman'])test(unit+' fires from screening cover on team '+team,()=>{
  const a=match(team),x=a.origin,d=a.d,p=a.add(team,unit,x);
  const screen=a.add(team,'spearman',x+d*95,true),foe=a.add(1-team,'knight',x+d*285,true);
  const i=a.plan(p,[p,screen],[foe]);
  assert.equal(i.intent.kind,'fire');assert.equal(i.intent.target,foe.id);
  assert.equal(i.result.axis,0);assert.equal(i.result.hit,true);
  let fired=false;
  for(let t=0;t<55&&!fired;t++){a.tick();fired=a.arrows.some(q=>q.owner===p.id);}
  assert.ok(fired,'the simulation released a real projectile');
  assert.ok(d*(p.x-screen.x)<-35,'ranged fighter remained behind its screen');
 });
 test('unsupported crossbow evades a mounted rush, then returns to a viable shot behind cover, team '+team,()=>{
  const a=match(team),x=a.origin,d=a.d,p=a.add(team,'crossbowman',x),r=a.add(1-team,'cavalry',x+d*195);
  r.vx=-d*235;
  const escape=a.plan(p,[p],[r]);
  assert.equal(escape.intent.kind,'evade');assert.equal(Math.sign(escape.result.axis),-d);
  r.x=x+d*340;r.y=a.floorAt(r.x);r.vx=0;
  const cover=a.add(team,'spearman',x+d*90,true);
  assert.equal(a.plan(p,[p,cover],[r]).intent.kind,'fire');
 });
}
test('a charge is cancelled if its target dies and no clear target replaces it',()=>{
 const a=match(0),p=a.add(0,'archer',a.origin),q=a.add(1,'knight',a.origin+265),cover=a.add(0,'spearman',a.origin+95,true);
 assert.equal(a.plan(p,[p,cover],[q]).intent.kind,'fire');
 p.charging=true;p.charge=.35;q.dead=1;
 a.plan(p,[p],[q]);
 assert.equal(p.charging,false);assert.equal(p.charge,0);
});
test('a closed gate invalidates a tempting target on the other side',()=>{
 const a=match(0),goal=a.castles[1];for(const t of a.outposts)t.hp=0;
 const p=a.add(0,'crossbowman',goal.door-130),q=a.add(1,'knight',goal.door+135),cover=a.add(0,'spearman',goal.door-65,true);
 assert.notEqual(a.plan(p,[p,cover],[q]).intent.kind,'fire');
 goal.gate=0;assert.equal(a.plan(p,[p,cover],[q]).intent.kind,'fire');
});
test('a safe covered shot beats watch duty, but a threatened vacant perch can win when there is no shot',()=>{
 const a=match(0),post=a.outposts.find(q=>q.x===1850);
 const p=a.add(0,'crossbowman',post.x),front=a.add(0,'spearman',post.x+90,true),q=a.add(1,'knight',post.x+163,true);
 // One lost defender makes this an eligible tower assignment, not an automatic one.
 post.archers[0].dead=true;
 const watches=new Map([[post,a.watchRangedNeed(post,[q])]]);
 assert.equal(a.plan(p,[p,front],[q],{watches}).intent.kind,'fire');
 assert.ok(!a.watchRecruits.has(p.id));
 p.crossbowReloadUntil=100;
 assert.equal(a.plan(p,[p,front],[q],{watches}).intent.kind,'perch');
 assert.equal(a.watchRecruits.get(p.id)?.post,post);
});

for(const team of [0,1])test('advance closes a gap to the screen before stopping to shoot, team '+team,()=>{
 const a=match(team),x=a.origin,d=a.d,p=a.add(team,'crossbowman',x),screen=a.add(team,'spearman',x+d*204);
 const enemy=a.add(1-team,'knight',x+d*310,true);screen.vx=d*155;
 const move=a.plan(p,[p,screen],[enemy]);
 assert.equal(move.intent.kind,'screen');assert.ok(d*move.result.axis>0);assert.ok(!move.result.hit);
 screen.vx=0;screen.x=x+d*103;screen.y=a.floorAt(screen.x);
 const shot=a.plan(p,[p,screen],[enemy]);
 assert.equal(shot.intent.kind,'fire');assert.equal(shot.result.axis,0);assert.ok(shot.result.hit);
});
test('an unsupported ranged group does not get a new order to stop and trade fire',()=>{
 const a=match(0),p=a.add(0,'archer',a.origin),friend=a.add(0,'crossbowman',a.origin+91),foe=a.add(1,'archer',a.origin+360);
 assert.equal(a.plan(p,[p,friend],[foe]).intent.kind,'advance');
});
