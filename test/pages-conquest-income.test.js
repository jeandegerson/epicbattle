'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
function game(){
 let id=0;
 const e=vm.runInNewContext(source+
  '\ndamageVariationRoll=()=>.5;({commanders,cpuKey,players,goldIncomeAt,currentGoldIncome,conquestTick,resetConquest,recruit,nextEnemyWatch,watchHit})',
  {self:{postMessage(){},setInterval(){}},crypto:{randomUUID:()=>String(++id)}});
 return e;
}
test('both armies earn the same faster income, with no gold from towers or a waiting lobby',()=>{
 const a=game(),red={team:0,gold:240},blue={team:1,gold:240};
 for(let i=0;i<20;i++)a.conquestTick();
 a.commanders.set({},red);
 for(let i=0;i<60;i++)a.conquestTick();
 assert.equal(red.gold,240);
 a.commanders.set({},blue);
 let n=0;
 for(const [seconds,earned,rate] of [[10,30,3],[60,180,4],[120,420,5],[180,720,5],[300,1320,6],[310,1380,6]]){
  while(n<seconds*30){a.conquestTick();n++;}
  assert.equal(a.currentGoldIncome(),rate);
  for(const c of [red,blue])assert.ok(Math.abs(c.gold-240-earned)<1e-7);
  if(seconds===60){
   const prior=[red.gold,blue.gold];
   for(const c of [red,blue])assert.ok(a.watchHit(a.nextEnemyWatch(c.team),9999,c.team));
   assert.deepEqual([red.gold,blue.gold],prior);
  }
 }
 a.resetConquest();assert.equal(a.currentGoldIncome(),3);
 assert.deepEqual([red.gold,blue.gold],[240,240]);
});
test('a knight can be recruited from an empty purse after ten active seconds',()=>{
 const a=game(),red={team:0,gold:0},cpu={team:1,gold:0,think:Infinity};
 a.commanders.set({},red);a.commanders.set(a.cpuKey,cpu);
 for(let i=0;i<299;i++)a.conquestTick();
 a.recruit(red,'knight');assert.equal(a.players.size,0);
 a.conquestTick();
 assert.ok(Math.abs(red.gold-30)<1e-8);
 assert.equal(red.gold,cpu.gold);
 a.recruit(red,'knight');assert.equal(a.players.size,1);
 assert.ok(Math.abs(red.gold)<1e-8);
});
