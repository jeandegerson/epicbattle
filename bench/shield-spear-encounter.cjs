'use strict';
// Compare shield assistance with real physics on both sides and no added stats.
// Usage: node bench/shield-spear-encounter.cjs BASE_WORKER CANDIDATE_WORKER
const fs=require('node:fs'),vm=require('node:vm');
function game(source,team,shape,bolt,seed){
 let id=0,tick=0,step;
 const x=2400,d=team===0?1:-1;
 let state=seed;const rng=Object.create(Math);rng.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const a=vm.runInNewContext(source+`
 floorAt=x=>xBase?Math.max(0,Math.min(30,dir*(xBase-x)*.6)):0;
 damageVariationRoll=()=>.5;criticalRoll=()=>.5;
 ({players,commanders,castles,outposts,arrows,minds,recruit,floorAt})
 `,{xBase:x,dir:d,Math:rng,self:{setInterval:f=>{step=f},postMessage(){}},Date:{now:()=>40000+Math.floor(tick*1000/30)},crypto:{randomUUID:()=>String(++id)}});
 const own={team,gold:400},other={team:1-team,gold:400};
 a.commanders.set({},own);a.commanders.set({},other);
 for(const w of a.outposts)w.hp=0;
 for(const c of a.castles)for(const post of c.towers)for(const q of post.archers)q.dead=true;
 const add=(c,unit,step)=>{a.recruit(c,unit);const p=[...a.players.values()].at(-1);
  Object.assign(p,{x:x+d*step,y:a.floorAt(x+d*step),grounded:true,face:c===own?d:-d,inv:0});
  if(p.horse)Object.assign(p.horse,{x:p.x,y:p.y,face:p.face});
  return p;};
 const knight=add(own,'knight',0),spear=add(own,'spearman',shape==='far'?-175:-90);
 let rider;
 if(shape==='charge'){rider=add(other,'cavalry',270);rider.vx=-d*220;}
 const hp=[knight.hp,spear.hp];
 const elevation=shape==='high'?114:82;
 const speed=bolt?1050:850,dist=155,t=dist/speed;
 a.arrows.push({id:'test-volley',owner:'script',team:1-team,x:x+d*dist,y:elevation+190*t*t,
  vx:-d*speed,vy:0,damage:bolt?42:18,life:1,honor:0,...(bolt?{bolt:true,fieldBolt:true}:{})});
 let covered=false,guarded=false;
 for(tick=1;tick<=13;tick++){step();covered||=!!a.minds.get(knight.id)?.spearShieldCover;guarded||=knight.hitZone==='shield';}
 return {seed,team,shape,bolt,covered,guarded,knightLoss:Math.round(hp[0]-knight.hp),spearLoss:Math.round(hp[1]-spear.hp)};
}
if(require.main===module)for(const [i,f] of process.argv.slice(2,4).entries()){
 const s=fs.readFileSync(f,'utf8');
 for(const seed of [87,26103,34804])for(const team of [0,1])for(const shape of ['normal','high','far','charge'])for(const bolt of [false,true])
  console.log(JSON.stringify({variant:i?'candidate':'baseline',...game(s,team,shape,bolt,seed)}));
}

module.exports={game};
