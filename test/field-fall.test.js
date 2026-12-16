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
