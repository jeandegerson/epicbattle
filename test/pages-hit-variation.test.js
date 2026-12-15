'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../pages-battle-worker.js'),'utf8');
function game(){
 let crit=.5,spread=.5,critCalls=0,spreadCalls=0,id=0;
 const realm=vm.createContext({self:{setInterval(){},postMessage(){}},Date:{now:()=>100000},
  crypto:{randomUUID:()=>String(++id)},crit:()=>{critCalls++;return crit;},spread:()=>{spreadCalls++;return spread;}});
 vm.runInContext(source+'\ncriticalRoll=crit;damageVariationRoll=spread;globalThis.api={players,resolveArrowImpact,wounds,weaponDamage};',realm);
 return {...realm.api,rolls(c,s){crit=c;spread=s;},calls:()=>[critCalls,spreadCalls]};
}
test('ordinary hits are centered around base damage, including honor',()=>{
 const a=game();
 for(const [base,rank,expected] of [[42,0,[38,42,46]],[25,3,[27,30,33]],[9,0,[9,9,9]]]){
  for(const [i,roll] of [0,.5,.99999].entries()){
   a.rolls(.06,roll);
   const hit=a.weaponDamage(base,rank,true);
   assert.equal(hit.damage,expected[i]);assert.equal(hit.critical,false);
  }
 }
 // Every integer outcome has the same interval, with mean exactly 42.
 const results=new Set();let total=0;
 for(let i=0;i<900;i++){
  a.rolls(.6,(i+.5)/900);
  const n=a.weaponDamage(42,0,true).damage;
  total+=n;results.add(n);
 }
 assert.equal(results.size,9);
 assert.equal(total/900,42);
});
test('a guard rolls neither crit nor spread; field bolt crits respect reduced power',()=>{
 const a=game();
 a.rolls(0,.99);
 assert.deepEqual({...a.weaponDamage(42,3,false,1)},{damage:42,critical:false});
 assert.deepEqual(a.calls(),[0,0]);
 assert.deepEqual({...a.weaponDamage(42,0,true,1)},{damage:68,critical:true});
 assert.deepEqual({...a.weaponDamage(29,0,true,29/42)},{damage:47,critical:true});
 assert.deepEqual({...a.weaponDamage(42,0,true)},{damage:59,critical:true});
 assert.deepEqual(a.calls(),[3,0]);
});
function fire(a,{crit,spread=.5,shield=false,fieldBolt=true}){
 const victim={id:'target',x:100,y:60,hp:68,st:100,face:1,chosen:true,team:1,
  role:shield?'knight':'archer',unit:shield?'knight':'archer',vy:0,knock:0,block:shield};
 a.players.set(victim.id,victim);
 a.rolls(crit,spread);
 const hit=a.resolveArrowImpact({owner:'bow',team:0,x:60,y:99,vx:-1000,vy:0,damage:42,honor:0,bolt:true,fieldBolt},160,99);
 assert.equal(hit,true);
 return victim;
}
test('authoritative contact: only the field bolt critical can one-shot a healthy archer',()=>{
 const a=game();
 const regular=fire(a,{crit:.06,spread:.999});
 assert.deepEqual([regular.hp,a.wounds.at(-1).critical],[22,undefined]);
 const critical=fire(a,{crit:.059});
 assert.deepEqual([critical.hp,Number(critical.dead)>0,a.wounds.at(-1).critical],[0,true,true]);
 const tower=fire(a,{crit:0,fieldBolt:false});
 assert.deepEqual([tower.hp,a.wounds.at(-1).critical],[9,true]);
 const armed=fire(a,{crit:0,shield:true});
 assert.deepEqual([armed.hp,a.wounds.at(-1).critical],[55,undefined]);
 assert.deepEqual(a.calls(),[3,1]);
});
