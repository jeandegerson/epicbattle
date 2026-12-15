'use strict';
// Same quiet-breach fixture on both Workers. Real marching, collision,
// recruitment and occupation; only setup positions and ground are fixed.
const fs=require('node:fs'),vm=require('node:vm');
function run(source,team,kinds){
 let tick=0,step,id=0,state=87;
 const rand=Object.create(Math);rand.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(source+`
  floorAt=()=>0;
  criticalState=118;variationState=207;
  ({players,commanders,castles,outposts,recruit,won:()=>victory})
 `,{self:{setInterval:f=>{step=f},postMessage(){}},Math:rand,
  Date:{now:()=>20000+tick*1000/30},crypto:{randomUUID:()=>String(++id)}});
 const dir=team===0?1:-1,own={team,gold:2200},enemy={team:1-team,gold:2200},castle=a.castles[1-team];
 a.commanders.set({},own);a.commanders.set({},enemy);
 for(const w of a.outposts)w.hp=0;
 for(const post of castle.towers)for(const q of post.archers){q.hp=0;q.dead=true;}
 castle.gate=0;
 const kind=k=>k==='banner'?'knight':k;
 for(const [i,k] of kinds.entries()){
  a.recruit(own,kind(k));
  const q=[...a.players.values()].at(-1);
  Object.assign(q,{x:castle.door-dir*(175-i*22),y:0,face:dir,grounded:true,inv:0});
  if(k==='banner')q.role='standard';
 }
 let firstFive=null,highest=0;
 for(tick=1;tick<=600&&a.won()===null;tick++){
  step();
  highest=Math.max(highest,castle.occupants);
  if(castle.occupants>=5)firstFive??=tick;
 }
 return {team,firstFive,highest,won:a.won()===team,winnerTick:a.won()===team?tick-1:null,remaining:castle.occupants};
}
const armies={
 ranged:['banner','archer','crossbowman','archer','crossbowman'],
 mixed:['knight','spearman','crossbowman','cavalry','archer','banner'],
 foot:['knight','spearman','axeman','knight','spearman'],
 understrength:['knight','spearman','axeman','crossbowman']
};
for(const [i,path] of process.argv.slice(2,4).entries()){
 const source=fs.readFileSync(path,'utf8');
 for(const [army,kinds] of Object.entries(armies))for(const team of [0,1])
  console.log(JSON.stringify({variant:i?'candidate':'baseline',army,...run(source,team,kinds)}));
}
