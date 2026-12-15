'use strict';
// Compare normal squad inputs before and after a scripted incapacitation.
// Usage: node bench/rear-reserve-handoff.cjs BASE_WORKER CANDIDATE_WORKER
const fs=require('node:fs'),vm=require('node:vm');
function run(source,team,fixture,seed){
 const d=team===0?1:-1,x=2250;
 let state=seed,step,id=0,tick=0;
 const rng=Object.create(Math);rng.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(source+`
 floorAt=()=>0;damageVariationRoll=()=>.5;criticalRoll=()=>.5;
 ({commanders,players,minds,recruit,outposts,castles,rearReserves,tick:()=>battleTick})
 `,{self:{setInterval:f=>{step=f},postMessage(){}},Math:rng,Date:{now:()=>45000+tick*1000/30},
 crypto:{randomUUID:()=>String(++id)}});
 const own={team,gold:300},foe={team:1-team,gold:300};
 a.commanders.set({},own);a.commanders.set({},foe);
 for(const t of a.outposts)t.hp=0;
 for(const c of a.castles)for(const post of c.towers)for(const q of post.archers)q.dead=true;
 function add(c,unit,dx){
  a.recruit(c,unit);
  const p=[...a.players.values()].at(-1);
  Object.assign(p,{x:x+d*dx,y:0,face:c===own?d:-d,grounded:true,inv:0});
  return p;
 }
 const first=add(own,'knight',37),backup=add(own,'knight',78);
 let extra=null;
 const line=[add(own,'spearman',154),add(own,'knight',206)];
 const bow=add(own,'archer',-95),enemy=add(foe,'axeman',-138),front=add(foe,'knight',272);
 front.bot=enemy.bot=false;
 Object.assign(enemy,{face:d,charging:true,charge:.2,input:{axis:d*.27,hit:true}});
 const changes=[];
 let initialUntil=null,untilAfter=null,firstBackupTurn=null,frontMarked=0;
 for(tick=1;tick<=26;tick++){
  for(const q of a.players.values())if(!q.bot)q.last=45000+tick*1000/30;
  if(tick===8){
   if(fixture==='killed')first.dead=3;
   else if(fixture!=='healthy')first.down=1.6;
   if(fixture==='thin')line[1].dead=3;
   if(fixture==='fled')Object.assign(enemy,{x:x-d*270,vx:-d*170,face:-d,charging:false,input:{axis:-d*.60}});
  }
  if(tick===11&&fixture==='chain')extra=add(own,'knight',84);
  if(tick===12&&fixture==='chain')backup.down=1.6;
  step();
  const r=a.rearReserves[team];
  if(tick===5)initialUntil=r?.until??null;
  if(r?.guard===backup){untilAfter??=r.until;}
  if(backup.face===-d)firstBackupTurn??=tick;
  const marker=[first,backup,extra,...line].find(p=>p&&a.minds.get(p.id)?.rearReserveTick===a.tick());
  if(marker&&line.includes(marker))frontMarked++;
  const name=marker===first?'first':marker===backup?'backup':marker===extra&&extra?'third':null;
  if(name&&changes.at(-1)?.[0]!==name)changes.push([name,tick]);
 }
 return {team,fixture,seed,changes,initialUntil,untilAfter,firstBackupTurn,frontMarked,bowHP:Math.round(bow.hp)};
}
if(require.main===module)for(const [i,f] of process.argv.slice(2,4).entries()){
 const source=fs.readFileSync(f,'utf8');
 for(const team of [0,1])for(const fixture of ['knocked','killed','healthy','thin','fled','chain'])for(const seed of [87,17402,34804])
  console.log(JSON.stringify({variant:i?'candidate':'baseline',...run(source,team,fixture,seed)}));
}
module.exports={run};
