'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {suite}=require('../bench/crossbow-balance.cjs');
const a=suite();
test('foot crossbows march slower than bows and spears, and slow further while reloading',()=>{
 assert.equal(a.speed('crossbowman'),265);
 assert.ok(a.speed('crossbowman')<a.speed('knight'));
 assert.ok(a.speed('crossbowman')<a.speed('spearman'));
 assert.ok(a.speed('crossbowman')<a.speed('archer'));
 assert.equal(a.speed('crossbowman',true),150);
});
test('five crossbows and eight bows fit the same budget and both lines can win',()=>{
 assert.equal(5*a.prices.crossbowman,8*a.prices.archer);
 const wins=[0,0,0];
 for(const seed of [700,737,774,811,848,885,922,959,990,1027,1064,1101,1138,1175])for(const swap of [false,true])
  wins[a.bout('CCCCC','AAAAAAAA',seed,swap).winner]++;
 assert.ok(wins[0]>=3&&wins[1]>=3,JSON.stringify(wins));
});
