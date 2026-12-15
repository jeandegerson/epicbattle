'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const source=require('node:fs').readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
function setup(team){
 let id=0;
 const a=vm.runInNewContext(source+`
 floorAt=()=>0;damageVariationRoll=()=>.5;criticalRoll=()=>.5;battleTick=410;
 ({players,commanders,recruit,resolveArrowImpact,spearDeflectionSucceeds})
 `,{self:{setInterval(){},postMessage(){}},Date:{now:()=>40000},crypto:{randomUUID:()=>String(++id)}});
 const dir=team===0?1:-1,own={team,gold:800},foe={team:1-team,gold:800};
 a.commanders.set({},own);a.commanders.set({},foe);
 function add(role){
  a.recruit(own,role);const p=[...a.players.values()].at(-1);
  Object.assign(p,{x:2250,y:0,grounded:true,inv:0,face:dir,shieldAngle:dir>0?0:Math.PI,block:false});
  return p;
 }
 function missile(p,bolt,success){
  const shot={owner:'archer',team:1-team,x:p.x-dir*18,y:p.y+40,vx:-dir*850,vy:0,
   damage:bolt?42:18,life:2,honor:0,...(bolt?{bolt:true,fieldBolt:true}:{})};
  for(let i=0;i<200;i++){
   shot.id='shot-'+i;
   if(success===undefined||a.spearDeflectionSucceeds(p,shot)===success)return shot;
  }
  throw Error('No ID satisfied the test');
 }
 function fire(p,shot){
  assert.equal(a.resolveArrowImpact(shot,p.x+dir*74,p.y+40),true);
 }
 return {...a,add,fire,missile};
}
for(const team of [0,1])for(const bolt of [false,true]){
 test(`spear can deflect or miss a ${bolt?'bolt':'shot'}; shield still absorbs more, team ${team}`,()=>{
  const a=setup(team),spear=a.add('spearman'),hp=spear.hp;
  Object.assign(spear,{axeParryHeight:40,axeParryUntil:417});
  const catchable=a.missile(spear,bolt,true),miss=a.missile(spear,bolt,false);
  for(let i=0;i<6;i++)assert.equal(a.spearDeflectionSucceeds(spear,miss),false);
  a.fire(spear,catchable);
  assert.equal(spear.hp,hp);assert.equal(spear.axeParryUsed,true);
  spear.axeParryUsed=false;
  a.fire(spear,miss);
  assert.equal(spear.hp,hp-(bolt?42:18));assert.equal(spear.axeParryUsed,false);
  a.players.clear();
  const knight=a.add('knight'),knightHp=knight.hp;knight.block=true;
  a.fire(knight,a.missile(knight,bolt,false));
  assert.equal(knight.hp,knightHp-(bolt?13:0));
  assert.equal(knight.hitZone,'shield');
 });
}
test('axe technique is unchanged, and the spear roll is stable and favors arrows over bolts',()=>{
 const a=setup(0),axe=a.add('axeman'),hp=axe.hp;
 Object.assign(axe,{axeParryHeight:40,axeParryUntil:417});
 a.fire(axe,a.missile(axe,true,false));assert.equal(axe.hp,hp);
 let arrow=0,bolt=0;
 for(let i=0;i<10000;i++){
  const id='sim-'+i,d={id:'defender'};
  const catches=a.spearDeflectionSucceeds(d,{id});
  const catchesBolt=a.spearDeflectionSucceeds(d,{id,bolt:true});
  if(catches)arrow++;
  if(catchesBolt)bolt++;
  assert.ok(catches||!catchesBolt);
 }
 assert.ok(arrow>5000&&arrow<7400);
 assert.ok(bolt>2000&&bolt<4000);
 assert.ok(arrow-bolt>2200);
});
