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

function thrownSample(dir,floor,fps=60){
 let view,angle=0,flex=0;
 const x=500-dir*180;
 for(let i=0;i<=fps;i++){
  const t=i/fps,held=i<fps/2,flight=Math.max(0,t-.5);
  const p={x:x+dir*(held?0:455*flight),y:floor(x)+50+12*Math.min(1,2*t)+132*flight-515*flight**2,face:-dir,
   grabbedBy:held?'giant':null,vx:held?0:455*dir,downDir:dir};
  const next=F.throwPose(view,p,t*1000,floor);
  if(view&&i===fps/2)assert.ok(Math.abs(angle-next.angle)<.25,'no flip on release');
  if(held)assert.ok(Math.hypot(next.nodes[1].x-p.x,next.nodes[1].y-p.y-34)<8);
  assert.ok(next.nodes.every(n=>Number.isFinite(n.x)&&n.y>=floor(n.x)+n.r-1e-6));
  view=next;angle=view.angle;flex=view.flex;
 }
 assert.ok(Math.abs(angle)>1.9&&flex>.7,'fast throws rotate with independently flexed limbs');
 return view;
}
test('giant grip, release and slope landings retain pose and directional momentum',()=>{
 for(const floor of shapes)for(const dir of [-1,1]){
  const view=thrownSample(dir,floor);
  const p={x:view.rootX,y:floor(view.rootX),face:-dir,dead:0,down:.4,downDir:dir,grounded:true};
  assert.equal(F.fromThrow(p,view,1250),null);
  const land=fps=>{
   const rig=F.fromThrow(p,view,1015);
   assert.deepEqual(rig.nodes.map(({x,y})=>[x,y]),view.nodes.map(({x,y})=>[x,y]));
   assert.ok((rig.nodes[0].x-rig.nodes[0].px)*dir>2);
   for(let i=0;i<Math.floor(fps*.25);i++)F.tick(rig,p,floor,1/fps);
   assert.ok(rig.nodes.every(n=>n.y>=floor(n.x)+n.r-.001));
   return rig.nodes;
  };
  // Common quarter of a second to compare both frame rates.
  assert.deepEqual(land(60),land(120));
 }
});
test('a dropped captive does not spin like a full-speed throw',()=>{
 const floor=()=>0,p={x:200,y:75,face:1,vx:0};
 let rig=F.throwPose(null,{...p,grabbedBy:'giant'},0,floor);
 for(let i=1;i<=35;i++)rig=F.throwPose(rig,{...p,y:75-i},i*1000/60,floor);
 assert.ok(Math.abs(rig.angle)<.4);
});
test('authoritative footing does not straighten a thrown body before contact',()=>{
 const floor=()=>60,view=thrownSample(1,floor);
 const p={x:view.rootX,y:60,face:-1,dead:0,down:.20,downDir:1,grounded:true};
 const rig=F.fromThrow(p,view,1015);
 F.tick(rig,p,floor,1/60);
 assert.equal(rig.getUpFrom,undefined);
 for(let i=0;i<35;i++)F.tick(rig,p,floor,1/60);
 assert.ok(rig.getUpFrom);
});

function saddle(face,speed){
 const q={x:500,y:60,face,vx:speed,mounted:true};
 const horse={id:'mount',vx:speed,hp:160};
 return {q,horse,pose:F.ridePose(q,100,500,133,face,.2,horse,12,[21,-22],{elbowX:0,elbowY:-22,handX:-10,handY:-13})};
}
test('a horse going down carries the exact saddle pose and gallop into the fall',()=>{
 for(const face of [-1,1]){
  const {q,horse,pose}=saddle(face,face*290),p={...q,mounted:false,vy:175,dead:0};
  const rig=F.fromSaddle(p,pose,119,{...horse,hp:0});
  assert.ok(rig.rider&&rig.horseDown);
  assert.deepEqual(rig.nodes.flatMap(n=>[n.x,n.y]),Array.from(pose.points));
  assert.ok((rig.nodes[1].x-rig.nodes[1].px)*face>3);
  assert.ok((rig.nodes[2].x-rig.nodes[2].px)*face>(rig.nodes[6].x-rig.nodes[6].px)*face);
  assert.equal(F.fromSaddle({...p,wizardCaught:true},pose,119,{...horse,hp:0}),null);
  assert.equal(F.fromSaddle(p,pose,119,horse),null,'voluntary dismount');
  assert.equal(F.fromSaddle(p,pose,320,{...horse,hp:0}),null,'stale mounted image');
 }
});
test('surviving rider contacts the slope before rising, while a dead rider stays down',()=>{
 const {q,horse,pose}=saddle(1,295);
 for(const floor of shapes){
  const p={...q,mounted:false,grounded:true,vy:165,dead:0,down:0};
  const rig=F.fromSaddle(p,pose,119,{...horse,hp:0});
  F.tick(rig,p,floor,1/60);
  assert.ok(!rig.getUpFrom);
  let touched=false,done=false;
  for(let i=0;i<100;i++){
   const live=F.tick(rig,p,floor,1/60);touched||=rig.grounded;
   assert.ok(rig.nodes.every(n=>n.y>=floor(n.x)+n.r-.001));
   if(!live){done=true;break;}
  }
  assert.ok(touched&&done);
  const corpse={...p,impactDir:-1,dead:3};
  const separate=F.fromSaddle(corpse,pose,119,horse);
  assert.ok(separate.rider&&!separate.horseDown);
  for(let i=0;i<140;i++)assert.ok(F.tick(separate,corpse,floor,1/60));
  assert.ok(separate.frozen&&!separate.getUpFrom);
  assert.equal(horse.hp,160);
 }
});
