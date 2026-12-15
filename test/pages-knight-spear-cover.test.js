'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const source=require('node:fs').readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
const {game}=require('../bench/shield-spear-encounter.cjs');
for(const team of [0,1]){
 test('a knight uses its real raised shield to intercept a bolt headed for a nearby spear, side '+team,()=>{
  for(const seed of [87,26103,34804]){
   const r=game(source,team,'normal',true,seed);
   assert.equal(r.covered,true);
   assert.equal(r.guarded,true);
   assert.equal(r.knightLoss,13);
   assert.equal(r.spearLoss,0);
  }
 });
 test('a knight can stop a reachable normal arrow at no health cost, side '+team,()=>{
  const r=game(source,team,'normal',false,87);
  assert.ok(r.covered&&r.guarded);
  assert.equal(r.knightLoss+r.spearLoss,0);
 });
 test('a charging horse, an unreachable projectile or a distant spear does not trigger escort guard, side '+team,()=>{
  for(const shape of ['charge','high','far']){
   const r=game(source,team,shape,true,87);
   assert.equal(r.covered,false,shape);
  }
 });
}
