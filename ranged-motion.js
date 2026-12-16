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
 const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
 // Precompute monotone tangents. Moving through a pose no longer forces a
 // stop at every key; reversals still ease naturally without overshoot.
 function curve(keys){
  const columns=[];
  for(let j=1;j<=5;j++){
   const slopes=keys.slice(1).map((k,i)=>(k[j]-keys[i][j])/(k[0]-keys[i][0]));
   columns[j]=keys.map((k,i)=>{
    const a=slopes[i-1],b=slopes[i];
    if(!a||!b||a*b<=0)return 0;
    const h0=k[0]-keys[i-1][0],h1=keys[i+1][0]-k[0],w0=2*h1+h0,w1=h1+2*h0;
    return (w0+w1)/(w0/a+w1/b);
   });
  }
  return columns;
 }
 const bowTangents=curve(bow),crossTangents=curve(crossbow);
 function sample(out,bolt,age,total,aim,draw,gallery){
  const frames=bolt?crossbow:bow,tangents=bolt?crossTangents:bowTangents;
  const busy=Number.isFinite(age)&&age>=0&&age<total;
  const t=busy?clamp(age/total):1;
  let i=0;
  while(i<frames.length-2&&t>=frames[i+1][0])i++;
  const a=frames[i],b=frames[i+1],h=b[0]-a[0],u=(t-a[0])/h,u2=u*u,u3=u2*u;
  const w=3*u2-2*u3,va=(u3-2*u2+u)*h,vb=(u3-u2)*h;
  const r=clamp(t/(bolt?.08:.18)),recoil=busy?16*r*r*(1-r)*(1-r):0;
  const ready=draw>=0&&!busy;
  out.x=mix(a[1],b[1],w)+va*tangents[1][i]+vb*tangents[1][i+1]-2.5*recoil;
  out.y=mix(a[2],b[2],w)+va*tangents[2][i]+vb*tangents[2][i+1];
  out.angle=mix(a[3],b[3],w)+va*tangents[3][i]+vb*tangents[3][i+1];
  if(busy){
   out.angle+=aim*(1-smooth(t/(bolt?.25:.4)));
   const lift=smooth((t-.88)/.12);
   if(gallery||!bolt)out.angle=mix(out.angle,aim,lift);
   if(gallery&&bolt)out.y-=8*lift;
  }else if(ready||!bolt||gallery){
   out.angle=aim;out.y=bolt?(gallery?-48:-47):-46;
  }
  const handX=mix(a[4],b[4],w)+va*tangents[4][i]+vb*tangents[4][i+1];
  const handY=mix(a[5],b[5],w)+va*tangents[5][i]+vb*tangents[5][i+1];
  const free=busy?smooth((t-(bolt?.065:.12))/(bolt?.09:.12))*(1-smooth((t-(bolt?.79:.67))/(bolt?.17:.24))):0;
  out.carry=busy&&a[6]&&!a[7];
  out.seated=busy?!!a[7]:true;
  out.draw=ready&&!bolt?clamp(draw):0;
  out.snap=busy&&!bolt&&age<.20?3.4*Math.sin(age*74)*Math.exp(-age*18)*(1-smooth((age-.16)/.04)):0;
  out.c=Math.cos(out.angle);out.s=Math.sin(out.angle);
  out.pull=bolt?27:18-30*out.draw+out.snap;
  out.hx=mix(out.x+out.pull*out.c,handX,free);
  out.hy=mix(out.y+out.pull*out.s,handY,free);
  return out;
 }
 return {sample};
});
