'use strict';
// Client-side articulation only: the battle engine still owns position,
// capture, damage, and landing. CommonJS export is for the rig tests.
const ArmedSpellMotion=(()=>{
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const mix=(a,b,t)=>a+(b-a)*t;
 const smooth=n=>{n=clamp(n,0,1);return n*n*(3-2*n)};
 const rest=[[0,3],[1,-28],[5,-44],[-10,-23],[-18,-9],[-12,5],
  [11,-24],[19,-11],[18,4],[-7,5],[-12,23],[-14,36],
  [7,5],[11,22],[14,36],[14,-25],[-17,-8]];
 // Neck, both elbows and wrists, knees and heels, plus two floppy props.
 const links=[[1,2,17],[3,4,16],[4,5,15],[6,7,16],[7,8,15],
  [9,10,18],[10,11,16],[12,13,18],[13,14,16],[8,15,32],[5,16,13]];
 const fixed=[0,1,3,6,9,12];
 const seeded=(id)=>{let v=0;for(const ch of String(id))v=(Math.imul(v,31)+ch.charCodeAt(0))|0;return (v>>>0)%1009/1009;};
 function start(id,x,y,face){
  const seed=seeded(id);
  return {age:0,release:-1,tilt:0,roll:0,side:face||1,seed,pre:[x,y],
   nodes:rest.map(([u,v])=>({x:x+u*face,y:y+v,px:x+u*face,py:y+v}))};
 }
 function update(s,dt,p,floor,reduced=false){
  if(dt<=0)return s;
  dt=Math.min(dt,.045);s.age+=dt;
  if(!p.caught&&s.release<0){s.release=0;s.exit=s.tilt;}
  else if(p.caught&&s.release>=0){s.age=.18;s.release=-1;}
  if(s.release>=0)s.release+=dt;
  const engaged=s.release<0,spin=p.spin||0,seed=s.seed,face=p.face||1;
  const land=smooth(Math.max(0,s.release)/.36),recover=p.dead?0:engaged?0:smooth((.62-(p.down||0))/.59);
  const bend=engaged?1:1-recover;
  const entering=smooth(s.age/.21);
  const ground=Math.min(p.y-26,floor(p.x)-13); // hip settles just over the ink line
  const x=p.x,y=engaged?p.y-34:mix(p.y-33,ground,land*bend);
  const sign=seed>.46?1:-1;
  const roll=engaged?entering*(sign*s.age*(seed>.82?4.55:2.8)+spin*.77):
   mix(s.exit??s.tilt,(p.dir||face)*1.53,land);
  // Take the nearest angular route when falling back toward the normal pose.
  const dAngle=Math.atan2(Math.sin(roll-s.tilt),Math.cos(roll-s.tilt));
  s.tilt+=dAngle*Math.min(1,dt*(engaged?11:15));
  const a=s.tilt*(reduced?.44:1)*(1-recover);
  const yaw=Math.sin(s.age*4.9+seed*6.28)*entering*(engaged?1:1-land);
  s.roll=yaw;s.side=face;
  const co=Math.cos(a),si=Math.sin(a);
  function at(i){
   let [u,v]=rest[i];u*=face;
   if(i===3||i===6)u*=.9-.16*yaw;
   if(i===9||i===12)u*=1+yaw*.28;
   if(i<2)u+=yaw*4;
   return [x+u*co-v*si,y+u*si+v*co];
  }
  const dx=x-s.pre[0],dy=y-s.pre[1];s.pre=[x,y];
  const count=Math.ceil(dt/(1/60)),h=dt/count,nodes=s.nodes;
  for(let step=0;step<count;step++){
   for(let i=0;i<nodes.length;i++){
    const n=nodes[i],[tx,ty]=at(i);
    if(fixed.includes(i)){const f=(step+1)/count;n.x=tx-dx*(1-f);n.y=ty-dy*(1-f);continue;}
    const keep=engaged?.94:.86;
    const w=s.age*7+seed*8+i*1.81;
    const vx=clamp((n.x-n.px)*keep,-15,15),vy=clamp((n.y-n.py)*keep,-15,15);
    n.px=n.x;n.py=n.y;
    const pull=engaged?(i===2?88:34):55+recover*370;
    n.x+=vx+(clamp(tx-n.x,-55,55)*pull+(engaged?Math.sin(w)*270:0))*h*h;
    n.y+=vy+(clamp(ty-n.y,-55,55)*pull+(engaged?220+Math.cos(w)*160:590)*(1-recover))*h*h;
   }
   for(let pass=0;pass<4;pass++){
    for(const [ai,bi,len] of links){
     const a=nodes[ai],b=nodes[bi],vx=b.x-a.x,vy=b.y-a.y,t=(Math.hypot(vx,vy)||1);
     const force=(t-len)/t,split=fixed.includes(ai)?0:.29;
     a.x+=vx*force*split;a.y+=vy*force*split;
     b.x-=vx*force*(1-split);b.y-=vy*force*(1-split);
    }
    for(let i=0;i<nodes.length;i++)if(!fixed.includes(i)){
     const n=nodes[i],bottom=floor(n.x)-(i===2?8:i===15||i===16?1:3);
     if(n.y>bottom){n.y=bottom;n.px+= (n.x-n.px)*.46;n.py=n.y;}
    }
   }
  }
  return s;
 }
 // One light pulse, then a short tail. No cycles or abrupt repetitions.
 function lightning(age,reduced=false){
  const t=Math.max(0,age),core=Math.exp(-t*8.3)*clamp(1-t/.46,0,1);
  return {core:reduced?core*.64:core,halo:Math.exp(-t*(reduced?6:5.3))*clamp(1-t/.52,0,1)*(reduced?.16:.78),
   wash:reduced?0:Math.exp(-t*10)*clamp(1-t/.25,0,1)*.28};
 }
 return {start,update,lightning,links};
})();
if(typeof module==='object'&&module.exports)module.exports=ArmedSpellMotion;
