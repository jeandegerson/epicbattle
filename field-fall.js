// Local presentation only: never writes a fighter's authoritative position.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.ArmedFieldFall=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
 'use strict';
 const STEP=1/60,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const ease=t=>t*t*(3-2*t);
 const rest=[0,29,0,53,1,68,-7,15,-12,3,7,15,11,3,-12,44,-18,31,12,44,19,34];
 const radii=[10,12,11,6,2.5,6,2.5,5,4,5,4];
 const links=[[0,1],[1,2],[0,3],[3,4],[0,5],[5,6],[1,7],[7,8],[1,9],[9,10]];
 const mass=[.49,.52,.75,1,1,1,1,1,1,1,1];
 function capture(p,now,side,sx,sy,lean,shock,shift){
  const v=p.infantryPose||(p.infantryPose={points:new Float32Array(rest.length)});
  // Same outer transform as the paint, without asking Canvas to allocate
  // a DOMMatrix for every visible soldier on every frame.
  const c=Math.cos(shock),s=Math.sin(shock),a=Math.cos(lean),b=Math.sin(lean);
  v.a=c*side*sx*a-s*sy*b;v.b=s*side*sx*a+c*sy*b;
  v.c=-c*side*sx*b-s*sy*a;v.d=-s*side*sx*b+c*sy*a;
  v.x=p.x+shift;v.y=p.y;v.rootX=p.x;v.rootY=p.y;v.face=side;v.at=now;
  return v;
 }
 function point(v,i,x,y){
  v.points[i*2]=v.x+v.a*x+v.c*y;
  v.points[i*2+1]=v.y-v.b*x-v.d*y;
 }
 // The tornado rig uses canvas-style y-down coordinates. These indices
 // map its hips, ribs, head, knees, boots, elbows and hands to the field rig.
 const windMap=[0,1,2,10,11,13,14,4,5,7,8];
 function recordMotion(view,now,p,limitX=420,limitY=420){
  const gap=(now-view.last)/1000,sample=gap>=.004&&gap<=.10,weight=sample?1-Math.exp(-gap*24):1;
  for(const q of view.nodes){
   const vx=sample?clamp((q.x-q.prevX)/gap,-limitX,limitX):0;
   const vy=sample?clamp((q.y-q.prevY)/gap,-limitY,limitY):0;
   q.vx+=(vx-q.vx)*weight;q.vy+=(vy-q.vy)*weight;
   q.prevX=q.x;q.prevY=q.y;
  }
  view.last=now;view.rootX=p.x;view.rootY=p.y;
  return view;
 }
 function motionView(){return {nodes:radii.map(r=>({x:0,y:0,vx:0,vy:0,r})),face:1,last:-Infinity};}
 function windPose(wind,p,now){
  const view=wind.fieldView||(wind.fieldView=motionView());
  view.face=p.face||1;
  for(let i=0;i<windMap.length;i++){
   const q=view.nodes[i],a=wind.nodes[windMap[i]];
   q.x=a.x;q.y=-a.y;
  }
  return recordMotion(view,now,p);
 }
 // Hold the victim by their rib cage; the giant's authoritative grip
 // already tracks that point at root+34. Animate around the same anchor
 // during flight, then hand the current pose and its momentum to the fall.
 function throwPose(view,p,now,floorAt){
  const held=!!p.grabbedBy;
  const fresh=!view||now-view.last>180||Math.abs(p.x-view.rootX)>155;
  if(fresh){
   view=motionView();view.face=p.face||1;view.start=now;
   view.angle=0;view.spin=0;view.flex=0;view.held=held;
   view.dir=p.downDir||Math.sign(p.vx)||view.face;
   const prior=p.infantryPose;
   if(held&&prior&&now-prior.at<95&&Math.abs(p.x-prior.rootX)<70){
    const n=prior.points,neckX=n[2]-n[0],neckY=n[3]-n[1];
    view.angle=-Math.atan2(neckX,neckY);
   }
  }
  const dt=clamp((now-view.last)/1000,0,.05),age=(now-view.start)/1000;
  if(!held&&view.held){view.dir=p.downDir||Math.sign(p.vx)||view.dir;}
  view.held=held;
  if(held){
   view.spin=0;
   view.angle+=(view.face*(.32+.24*Math.sin(age*7))-view.angle)*(1-Math.exp(-dt*9));
  }else{
   const fast=clamp(Math.abs(p.vx||0)/380,0,1),target=-view.dir*(.45+fast*7.4);
   view.spin+=(target-view.spin)*(1-Math.exp(-dt*9));
   view.angle+=view.spin*dt;
  }
  const squash=held?.85:clamp(.68+Math.abs(view.spin)*.06,0,1);
  view.flex+=(squash-view.flex)*(1-Math.exp(-dt*8));
  const r=Math.cos(view.angle),s=Math.sin(view.angle),face=view.face;
  const anchorX=p.x,anchorY=p.y+34,t=age*(held?7.4:8.8),flex=view.flex;
  function joint(i,x,y){
   const n=view.nodes[i];x*=face;
   n.x=anchorX+x*r-y*s;n.y=anchorY+x*s+y*r;
   n.y=Math.max(n.y,floorAt(n.x)+n.r);
  }
  function limb(i,x,y,upper,lower,a,b){
   x+=Math.sin(a)*upper;y-=Math.cos(a)*upper;joint(i,x,y);
   joint(i+1,x+Math.sin(a+b)*lower,y-Math.cos(a+b)*lower);
  }
  joint(0,0,-17);joint(1,0,7);
  joint(2,1+Math.sin(t-1.2)*3*flex,22);
  limb(3,-4,-17,16,13,-.35+Math.sin(t-.8)*.62*flex,-.24-flex*.20);
  limb(5,4,-17,16,13,.30+Math.sin(t+1.2)*.74*flex,.22+flex*.32);
  limb(7,-7,5,15,14,-.48+Math.sin(t-1.9)*.93*flex,-.24-flex*.64);
  limb(9,7,5,15,14,.60+Math.sin(t+.45)*.92*flex,.31+flex*.66);
  return recordMotion(view,now,p,620,540);
 }
 // The mounted painter records the saddle transform and its actual
 // limb endpoints. The horse continues in its own renderer after separation.
 function ridePose(p,now,x,y,face,lean,horse,rightElbow,rightHand,guard,headShift=0){
  const v=p.riderPose||(p.riderPose={points:new Float32Array(rest.length)});
  const c=Math.cos(lean),s=Math.sin(lean);
  v.x=x;v.y=y;v.rootX=p.x;v.rootY=p.y;v.face=face;v.at=now;
  v.a=face*c;v.b=s;v.c=-face*s;v.d=c;
  v.horseId=horse.id;v.speed=Number.isFinite(horse.vx)?horse.vx:p.vx||0;
  point(v,0,-3,0);point(v,1,1,-25);point(v,2,2,-40+headShift);
  point(v,3,8,16);point(v,4,-2,30);
  point(v,5,14,19);point(v,6,4,37);
  point(v,7,guard?.elbowX??-8,guard?.elbowY??-20);
  point(v,8,guard?.handX??23,guard?.handY??-12);
  point(v,9,rightElbow,-15);point(v,10,...rightHand);
  return v;
 }
 function fromSaddle(p,pose,now,horse){
  if(!pose||p.mounted||p.wizardCaught||p.hurled||p.grabbedBy||
   now-pose.at>200||Math.abs(p.x-pose.rootX)>110||Math.abs(p.y-pose.rootY)>100)return null;
  const horseDown=horse?.id===pose.horseId&&horse.hp===0;
  // A manual dismount is not an injury. Do not replay an ejection from
  // an unrelated recent pose or make the horse's death kill its rider.
  if(!horseDown&&!p.dead)return null;
  const rig=snap(p,pose,now),speed=clamp(pose.speed,-460,460);
  const dir=horseDown?(Math.abs(speed)>55?Math.sign(speed):pose.face):(p.impactDir||-pose.face);
  for(let i=0;i<rig.nodes.length;i++){
   const q=rig.nodes[i],height=i===2?1.35:i===1?1.08:i===0?.62:i===3||i===5?.28:i===4||i===6?-.30:.82;
   const vx=horseDown?speed*.53+dir*(28+55*height):speed*.29+dir*(22+53*height);
   const vy=horseDown?38+(p.vy||0)*.30+height*13:3-height*32;
   q.px=q.x-vx*STEP;q.py=q.y-vy*STEP;
  }
  rig.rider=true;rig.horseDown=horseDown;rig.saddleSpeed=speed;
  return rig;
 }
 function fromWind(p,view,now){
  return fromMotion(p,view,now,false);
 }
 function fromThrow(p,view,now){
  return fromMotion(p,view,now,true);
 }
 function fromMotion(p,view,now,thrown){
  if(!view||now-view.last>155||Math.abs(p.x-view.rootX)>64||Math.abs(p.y-view.rootY)>92)return null;
  const dir=p.downDir||p.impactDir||view.face;
  const cx=clamp(view.nodes[0].vx,thrown?-440:-155,thrown?440:155),cy=clamp(view.nodes[0].vy,thrown?-390:-125,105);
  const fall=snap(p,null,now);
  fall.face=view.face;fall.thrown=thrown;
  for(let i=0;i<fall.nodes.length;i++){
   const q=fall.nodes[i],a=view.nodes[i];
   q.x=a.x;q.y=a.y;
   // Retain rotation as velocity relative to the hip, but replace most
   // of the sideways orbit with the impulse of the actual spell release.
   const vx=(thrown?cx*.66:dir*76+cx*.30)+clamp(a.vx-view.nodes[0].vx,-192,192)*.75;
   const vy=(thrown?Math.min(-28,cy*.64):p.grounded?-45+cy*.20:-102+cy*.20)+clamp(a.vy-view.nodes[0].vy,-192,192)*.75;
   q.px=q.x-vx*STEP;q.py=q.y-vy*STEP;
  }
  fall.restLengths=links.map(([i,j])=>clamp(Math.hypot(fall.nodes[i].x-fall.nodes[j].x,fall.nodes[i].y-fall.nodes[j].y),10,42));
  return fall;
 }
 function snap(p,pose,now){
  const fresh=pose&&now-pose.at<=250&&Math.abs(p.x-pose.rootX)<112&&Math.abs(p.y-pose.rootY)<112;
  const face=fresh?pose.face:p.face||1;
  const drift=clamp(p.fallV??p.vx??0,-460,460);
  const push=p.downDir||p.impactDir||Math.sign(drift)||-face;
  const kick=push*(24+clamp(p.impactStrength??.50,0,1.4)*49);
  const lift=clamp(p.vy||0,-290,220);
  const nodes=radii.map((r,i)=>{
   const x=fresh?pose.points[i*2]:p.x+rest[i*2]*face,y=fresh?pose.points[i*2+1]:p.y+rest[i*2+1];
   const height=i===2?1.3:i===1?1:i===0?.72:i===4||i===6?.12:.52;
   return {x,y,px:x-(drift*(.48+height*.43)+kick*height)*STEP,
    py:y-(lift-(i>=3&&i<=6?28:8)+(i===2?-21:0))*STEP,r};
  });
  return {nodes,face,dead:!!p.dead,age:0,quiet:0,frozen:false,last:now,acc:0,
   restLengths:links.map(([i,j])=>clamp(Math.hypot(nodes[i].x-nodes[j].x,nodes[i].y-nodes[j].y),10,42)),
   recover:0,grounded:false};
 }
 function rigTether(state,p,hip){
  if(!state.rider)return clamp((p.x-hip.x)*.045,-2,2);
  const lead=clamp(state.saddleSpeed*.12,-42,42)*Math.max(0,1-state.age/.46);
  return clamp((p.x+lead-hip.x)*.105,-4.6,4.6);
 }
 function settle(state,p,floorAt){
  const n=state.nodes;let motion=0;
  for(const q of n){
   const x=q.x,y=q.y;q.x+=(x-q.px)*.982;q.y+=(y-q.py)*.974-1075*STEP*STEP;q.px=x;q.py=y;
  }
  // A knocked-down survivor stays close to its authoritative collision
  // body. A corpse can settle independently and never blocks gameplay.
  if(!p.dead){
   const shift=rigTether(state,p,n[0]);
   for(const q of n){q.x+=shift;q.px+=shift;}
  }
  for(let pass=0;pass<5;pass++){
   for(let k=0;k<links.length;k++){
    const [a,b]=links[k],u=n[a],v=n[b],dx=v.x-u.x,dy=v.y-u.y,d=Math.hypot(dx,dy)||1;
    const scale=(d-state.restLengths[k])/d/(mass[a]+mass[b]);
    u.x+=dx*scale*mass[a];u.y+=dy*scale*mass[a];v.x-=dx*scale*mass[b];v.y-=dy*scale*mass[b];
   }
   for(let i=0;i<n.length;i++){
    const q=n[i],floor=floorAt(q.x)+q.r;
    if(q.y>=floor)continue;
    const vx=q.x-q.px,vy=q.y-q.py;
    q.y=floor;
    if(pass===0){
     // Preserve downhill motion; damp it rather than pinning every limb
     // in midair on the first point that meets the slope.
     q.px=q.x-clamp(vx*.55,-4.2,4.2);
     q.py=q.y+Math.min(0,vy)*.07;
    }else if(q.py>q.y+.45)q.py=q.y+.45;
    if(i<=1&&!state.grounded){state.grounded=true;state.contactAge=state.age;}
   }
  }
  for(const q of n)motion=Math.max(motion,Math.abs(q.x-q.px)+Math.abs(q.y-q.py));
  state.quiet=motion<.48?state.quiet+1:0;
  if(p.dead&&(state.age>1.95||state.grounded&&state.quiet>=10&&state.age>.45))state.frozen=true;
 }
 function getUp(state,p,floorAt,dt){
  const n=state.nodes;
  if(!state.getUpFrom){
   state.getUpFrom=n.map(q=>({x:q.x,y:q.y}));
   const i=n[8].y-floorAt(n[8].x)<n[10].y-floorAt(n[10].x)?8:10;
   state.braceHand=i;
   state.handX=clamp(n[i].x,p.x-34,p.x+34);
  }
  state.recover+=dt;
  const t=clamp(state.recover/.27,0,1),u=ease(t),toe=floorAt(p.x);
  for(let i=0;i<n.length;i++){
   const q=n[i],a=state.getUpFrom[i],x=p.x+rest[i*2]*state.face;
   const bend=i===0?6:i===1?9:i===2?11:0;
   const y=toe+rest[i*2+1]-bend*Math.sin(t*Math.PI);
   q.x=a.x+(x-a.x)*u;q.y=a.y+(y-a.y)*u;
   if(i===state.braceHand&&t<.72){
    const pin=Math.sin(Math.PI*t/.72)*.82;
    q.x+=(state.handX-q.x)*pin;
    q.y+=(floorAt(q.x)+q.r-q.y)*pin;
   }
   q.y=Math.max(q.y,floorAt(q.x)+q.r);
  }
  return t<1;
 }
 function tick(state,p,floorAt,dt){
  const delta=clamp(dt||0,0,.10);
  if(p.dead){
   if(!state.dead){state.age=0;state.quiet=0;state.frozen=false;}
   state.dead=true;state.getUpFrom=null;
  }
  // A steep slope can stop the authoritative feet while the torso is
  // still rotating. Give a thrown body a brief chance to meet the slope
  // before transitioning to the hand-braced recovery.
  else if(p.grounded&&(p.down||0)<=.24&&(!state.thrown||state.grounded||state.age>=.28)&&
   (!state.rider||state.grounded&&state.age-state.contactAge>=.10||state.age>=.88))
   return getUp(state,p,floorAt,delta);
  else if(state.getUpFrom){state.getUpFrom=null;state.recover=0;}
  if(state.frozen)return true;
  state.acc+=delta;
  while(state.acc+1e-8>=STEP&&!state.frozen){
   state.acc-=STEP;state.age+=STEP;settle(state,p,floorAt);
  }
  return true;
 }
 return {STEP,capture,point,snap,tick,windPose,fromWind,throwPose,fromThrow,ridePose,fromSaddle};
});
