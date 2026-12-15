'use strict';
// A bow archer’s target disappears or crosses sides mid-draw; use actual facing,
// movement, projectile release and recovery logic. Compare BASE and WORKER.
const fs=require('node:fs'),vm=require('node:vm');
function run(source,team,shape,seed){
 const dir=team===0?1:-1,X=2380;
 let state=seed,step,tick=0,id=0;
 const rng=Object.create(Math);rng.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(source+`
 floorAt=()=>0;damageVariationRoll=()=>.5;criticalRoll=()=>.5;
 ({commanders,castles,outposts,recruit,players,arrows,minds})
 `,{self:{setInterval:f=>{step=f},postMessage(){}},Math:rng,
 Date:{now:()=>40000+Math.floor(tick*1000/30)},crypto:{randomUUID:()=>String(++id)}});
 const own={team,gold:300},foe={team:1-team,gold:300};
 a.commanders.set({},own);a.commanders.set({},foe);
 for(const q of a.outposts)q.hp=0;
 for(const c of a.castles)for(const post of c.towers)for(const q of post.archers)q.dead=true;
 const add=(side,kind,dx)=>{
  a.recruit(side,kind);
  const p=[...a.players.values()].at(-1);
  Object.assign(p,{x:X+dir*dx,y:0,grounded:true,face:side===own?dir:-dir,inv:0});
  return p;
 };
 const bow=add(own,'archer',0),front=add(foe,'knight',265),back=add(foe,'spearman',-290);
 front.bot=back.bot=false;
 let lostAt=null,firstBehind=null,twoAliveFace=null,previousFace=dir,turns=0;
 const shots=[];
 for(tick=1;tick<=130;tick++){
  front.last=back.last=40000+Math.floor(tick*1000/30);
  if(lostAt===null&&bow.charge>.13){
   lostAt=tick;twoAliveFace=bow.face*dir;
   if(shape==='vanish')front.dead=3;
   if(shape==='cross')front.x=X-dir*225;
  }
  step();
  if(bow.face!==previousFace){turns++;previousFace=bow.face;}
  for(const arrow of a.arrows)if(arrow.owner===bow.id&&!shots.some(s=>s.id===arrow.id)){
   const side=Math.sign(arrow.vx)*dir;shots.push({id:arrow.id,side,tick});
   if(side===-1)firstBehind??=tick;
  }
 }
 return {team,shape,seed,lostAt,twoAliveFace,firstBehind,turns,
  shots:shots.map(({side,tick})=>[side,tick]),hps:[Math.round(front.hp),Math.round(back.hp)]};
}
if(require.main===module)for(const [i,f] of process.argv.slice(2,4).entries()){
 const s=fs.readFileSync(f,'utf8');
 for(const team of [0,1])for(const shape of ['vanish','cross','stays'])for(const seed of [87,26103,34804])
  console.log(JSON.stringify({variant:i?'candidate':'baseline',...run(s,team,shape,seed)}));
}
module.exports={run};
