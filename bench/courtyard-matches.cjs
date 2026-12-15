'use strict';
// Usage: node bench/courtyard-matches.cjs BASE_WORKER CANDIDATE_WORKER [seconds].
const fs=require('node:fs'),vm=require('node:vm');
const plans={mixed:['knight','spearman','archer','crossbowman','giant','wizard'],
 bows:['archer'], escorted:['spearman','spearman','spearman','crossbowman','archer','knight'], cavalry:['cavalry','spearman','cavalry'],pivot:['knight','archer','archer']};
const duration=Number(process.argv[4]||240);
function run(source,seed,side,scenario){
 let counter=0,step,now=0,state=seed;
 const rng=Object.create(Math);rng.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const self={setInterval:f=>{step=f;},postMessage(){}};
 const box=vm.createContext({self,Math:rng,Date:{now:()=>now},crypto:{randomUUID:()=>String(++counter)}});
 const a=vm.runInContext(source+'\ncriticalState=118;variationState=207;({commanders,cpuKey,castles,outposts,players,watchRecruits,armySize,arrows,minds,recruit,resetConquest,won:()=>victory,family:()=>landscapeFamily})',box);
 const cpu={team:side,gold:240,cpu:true},rival={team:1-side,gold:240};
 a.commanders.set(a.cpuKey,cpu);a.commanders.set({},rival);a.resetConquest();
 let turn=0,tick=0,firstBreach=null,breachTime=[null,null],firstHold=[null,null],peakHold=[0,0],bolts=0,arrows=0,volleys=0;const seen=new Set(),decisions={},reserves=new Set();
 for(tick=1;tick<=duration*30&&a.won()===null;tick++){
  now=Math.floor(tick*1000/30);
  if(tick%12===1&&a.armySize(rival.team)<25){
   const plan=scenario==='pivot'&&tick>=2100?['spearman','cavalry','axeman']:plans[scenario];
   const g=rival.gold;a.recruit(rival,plan[turn%plan.length]);if(rival.gold<g)turn++;
  }
  step();
  for(const z of a.arrows)if(!seen.has(z.id)){
   seen.add(z.id);if(z.fieldBolt){bolts++;if(a.minds.get(z.owner)?.preparedVolleyFired===tick)volleys++;}
   if(!z.bolt&&!/^(castle|watch)-/.test(z.owner))arrows++;
  }
  for(const [j,c] of a.castles.entries())if(c.gate<=0){
   breachTime[j]??=+(tick/30).toFixed(2);
   if(c.occupants>=5)firstHold[j]??=+(tick/30).toFixed(2);
   peakHold[j]=Math.max(peakHold[j],+(c.capture||0).toFixed(2));
  }
  if(tick%30===0){
   for(const p of a.players.values()){
    const kind=a.minds.get(p.id)?.rangedIntent?.kind;
    if(p.role==='archer'&&!p.dead&&kind)decisions[kind]=(decisions[kind]||0)+1;
   }
   for(const [id] of a.watchRecruits)reserves.add(id);
   if(firstBreach===null&&a.castles.some(c=>c.gate<=0))firstBreach=tick/30;
  }
 }
 return {scenario,seed,side,map:a.family(),result:a.won()===null?'timeout':a.won()===side?'CPU':'script',
  seconds:Math.min(duration,Math.round(tick/30)),gate:a.castles.map(c=>Math.round(c.gate)),firstBreach,
  standingWatches:a.outposts.filter(t=>t.hp>0).length,bolts,arrows,
  paidReserves:reserves.size,volleys,breachTime,firstHold,peakHold,decisions};
}
for(const seed of (process.env.RANGED_SEEDS||"8701,17402").split(",").map(Number))for(const side of [0,1])for(const plan of (process.env.RANGED_SCENARIOS||Object.keys(plans).join(",")).split(",")){
 for(const [i,file] of process.argv.slice(2,4).entries()){
  console.log(JSON.stringify({variant:i?'candidate':'baseline',...run(fs.readFileSync(file,'utf8'),seed,side,plan)}));
 }
}
