'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const source=html.split('// BEGIN ARENA MOTION')[1].split('// END ARENA MOTION')[0];
const create=vm.runInNewContext(source+'\ncreateArenaMotion');
const STEP=1000/30, floor=x=>55+Math.max(0,x-120)*.14;
const pilot=(x=120,attrs={})=>({id:'me',x,y:floor(x),vx:0,vy:0,phase:0,grounded:true,role:'knight',...attrs});

test('walking starts immediately without writing server coordinates, and reconciles without reversing stride',()=>{
 const m=create(floor), p=pilot(), v={...p};m.feed(240,[p],100);
 const x=[];
 for(let j=0;j<18;j++){
  const now=100+j*STEP/2;
  if(j%2===0)m.send({axis:1},now);
  const target=m.local(p,v,{axis:1},[p],STEP/2000,now);
  Object.assign(v,target);x.push(v.x);
 }
 assert(x[0]>p.x);
 assert(x.every((q,i)=>i===0||q>=x[i-1]));
 assert(x.at(-1)-p.x<92);
 assert.equal(p.x,120);
 assert.equal(v.y,floor(v.x));
});

test('local prediction yields at obstacles, damage, complex actions, and stale state',()=>{
 const m=create(floor),p=pilot(),v={...p};
 m.feed(1,[p],100);
 assert.equal(m.local(p,v,{axis:1},[p,pilot(151,{id:'other'})],1/60,110),null);
 for(const field of ['hit','block','crouch','jump','mount','pass'])assert.equal(m.local(p,v,{axis:1,[field]:true},[p],1/60,110),null);
 assert.equal(m.local(p,v,{axis:1},[pilot(110,{id:'other'})],1/60,110),null);
 assert.equal(m.local({...p,stagger:.2},v,{axis:1},[],1/60,110),null);
 assert.equal(m.local(p,v,{axis:1},[],1/60,450),null);
 const cliff=create(x=>x>130?150:55);cliff.feed(1,[p],100);
 assert.equal(cliff.local(p,v,{axis:1},[p],1/60,110),null);
});

test('screen motion coasts through a 210 ms packet gap without changing gameplay state',()=>{
 const m=create(floor);let current;
 const actor=t=>pilot(120+9*t,{id:'peer',vx:270,phase:9*t/19});
 const feed=j=>{current=actor(j);m.feed(j,[current],100+j*STEP)};
 for(let i=0;i<11;i++)feed(i);
 let prev=null,old=actor(9).x,newMin=Infinity,oldMin=Infinity;
 for(let at=100+10*STEP;at<=100+10*STEP+210;at+=STEP/2){
  const draw=m.remote(current,m.cursor(at));
  const oldX=old+(current.x-old)*(1-Math.exp(-(STEP/2000)*20));
  if(prev!==null){newMin=Math.min(newMin,draw.x-prev);oldMin=Math.min(oldMin,oldX-old)}
  prev=draw.x;old=oldX;
  assert.equal(draw.y,floor(draw.x));
 }
 assert(newMin>2, 'coasting should not collapse to a near-stop at 210 ms');
 assert(oldMin<.2);
 assert.equal(current.x,210);
 assert.equal(m.remote({...current,dead:2},m.cursor(1000)),null);
});

test('a burst cannot rewind presentation time; missing updates have a bounded coast',()=>{
 const m=create(floor), a=pilot(120,{id:'remote',vx:270});
 assert.equal(m.cursor(500),-Infinity);
 m.feed(30,[a],1000);
 const initial=m.cursor(1210);
 for(let i=31;i<=36;i++)m.feed(i,[pilot(120+(i-30)*9,{id:'remote',vx:270})],1210);
 assert(m.cursor(1210)>=initial);
 const b=pilot(174,{id:'remote',vx:270});
 const capped=m.remote(b,m.cursor(1650));
 assert(capped.x<=b.x+45);
 assert.equal(capped.vx,0);
 m.reset();assert.equal(m.remote(b,m.cursor(35000)),null);
});
