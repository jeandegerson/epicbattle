'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../ranged-motion');
const at=(bolt,t,gallery=false)=>M.sample({},bolt,t*(bolt?2.4:.8),bolt?2.4:.8,-.17,-1,gallery);
test('crossbow lowers, spans, carries a bolt and raises again within the existing cooldown',()=>{
 const shot=at(true,0),lowered=at(true,.35),drawn=at(true,.52),carried=at(true,.74),seated=at(true,.92);
 assert.ok(lowered.y>shot.y+20);
 assert.ok(lowered.hx>drawn.hx+14);
 assert.ok(carried.carry&&!carried.seated&&seated.seated);
 assert.ok(seated.y<lowered.y-14);
 assert.equal(at(true,1).seated,true);
});
test('archer reaches back and then brings the arrow forward before nocking',()=>{
 const reach=at(false,.43),held=at(false,.53),nocked=at(false,.87);
 assert.ok(reach.hx<-14&&reach.hy<-53);
 assert.ok(held.carry&&nocked.seated);
 assert.equal(at(false,1).angle,-.17);
});
test('both field and tower poses stay finite throughout every cooldown',()=>{
 for(const bolt of [false,true])for(const gallery of [false,true]){
  let prev;
  for(let i=0;i<=1000;i++){
   const q=at(bolt,i/1000,gallery);
   assert.ok([q.x,q.y,q.hx,q.hy,q.angle].every(Number.isFinite));
   if(prev)assert.ok(Math.hypot(q.x-prev.x,q.y-prev.y)<4);
   prev=q;
  }
 }
});

test('hand and weapon pass through key poses without a snap or an artificial stop',()=>{
 for(const bolt of [false,true])for(const gallery of [false,true]){
  const total=bolt?2.4:.8;
  const f=t=>M.sample({},bolt,t*total,total,-.28,-1,gallery);
  for(const key of ['x','y','angle','hx','hy']){
   for(let i=1;i<1000;i++){
    const t=i/1000,eps=.00001;
    const l=f(t-eps)[key],m=f(t)[key],r=f(t+eps)[key];
    assert.ok(Math.abs((r-m)-(m-l))<.006,key+' near '+t);
   }
  }
  const v=(t,key)=>(f(t+.00001)[key]-f(t-.00001)[key])/.00002;
  assert.ok(Math.abs(v(bolt?.80:.68,'y'))>7,'weapon is still moving through this key');
  for(const key of ['x','y','angle','hx','hy'])assert.ok(Math.abs(f(.99999)[key]-f(1)[key])<.04);
 }
});
