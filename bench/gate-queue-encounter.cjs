'use strict';
// Mirror the same ordinary troops with a standing or fallen ally in front.
const fs=require('node:fs'),vm=require('node:vm');
function run(source,team,fallen,unit,guard=false){
 let step,id=0,tick=0,state=87;
 const seeded=Object.create(Math);seeded.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(source+`
 floorAt=()=>0;criticalState=118;variationState=207;
 ({players,commanders,castles,outposts,recruit,gateStrikeReach})
 `,{self:{setInterval:f=>{step=f},postMessage(){}},Math:seeded,
 Date:{now:()=>20000+tick*1000/30},crypto:{randomUUID:()=>String(++id)}});
 const own={team,gold:350},foe={team:1-team,gold:350},dir=team===0?1:-1,c=a.castles[foe.team];
 a.commanders.set({},own);a.commanders.set({},foe);
 for(const watch of a.outposts)watch.hp=0;
 for(const post of c.towers)for(const archer of post.archers)archer.dead=true;
 const add=(s,u,d)=>{a.recruit(s,u);const q=[...a.players.values()].at(-1);
  Object.assign(q,{x:c.door+dir*d,y:0,grounded:true,inv:0,face:s===own?dir:-dir});return q;};
 const p=add(own,unit,unit==='cavalry'?-205:unit==='spearman'?-152:-104);
 const depth=dir*(p.x-c.door);
 const front=add(own,unit,-(a.gateStrikeReach(p)-1));
 if(front.horse)Object.assign(front.horse,{x:front.x,y:front.y});
 if(fallen)front.down=1.5;
 front.bot=false;
 const defender=guard?add(foe,'knight',-35):null;
 if(defender)defender.bot=false;
 let firstMove=null,firstReach=null,firstHit=null;
 for(tick=1;tick<=90;tick++){
  front.last=20000+tick*1000/30;
  if(defender)defender.last=front.last;
  step();
  if(dir*(p.x-c.door)>depth+2)firstMove??=tick;
  if(dir*(c.door-p.x)<=a.gateStrikeReach(p))firstReach??=tick;
  if(p.gateHit)firstHit??=tick;
 }
 return {team,fallen,unit,guard,firstMove,firstReach,firstHit,gate:Math.round(c.gate)};
}
for(const [i,path] of process.argv.slice(2,4).entries()){
 const source=fs.readFileSync(path,'utf8');
 for(const team of [0,1])for(const unit of ['knight','spearman','cavalry','axeman'])for(const [fallen,guard] of [[true,false],[false,false],[true,true]])
  console.log(JSON.stringify({variant:i?'candidate':'baseline',...run(source,team,fallen,unit,guard)}));
}
