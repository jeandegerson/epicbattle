'use strict';
// Record the live recruit timeline, then replay it on both engines.
// Usage: node bench/cavalry-fixed-replay.cjs live-worker candidate-worker [seed] [CPU team] [seconds]
const fs=require('node:fs'),vm=require('node:vm');
const [live,candidate,seed='34804',side='0',duration='45']=process.argv.slice(2);
const inspect=`
const purchases=[],hits=[];
const buy=recruit,command=cpuCommand,damage=applyDamage;
recruit=(c,kind)=>{const gold=c.gold;const result=buy(c,kind);if(c.gold<gold)purchases.push({tick:battleTick,team:c.team,kind});return result;};
applyDamage=(p,d,x,y,dir,chip,crit,owner)=>{
 const hp=p.hp;damage(p,d,x,y,dir,chip,crit,owner);
 if(p.team!==undefined&&p.hp<hp)hits.push({tick:battleTick,id:p.id,team:p.team,unit:p.unit,
  hp:Math.round(p.hp),loss:Math.round(hp-p.hp),braced:!!p.braced,charging:!!p.charging,
  attack:+(p.attack||0).toFixed(2),owner:owner?.unit,x:Math.round(p.x)});
};
criticalState=118;variationState=207;
({players,arrows,castles,commanders,cpuKey,minds,recruit:(c,k)=>recruit(c,k),armySize,resetConquest,
 purchases,hits,tick:()=>battleTick,won:()=>victory,
 fixed:(orders,team)=>{
  const schedule=new Map();for(const q of orders)if(q.team===team){
   const list=schedule.get(q.tick)||[];list.push(q.kind);schedule.set(q.tick,list);
  }
  cpuCommand=()=>{
   // Keep the commander's ordinary observation and planning updates, but
   // replace the resulting purchases with the recorded live purchases.
   const real=recruit;recruit=()=>{};try{command();}finally{recruit=real;}
   for(const kind of schedule.get(battleTick)||[])recruit(commanders.get(cpuKey),kind);
  };
 }})
`;
function sim(file,start,team,seconds,schedule){
 const source=fs.readFileSync(file,'utf8'),rng=Object.create(Math);
 let tick=0,state=start,id=0,step;
 rng.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const self={setInterval:f=>step=f,postMessage(){}};
 const a=vm.runInNewContext(source+inspect,{Math:rng,self,Date:{now:()=>Math.floor(tick*1000/30)},crypto:{randomUUID:()=>String(++id)}});
 const cpu={team,cpu:true,gold:240},foe={team:1-team,gold:240};
 a.commanders.set(a.cpuKey,cpu);a.commanders.set({},foe);a.resetConquest();
 const byTick=new Map();
 if(schedule){
  a.fixed(schedule,team);
  for(const q of schedule)if(q.team===foe.team){const list=byTick.get(q.tick)||[];list.push(q.kind);byTick.set(q.tick,list);}
 }
 const plan=['cavalry','spearman','cavalry'],seenShots=new Set(),frames=[];
 let n=0;
 for(tick=1;tick<=seconds*30&&a.won()===null;tick++){
  if(schedule){for(const kind of byTick.get(a.tick())||[])a.recruit(foe,kind);}
  else if(tick%12===1&&a.armySize(foe.team)<25){
   const gold=foe.gold;a.recruit(foe,plan[n%plan.length]);if(foe.gold<gold)n++;
  }
  step();
  for(const x of a.arrows)if(x.team===team&&!/^(watch|castle)-/.test(x.owner))seenShots.add(x.id);
  if(tick%90===0||process.env.SPEAR_DETAIL==='1'&&tick>=510&&tick<=660&&tick%3===0){
   const all=[...a.players.values()].filter(p=>!p.dead),d=team===0?1:-1;
   const ranks=all.filter(p=>p.team===team&&p.role==='spearman');
   const bows=all.filter(p=>p.team===team&&p.role==='archer');
   const pack=p=>({id:p.id,x:Math.round(p.x),hp:Math.round(p.hp),v:Math.round((p.vx||0)*d),face:p.face*d,
    horseHP:p.horse&&Math.round(p.horse.hp),stamina:Math.round(p.st||0),down:+(p.down||0).toFixed(2),grounded:!!p.grounded,
    y:Math.round(p.y),order:p.input?.brace?'brace':p.input?.hit?'attack':p.input?.axis?'move':'hold',
    attack:+(p.attack||0).toFixed(2),charging:!!p.charging,braced:!!p.braced,decision:a.minds.get(p.id)?.rangedIntent?.kind,
    relief:a.minds.get(p.id)?.spearRelief?.tick===a.tick()?a.minds.get(p.id).spearRelief.kind:undefined,
    fallback:a.minds.get(p.id)?.spearFallback?.tick===a.tick()?a.minds.get(p.id).spearFallback.kind:undefined});
   frames.push({tick,shots:seenShots.size,ranks:ranks.map(pack),bows:bows.map(pack),
    riders:all.filter(p=>p.team!==team&&p.mounted).map(pack)});
  }
 }
 return {file,frames,hits:a.hits.filter(h=>h.team===team&&h.unit==='spearman'),purchases:a.purchases,
  gate:Math.round(a.castles[team].gate),victory:a.won()};
}
const recorded=sim(live,+seed,+side,+duration,null);
const same=sim(live,+seed,+side,+duration,recorded.purchases);
const changed=sim(candidate,+seed,+side,+duration,recorded.purchases);
const schedule=r=>JSON.stringify(r.purchases.map(({tick,team,kind})=>[tick,team,kind]));
console.log(JSON.stringify({seed:+seed,side:+side,samePurchaseSchedule:schedule(recorded)===schedule(same)&&schedule(same)===schedule(changed),live:same,candidate:changed}));
