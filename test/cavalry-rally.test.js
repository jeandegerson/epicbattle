'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {mountedFormation}=require('../squad-ai');
const s=fs.readFileSync(path.resolve(__dirname,'../server.js'),'utf-8');
const source=s.slice(s.indexOf('function nearestEnemyWatch('),s.indexOf('for(let t=0;t<castles.length;t++){'))+s.slice(s.indexOf('const INFANTRY_HP_BONUS'),s.indexOf('const horses='))+s.slice(s.indexOf('function runawayHorseOrder('),s.indexOf('function woundLooseHorse('))+s.slice(s.indexOf('function courtyardEntry('),s.indexOf('const dragonClamp='));
const castle=[{door:360,gate:360},{door:4440,gate:360}],unit=(id,x,extra={})=>({id,x,team:0,y:50,hp:100,face:1,grounded:true,st:100,kills:0,role:'knight',deployedAt:0,...extra});
const rider=(x,extra)=>unit('rider',x,{...extra,unit:'cavalry',mounted:true});
const mind=()=>({profile:{pressure:.9},random:()=>.5,lastAllies:[]});
function battle(){
 const state={dt:1/30,W:4800,battleTick:550,castles:castle,commanders:{size:2},victory:null,runawayTargets:[[],[]],floorAt:()=>50,
  outposts:[{x:1200,hp:0},{x:3100,hp:0}],decide:()=>({axis:0,block:true}),mountedFormation};
 const run=vm.runInNewContext(source+'\narmyDecision',state);
 return {state,run};
}
test('a fast horse returns to trailing infantry even when a distant enemy is in charge range',()=>{
 const {run}=battle(),p=rider(2130),m=mind();
 m.rideMode='charge';
 const action=run(p,[p,unit('spear',1750,{role:'spearman'}),unit('archer',1880,{role:'archer'})],[unit('enemy',2600,{team:1})],[],m);
 assert.ok(action.axis<0);
 assert.equal(action.hit,undefined);
 assert.equal(m.rideMode,null);
});
test('both teams keep a safe screen instead of riding away from allies',()=>{
 const {run}=battle(),p=rider(2660,{team:1,face:-1}),m=mind();
 const action=run(p,[p,unit('knight',3000,{team:1})],[],[],m);
 assert.ok(action.axis>0);
});
test('supported and close-contact cavalry still move to engage',()=>{
 const {run}=battle(),p=rider(2130);
 const attack=run(p,[p,unit('knight',2050)],[unit('enemy',2470,{team:1})],[],mind());
 assert.equal(attack.axis,1);
 const defend=run(p,[p,unit('knight',1810)],[unit('enemy',2280,{team:1})],[],mind());
 assert.equal(defend.axis,1);
 assert.equal(defend.hit,true);
});
test('a genuinely lone cavalry unit can ride, with no fictitious rally anchor',()=>{
 const {run}=battle(),p=rider(2130);
 assert.ok(run(p,[p],[],[],mind()).axis>0);
 assert.equal(mountedFormation(p,[p,unit('dragon',1900,{unit:'dragon'})],null,1,mind(),500),null);
});
test('a stalled, reachable anchor releases after a bounded wait',()=>{
 const p=rider(2130),ally=unit('knight',1830),m=mind();
 assert.ok(mountedFormation(p,[p,ally],null,1,m,500));
 assert.equal(mountedFormation(p,[p,ally],null,1,m,645),null);
 assert.ok(m.rideAssemblyCooldown>645);
});
