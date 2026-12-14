'use strict';

// Army-level decisions for the computer commander only. No economy, damage,
// stamina or perception rules are changed here.
const ready=p=>!p.dead&&!p.down&&!p.moraleRetreat&&!p.wizardCaught&&!p.grabbedBy&&!p.hurled;
const bow=p=>p.role==='archer';
const foot=p=>['knight','spearman','axeman'].includes(p.role)&&!p.mounted;
const weight=p=>Math.min(1.2,Math.max(.24,p.hp/(p.unit==='giant'?320:p.unit==='dragon'?190:100)))*
 (p.unit==='giant'?2.5:p.unit==='dragon'?2:p.mounted?1.6:bow(p)?.75:p.unit==='wizard'?1.15:1);
const total=units=>units.reduce((v,p)=>v+weight(p),0);
const aim=(plan,p,order)=>plan.orders.set(p.id,{...plan.orders.get(p.id),...order});

function counterRecruit(own,enemies,home,gold,costs){
 const dir=home.door<2400?1:-1;
 const live=own.filter(ready),foes=enemies.filter(ready);
 const nearby=foes.filter(q=>dir*(q.x-home.door)<780);
 const guards=live.filter(q=>dir*(q.x-home.door)<920);
 const crisis=nearby.length>0&&(home.gate<=0||total(nearby)>total(guards)+.55);
 const front=live.reduce((x,p)=>dir*(p.x-x)>0?p.x:x,home.door);
 const approaching=foes.filter(q=>Math.abs(q.x-front)<950);
 const active=crisis?nearby:approaching.length>=3?approaching:foes;
 const ours=crisis?guards:live;
 const riders=active.filter(q=>q.mounted).length;
 const spears=ours.filter(q=>q.role==='spearman').length;
 const bows=ours.filter(bow).length;
 const shielded=active.filter(q=>q.role==='knight'&&!q.mounted&&!q.shieldBroken).length;
 const axes=ours.filter(q=>q.role==='axeman').length;
 const afford=r=>gold>=costs[r];
 // Count horses, not the unit's original recruitment type.
 if(riders>0&&spears<Math.min(4,Math.ceil(riders*1.15))&&afford('spearman'))return 'spearman';
 if(riders>=2&&riders>=active.length*.42&&spears>=2){
  // Pikes break the charge; arrows and axes finish the stalled riders.
  // Avoid buying an army of nothing but pikes against repeated cavalry.
  if(bows<Math.min(4,Math.ceil(spears*.75))&&afford('archer'))return 'archer';
  if(axes<Math.min(3,Math.floor(spears/2))&&afford('axeman'))return 'axeman';
 }
 if(active.some(q=>q.unit==='dragon'||q.unit==='giant')&&bows<(crisis?3:4)&&
    (ours.some(foot)||!crisis)&&afford('archer'))return 'archer';
 if(shielded>=3&&shielded>=active.length*.40&&axes<Math.min(4,Math.ceil(shielded*.55))&&afford('axeman'))return 'axeman';
 // No saving for a champion when the gate needs a body right now.
 if(crisis&&afford('knight')&&guards.filter(foot).length<Math.min(4,nearby.length+1))return 'knight';
 // Use a live frontline to turn one wizard into a threat against a packed
 // formation, not a lone expensive recruit marching out of a broken gate.
 const cluster=active.some(q=>active.filter(e=>Math.abs(e.x-q.x)<=170).length>=5);
 if(!crisis&&cluster&&live.filter(foot).length>=4&&!own.some(q=>q.unit==='wizard')&&afford('wizard'))return 'wizard';
 return undefined;
}

function commandPlan(plan,team,allies,enemies,castles,towers,tick,previous){
 const dir=team===0?1:-1,home=castles[team],away=castles[1-team];
 const D=p=>dir*p.x,live=allies.filter(ready),foes=enemies.filter(ready);
 const line=live.filter(foot);
 const front=line.reduce((x,p)=>Math.max(x,D(p)),dir*home.door);
 const local=foes.filter(q=>Math.abs(D(q)-front)<710);
 const ours=live.filter(q=>Math.abs(D(q)-front)<610);
 const tower=D0=>towers.filter(t=>t.team===team&&t.hp>0&&D(t)<=D0+125&&D(t)>D0-440)
  .reduce((best,t)=>!best||D(t)>D(best)?t:best,null);
 const refuge=tower(front);
 const close=local.reduce((x,q)=>Math.min(x,D(q)),Infinity);
 const old=previous?.command;
 let command={mode:'press',retry:old?.retry??0};
 // Stop feeding the losing fight one soldier at a time. Meet the next
 // wave at an intact watchtower, but never sit there indefinitely.
 if(old?.mode==='hold'&&!(refuge&&refuge.id===old.tower&&tick<old.until)){
  command.retry=tick+240;
 }
 if((plan.stage==='press'||plan.stage==='rally')&&away.gate>0&&refuge&&line.length&&local.length>=2&&
   close>=D(refuge)+95&&close<=D(refuge)+610&&
   ((old?.mode==='hold'&&old.tower===refuge.id&&tick<old.until&&total(local)>total(ours)*1.03)||
    (old?.mode!=='hold'&&tick>=command.retry&&total(local)>total(ours)*1.36+.35))){
  command={mode:'hold',tower:refuge.id,until:old?.mode==='hold'?old.until:tick+115,retry:command.retry};
  const anchor=D(refuge)+85;
  for(const p of live)if((foot(p)||bow(p)||p.mounted)&&D(p)>D(refuge)-540&&D(p)<close+35){
   const slot=bow(p)?-88:p.role==='spearman'?40:p.mounted?-22:12;
   aim(plan,p,{hold:dir*(anchor+slot),bowRush:false});
  }
 }
 // Give spears the approaching horse; leave the rest of the line free to
 // engage its own target instead of sending everybody after the lancer.
 if(plan.stage!=='occupy')for(const p of line.filter(q=>q.role==='spearman')){
  const rider=local.filter(q=>q.mounted&&Math.abs(q.x-p.x)<280&&dir*(q.x-p.x)>15&&
   dir*(q.vx||0)<-45).sort((a,b)=>Math.abs(p.x-a.x)-Math.abs(p.x-b.x))[0];
  if(rider)aim(plan,p,{target:rider.id});
 }
 if(old?.mode==='hold'&&command.mode!=='hold')command.retry=tick+240;
 plan.command=command;
 return plan;
}
module.exports={counterRecruit,commandPlan};
