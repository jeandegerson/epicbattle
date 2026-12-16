// Animation only. The shot, aim, and cooldown belong to the battle engine.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.ArmedRangedMotion=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
 'use strict';
 const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
 const mix=(a,b,t)=>a+(b-a)*t;
 // time, weapon x/y/angle, working hand x/y, carried projectile, seated
 const bow=[
  [0,8,-46,0,20,-46,0,0],[.18,8,-46,.04,10,-48,0,0],
  [.38,8,-39,.30,-19,-58,0,0],[.47,8,-39,.30,-17,-56,1,0],
  [.68,8,-42,.20,15,-42,1,0],[.83,8,-44,.12,19,-43,1,1],
  [1,8,-46,0,21,-46,1,1],
 ];
 const crossbow=[
  [0,8,-47,0,28,-44,0,0],[.08,8,-47,0,27,-44,0,0],
  [.25,5,-23,.90,18,-16,0,0],[.35,5,-23,.90,15,-8,0,0],
  [.52,3,-26,.74,-3,-27,0,0],[.62,5,-29,.56,-16,-46,0,0],
  [.70,5,-29,.56,-13,-43,1,0],[.80,7,-35,.39,14,-31,1,0],
  [.88,8,-39,.28,29,-34,1,1],[1,8,-40,.38,27,-32,1,1],
 ];
 function sample(out,bolt,age,total,aim,draw,gallery){
  const frames=bolt?crossbow:bow;
  const busy=Number.isFinite(age)&&age>=0&&age<total;
  const t=busy?clamp(age/total):1;
  let i=0;
  while(i<frames.length-2&&t>=frames[i+1][0])i++;
  const a=frames[i],b=frames[i+1],u=(t-a[0])/(b[0]-a[0]),s=u*u*(3-2*u);
  const recoil=busy?Math.sin(Math.min(1,t/(bolt?.08:.18))*Math.PI):0;
  const ready=draw>=0&&!busy;
  out.x=mix(a[1],b[1],s)-2.5*recoil;
  out.y=mix(a[2],b[2],s);
  out.angle=mix(a[3],b[3],s);
  const gunRaise=gallery?1:0;
  if(busy){
   const keep=1-clamp(t/(bolt?.25:.4));
   out.angle+=aim*keep;
   if(gallery&&t>.88){out.angle=mix(out.angle,aim,clamp((t-.88)/.12));if(bolt)out.y-=8*clamp((t-.88)/.12);}
  }else{
   if(ready||!bolt||gallery){out.angle=aim;out.y=bolt?-47:-46;}
   out.y-=gunRaise&&bolt?1:0;
  }
  out.hx=mix(a[4],b[4],s);out.hy=mix(a[5],b[5],s);
  out.carry=busy&&a[6]&&!a[7];
  out.seated=busy?!!a[7]:true;
  out.stockHand=!!(!busy||out.seated||t<(bolt?.08:.18));
  out.draw=ready&&!bolt?clamp(draw):0;
  out.snap=busy&&!bolt&&age<.20?3.4*Math.sin(age*74)*Math.exp(-age*18):0;
  return out;
 }
 return {sample};
});
