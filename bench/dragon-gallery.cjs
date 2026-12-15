'use strict';
const fs=require('node:fs'),vm=require('node:vm');
function encounter(source,{team=0,kind='castle',seed=17402,slope=0,shoot=true,roll=.5,recruit=false}={}){
 let step,id=0,tick=0,state=seed;
 const rng=Object.create(Math);rng.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(source+`\n
  variationState=207;criticalState=118;
  ({commanders,players,castles,outposts,recruit,resetConquest,nextEnemyWatch,watchRecruits,occupyRangedPerch,tick:()=>battleTick,
    setFloor:function(f){floorAt=f},setRoll:function(f){damageVariationRoll=f}})`,
  {self:{setInterval(fn){step=fn},postMessage(){}},Math:rng,Date:{now:()=>100000+tick*1000/30},crypto:{randomUUID:()=>String(++id)}});
 const red={team,gold:240},blue={team:1-team,gold:240};
 a.commanders.set({},red);a.commanders.set({},blue);a.resetConquest();
 if(kind==='castle'||kind==='inner')for(const t of a.outposts)t.hp=0;
 const c=a.castles[1-team],dir=team===0?1:-1;
 if(kind==='inner')c.gate=0;
 const front=c.towers.find(t=>dir*(t.x-c.door)<0),back=c.towers.find(t=>t!==front);
 const gallery=kind==='watch'?a.nextEnemyWatch(team):kind==='inner'?back:front;
 if(kind==='inner')for(const archer of front.archers)archer.dead=true;
 const floor=x=>65+Math.max(-50,Math.min(50,(x-gallery.x)*dir*slope));
 a.setFloor(floor);a.setRoll(()=>roll);
 a.recruit(red,'dragon');
 const p=[...a.players.values()].find(p=>p.unit==='dragon');
 p.x=gallery.x-315*dir;p.y=floor(p.x)+100;p.vx=0;p.vy=0;p.dragonMode='travel';p.grounded=false;
 if(recruit){
  a.recruit(blue,'crossbowman');
  const r=[...a.players.values()].find(p=>p.unit==='crossbowman');
  gallery.archers.at(-1).dead=true;a.occupyRangedPerch(r,gallery);
 }
 if(!shoot)for(const post of [...a.outposts,...a.castles.flatMap(c=>c.towers)])for(const archer of post.archers)archer.nextShot=1e9;
 const events=[];let pass=0,mode=null,first=null,unhurtBeforeRelease=true;
 let hp=Array.from(gallery.archers,q=>q.hp);
 for(tick=1;tick<=400&&!p.dead;tick++){
  step();
  if(mode!=='breath'&&p.dragonMode==='breath')pass++;
  mode=p.dragonMode;
  const now=Array.from(gallery.archers,q=>q.hp);
  const changed=now.flatMap((v,i)=>v<hp[i]?[[i,hp[i],v]]:[]);
  if(changed.length){
   if(mode!=='breath')unhurtBeforeRelease=false;
   first??=tick;
   events.push({pass,tick,hits:changed,x:Math.round(p.x-gallery.x),height:Math.round(p.y-floor(p.x))});
  }
  hp=now;
  if(hp.every(h=>h===0))break;
 }
 return {team,kind,seed,slope,shoot,roll,recruit,first,events,hp,dragonHP:p.hp,gate:c.gate,
   otherCastleHP:Array.from(c.towers.find(t=>t!==gallery)?.archers||[],q=>q.hp),noEarlyHit:unhurtBeforeRelease};
}
if(require.main===module)for(const [i,f] of process.argv.slice(2,4).entries()){
 const s=fs.readFileSync(f,'utf8');
 for(const kind of ['watch','castle','inner'])for(const team of [0,1])for(const slope of [-.14,0,.14])
  console.log(JSON.stringify({variant:i?'candidate':'baseline',...encounter(s,{kind,team,slope})}));
}
module.exports={encounter};
