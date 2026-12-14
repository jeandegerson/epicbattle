'use strict';
const fs=require('node:fs'),path=require('node:path'),{test}=require('node:test'),assert=require('node:assert/strict');
const {outcome,run}=require('../scripts/equal-gold-battles.cjs');
test('a castle capture takes precedence over survivor counts; elapsed bouts are distinct',()=>{
 assert.deepEqual(outcome(1,[6,1]),{winner:1,reason:'castle'});
 assert.deepEqual(outcome(0,[3,4]),{winner:0,reason:'castle'});
 assert.deepEqual(outcome(null,[4,0]),{winner:0,reason:'elimination'});
 assert.deepEqual(outcome(null,[0,0]),{winner:-1,reason:'double-elimination'});
 assert.deepEqual(outcome(null,[2,3]),{winner:-1,reason:'timeout'});
});
test('both-alive castle victory is counted in the real Pages Worker',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../pages-battle-worker.js'),'utf8');
 const r=run(Array(8).fill('archer'),['dragon'],100,source);
 assert.ok(r.count[0]>0&&r.count[1]>0,JSON.stringify(r));
 assert.equal(r.reason,'castle');
 assert.equal(r.winner,0);
});
