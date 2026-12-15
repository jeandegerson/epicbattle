'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
const {run}=require('../bench/rear-guard-encounter.cjs');
for(const team of [0,1]){
 test('one reserve promptly turns to meet a real threat behind the archers, side '+team,()=>{
  for(const seed of [87,17402,34804]){
   const r=run(source,team,'pursuit',seed);
   assert.equal(r.firstGuard,5);
   assert.ok(r.firstTurn<=10);
   assert.equal(r.marked,0,'no front soldier receives the rear order');
   assert.ok(r.rearHP<100,'the reserve commits to the fight with the attacker');
  }
 });
 test('thin ranks, idle enemies and a simultaneous cavalry charge do not call the reserve, side '+team,()=>{
  for(const fixture of ['thin','idle','cavalry']){
   const r=run(source,team,fixture,87);
   assert.equal(r.firstGuard,null,fixture);
   assert.equal(r.marked,0,fixture);
  }
 });
}
