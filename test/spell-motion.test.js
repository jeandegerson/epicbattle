'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {start,update,lightning,links}=require('../spell-motion');
const floor=x=>100+x*.13;
test('the tumble bends independent elbows and knees without stretching the cutouts',()=>{
 const rig=start('archer-11',20,0,1);
 let spanLo=1,spanHi=-1,turned=0;
 for(let i=0;i<112;i++){
  const x=20+48*Math.sin(i/10),y=32+17*Math.cos(i/11);
  update(rig,1/60,{x,y,face:1,caught:true,spin:Math.sin(i/10)},floor);
  for(const [a,b,L] of links){
   const A=rig.nodes[a],B=rig.nodes[b];
   assert.ok(Math.abs(Math.hypot(A.x-B.x,A.y-B.y)-L)<6);
  }
  const [shoulder,elbow,hand]=rig.nodes.slice(3,6);
  const u=[elbow.x-shoulder.x,elbow.y-shoulder.y], v=[hand.x-elbow.x,hand.y-elbow.y];
  const dot=(u[0]*v[0]+u[1]*v[1])/(Math.hypot(...u)*Math.hypot(...v));
  spanLo=Math.min(spanLo,dot);spanHi=Math.max(spanHi,dot);turned=Math.max(turned,Math.abs(rig.tilt));
 }
 assert.ok(spanHi-spanLo>.55,`limb flex range ${spanHi-spanLo}`);
 assert.ok(turned>2.5);
});
test('released bodies keep their pose and settle without appendages crossing sloped terrain',()=>{
 const rig=start('rider-41',90,-1,-1);
 for(let i=0;i<105;i++)update(rig,1/60,{x:90+i*.4,y:35,face:-1,caught:true,spin:.64},floor);
 const before=rig.nodes[8].x,theta=rig.tilt;
 for(let i=0;i<82;i++){
  const x=132+i*.08,y=Math.min(floor(x),35+i*2);
  update(rig,i%3===0?.027:1/60,{x,y,face:-1,dir:-1,caught:false,down:1.5-i/90},floor);
  if(i===0){assert.ok(Math.abs(rig.nodes[8].x-before)<18);assert.ok(Math.abs(rig.tilt-theta)<.38);}
  for(const j of [2,4,5,7,8,10,11,13,14,15,16])assert.ok(rig.nodes[j].y<=floor(rig.nodes[j].x));
 }
 assert.ok(rig.release>1.4);
});
test('lightning is one decaying pulse; reduced motion disables the field wash',()=>{
 let last=lightning(0);
 assert.ok(last.halo>.7&&last.wash>.25&&last.core>.95);
 for(let t=.02;t<=.54;t+=.02){const l=lightning(t);for(const k of ['halo','wash','core'])assert.ok(l[k]<=last[k]);last=l;}
 assert.deepEqual(lightning(.54),{core:0,halo:0,wash:0});
 assert.equal(lightning(0,true).wash,0);assert.ok(lightning(0,true).halo<.2);
});
