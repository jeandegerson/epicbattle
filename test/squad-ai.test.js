'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {planSquad,chooseRecruit}=require('../squad-ai');
const {createMind,decide}=require('../bot-ai');
const home={door:360,gate:360},goal={door:4440,gate:360};
const unit=(id,unit,x,more={})=>({id,unit,role:unit==='cavalry'?'knight':unit,x,y:50,vx:0,vy:0,hp:100,chosen:true,face:1,grounded:true,st:100,charge:0,...more});
test('squad assigns a screen to its threatened archer without sending every soldier',()=>{
 const a=unit('a','archer',1490),k=unit('k','knight',1510),s=unit('s','spearman',1610);
 const plan=planSquad(0,[a,k,s],[unit('e','knight',1665,{face:-1})],home,goal,7);
 assert.equal(plan.orders.get('k').escort,'a');
 assert.equal(plan.orders.get('k').position,1548);
 assert.equal(plan.orders.get('s').escort,undefined);
});
test('pressure is divided across nearby threats, while spears prefer mounted units',()=>{
 const k=unit('k','knight',1800),b=unit('b','knight',1802),s=unit('s','spearman',1780);
 const e=unit('e','knight',1930),f=unit('f','knight',1945),r=unit('r','cavalry',2010,{mounted:true});
 const ordinary=planSquad(0,[k,b],[e,f],home,goal,7);
 const withHorse=planSquad(0,[s],[e,r],home,goal,7);
 assert.notEqual(ordinary.orders.get('k').target,ordinary.orders.get('b').target);
 assert.equal(withHorse.orders.get('s').target,'r');
});
test('a home breach recalls a garrison with the correct side on both teams',()=>{
 const r=planSquad(1,[unit('k','knight',4100),unit('a','archer',3970)],[unit('e','spearman',4520)],goal,home,7);
 assert.equal(r.stage,'defend');
 assert.ok(r.orders.get('k').recall&&r.orders.get('k').position<goal.door);
 assert.ok(r.orders.get('a').recall&&r.orders.get('a').position<goal.door);
});
test('outnumbered troops regroup briefly rather than freezing forever',()=>{
 const ours=[unit('k','knight',1900),unit('b','knight',1680)],foes=Array.from({length:5},(_,i)=>unit('e'+i,'knight',2070+20*i));
 const a=planSquad(0,ours,foes,home,goal,25);
 assert.equal(a.stage,'rally');
 assert.ok(a.orders.get('b').rally);
 const b=planSquad(0,ours,foes,home,goal,125,a);
 assert.equal(b.stage,'press');
 assert.equal(planSquad(0,ours,foes,home,goal,132,b).stage,'press');
});
test('capturing an open courtyard takes precedence over rallying',()=>{
 const ours=[unit('k','knight',4390),unit('b','knight',4350)],foes=Array.from({length:5},(_,i)=>unit('e'+i,'knight',4490+20*i));
 assert.equal(planSquad(0,ours,foes,home,{...goal,gate:0},25).stage,'occupy');
});
test('the CPU recruits counters and reserves funds only behind a healthy line',()=>{
 assert.equal(chooseRecruit([], [unit('d','dragon',4075)],goal,48,.7,120),'archer');
 assert.equal(chooseRecruit([], [unit('h','cavalry',4040,{mounted:true})],goal,48,.7,120),'spearman');
 const own=['knight','knight','spearman','spearman','archer','archer','standard'].map((k,i)=>unit('f'+i,k,3900+i));
 assert.equal(chooseRecruit(own,[],goal,199,.7,900),'axeman');
 own.push(unit('a1','axeman',3920),unit('a2','axeman',3940),unit('a3','archer',3870));
 assert.equal(chooseRecruit(own,[],goal,199,.7,900),null);
 assert.equal(chooseRecruit(own,[],goal,250,.7,900),'dragon');
});
test('an immediate nearby threat overrides a distant squad target, but not a committed attack',()=>{
 const a=unit('k','knight',2000),preferred=unit('e','knight',2210),closing=unit('q','knight',2055,{face:-1,charging:true});
 const m=createMind(()=>.5,1); m.target='e';m.nextPick=2;
 decide(a,[preferred,closing],[],m,1/30,()=>50,4800,'e');
 assert.equal(m.target,'q');
 const c=createMind(()=>.5,1);c.target='e';a.charging=true;
 decide(a,[preferred,closing],[],c,1/30,()=>50,4800,'e');
 assert.equal(c.target,'e');
});
