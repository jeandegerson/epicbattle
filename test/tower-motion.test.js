'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../tower-motion');
test('there is no frame with two copies of a travelling ranged unit',()=>{
 for(const [exit,sequence] of [[false,['door','inside','gallery']],[true,['gallery','inside','door']]]){
  const duration=exit?M.EXIT:M.ENTRY,phases=[];
  for(let t=0;t<duration;t+=.1){
   const p=M.pose(exit,t);
   if(phases.at(-1)!==p.phase)phases.push(p.phase);
   assert.ok(p.alpha===undefined||p.alpha>=0&&p.alpha<=1);
  }
  assert.deepEqual(phases,sequence);
  assert.equal(M.pose(exit,-1),null);
  assert.equal(M.pose(exit,duration),null);
 }
});
test('doorway follows the original Melun tower sizes and mirrors by side',()=>{
 for(const [height,width] of [[290,146],[302,152],[318,161]]){
  const a=M.door({x:1000,team:0},width,height),b=M.door({x:1000,team:1},width,height);
  assert.equal(a.x+b.x,2000);
  assert.ok(a.x>1000&&b.x<1000);
  assert.equal(a.width,b.width);
  assert.ok(a.height>50&&a.width<31);
 }
});
test('walking joins the doorstep and final field position, without overshoot',()=>{
 const samples=Array.from({length:131},(_,i)=>M.pose(true,13+i*.1)).filter(Boolean);
 const xs=samples.map(a=>M.walk(500,553,a.travel,a.step).x);
 assert.equal(xs[0],500);
 assert.ok(xs.at(-1)>552.9);
 assert.ok(xs.every((x,i)=>i===0||x>=xs[i-1]&&x<=553));
});
