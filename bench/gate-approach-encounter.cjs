'use strict';
// Compare enemy-side gate perception on normal projectiles and movement.
const fs=require('node:fs'),vm=require('node:vm');
function run(source,team,guardSide,unit,start){
 let id=0,step,tick=0,state=87;
 const MathSeed=Object.create(Math);MathSeed.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(source+`
  floorAt=()=>0;criticalState=118;variationState=207;
  ({players,commanders,castles,outposts,recruit,minds,arrows})
 `,{self:{setInterval:f=>{step=f},postMessage(){}},Math:MathSeed,
 Date:{now:()=>20000+tick*1000/30},crypto:{randomUUID:()=>String(++id)}});
 for(const t of a.outposts)t.hp=0;
 const dir=team===0?1:-1,own={team,gold:300},enemy={team:1-team,gold:300},castle=a.castles[enemy.team];
 a.commanders.set({},own);a.commanders.set({},enemy);
 for(const post of castle.towers)for(const q of post.archers){q.dead=true;q.hp=0;}
 const add=(c,kind,depth)=>{a.recruit(c,kind);const p=[...a.players.values()].at(-1);
  Object.assign(p,{x:castle.door+dir*depth,y:0,grounded:true,inv:0,face:c===own?dir:-dir});return p;};
 const ranged=add(own,unit,-start),guard=add(enemy,'knight',guardSide==='inside'?17:-35);
 guard.bot=false;guard.input={};
 const frames=[],swings=new Set();
 let retreat=0;
 for(tick=1;tick<=360;tick++){
  guard.last=20000+tick*1000/30;
  step();
  if((ranged.input?.axis||0)*dir<-.1&&!ranged.input?.hit)retreat++;
  for(const arrow of a.arrows)if(arrow.owner===ranged.id)swings.add(arrow.id);
  if(tick%30===0)frames.push([Math.round(dir*(ranged.x-castle.door)),Math.round(castle.gate),Math.round(guard.hp)]);
 }
 return {team,guardSide,unit,start,retreat,shots:swings.size,gate:Math.round(castle.gate),guard:Math.round(guard.hp),frames};
}
for(const [i,file] of process.argv.slice(2,4).entries()){
 for(const team of [0,1])for(const guardSide of ['inside','outside'])for(const unit of ['archer','crossbowman'])for(const start of [102,184]){
  console.log(JSON.stringify({variant:i?'candidate':'baseline',...run(fs.readFileSync(file,'utf8'),team,guardSide,unit,start)}));
 }
}
