'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {CASES,createBattle,scenario}=require('../bench/ai-baseline.cjs');
const {read,summarize,compare}=require('../bench/ai-report.cjs');
const source=fs.readFileSync(path.join(__dirname,'../pages-battle-worker.js'),'utf8');
test('AI fixture is deterministic independently of wall clock and includes diagnostics',()=>{
 const play=()=>scenario(source,'bows',8701,1,840).result;
 const result=play();
 assert.deepEqual(play(),result);
 assert.equal(result.violations,0);
 assert.ok(result.recruited[1].archer>0);
 assert.ok(Object.keys(result.roles[0]).length);
 assert.ok(result.roles[1].archer.samples>0);
 assert.ok(result.peak>1);
});
test('mirrored fixtures each use real recruitment and one active special',()=>{
 for(const side of [0,1]){
  const r=scenario(source,'wizard',8701,side,20).result;
  assert.equal(r.recruited[1].wizard,1);
  assert.equal(r.recruited[1].knight,1);
  assert.equal(r.violations,0);
 }
 assert.ok(['axeman','knight','spearman','archer','cavalry','dragon','giant','wizard','crossbowman'].every(role=>Object.values(CASES).flat().includes(role)));
});
test('duplicate champions are rejected by Worker rules, not hidden by the harness',()=>{
 const b=createBattle(source,6),red={team:0,gold:300},blue={team:1,gold:240};
 b.commanders.set({},red);b.commanders.set({},blue);
 b.recruit(red,'wizard');b.recruit(red,'wizard');
 assert.equal(b.players.size,1);
 assert.equal(red.gold,150);
});
test('comparison only accepts matching fixtures on both map sides',()=>{
 const r=scenario(source,'giant',8701,0,18).result;
 const b=new Map([['fixture',r]]);
 assert.equal(summarize(b).matches,1);
 assert.equal(compare(b,b).verdicts.unchanged,1);
 assert.throws(()=>compare(b,new Map([['different',r]])),/same fixtures/);
});

test('pinned baseline covers all unit types and both sides for every fixture',()=>{
 const rows=read(path.join(__dirname,'../bench/baselines/utility-v0.3.37.jsonl'));
 const baseline=summarize(rows);
 assert.equal(baseline.matches,32);
 assert.equal(baseline.violations,0);
 assert.deepEqual(Object.keys(baseline.coverage).sort(),['archer','axeman','banner','cavalry','dragon','giant','knight','spearman','wizard']);
 for(const name of Object.keys(CASES).filter(n=>n!=='pivot70'&&n!=='screenedCrossbows'))for(const seed of [8701,17402])for(const side of [0,1])
  assert.ok(rows.has(JSON.stringify([name,seed,side])));
});
test('current baseline covers crossbows and both full-length fixtures',()=>{
 const rows=read(path.join(__dirname,'../bench/baselines/utility-v0.3.54.jsonl'));
 const baseline=summarize(rows);
 assert.equal(rows.size,40);
 assert.equal(baseline.violations,0);
 assert.ok(baseline.coverage.crossbowman>0&&baseline.coverage.banner>0);
 for(const name of Object.keys(CASES))for(const seed of [8701,17402])for(const side of [0,1]){
  const r=rows.get(JSON.stringify([name,seed,side]));
  assert.equal(r?.maxTicks,['pivot70','screenedCrossbows'].includes(name)?9300:3900);
 }
});
test('crossbows generate bolt counts rather than ordinary bow releases',()=>{
 const r=scenario(source,'screenedCrossbows',8701,0,1500).result;
 assert.ok(r.recruited[1].crossbowman>0&&r.bolts[1]>0);
 assert.equal(r.shots[1],0);
});
