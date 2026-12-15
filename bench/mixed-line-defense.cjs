'use strict';
// Isolated, finite encounters with ordinary units and a fixed opening.
// Usage: node bench/mixed-line-defense.cjs BASE_WORKER CANDIDATE_WORKER
const fs=require('node:fs'),vm=require('node:vm');
const mock=`
floorAt=()=>0;criticalState=118;variationState=207;
const info={shield:0,spearBody:0,spearParry:0,braced:0,dismounted:new Set()};
const original=resolveArrowImpact;
resolveArrowImpact=(arrow,x,y)=>{
 const before=[...players.values()].filter(q=>q.role==='spearman').map(q=>[q,q.hp,q.axeDeflectSeq]);
 const shield=[...players.values()].filter(q=>q.unit==='knight').map(q=>[q,q.shieldArrows?.length||0,q.impactSeq]);
 const hit=original(arrow,x,y);
 if(hit){
  for(const [q,hp,k] of before){if(q.hp<hp)info.spearBody++;if(q.axeDeflectSeq!==k)info.spearParry++;}
  for(const [q,l,k] of shield)if(q.impactSeq!==k&&q.hitZone==='shield')info.shield++;
 }
 return hit;
};
const brace=resolveBracedCharges;
resolveBracedCharges=()=>{
 const before=horses.map(h=>[h,h.hp]);brace();
 for(const [h,hp] of before)if(h.hp<hp)info.braced++;
};
({players,commanders,castles,outposts,recruit,info})
`;
function duel(source,team,seed,scenario){
 let tick=0,state=seed,step,id=0;
 const rng=Object.create(Math);rng.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(source+mock,{self:{setInterval:f=>{step=f},postMessage(){}},
  Date:{now:()=>tick*1000/30},Math:rng,crypto:{randomUUID:()=>String(++id)}});
 const own={team,gold:240},foe={team:1-team,gold:240},d=team===0?1:-1;
 a.commanders.set({},own);a.commanders.set({},foe);
 for(const t of a.outposts)t.hp=0;
 for(const c of a.castles)for(const post of c.towers)for(const q of post.archers)q.dead=true;
 const add=(co,role,offset)=>{
  a.recruit(co,role);const p=[...a.players.values()].at(-1);
  Object.assign(p,{x:2400+d*offset,y:0,grounded:true,inv:0,face:co===own?d:-d});
  if(p.horse)Object.assign(p.horse,{x:p.x,y:p.y,face:p.face});
  return p;
 };
 const rank=[add(own,'knight',-130),add(own,'knight',-168),
  add(own,'spearman',-202),add(own,'spearman',-239),add(own,'spearman',-276),add(own,'archer',-326)];
 const enemy=scenario==='cavalry'?
  [add(foe,'cavalry',210),add(foe,'cavalry',275),add(foe,'spearman',317)]:
  scenario==='bow-cavalry'?
  [add(foe,'cavalry',260),add(foe,'cavalry',310),add(foe,'archer',385),add(foe,'archer',420)]:
  Array.from({length:8},(_,i)=>add(foe,'archer',220+i*31));
 for(tick=1;tick<=1200&&rank.some(p=>!p.dead)&&enemy.some(p=>!p.dead);tick++)step();
 const survivors=units=>units.filter(p=>!p.dead&&p.hp>0);
 const alive=survivors(rank),foes=survivors(enemy);
 return {team,seed,scenario,result:!alive.length?'lost':!foes.length?'won':'unfinished',
  alive:alive.length,enemyAlive:foes.length,spears:alive.filter(q=>q.role==='spearman').length,
  mounted:foes.filter(q=>q.mounted).length,
  shield:a.info.shield,spearBody:a.info.spearBody,spearParry:a.info.spearParry,braced:a.info.braced};
}
for(const seed of [8701,17402,26103,34804])for(const team of [0,1])for(const map of ['cavalry','bows','bow-cavalry']){
 for(const [i,f] of process.argv.slice(2,4).entries())
  console.log(JSON.stringify({variant:i?'candidate':'baseline',...duel(fs.readFileSync(f,'utf8'),team,seed,map)}));
}
