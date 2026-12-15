'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../pages-battle-worker.js'),'utf8');
const start=source.indexOf('const preparedSpearPlans='),end=source.indexOf('function tickBots(',start);
const ctx={battleTick:410,maxFighterHealth:()=>102,castles:[{door:360,gate:360},{door:4440,gate:360}]};
const a=vm.runInNewContext(source.slice(start,end)+'\n({planPreparedSpearLine,preparedSpearInput})',ctx);
function setup(team){
 const x=2400,dir=team===0?1:-1;
 const spear=(id,dx)=>({id,x:x+dx*dir,y:70,face:dir,role:'spearman',team,grounded:true,st:72,hp:100,vx:0});
 const front=spear('front',0),rear=spear('rear',-72),middle=spear('middle',-36);
 const horse={id:'rider',x:x+dir*350,y:70,face:-dir,vx:-dir*230,mounted:true};
 return {x,dir,front,rear,middle,foot:[front,middle,rear],horse};
}
for(const team of [0,1]){
 test('a visible charge creates two distinct spear ranks, team '+team,()=>{
  const {x,dir,front,middle,rear,foot,horse}=setup(team);
  const plan=a.planPreparedSpearLine(team,foot,[horse],null,410);
  assert.equal(plan.anchor,x);
  assert.equal(plan.slots.get(front.id).x,x);
  assert.equal(plan.slots.get(middle.id).x,x-dir*54);
  assert.ok(dir*(plan.slots.get(middle.id).x-plan.slots.get(rear.id).x)>=72);
  assert.ok(dir*a.preparedSpearInput(rear,[horse],plan,{}).axis<0);
 });
 test('each rank braces only when a rider closes on it, team '+team,()=>{
  const {x,dir,front,rear,foot,horse}=setup(team);
  const plan=a.planPreparedSpearLine(team,foot,[horse],null,410);
  rear.x=plan.slots.get(rear.id).x;
  horse.x=x+dir*195;
  assert.equal(a.preparedSpearInput(front,[horse],plan,{}).brace,true);
  assert.equal(a.preparedSpearInput(rear,[horse],plan,{}).brace,undefined);
  horse.x=x+dir*40;
  assert.equal(a.preparedSpearInput(rear,[horse],plan,{}).brace,true);
  rear.st=10;
  assert.equal(a.preparedSpearInput(rear,[horse],plan,{}),undefined);
 });
}
test('avoid forming against a retreating rider, an unseen threat past the watch, or with too few fit spears',()=>{
 const {foot,horse,x}=setup(0);
 assert.equal(a.planPreparedSpearLine(0,foot,[{...horse,vx:165,face:1}],null,410),null);
 assert.equal(a.planPreparedSpearLine(0,foot,[horse],null,410,{x:x+200}),null);
 assert.equal(a.planPreparedSpearLine(0,foot.slice(0,2),[horse],null,410),null);
});
test('the rank plan stays fixed within a charge, then yields to normal orders',()=>{
 const {foot,horse}=setup(0),first=a.planPreparedSpearLine(0,foot,[horse],null,410);
 foot[0].x+=16;
 assert.equal(a.planPreparedSpearLine(0,foot,[horse],first,425),first);
 assert.ok(!a.planPreparedSpearLine(0,foot,[horse],first,468)?.slots);
 assert.ok(!a.planPreparedSpearLine(0,foot,[],first,425)?.slots);
});

test('the authoritative Conquest tick moves only the second rank; normal frontline AI remains in control',()=>{
 let tick,id=0;const self={setInterval:f=>{tick=f;},postMessage(){}};
 const a=vm.runInNewContext(source+'\n({players,commanders,recruit,floorAt,minds, clock:()=>{battleTick=410;}})',{
  self,crypto:{randomUUID:()=>String(++id)},Date:{now:()=>13000}
 });
 const one={team:0,gold:350},two={team:1,gold:350};
 a.commanders.set({},one);a.commanders.set({},two);
 function recruit(team,type,x){
  a.recruit(team,type);const p=[...a.players.values()].at(-1);
  p.x=x;p.y=a.floorAt(x);p.grounded=true;p.inv=0;return p;
 }
 const front=recruit(one,'spearman',1650);
 recruit(one,'spearman',1614);
 const reserve=recruit(one,'spearman',1578);
 const rider=recruit(two,'cavalry',2000);rider.vx=-230;rider.face=-1;
 a.clock();tick();
 assert.equal(a.minds.get(front.id).preparedSpear,undefined);
 assert.equal(a.minds.get(reserve.id).preparedSpear.role,'reserve');
 assert.ok(reserve.input.axis<0);
});

for(const team of [0,1])test('the second rank holds its ground for a second closing horse, team '+team,()=>{
 const {x,dir,foot,rear,horse}=setup(team);
 const first=a.planPreparedSpearLine(team,foot,[horse],null,410);
 rear.x=first.slots.get(rear.id).x;
 const stopped={...horse,x:x+dir*74,vx:0};
 const next={...horse,id:'second rider',x:x+dir*89,vx:-dir*260};
 const continued=a.planPreparedSpearLine(team,foot,[stopped,next],first,420);
 assert.equal(continued.anchor,first.anchor);
 assert.equal(continued.until,first.until);
 assert.equal(continued.threat,next.id);
 assert.equal(a.preparedSpearInput(rear,[stopped,next],continued,{}).brace,true);
 const surprise={...next,x:rear.x-dir*55,face:dir,vx:dir*315};
 assert.notEqual(a.preparedSpearInput(rear,[stopped,surprise],continued,{})?.brace,true);
});
