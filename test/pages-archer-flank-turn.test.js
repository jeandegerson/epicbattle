'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),source=fs.readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
const {run}=require('../bench/archer-flank-encounter.cjs');
for(const team of [0,1]){
 test('a drawn bow is lowered before turning toward a newly exposed flank, side '+team,()=>{
  for(const shape of ['vanish','cross'])for(const seed of [87,26103,34804]){
   const r=run(source,team,shape,seed);
   assert.equal(r.twoAliveFace,1);
   assert.equal(r.shots[0][0],-1);
   assert.ok(r.firstBehind-r.lostAt<=50);
   assert.equal(r.turns,1);
  }
 });
 test('a valid front target keeps its shot even when a rear enemy is present, side '+team,()=>{
  const r=run(source,team,'stays',87);
  assert.deepEqual(r.shots.map(q=>q[0]),[1,-1]);
  assert.equal(r.shots[0][1],24);
  assert.equal(r.shots[1][1],88);
 });
}
