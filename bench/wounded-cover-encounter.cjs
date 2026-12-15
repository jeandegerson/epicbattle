'use strict';
// Script the onset/loss of cover, but execute real retreat inputs and
// recovery ticks in the Pages Worker. Compare BASE_WORKER CANDIDATE_WORKER.
const fs=require('node:fs'),vm=require('node:vm');
function run(source,team,unit,state){
 let id=0,tick=0,step,seed=87;
 const rng=Object.create(Math);rng.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(source+`
 floorAt=()=>0;criticalState=118;variationState=207;
 ({players,commanders,minds,recruit,outposts,castles,
  clock:n=>{battleTick=n;},tick:()=>battleTick})
 `,{self:{setInterval:f=>{step=f},postMessage(){}},Math:rng,
 Date:{now:()=>40000+tick*1000/30},crypto:{randomUUID:()=>String(++id)}});
 const d=team===0?1:-1,own={team,gold:350},foe={team:1-team,gold:350};
 a.commanders.set({},own);a.commanders.set({},foe);
 for(const post of a.outposts)post.hp=0;
 function add(c,kind,x){
  a.recruit(c,kind);
  const p=[...a.players.values()].at(-1);
  Object.assign(p,{x:2100+d*x,y:0,grounded:true,face:c===own?d:-d,inv:0});
  return p;
 }
 const wounded=add(own,unit,0),cover=add(own,'spearman',-72),enemy=add(foe,'knight',145);
 let flanker;
 for(const p of [cover,enemy])p.bot=false;
 wounded.hp=31;
 a.clock(410);wounded.lastCombatTick=410;
 step();
 const m=a.minds.get(wounded.id);
 const initial=!!m.woundedRally;
 if(state==='down')cover.down=1.6;
 if(state==='flanked'||state==='distant'){flanker=add(foe,'knight',state==='flanked'?-85:-255);flanker.bot=false;}
 if(state==='retreat')cover.moraleRetreat=true;
 // Reproduce a threatened hold but do not script an actual weapon attack.
 let dropped=null,hold=0,resume=null,earlyRetreat=0;
 for(tick=1;tick<=285;tick++){
  cover.last=enemy.last=40000+tick*1000/30;if(flanker)flanker.last=enemy.last;
  if(state==='retreat'){cover.moraleRetreat=true;cover.input={axis:-d*.5};}
  step();
  if(tick<=15&&m.woundedRally&&(wounded.input?.axis||0)*d<-.1)earlyRetreat++;
  if(!m.woundedRally)dropped??=tick;
  else hold++;
  if(dropped!==null&&(wounded.input?.axis||0)*d>.15)resume??=tick;
 }
 return {team,unit,state,initial,dropped,hold,resume,earlyRetreat,hp:+wounded.hp.toFixed(1)};
}
for(const [i,file] of process.argv.slice(2,4).entries()){
 const source=fs.readFileSync(file,'utf8');
 for(const team of [0,1])for(const unit of ['knight','spearman','axeman'])for(const state of ['healthy','down','flanked','distant'])
  console.log(JSON.stringify({variant:i?'candidate':'baseline',...run(source,team,unit,state)}));
}
