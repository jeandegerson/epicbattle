'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../pages-battle-worker.js'),'utf8');
const segment=source.slice(source.indexOf('function canRelieveSpear('),source.indexOf('function tickBots('));
const box={battleTick:520,floorAt:()=>80,maxFighterHealth:()=>102};
const {planSpearRelief,spearReliefInput}=vm.runInNewContext(segment+'\n({planSpearRelief,spearReliefInput})',box);
const setup=(team)=>{
 const d=team===0?1:-1,x=2400;
 const rank=(id,dx,extra={})=>({id,x:x+dx*d,y:80,team,role:'spearman',grounded:true,face:d,st:70,hp:100,...extra});
 return {d,rank,loss:rank('down',76,{down:.45,lastCombatTick:518}),
   reserve:rank('cover',0),other:rank('rear',-37),
   horse:{id:'horse',unit:'cavalry',mounted:true,team:1-team,x:x+275*d,y:80,vx:-160*d}};
};
for(const team of [0,1]){
 test('one rear spear takes over after a nearby hit, team '+team,()=>{
  const {d,loss,reserve,other,horse}=setup(team),mind={};
  const order=planSpearRelief(team,[loss,reserve,other],[horse],null,520);
  assert.equal(order.id,reserve.id);
  const action=spearReliefInput(reserve,order,mind);
  assert.equal(Math.sign(action.axis),d);
  assert.equal(mind.spearRelief.kind,'cover-step');
  assert.equal(spearReliefInput(other,order,{}),undefined);
 });
 test('the replacement braces rather than walking into a close charge, team '+team,()=>{
  const {d,loss,reserve,horse}=setup(team),mind={};
  horse.x=reserve.x+198*d;
  const order=planSpearRelief(team,[loss,reserve],[horse],null,520);
  const action=spearReliefInput(reserve,order,mind);
  assert.equal(action.axis,0);assert.equal(action.brace,true);
  assert.equal(mind.spearRelief.kind,'cover-brace');
  reserve.attack=.28;assert.equal(spearReliefInput(reserve,order,mind),undefined);
 });
 test('relief waits when there is a healthy front, no riders, or only exhausted reserves, team '+team,()=>{
  const {rank,loss,reserve,horse}=setup(team),front=rank('healthy',90);
  assert.equal(planSpearRelief(team,[loss,reserve,front],[horse],null,520),null);
  assert.equal(planSpearRelief(team,[loss,reserve],[],null,520),null);
  assert.equal(planSpearRelief(team,[loss,{...reserve,st:11}],[horse],null,520),null);
 });
}
test('a commitment can finish after the downed unit leaves the roster, but expires promptly',()=>{
 const {loss,reserve,horse}=setup(0);
 const first=planSpearRelief(0,[loss,reserve],[horse],null,520);
 assert.equal(planSpearRelief(0,[reserve],[horse],first,526).id,reserve.id);
 assert.equal(planSpearRelief(0,[reserve],[horse],first,532),null);
});
test('the authoritative engine applies a group fallback on an actual Conquest tick',()=>{
 let tick,id=0;
 const self={setInterval:f=>tick=f,postMessage(){}};
 const a=vm.runInNewContext(source+'\n({commanders,recruit,players,floorAt,minds,prepare:()=>{battleTick=520;}})',{
   self,crypto:{randomUUID:()=>String(++id)},Date:{now:()=>17000}
 });
 const a0={team:0,gold:300},a1={team:1,gold:300};
 a.commanders.set({},a0);a.commanders.set({},a1);
 function recruit(c,k,x){a.recruit(c,k);const p=[...a.players.values()].at(-1);p.x=x;p.y=a.floorAt(x);p.grounded=true;p.inv=0;return p;}
 const reserve=recruit(a0,'spearman',1200),front=recruit(a0,'spearman',1274);
 const bow=recruit(a0,'archer',1155);
 const foe=recruit(a1,'cavalry',1500);
 front.down=.45;front.lastCombatTick=518;foe.vx=-220;
 a.prepare();tick();
 assert.equal(a.minds.get(reserve.id).spearFallback.kind,'regroup');
 assert.equal(a.minds.get(bow.id).spearFallback.kind,'cover-retreat');
 assert.ok(reserve.x<1200);assert.ok(bow.x<1155);
});

test('a valid handoff is not reassigned when a closer reserve arrives',()=>{
 const {rank,loss,reserve,horse}=setup(0);
 const first=planSpearRelief(0,[loss,reserve],[horse],null,520);
 assert.equal(first.id,reserve.id);
 const newcomer=rank('late',12);
 const second=planSpearRelief(0,[loss,reserve,newcomer],[horse],first,522);
 assert.equal(second.id,first.id);assert.equal(second.until,first.until);
});
