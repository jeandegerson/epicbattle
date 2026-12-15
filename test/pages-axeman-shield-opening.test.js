'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {scenario}=require('../bench/axeman-shield-opening.cjs');
const worker=fs.readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
const start=worker.indexOf('function axeShieldFollow('),end=worker.indexOf('function armyDecision(',start);
const ctx={battleTick:100};
const follow=vm.runInNewContext(worker.slice(start,end)+'\naxeShieldFollow',ctx);
function setup(){
 return {axe:{unit:'axeman',team:0,x:2000,y:55,grounded:true,st:60,face:1,
   attack:.68,attackTotal:.82,windup:.20,swing:.25,
   axeShieldOpening:{id:'knight',face:1,until:125,started:false}},
  knight:{id:'knight',unit:'knight',x:2095,y:55}};
}
test('after a confirmed opening the axeman steps in without skipping the live axe swing',()=>{
 const {axe,knight}=setup();
 assert.ok(follow(axe,[knight]).axis>0);
 assert.equal(axe.attack,.68);
 axe.attack=.31; // time since launch is now beyond wind-up and swing
 assert.ok(follow(axe,[knight]).axis>0);
 assert.equal(axe.attack,.13);
});
test('does not chase a counterattacking, screened, or withdrawn defender',()=>{
 for(const state of ['counter','side threat','gone','wounded','expired']){
  const {axe,knight}=setup(),foes=[knight];ctx.battleTick=100;
  if(state==='counter')knight.attack=.3;
  if(state==='side threat')foes.push({id:'other',unit:'spearman',x:1950,y:55});
  if(state==='gone')knight.x=2250;
  if(state==='wounded')axe.moraleRetreat=true;
  if(state==='expired')ctx.battleTick=126;
  assert.equal(follow(axe,foes),undefined,state);
  assert.equal(axe.axeShieldOpening,null,state);
 }
});
for(const team of [0,1])test('a real shield bash creates a timely clean riposte if the shield drops, side '+team,()=>{
 for(const tier of [1,2]){
  const r=scenario(team,64,tier);
  assert.ok(r.first!==null&&r.second&&r.second.after<25&&!r.second.chip,JSON.stringify(r));
 }
});
