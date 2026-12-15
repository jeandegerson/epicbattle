'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const vm=require('node:vm');
const {EventEmitter}=require('node:events');
const root=resolve(__dirname,'..'),source=readFileSync(resolve(root,'server.js'),'utf8');
function fixture(){
 let id=0,step,now=0;
 const math=Object.create(Math);math.random=()=>.2;
 const ctx=vm.createContext({Math:math,Date:{now:()=>now},process:{env:{}},__dirname:root,
  setInterval(fn){step=fn},require(mod){
   if(mod==='node:http')return {createServer:()=>({listen(){}})};
   if(mod==='ws')return {WebSocketServer:EventEmitter};
   if(mod==='node:crypto')return {randomUUID:()=>String(++id)};
   return require(mod.startsWith('./')?resolve(root,mod):mod);
  }});
 // Use the nominal midpoint for the exact-damage assertions in this fixture.
 vm.runInContext(source+'\ndamageVariationRoll=()=>.5;globalThis.api={commanders,players,castles,outposts,spawn,recruit,floorAt,wirePlayer,resolveArrowImpact,awardDefeat,giantProps,wireGiantProps,resetGiantProps,watchHit,propReady,wizardTick,tickWizardSpells,wizardSpells,wizardStation,wizardWindPlan,wizardLightningPlan,resetConquest,wireWizardSpells};',ctx);
 const a=ctx.api,red={gold:550,team:0},blue={gold:550,team:1};
 a.commanders.set({},red);a.commanders.set({},blue);
 for(const t of a.outposts)t.hp=0;
 for(const c of a.castles)c.towers=[];
 a.recruit(red,'wizard');
 const wizard=[...a.players.values()][0];
 function place(p,x,face=1){
  Object.assign(p,{x,y:a.floorAt(x),face,inv:0});
  return p;
 }
 function unit(x,team,role='knight'){
  const p={id:'dummy'+(++id),role,unit:role,team,chosen:true};
  a.spawn(p);a.players.set(p,p);return place(p,x,team===1?-1:1);
 }
 return {...a,red,blue,wizard,place,unit,tick(n=1){while(n--){now+=1000/30;step()}}};
}
test('wizard is fragile, costs 150 and is limited to one per army',()=>{
 const a=fixture();assert.equal(a.red.gold,400);assert.equal(a.wizard.hp,66);
 a.recruit(a.red,'wizard');assert.equal(a.players.size,1);a.recruit(a.blue,'wizard');assert.equal(a.players.size,2);
});
for(const team of [0,1])test('wizard holds between the front and archers without chasing a lone ally, team '+team,()=>{
 const a=fixture(),p=a.wizard,dir=team===0?1:-1;
 p.team=team;a.place(p,2150,dir);
 const unit=(dx,role)=>a.unit(p.x+dir*dx,team,role);
 const back=unit(-70,'archer'),front=unit(140,'knight'),spear=unit(164,'spearman'),runaway=unit(700,'cavalry');
 const slot=a.wizardStation(p,[back,front,spear,runaway],[]);
 assert.ok((slot-back.x)*dir>=24&&(front.x-slot)*dir>=24);
 p.st=0;const diver=a.unit(p.x+dir*65,1-team,'knight');
 assert.ok((a.wizardStation(p,[back,front,spear,runaway],[diver])-p.x)*dir<-85);
});
test('a clustered line triggers a full-cost windup, swirling captivity and a vulnerable landing with no friendly fire',()=>{
 const a=fixture(),p=a.place(a.wizard,2200);
 a.unit(2246,0,'knight');
 const foes=[a.unit(2430,1),a.unit(2458,1),a.unit(2483,1)];
 const friend=a.unit(2461,0),other=a.unit(2680,1,'archer');
 a.tick(5);assert.equal(p.wizardPose,'wind');assert.equal(p.st,0);
 a.tick(19);assert.equal(a.wireWizardSpells()[0].kind,'wind');
 a.tick(9);
 assert.ok(foes.every(q=>q.wizardCaught&&q.y>a.floorAt(q.x)+30));assert.ok(!friend.wizardCaught&&!other.wizardCaught);
 const x=foes[0].x;a.tick(9);assert.ok(Math.abs(foes[0].x-x)>5);
 a.tick(63);assert.ok(foes.every(q=>!q.wizardCaught&&q.down>.6));assert.ok(p.st<25);
});
test('lightning spends the same full pool and can kill one healthy unit, not its neighbor',()=>{
 const a=fixture(),p=a.place(a.wizard,2200),q=a.unit(2345,1,'axeman'),neighbor=a.unit(2540,1,'archer');
 q.honor=2;
 a.tick(5);assert.equal(p.wizardPose,'lightning');assert.equal(p.st,0);
 a.tick(23);assert.equal(q.hp,0);assert.ok(q.dead);assert.equal(neighbor.hp,75);
 assert.equal(a.wireWizardSpells()[0].kind,'lightning');
 assert.equal(p.kills,1);assert.ok(a.red.gold>=450);
 a.tick(31);assert.ok(p.st<12);
});
test('heavy creatures can survive direct lightning, a distant low-value target does not merit a cast',()=>{
 const a=fixture(),p=a.place(a.wizard,2200),heavy=a.unit(2460,1,'giant'),distant=a.unit(2500,1,'archer');
 assert.equal(a.wizardLightningPlan(p,[distant]),null);assert.equal(a.wizardLightningPlan(p,[heavy]).target,heavy);
 a.tick(28);assert.equal(heavy.hp,325);assert.equal(distant.hp,75);
});
test('closed castle walls screen both spells, rematch clears effects',()=>{
 const a=fixture(),p=a.place(a.wizard,4250),q=a.unit(4556,1,'giant');
 assert.equal(a.wizardLightningPlan(p,[q]),null);
 const foes=[a.unit(4520,1),a.unit(4545,1),a.unit(4550,1)];
 assert.equal(a.wizardWindPlan(p,foes,[]),null);
 a.castles[1].gate=0;assert.equal(a.wizardLightningPlan(p,[q]).target,q);
 a.wizardSpells.push({kind:'wind'});a.resetConquest();
 assert.equal(a.wireWizardSpells(),undefined);
});
