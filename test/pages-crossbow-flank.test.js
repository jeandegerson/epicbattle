'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const source=require('node:fs').readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
const {run}=require('../bench/crossbow-flank-encounter.cjs');
for(const team of [0,1]){
 test('a crossbowman acquires the real rear threat without shooting into the old direction, side '+team,()=>{
  for(const seed of [87,26103,34804])for(const situation of ['vanish','cross']){
   const r=run(source,team,situation,seed);
   assert.equal(r.twoAliveFace,1);
   assert.equal(r.turns,1);
   assert.equal(r.shots[0][0],-1);
   assert.ok(r.firstBehind-r.lostAt<=22);
  }
 });
 test('a crossbowman already drawing on a valid front target does not get distracted by a rear contact, side '+team,()=>{
  const r=run(source,team,'stays',87);
  assert.equal(r.turns,0);
  assert.deepEqual(r.shots.map(q=>q[0]),[1,1]);
  assert.ok(r.hps[0]<r.hps[1]);
 });
}
