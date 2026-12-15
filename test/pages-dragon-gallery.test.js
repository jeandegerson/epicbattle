'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {encounter}=require('../bench/dragon-gallery.cjs');
const source=fs.readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
const hitsOn=(r,pass)=>r.events.filter(e=>e.pass===pass).flatMap(e=>e.hits);
for(const team of [0,1]){
 test('one breath can burn both watchtower defenders on flat ground, side '+team,()=>{
  const r=encounter(source,{team,kind:'watch'});
  assert.equal(hitsOn(r,1).length,2);
  assert.deepEqual(r.hp,[0,0]);
  assert.equal(r.gate,360);
  assert.deepEqual(r.otherCastleHP,[68,68,68]);
  assert.ok(r.noEarlyHit);
 });
 test('the dragon aims at the near castle gallery instead of the shut gate, side '+team,()=>{
  for(const slope of [-.14,0,.14]){
   const r=encounter(source,{team,kind:'castle',slope});
   assert.ok(hitsOn(r,1).length>=2,JSON.stringify(r));
   if(!slope)assert.equal(hitsOn(r,1).length,3);
   assert.deepEqual(r.hp,[0,0,0]);
   assert.equal(r.gate,360);
   assert.deepEqual(r.otherCastleHP,[68,68,68]);
   assert.ok(r.noEarlyHit);
  }
 });
 test('after the gate opens the inner gallery is reachable, side '+team,()=>{
  const r=encounter(source,{team,kind:'inner'});
  assert.equal(hitsOn(r,1).length,3);
  assert.deepEqual(r.hp,[0,0,0]);
 });
}
test('low rolls and recruited defenders can survive a breath; multiple pulses do not double-hit',()=>{
 const r=encounter(source,{kind:'castle',recruit:true,roll:0});
 const first=hitsOn(r,1);
 assert.equal(first.length,3);
 assert.ok(Math.abs(first.find(h=>h[1]===80)[2]-18.8)<1e-8);
 assert.ok(first.every(h=>h[2]>0&&Math.abs(h[1]-h[2]-61.2)<1e-8));
 const ids=r.events.flatMap(e=>e.hits.map(h=>e.pass+':'+h[0]));
 assert.equal(new Set(ids).size,ids.length);
 assert.deepEqual(r.hp,[0,0,0]);
});
