'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../pages-battle-worker.js'),'utf8');
const nearly=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`got ${actual}, expected ${expected}`);
function game(){
 let crit=.5,spread=.5,critCalls=0,spreadCalls=0,id=0;
 const realm=vm.createContext({self:{setInterval(){},postMessage(){}},Date:{now:()=>100000},
  crypto:{randomUUID:()=>String(++id)},crit:()=>{critCalls++;return crit;},spread:()=>{spreadCalls++;return spread;}});
 vm.runInContext(source+'\ncriticalRoll=crit;damageVariationRoll=spread;globalThis.api={players,resolveArrowImpact,wounds,weaponDamage,varyDamage,applyDamage,hurtHorse,woundLooseHorse,watchHit,hurtGate,resolveGateStrikes,axeBatterShield,hitGarrison,outposts,castles,floorAt};',realm);
 return {...realm.api,rolls(c,s){crit=c;spread=s;},calls:()=>[critCalls,spreadCalls]};
}
function victim(shield=false){
 return {id:'target',x:100,y:60,hp:68,st:100,face:1,chosen:true,team:1,
  role:shield?'knight':'archer',unit:shield?'knight':'archer',vy:0,knock:0,block:shield};
}
function fire(a,{crit=.5,spread=.5,shield=false,fieldBolt=true,bolt=true}={}){
 const p=victim(shield);
 a.players.set(p.id,p);
 a.rolls(crit,spread);
 const hit=a.resolveArrowImpact({owner:'bow',team:0,x:60,y:99,vx:-1000,vy:0,damage:42,honor:0,bolt,fieldBolt},160,99);
 assert.equal(hit,true);
 return p;
}
test('every positive damage amount has a centered ten-percent roll, even a 1-point hit',()=>{
 const a=game();
 for(const base of [1,9,42,68,105]){
  for(const [i,roll] of [0,.5,.99999].entries()){
   a.rolls(.5,roll);nearly(a.varyDamage(base),base*[.9,1,1.1][i]);
  }
 }
 let total=0;const values=new Set();
 for(let i=0;i<201;i++){
  a.rolls(.5,(i+.5)/201);const n=a.varyDamage(42);total+=n;values.add(n);
 }
 assert.equal(values.size,201);nearly(total/201,42);
 const calls=a.calls()[1];assert.equal(a.varyDamage(0),0);assert.equal(a.calls()[1],calls);
});
test('normal and critical bolts roll once; a high field crit can kill a fresh archer',()=>{
 const a=game();
 const regular=fire(a,{crit:.06,spread:.999});
 nearly(regular.hp,68-46.2);assert.equal(a.wounds.at(-1).critical,undefined);
 const lowCrit=fire(a,{crit:.059,spread:0});
 nearly(lowCrit.hp,6.8);assert.equal(a.wounds.at(-1).critical,true);
 const highCrit=fire(a,{crit:.059,spread:.999});
 assert.equal(highCrit.hp,0);assert.ok(highCrit.dead>0);assert.equal(a.wounds.at(-1).critical,true);
 const tower=fire(a,{crit:0,fieldBolt:false,spread:0});
 nearly(tower.hp,68-59*.9);
 assert.deepEqual(a.calls(),[4,4]);
 a.rolls(0,.5);
 assert.equal(a.weaponDamage(29,0,true,29/42).damage,47,'mounted damage mitigation still reduces bolt crits');
});
test('full blocks do zero; crossbow chip and axe damage to a shield both vary',()=>{
 const a=game();
 assert.equal(fire(a,{shield:true,bolt:false,fieldBolt:false,crit:0,spread:.999}).hp,68);
 assert.deepEqual(a.calls(),[0,0]);
 const chip=fire(a,{shield:true,crit:0,spread:.999});
 nearly(chip.hp,68-13*1.1);assert.equal(a.wounds.at(-1).critical,undefined);
 assert.deepEqual(a.calls(),[0,1]);
 a.rolls(.5,0);
 a.axeBatterShield({role:'axeman',power:1},chip,true);
 nearly(chip.shieldHealth,100-42*.9);assert.deepEqual(a.calls(),[0,2]);
});
test('ability and garrison damage, mounted damage and siege damage all use the same margin',()=>{
 const a=game(),caster={id:'wizard',unit:'wizard',team:0,x:2300};
 a.rolls(.5,.999);
 const p={...victim(),hp:140};
 a.applyDamage(p,105,100,99,1,false,true,caster);nearly(p.hp,24.5);
 const watch=a.outposts.find(t=>t.team===1&&t.x===2950),garrison=watch.archers[0];
 assert.ok(a.hitGarrison(caster,garrison,38));nearly(garrison.hp,68-41.8);
 const horse={hp:100};a.hurtHorse(horse,44,1);nearly(horse.hp,51.6);
 const keep=a.castles[1];
 a.hurtGate(keep,29);nearly(keep.gate,328.1);
 a.watchHit(watch,3,0);nearly(watch.hp,watch.max-3.3);
 assert.deepEqual(a.calls(),[0,5]);
});
