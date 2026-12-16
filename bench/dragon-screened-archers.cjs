'use strict';
const fs=require('node:fs'),vm=require('node:vm');
function encounter(source,{team=0,gap=150,slope=0,number=4,closed=false,moving=false,pressured=false,wounded=false}={}){
 let tick=0,id=0;
 const rng=Object.create(Math);rng.random=()=>.23;
 const a=vm.runInNewContext(source+`\nvariationState=207;criticalState=118;
 ({commanders,players,castles,outposts,recruit,resetConquest,nextEnemyWatch,dragonTick,fireTower,arrows,resolveArrowImpact,
  setTick:t=>battleTick=t,setFloor:f=>floorAt=f})`,
 {self:{setInterval(){},postMessage(){}},Math:rng,Date:{now:()=>100000+tick*1000/30},crypto:{randomUUID:()=>String(++id)}});
 const attacker={team,gold:1000},defender={team:1-team,gold:1200};
 a.commanders.set({},attacker);a.commanders.set({},defender);a.resetConquest();
 const post=a.nextEnemyWatch(team),dir=team===0?1:-1;
 const floor=x=>90+Math.max(-65,Math.min(65,(x-post.x)*dir*slope));
 a.setFloor(floor);
 if(closed)a.castles[1-team].door=post.x+dir*(gap-30);
 a.recruit(attacker,'dragon');
 const dragon=[...a.players.values()][0];
 Object.assign(dragon,{x:post.x-dir*355,y:floor(post.x-dir*355)+100,vx:dir*105,vy:0,grounded:false,dragonMode:'travel',inv:0});
 if(wounded)dragon.hp=75;
 const ranged=[];
 for(let i=0;i<number+2;i++){
  a.recruit(defender,i<number?(i%3===2?'crossbowman':'archer'):'knight');
  const p=[...a.players.values()].at(-1);
  const x=post.x+dir*(i<number?gap+(i-(number-1)/2)*29:i===number?-60:16);
  Object.assign(p,{x,y:floor(x),grounded:true,vx:0,inv:0});
  if(i<number)ranged.push(p);
 }
 const hits=new Set(),modes={},starts=[],path=[];let first=null,previous=null,firstVolley=[];
 for(tick=1;tick<=240&&!dragon.dead;tick++){
  a.setTick(tick);
  if(moving)for(const e of ranged){e.x+=dir*.65;e.y=floor(e.x);e.vx=dir*19.5;}
  const hp=ranged.map(e=>e.hp);
  if(pressured){
   for(const archer of post.archers)a.fireTower(archer,[dragon],{range:455,damage:10,delay:110});
   for(const e of ranged)if(!e.dead&&!e.burn){
    e.perch=37;
    a.fireTower(e,[dragon],{range:480,damage:18,delay:70});
   }
  }
  a.dragonTick(dragon);
  for(let i=a.arrows.length-1;i>=0;i--){
   const arrow=a.arrows[i],ox=arrow.x,oy=arrow.y;
   arrow.vy-=380/30;arrow.x+=arrow.vx/30;arrow.y+=arrow.vy/30;
   if(a.resolveArrowImpact(arrow,ox,oy)||(arrow.life-=1/30)<0||arrow.y<floor(arrow.x))a.arrows.splice(i,1);
  }
  modes[dragon.dragonMode]=(modes[dragon.dragonMode]||0)+1;
  if(previous!==dragon.dragonMode&&dragon.dragonMode==='gather')starts.push([tick,dragon.dragonAim,!!dragon.dragonGalleryTarget,!!dragon.dragonFlankPass]);
  previous=dragon.dragonMode;
  ranged.forEach((e,i)=>{if(e.hp<hp[i]){hits.add(i);first??=tick;if(tick-first<20)firstVolley.push(i)}});
  if(tick%15===0)path.push([tick,Math.round((dragon.x-post.x)*dir),Math.round(dragon.y-floor(dragon.x)),dragon.dragonMode,dragon.dragonFlank?.aim]);
 }
 return {team,gap,slope,number,closed,moving,pressured,wounded,dragonHP:dragon.hp,first,hits:[...hits],firstVolley,modes,starts,path,towerHP:post.hp,gate:a.castles[1-team].gate};
}
if(require.main===module)for(const f of process.argv.slice(2)){
 const s=fs.readFileSync(f,'utf8');
 for(const team of [0,1])for(const gap of [125,165,245,350])for(const slope of [-.14,0,.14])
  console.log(JSON.stringify({file:f,...encounter(s,{team,gap,slope})}));
}
module.exports={encounter};
