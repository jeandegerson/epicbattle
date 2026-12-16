// Client-only poses for a heavy shield contact. No gameplay movement.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.ArmedGuardRecovery=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
 'use strict';
 const limit=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
 const smooth=t=>{t=limit(t);return t*t*(3-2*t);};
 const mix=(a,b,t)=>a+(b-a)*t, DURATION=.57;
 function seed(mark,p,pose,clock){
  if(!mark||mark[0]!==p.impactSeq||clock-mark[3]>11||p.dead||p.shieldBroken||p.down>.04)return null;
  const [seq,force,dir,at]=mark;
  const from=pose&&Math.abs(pose.rootX-p.x)<45&&pose.face===p.face;
  const footA=from?pose.points[8]:p.x-p.face*6,footB=from?pose.points[12]:p.x+p.face*6;
  const rear=(footA-footB)*dir>=0?-1:1,foot=rear===-1?footA:footB;
  return {seq,at,dir,face:p.face,force:limit(force,.65,1),rear,
   from:foot,plant:limit(foot+dir*(16+force*13),p.x-38,p.x+38),
   gain:1,weight:0,lean:0,hipX:0,hipY:0,tuck:0,drop:0,tip:0,toeX:foot,toeY:0};
 }
 function update(q,p,clock,dt,floor){
  const age=Math.max(0,(clock-q.at)/30);
  if(age>=DURATION||p.dead||p.down>.04||p.face!==q.face)return false;
  const interrupt=p.attack||p.charging||p.shieldBroken||p.impactSeq!==q.seq;
  // A new action fades the old brace out instead of delaying the new action.
  q.gain=Math.max(0,q.gain-(interrupt?Math.min(.05,dt)*12:0));
  if(q.gain<=0)return false;
  const recover=1-smooth((age-.235)/.335),load=smooth(age/.10)*recover*q.force*q.gain;
  const reach=smooth((age-.045)/.135);
  const toeX=mix(q.from,q.plant,reach),lift=Math.sin(Math.PI*reach)*7;
  q.toeX=limit(toeX,p.x-35,p.x+35);q.toeY=floor(q.toeX)+2+lift;
  const above=p.y-floor(p.x);
  q.weight=smooth(age/.068)*recover*q.gain*(1-smooth((above-6)/13))*(1-smooth((Math.abs(toeX-p.x)-25)/15));
  q.hipX=q.dir*p.face*7*load;q.hipY=8*load;q.lean=q.dir*p.face*.16*load;
  q.tuck=9*load;q.drop=6*load;q.tip=.24*load;
  return true;
 }
 function toe(fx,fy,frame,q,out){
  const x=q.toeX-frame.x,y=frame.y-q.toeY;
  const det=frame.a*frame.d-frame.b*frame.c;
  if(Math.abs(det)<.05){out.x=fx;out.y=fy;return out;}
  const tx=(frame.d*x-frame.c*y)/det,ty=(frame.a*y-frame.b*x)/det;
  out.x=mix(fx,tx,q.weight);out.y=mix(fy,ty,q.weight);
  return out;
 }
 return {seed,update,toe,DURATION};
});
