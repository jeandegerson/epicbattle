'use strict';
// Mirrored archer breach on the actual Worker. No combat stats are altered.
// Usage: node bench/rear-guard-encounter.cjs BASE_WORKER CANDIDATE_WORKER
const fs=require('node:fs'),vm=require('node:vm');
function run(source,team,fixture,seed){
 const d=team===0?1:-1,x=2290;
 let state=seed,step,id=0,tick=0;
 const rng=Object.create(Math);rng.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(source+`
 floorAt=()=>0;damageVariationRoll=()=>.5;criticalRoll=()=>.5;
 ({commanders,players,minds,recruit,outposts,castles,tick:()=>battleTick})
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
  if(p.horse)Object.assign(p.horse,{x:p.x,y:p.y,face:p.face});
  return p;
 }
 const guard=add(own,'knight',40),line=[add(own,'spearman',113)];
 if(fixture!=='thin')line.push(add(own,'knight',190));
 const bow=add(own,'archer',-97),rear=add(foe,'axeman',fixture==='pursuit'?-143:-117),front=add(foe,'knight',226);
 front.bot=rear.bot=false;
 rear.face=d;
 const order={axis:d*.2,hit:fixture!=='idle'};
 rear.input=order;
 Object.assign(rear,{charging:order.hit,charge:order.hit?.2:0});
 let horse;
 if(fixture==='cavalry'){
  horse=add(foe,'cavalry',255);
  horse.vx=-d*225;horse.face=-d;horse.bot=false;horse.input={axis:-d};
 }
 let firstGuard=null,firstTurn=null,guardToward=0,firstFrontRetreat=null,marked=0;
 for(tick=1;tick<=(fixture==='pursuit'?140:42);tick++){
  for(const q of a.players.values())if(!q.bot)q.last=45000+tick*1000/30;
  // The fixture opens a live gap; the intruder does not need to deal a
  // scripted injury. A known threat may attack after its ordinary windup.
  if(fixture==='pursuit'&&tick===8)rear.bot=true;
  if(tick===16&&fixture!=='pursuit')rear.input={axis:d*.20};
  if(horse&&tick<=20){
   // Keep this scripted charge visible for the entire opening window.
   horse.x=x+d*(260-tick*2);horse.vx=-d*220;horse.face=-d;horse.y=0;
  }
  step();
  if(a.minds.get(guard.id).rearReserveTick===a.tick())firstGuard??=tick;
  if(line.some(p=>a.minds.get(p.id)?.rearReserveTick===a.tick()))marked++;
  if(guard.face===-d)firstTurn??=tick;
  if(tick<=15&&(guard.input?.axis||0)*d<-.15)guardToward++;
  if(line.some(p=>(p.input?.axis||0)*d<-.2&&p.face===-d))firstFrontRetreat??=tick;
 }
 return {team,fixture,seed,firstGuard,firstTurn,guardToward,firstFrontRetreat,marked,
  bowHP:Math.round(bow.hp),rearHP:Math.round(rear.hp),guardHP:Math.round(guard.hp)};
}
if(require.main===module)for(const [i,f] of process.argv.slice(2,4).entries()){
 const s=fs.readFileSync(f,'utf8');
 for(const team of [0,1])for(const fixture of ['breach','pursuit','thin','idle','cavalry'])for(const seed of [87,17402,34804])
  console.log(JSON.stringify({variant:i?'candidate':'baseline',...run(s,team,fixture,seed)}));
}
module.exports={run};
