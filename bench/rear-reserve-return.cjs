'use strict';
// Mirrored reserve handoff on the real Worker. Only the intruder and fixture threats are scripted.
// Usage: node bench/rear-reserve-return.cjs BASE_WORKER CANDIDATE_WORKER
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
 line.push(add(own,'knight',190));
 const bow=add(own,'archer',-97),rear=add(foe,'axeman',fixture==='pursuit'?-143:-117),front=add(foe,'knight',226);
 front.bot=rear.bot=false;
 rear.face=d;
 const order={axis:d*.2,hit:true};
 rear.input=order;
 Object.assign(rear,{charging:order.hit,charge:order.hit?.2:0});
 let firstGuard=null,lastGuard=null,ordersAfter=0,turnAt=null,fledAt=null,progressAtFlee=null,at30=null,at46=null;
 for(tick=1;tick<=69;tick++){
  for(const q of a.players.values())if(!q.bot)q.last=45000+tick*1000/30;
  if(tick===13&&fixture!=='presses'){
   fledAt=tick;progressAtFlee=d*(guard.x-x);
   // The line took a step forward during the interception.
   Object.assign(line[0],{x:x+d*214,vx:0});
   Object.assign(line[1],{x:x+d*250,vx:0});
   front.x=x+d*325;
   if(fixture==='dead'){rear.dead=3;}
   else{
    Object.assign(rear,{x:bow.x-d*94,vx:-d*194,attack:0,charging:false,charge:0,face:-d,input:{axis:-d*.64}});
   }
   if(fixture==='second-threat'){
    const q=add(foe,'axeman',-125);q.bot=false;q.input={axis:d*.2,hit:true};q.face=d;
   }
   if(fixture==='thin')line[1].dead=3;
  }
  step();
  if(a.minds.get(guard.id).rearReserveTick===a.tick()){firstGuard??=tick;lastGuard=tick;if(fledAt)ordersAfter++;}
  if(fledAt&&guard.face===d)turnAt??=tick;
  if(tick===30)at30=Math.round(d*(guard.x-x)-(progressAtFlee??d*(guard.x-x)));
  if(tick===46)at46=Math.round(d*(guard.x-x)-(progressAtFlee??d*(guard.x-x)));
 }
 return {team,fixture,seed,firstGuard,lastGuard,ordersAfter,turnAt,at30,at46,
  bowHP:Math.round(bow.hp),guardHP:Math.round(guard.hp)};
}
if(require.main===module)for(const [i,f] of process.argv.slice(2,4).entries()){
 const s=fs.readFileSync(f,'utf8');
 for(const team of [0,1])for(const fixture of ['flees','dead','second-threat','thin','presses'])for(const seed of [87,17402,34804])
  console.log(JSON.stringify({variant:i?'candidate':'baseline',...run(s,team,fixture,seed)}));
}
module.exports={run};
