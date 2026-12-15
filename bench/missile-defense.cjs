'use strict';
// Usage: node bench/missile-defense.cjs BASE_WORKER CANDIDATE_WORKER
const fs=require('node:fs'),vm=require('node:vm');
const base=fs.readFileSync(process.argv[2]||require.resolve('../pages-battle-worker.js'),'utf8');
const mock=`
 floorAt=()=>0;criticalRoll=()=>.5;damageVariationRoll=()=>.5;
 const tally={shield:0,parry:0,body:0,miss:0};
 const resolveOriginal=resolveArrowImpact;
 resolveArrowImpact=(arrow,x,y)=>{
  const p=players.values().next().value,s=p.impactSeq||0,h=p.hp,k=p.axeDeflectSeq||0;
  const hit=resolveOriginal(arrow,x,y);
  if(hit){if((p.axeDeflectSeq||0)!==k)tally.parry++;
   else if(p.hp<h||p.impactSeq!==s){if(p.hitZone==='shield')tally.shield++;else tally.body++;}}
  return hit;
 };
 ({players,commanders,castles,outposts,recruit,arrows,tally,resetConquest,
 reset:()=>{for(const t of outposts)t.hp=0;for(const c of castles)for(const post of c.towers)for(const q of post.archers)q.dead=true;}})
`;
const cases=[
 ['spaced-front',60,[30,40,66],false,false],
 ['burst-front',3,[30,40,66],false,false],
 ['crossbow-front',60,[30,40,66],false,true],
 ['spaced-rear',60,[30,40,66],true,false],
 ['spaced-torso',60,[39,40,42],false,false],
 ['burst-torso',3,[39,40,42],false,false]
];
function trial(source,role,team,seed,delay,heights,rear,bolt){
 let id=0,tick=0,step,state=seed;
 const rng=Object.create(Math);rng.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const sim=vm.runInNewContext(source+mock,{
  self:{setInterval:f=>step=f,postMessage(){}},Math:rng,Date:{now:()=>1e5+tick*1000/30},crypto:{randomUUID:()=>String(++id)}
 });
 const own={team,gold:240},foe={team:1-team,gold:240},dir=team===0?1:-1;
 sim.commanders.set({},own);sim.commanders.set({},foe);sim.reset();
 sim.recruit(own,role);
 const p=sim.players.values().next().value;
 Object.assign(p,{x:2300,y:0,grounded:true,inv:0,face:dir,vx:0});
 const initial=p.hp;
 // Keep the fixture's target near one point so it compares access to defenses,
 // not a knight running in front of or past an already-scripted projectile.
 const shotDirection=rear?-dir:dir,velocity=bolt?1050:800;
 const first=10;
 for(tick=1;tick<=first+delay*(heights.length-1)+30;tick++){
  if(tick>=first&&(tick-first)%delay===0&&(tick-first)/delay<heights.length){
   const i=(tick-first)/delay,d=168+(seed%13),t=d/velocity,vy=0;
   sim.arrows.push({id:'shot-'+seed+'-'+team+'-'+i,owner:'script',team:1-team,x:p.x+shotDirection*d,y:p.y+heights[(i+seed)%heights.length]+190*t*t,
    vx:-shotDirection*velocity,vy,damage:bolt?42:18,...(bolt?{bolt:true,fieldBolt:true}:{}),life:1,honor:0});
  }
  // Preserve decision state and guard/crouch action, while removing net
  // horizontal displacement between ticks for repeatable shot geometry.
  p.x=2300;p.vx=0;p.knock=0;
  step();
 }
 return {...sim.tally,damage:initial-p.hp,dead:p.hp<=0};
}
const variant=process.argv[3]?fs.readFileSync(process.argv[3],'utf8'):null;
for(const [label,delay,heights,rear,bolt] of cases){
 for(const role of ['knight','spearman','axeman']){
  for(const [ver,src] of (variant?[['live',base],['candidate',variant]]:[['live',base]])){
   const row={variant:ver,case:label,role,shield:0,parry:0,body:0,other:0,damage:0,dead:0};
   for(const team of [0,1])for(let seed=1;seed<=24;seed++){
    const r=trial(src,role,team,seed,delay,heights,rear,bolt);
    row.shield+=r.shield;row.parry+=r.parry;row.body+=r.body;
    row.other+=heights.length-r.shield-r.parry-r.body;row.damage+=r.damage/48;row.dead+=Number(r.dead);
   }
   console.log(JSON.stringify(row));
  }
 }
}
