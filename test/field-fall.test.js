'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const F=require('../field-fall');
const p={x:500,y:60,face:1,dead:3,grounded:false,fallV:250,vy:0,impactDir:1,impactStrength:.65};
const shapes=[()=>60,x=>60+(x-500)*.18,x=>60-(x-500)*.18,x=>75-Math.min(30,Math.abs(x-520)*.35)];
test('same hit produces the same terrain-aware body at 30, 60 and 120 Hz',()=>{
 for(const f of shapes){
  const at=fps=>{const s=F.snap(p,null,0);for(let i=0;i<fps;i++)F.tick(s,p,f,1/fps);return s.nodes;};
  assert.deepEqual(at(30),at(60));
  assert.deepEqual(at(120),at(60));
  assert.ok(at(60).every(v=>v.y>=f(v.x)+v.r-.001));
 }
});
test('the world-space stance and horizontal hit both survive the handoff',()=>{
 const pose=F.capture(p,20,1,1,1,0,0,0);
 for(let i=0;i<11;i++)F.point(pose,i,i-3,i-42);
 const impact=F.snap(p,pose,21),gentle=F.snap({...p,fallV:15},pose,21);
 assert.equal(impact.nodes[4].x,501);
 assert.equal(impact.nodes[4].y,98);
 assert.ok(impact.nodes[0].x-impact.nodes[0].px>gentle.nodes[0].x-gentle.nodes[0].px+2);
 assert.notEqual(F.snap(p,pose,500).nodes[4].x,impact.nodes[4].x,'stale poses do not teleport the body');
});
test('a dropped fighter keeps a ground contact as it recovers and releases the rig',()=>{
 const slope=x=>60+(x-500)*.25;
 const q={...p,dead:0,grounded:true,down:.9};
 const rig=F.snap(q,null,0);
 for(let i=0;i<24;i++)assert.ok(F.tick(rig,q,slope,1/60));
 q.down=.18;
 const oldHip=rig.nodes[0].y;
 for(let i=0;i<10;i++){
  assert.ok(F.tick(rig,q,slope,1/60));
  assert.ok(rig.nodes.every(n=>n.y>=slope(n.x)+n.r-.01));
 }
 assert.ok(rig.nodes[0].y>oldHip);
 for(let i=0;i<15;i++)F.tick(rig,q,slope,1/60);
 assert.equal(F.tick(rig,q,slope,1/60),false);
});
test('settled corpses stop spending physics passes',()=>{
 const rig=F.snap(p,null,0);
 for(let i=0;i<130;i++)F.tick(rig,p,shapes[0],1/60);
 assert.equal(rig.frozen,true);
 const settled=JSON.stringify(rig.nodes);
 F.tick(rig,p,shapes[0],.09);
 assert.equal(JSON.stringify(rig.nodes),settled);
});

function windSample(face=1){
 const S=require('../spell-motion'),wind=S.start('crossbow-test',518,-154,face);
 let sample;
 for(let frame=0;frame<=46;frame++){
  const now=frame*1000/60;
  const p={x:500+29*Math.sin(frame/12),y:151+8*Math.cos(frame/7),face};
  S.update(wind,1/60,{x:p.x,y:-p.y,face,caught:true,spin:Math.sin(frame/9)},x=>-shapes[1](x));
  sample=F.windPose(wind,p,now);
 }
 return {wind,sample};
}
test('tornado release preserves the exact last painted joints and angular momentum',()=>{
 for(const face of [-1,1]){
  const {sample}=windSample(face);
  const q=Object.freeze({...p,x:sample.rootX,y:sample.rootY,face,dead:0,down:1.5,downDir:face});
  const rig=F.fromWind(q,sample,sample.last+17);
  assert.equal(rig.face,face);
  assert.deepEqual(rig.nodes.map(v=>[v.x,v.y]),sample.nodes.map(v=>[v.x,v.y]));
  const vx=rig.nodes.map(v=>(v.x-v.px)/F.STEP);
  assert.ok(Math.max(...vx)-Math.min(...vx)>30,'limbs keep independently moving');
  assert.ok(Math.sign(vx[0])===face,'hips follow the release, not the old orbit');
  assert.equal(F.fromWind(q,sample,sample.last+210),null);
  assert.equal(F.fromWind({...q,x:q.x+120},sample,sample.last+17),null);
 }
});
test('tornado casualties and survivors meet flat ground, both slopes and a crest',()=>{
 for(const floor of shapes){
  const {sample}=windSample();
  const body={...p,x:sample.rootX,y:sample.rootY,dead:0,down:1.5,downDir:1};
  for(const dead of [0,3]){
   const q={...body,dead};
   const land=fps=>{
    const rig=F.fromWind(q,sample,sample.last+17);
    for(let i=0;i<fps;i++)F.tick(rig,q,floor,1/fps);
    assert.ok(rig.grounded);
    assert.ok(rig.nodes.every(n=>n.y>=floor(n.x)+n.r-.001));
    return rig;
   };
   const rig=land(60);
   assert.deepEqual(land(30).nodes,rig.nodes);
   assert.deepEqual(land(120).nodes,rig.nodes);
   if(dead){
    for(let i=0;i<80;i++)F.tick(rig,q,floor,1/60);
    assert.ok(rig.frozen);
   }else{
    q.grounded=true;q.down=.18;
    for(let i=0;i<12;i++)assert.ok(F.tick(rig,q,floor,1/60));
    assert.ok(rig.nodes.every(n=>n.y>=floor(n.x)+n.r-.001));
    for(let i=0;i<10;i++)F.tick(rig,q,floor,1/60);
    assert.equal(F.tick(rig,q,floor,1/60),false);
   }
  }
 }
});
