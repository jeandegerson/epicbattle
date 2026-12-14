'use strict';

const ARMY_CAP=25;
const RECRUIT_COSTS=Object.freeze({knight:30,archer:25,spearman:30,standard:40,cavalry:90,dragon:200,axeman:45,giant:180,wizard:150});

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const fieldUnit=p=>p.unit!=='dragon'&&p.unit!=='wizard';
const foot=p=>fieldUnit(p)&&!p.mounted&&p.role!=='archer'&&p.role!=='standard';
const strength=p=>(p.hp||0)/100*(p.role==='archer'?.75:p.mounted?1.25:p.unit==='dragon'?1.6:1);

// This is a shared intent, not a script or a gameplay buff. Each soldier
// can override the plan when a local attack or personal retreat demands it.
function planSquad(team,allies,enemies,home,goal,tick,previous){
 const dir=team===0?1:-1,D=p=>p.x*dir,to=p=>dir*p,homeLine=home.door*dir,goalLine=goal.door*dir;
 const soldiers=allies.filter(fieldUnit);
 const guards=soldiers.filter(foot).sort((a,b)=>D(b)-D(a));
 const front=guards[0]||soldiers[0];
 const forward=front?D(front):homeLine;
 const army=soldiers.filter(p=>Math.abs(D(p)-forward)<580);
 const line=enemies.filter(p=>Math.abs(D(p)-forward)<580);
 const inbound=enemies.filter(p=>D(p)-homeLine<340&&-D(p)+homeLine<350);
 const exposed=soldiers.filter(p=>p.role==='archer'||p.role==='standard');
 const defensive=inbound.length>0&&inbound.some(p=>fieldUnit(p)||soldiers.some(q=>q.role==='archer'));
 let stage='press';
 if(defensive)stage='defend';
 else if(goal.gate<=0&&forward>goalLine-150)stage='occupy';
 else if(forward>goalLine-220)stage='breach';
 else if(line.length&&army.length>=2&&army.reduce((sum,p)=>sum+strength(p),0)+.60<line.reduce((sum,p)=>sum+strength(p),0)
  &&(previous?.stage==='rally'?tick<previous.since+95:tick>=(previous?.rallyCooldown||0)))stage='rally';
 else if(previous?.stage==='rally'&&tick<previous.since+23&&line.length)stage='rally';
 const since=stage===previous?.stage?previous.since:tick;
 const rallyCooldown=stage!=='rally'&&previous?.stage==='rally'?tick+110:previous?.rallyCooldown||0;
 const assigned=new Map(),load=new Map();
 const rec=(p)=>assigned.get(p.id)||{};
 const put=(p,value)=>assigned.set(p.id,{...rec(p),...value});
 const main=stage==='defend'?inbound:enemies;
 const threatened=new Set();
 for(const p of exposed){
  if(!main.some(q=>fieldUnit(q)&&Math.abs(p.x-q.x)<220))continue;
  const cover=guards.filter(q=>!threatened.has(q.id)&&Math.abs(p.x-q.x)<265&&q.hp>30)
   .sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];
  if(!cover)continue;
  const e=main.reduce((a,q)=>!a||Math.abs(q.x-p.x)<Math.abs(a.x-p.x)?q:a,null);
  const side=Math.sign((e?.x??goal.door)-p.x)||dir;
  put(cover,{escort:p.id,position:p.x+side*58});
  threatened.add(cover.id);
 }
 for(const p of soldiers){
  const close=p.role==='archer'?570:p.mounted?680:335;
  let target=null,best=Infinity;
  for(const q of main){
   const gap=Math.abs(p.x-q.x);
   if(gap>close||q.unit==='dragon'&&q.y-p.y>70&&p.role!=='archer')continue;
   const committed=(load.get(q.id)||0)*(p.role==='archer'?25:58);
   const aThreat=q.attack>0&&gap<130?54:0;
   const vulnerable=(q.down>.2||q.stagger>.14||q.hp<25)?26:0;
   const counters=p.role==='archer'&&q.unit==='dragon'?140:p.role==='spearman'&&q.mounted?95:0;
   const defend=(stage==='defend'&&D(q)<homeLine+165)?55:0;
   const retained=previous?.orders?.get(p.id)?.target===q.id?35:0;
   const score=gap+Math.abs(p.y-q.y)*.20+committed+(q.inv?75:0)-aThreat-vulnerable-counters-defend-retained;
   if(score<best){best=score;target=q}
  }
  if(target){put(p,{target:target.id});load.set(target.id,(load.get(target.id)||0)+1);}
 }
 if(stage==='defend'){
  const garrison=guards.slice().sort((a,b)=>Math.abs(a.x-home.door)-Math.abs(b.x-home.door));
  const needed=Math.min(garrison.length,Math.max(1,Math.min(4,inbound.filter(fieldUnit).length+1)));
  for(let i=0;i<needed;i++)put(garrison[i],{position:home.door+dir*(54+49*i),recall:true});
  for(const p of exposed)if(Math.abs(p.x-home.door)<970)put(p,{position:home.door+dir*(p.role==='standard'?10:26),recall:true});
 }else if(stage==='rally'){
  // Front rank slows while stragglers close the gap. Give one melee unit
  // permission to probe so neither army freezes against another rally.
  const nearestLine=line.reduce((px,q)=>Math.min(px,D(q)),Infinity);
  const anchor=clamp(forward-77,homeLine+55,Math.max(homeLine+55,nearestLine-154));
  for(const [i,p] of guards.entries())if(i>0||guards.length>2)put(p,{position:to(anchor-31*Math.min(i,4)),rally:true});
  for(const p of exposed)put(p,{position:to(anchor-(p.role==='archer'?138:81)),rally:true});
 }else if(stage==='press'&&guards.length>1){
  for(const [i,p] of guards.entries()){
   if(i===0&&guards.some(q=>D(p)-D(q)>260)&&line.length)put(p,{position:to(forward-25),rally:true});
   else if(i>0&&forward-D(p)>105)put(p,{position:to(Math.max(homeLine+55,forward-38*i)),follow:true});
  }
 }
 for(const p of exposed){
  if(rec(p).position!==undefined||!guards.length||stage==='occupy')continue;
  const ordered=guards.slice().sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x));
  const shield=ordered.find(q=>D(q)>D(p)-60)||ordered[0];
  put(p,{position:shield.x-dir*(p.role==='archer'?119:71),follow:true});
 }
 return {stage,since,rallyCooldown,orders:assigned};
}
// Mounted speed should build a useful screen, not split the army. The horse
// can still commit to contact, but an uncommitted rider rejoins reachable
// allies before riding off on its own.
function mountedFormation(p,allies,nearest,dir,m,tick){
 if(!p.mounted||p.attack||p.charging)return null;
 const gap=nearest?Math.abs(p.x-nearest.x):Infinity;
 if(gap<215){m.rideAssembly=null;return null;}
 const support=allies.filter(a=>a.id!==p.id&&!a.dead&&a.unit!=='dragon'&&a.hp>25
   &&Math.abs(p.y-a.y)<118&&Math.abs(p.x-a.x)<720);
 if(!support.length){m.rideAssembly=null;return null;}
 // Screen the leading infantry where available; only then use another
 // reachable ally as anchor. Favor the front rather than trailing units.
 const infantry=support.filter(foot);
 if(!infantry.length){m.rideAssembly=null;return null;}
 const group=infantry;
 const line=group.reduce((best,q)=>dir*(q.x-best.x)>0?q:best);
 const ahead=dir*(p.x-line.x);
 if(gap<560&&Math.abs(ahead)<175){m.rideAssembly=null;return null;}
 if(tick<(m.rideAssemblyCooldown||0))return null;
 const hold=m.rideAssembly;
 if(!hold||hold.id!==line.id||dir*(line.x-hold.x)>30){
  m.rideAssembly={id:line.id,x:line.x,tick};
 }else if(tick-hold.tick>140){
  // An unreachable/stationary anchor must not freeze the rider indefinitely.
  m.rideAssembly=null;m.rideAssemblyCooldown=tick+115;
  return null;
 }
 return {position:line.x+dir*95,speed:ahead>195?.63:.46};
}
function chooseRecruit(own,enemies,home,gold,profile,tick){
 if(own.length>=ARMY_CAP)return null;
 const afford=role=>gold>=RECRUIT_COSTS[role];
 const dir=home.door<1000?1:-1,count=(kind,field='unit')=>own.filter(p=>p[field]===kind).length;
 const local=enemies.filter(p=>Math.abs(p.x-home.door)<580);
 const archers=count('archer'),spears=count('spearman'),knights=count('knight'),horse=count('cavalry'),dragon=count('dragon');
 if(local.length){
  if(local.some(p=>p.unit==='dragon'||p.unit==='giant')&&archers<2&&afford('archer'))return 'archer';
  if(local.some(p=>p.mounted)&&spears<3&&afford('spearman'))return 'spearman';
  if(knights<2&&afford('knight'))return 'knight';
  if(afford('spearman')&&spears<archers+2)return 'spearman';
  return afford('archer')?'archer':null;
 }
 const line=knights+spears+count('axeman');
 if(line>=3&&!count('giant')&&afford('giant')&&enemies.filter(p=>p.role!=='archer'&&Math.abs(p.x-home.door)<2150).length>=3)return 'giant';
 if(line>=2&&count('axeman')<2&&afford('axeman')&&(enemies.filter(p=>p.role==='knight').length>=2||own.length>=4))return 'axeman';
 if(line<2&&afford('knight'))return knights>spears?'spearman':'knight';
 if(archers<Math.min(3,Math.max(1,Math.ceil(line/2)))&&afford('archer'))return 'archer';
 if(line>=2&&archers&&enemies.length>=3&&!count('wizard')&&afford('wizard'))return 'wizard';
 if(line>=3&&!count('standard')&&afford('standard'))return 'standard';
 if(own.length>=4&&!dragon&&own.length<ARMY_CAP&&(home.gate>120||own.length>=7)){
  if(afford('dragon'))return 'dragon';
  // A healthy line can afford to save, but an empty treasury is not a
  // reason to stop reinforcing a broken line.
  const active=own.filter(p=>p.x*dir>home.door*dir+260&&p.hp>35).length;
  if(line>=4&&active>=3&&tick>480)return null;
 }
 if(line>=3&&afford('cavalry')&&!horse&&enemies.filter(q=>q.role==='spearman').length<3)return 'cavalry';
 if(afford('knight')&&knights<=spears+Math.round((profile??.6)*.7))return 'knight';
 if(afford('spearman'))return 'spearman';
 return afford('archer')&&archers<3?'archer':null;
}
module.exports={planSquad,chooseRecruit,mountedFormation,RECRUIT_COSTS,ARMY_CAP};
