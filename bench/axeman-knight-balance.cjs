'use strict';
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(process.argv[2]||require('node:path').join(__dirname,'../pages-battle-worker.js'),'utf8');
const script=new vm.Script(source+`\n
 const marks={phases:[0,0,0],guarded:[0,0,0],breaks:0,winHit:0,winChip:0,axeDamage:0,knightDamage:0};
 const oldBatter=axeBatterShield,oldDamage=applyDamage;
 axeBatterShield=(a,k,guard)=>{
  const shield=!!k.shieldBroken,r=oldBatter(a,k,guard);
  if(a.role==='axeman'&&k.role==='knight'){
   marks.phases[a.power||0]++;
   if(guard&&!shield)marks.guarded[a.power||0]++;
   if(!shield&&k.shieldBroken)marks.breaks++;
  }
  return r;
 };
 applyDamage=(q,d,x,y,dir,chip,crit,owner)=>{
  const before=q.hp;oldDamage(q,d,x,y,dir,chip,crit,owner);
  if(before<=q.hp)return;
  if(q.role==='knight'&&owner?.role==='axeman'){
   marks.axeDamage+=before-q.hp;
   if(!q.hp){if(chip)marks.winChip++;else marks.winHit++;}
  }
  if(q.role==='axeman'&&owner?.role==='knight')marks.knightDamage+=before-q.hp;
 };
 globalThis.api={recruit,players,commanders,castles,outposts,randomizeConquestTerrain,floorAt,costs,marks,axeBatterShield,maxFighterHealth};
`);
const units={X:'axeman',K:'knight',A:'archer',C:'crossbowman',L:'cavalry',S:'spearman'};
function game(seed,banners){
 let step,id=0,tick=0,state=seed;
 const rng=Object.create(Math);rng.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const ctx=vm.createContext({self:{setInterval:f=>step=f,postMessage(){}},Math:rng,crypto:{randomUUID:()=>String(++id)},Date:{now:()=>100000+tick*1000/30}});
 script.runInContext(ctx);
 const a=ctx.api,teams=[0,1].map(team=>({team,gold:3000}));
 for(const t of teams)a.commanders.set({},t);
 a.randomizeConquestTerrain();
 for(const t of a.outposts)t.hp=0;
 for(const c of a.castles)c.towers=[];
 return {...a,teams,step(){tick++;step()},add(team,unit,x){
  a.recruit(teams[team],unit);
  const p=[...a.players.values()].at(-1);
  if(!banners&&p.role==='standard')Object.assign(p,{role:'knight',name:'Knight'});
  Object.assign(p,{x,y:a.floorAt(x),face:team===0?1:-1,inv:0});
  return p;
 }};
}
function run(l,r,seed,swap,banners){
 const a=game(seed,banners),mid=[2310,2400,2490][seed%3],gap=[330,410,490][Math.floor(seed/3)%3];
 const sides=(swap?[r,l]:[l,r]).map((side,team)=>[...side].map((k,i)=>a.add(team,units[k],mid-(team===0?1:-1)*(gap/2+36*i))));
 let tick=0;
 for(;tick<1800;tick++){a.step();if(sides.some(s=>s.every(p=>p.hp<=0)))break;}
 const alive=(swap?[sides[1],sides[0]]:sides).map(s=>s.filter(p=>p.hp>0));
 const winner=alive[0].length&&!alive[1].length?0:alive[1].length&&!alive[0].length?1:2;
 return {winner,hp:alive.map(s=>s.reduce((n,p)=>n+p.hp,0)),marks:a.marks,seconds:tick/30};
}
const cases=[
 ['duel, unequal gold','X','K',true],
 ['90 gold line','XX','KKK',true],
 ['180 gold line','XXXX','KKKKKK',true],
 ['140 gold with archers','XXAA','KKKAA',true],
 ['150 gold mixed frontline','XXKK','KKKKK',true],
];
for(const [scenario,l,r,banners] of cases){
 const counts=[0,0,0],tiers=[0,0,0],guarded=[0,0,0],health=[0,0];
 let broken=0,boutsWithBreak=0,boutsWithGuard=0,axeDamage=0,knightDamage=0;
 for(let i=0;i<24;i++)for(const swap of [false,true]){
  const b=run(l,r,700+i*37,swap,banners);counts[b.winner]++;
  broken+=b.marks.breaks;boutsWithBreak+=+(b.marks.breaks>0);boutsWithGuard+=+(b.marks.guarded.some(Boolean));
  for(let j=0;j<3;j++){tiers[j]+=b.marks.phases[j];guarded[j]+=b.marks.guarded[j]}
  for(let j=0;j<2;j++)health[j]+=b.hp[j];
  axeDamage+=b.marks.axeDamage;knightDamage+=b.marks.knightDamage;
 }
 console.log(JSON.stringify({scenario,l,r,counts,tiers,guarded,broken,boutsWithBreak,boutsWithGuard,health:health.map(Math.round),axeDamage:Math.round(axeDamage),knightDamage:Math.round(knightDamage)}));
}
const a=game(1,false);
console.log(JSON.stringify({hp:{axeman:a.maxFighterHealth(a.add(0,'axeman',1900)),knight:a.maxFighterHealth(a.add(1,'knight',2280))},prices:a.costs}));
