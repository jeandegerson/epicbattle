'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {encounter}=require('../bench/dragon-screened-archers.cjs');
const source=fs.readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
for(const team of [0,1]){
 test('a dragon commits to an approach against screened archers, on slopes and both sides: '+team,()=>{
  for(const gap of [125,165,245,350])for(const slope of [-.14,0,.14]){
   const r=encounter(source,{team,gap,slope});
   assert.ok(r.first>0&&r.first<140,JSON.stringify(r));
   assert.ok(r.firstVolley.length>=3);
   const firstApproach=r.starts.find(row=>row[3]);
   assert.ok(firstApproach);
   assert.equal(firstApproach[1],(team===0?1:-1)*(gap>=245?1:-1));
   assert.ok(Math.abs(r.first-firstApproach[0]-18)<=2,'normal windup and release pulse still apply');
   assert.equal(r.gate,360);
  }
 });
 test('moving clump can be hit under real incoming projectiles without immunity: '+team,()=>{
  for(const slope of [-.14,.14]){
   const r=encounter(source,{team,gap:165,slope,moving:true,pressured:true});
   assert.ok(r.first>0&&r.first<150,JSON.stringify(r));
   assert.ok(r.firstVolley.length>=3&&r.dragonHP>0&&r.dragonHP<285);
  }
 });
}
test('a small threat, a closed castle gate or low dragon health does not start a bypass',()=>{
 for(const opts of [{number:2},{closed:true},{wounded:true}]){
  const r=encounter(source,opts);
  assert.ok(r.starts.every(row=>!row[3]));
  assert.equal(r.first,null);
  assert.equal(r.gate,360);
 }
});
