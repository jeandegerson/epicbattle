// Presentation poses sampled from the authoritative battle clock.
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.ArmedTowerMotion=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
 'use strict';
 const ENTRY=28,EXIT=26,limit=(t,a=0,b=1)=>Math.max(a,Math.min(b,t));
 const mix=(a,b,t)=>a+(b-a)*t;
 const smooth=t=>{t=limit(t);return t*t*(3-2*t);};
 function pose(exit,age){
  if(age<0||age>=(exit?EXIT:ENTRY))return null;
  if(exit){
   if(age<8){const t=smooth(age/8);return {phase:'gallery',lower:54*t,alpha:1-t};}
   if(age<13)return {phase:'inside'};
   const t=limit((age-13)/13),door=smooth(t/.52);
   return {phase:'door',travel:smooth(t),alpha:door,clip:1-door,step:t*2};
  }
  if(age<10){
   const t=limit(age/10),door=smooth((t-.40)/.60);
   return {phase:'door',travel:smooth(t),alpha:1-door,clip:door,step:t*1.8};
  }
  if(age<16)return {phase:'inside'};
  const t=smooth((age-16)/12);
  return {phase:'gallery',lower:54*(1-t),alpha:t};
 }
 function walk(from,to,t,step){
  return {x:mix(from,to,t),stride:Math.sin(step*Math.PI*2)*12,
   lift:Math.abs(Math.sin(step*Math.PI*2))*3};
 }
 function door(tower,width,height){
  const facing=tower.team===1?-1:1;
  // Measured against the 200 × 415 Melun cutout. A blue tower is mirrored.
  return {x:tower.x+facing*width*.034,width:width*.182,height:height*.205};
 }
 return {ENTRY,EXIT,pose,walk,door};
});
