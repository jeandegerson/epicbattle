'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
const {run}=require('../bench/rear-reserve-return.cjs');
for(const team of [0,1]){
 test('reserve stops pursuing on the tick the intruder withdraws, side '+team,()=>{
  for(const seed of [87,17402,34804]){
   const r=run(source,team,'flees',seed);
   assert.equal(r.firstGuard,5);
   assert.equal(r.lastGuard,12);
   assert.equal(r.ordersAfter,0);
   assert.ok(r.at46>95);
  }
 });
 test('a second live threat or continuing pressure does not prematurely clear the escort, side '+team,()=>{
  const second=run(source,team,'second-threat',87),pressing=run(source,team,'presses',87);
  assert.ok(second.ordersAfter>0);
  assert.ok(pressing.lastGuard>12);
 });
}
