'use strict';
// Seeded field bouts using the production Pages Worker. Run with
// node bench/crossbow-balance.cjs [worker-file] [seeds-per-side].
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const units={C:'crossbowman',A:'archer',K:'knight',S:'spearman',L:'cavalry'};
const defaultWorker=path.join(__dirname,'../pages-battle-worker.js');
function suite(worker=defaultWorker){
 const source=fs.readFileSync(worker,'utf8');
 const script=new vm.Script(source+'\nglobalThis.engine={players,commanders,castles,outposts,recruit,costs,randomizeConquestTerrain,floorAt,arrows};');
 function game(seed){
  let run,id=0,tick=0,state=seed;
  const random=Object.create(Math);
  random.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const ctx=vm.createContext({self:{setInterval:f=>run=f,postMessage(){}},crypto:{randomUUID:()=>String(++id)},Math:random,Date:{now:()=>100000+tick*1000/30}});
  script.runInContext(ctx);
  const a=ctx.engine,teams=[0,1].map(team=>({team,gold:0,order:'advance',next:0}));
  for(const t of teams)a.commanders.set({},t);
  a.randomizeConquestTerrain();
  for(const t of a.outposts)t.hp=0;
  for(const c of a.castles)c.towers=[];
  return {...a,teams,step(){tick++;run();},add(team,unit,x){
   const n=a.players.size;a.recruit(teams[team],unit);assert.equal(a.players.size,n+1);
   const p=[...a.players.values()].at(-1);
   Object.assign(p,{x,y:a.floorAt(x),face:team===0?1:-1,inv:0});
   if(p.horse)Object.assign(p.horse,{x,y:p.y});
   return p;
  }};
 }
 function bout(l,r,seed,swap=false,{horizon=1500}={}){
  const a=game(seed);
  const center=[2310,2400,2490][seed%3],gap=[330,410,490][Math.floor(seed/3)%3];
  const rosters=(swap?[r,l]:[l,r]).map((line,team)=>{
   const dir=team===0?1:-1;
   a.teams[team].gold=[...line].reduce((n,tag)=>n+a.costs[units[tag]],0);
   return [...line].map((tag,i)=>a.add(team,units[tag],center-dir*(gap/2+36*i)));
  });
  const cards=swap?[...rosters].reverse():rosters;
  let ticks=0;
  for(;ticks<horizon;ticks++){
   a.step();if(rosters.some(team=>team.every(p=>p.hp<=0)))break;
  }
  const alive=cards.map(team=>team.filter(p=>p.hp>0));
  const winner=alive[0].length&&!alive[1].length?0:alive[1].length&&!alive[0].length?1:2;
  return {winner,ticks,alive:alive.map(team=>team.length),hp:alive.map(team=>Math.round(team.reduce((n,p)=>n+p.hp,0)))};
 }
 function measureSpeed(unit,reloading=false){
  const a=game(1);a.teams[0].gold=1000;
  const p=a.add(0,unit,1950);p.bot=false;p.last=1e8;
  if(reloading){p.attack=3;p.attackTotal=3;p.crossbowReloadUntil=90;}
  const samples=[];
  for(let j=0;j<60;j++){p.input={axis:1};a.step();if(j>=25)samples.push(Math.abs(p.vx));}
  return Math.round(Math.max(...samples));
 }
 return {bout,speed:measureSpeed,prices:game(1).costs};
}
function fixtures(worker,seeds=8){
 const a=suite(worker);
 const bowCount=Math.round(5*a.prices.crossbowman/a.prices.archer);
 const cases=[
  ['5 crossbows vs 10 bows','CCCCC','AAAAAAAAAA'],
  ...(bowCount===10?[]:[['Closest-budget ranged lines','CCCCC','A'.repeat(bowCount)]]),
  ['Mixed ranged lines','KKKCCC','KKKAAAAAA'],
  ['5 crossbows vs 8 knights','CCCCC','KKKKKKKK'],
  ['10 bows vs 8 knights','AAAAAAAAAA','KKKKKKKK'],
  ['Crossbow screen vs cavalry','SSCCC','LLA']
 ];
 console.log(JSON.stringify({speed:Object.fromEntries(['crossbowman','archer','knight','spearman','axeman'].map(x=>[x,a.speed(x)])),crossbowReloadSpeed:a.speed('crossbowman',true)}));
 for(const [name,left,right] of cases){
  const wins=[0,0,0],alive=[0,0],hp=[0,0];
  const gold=[left,right].map(x=>[...x].reduce((n,t)=>n+a.prices[units[t]],0));
  for(let i=0;i<seeds;i++)for(const swap of [false,true]){
   const q=a.bout(left,right,700+i*37,swap);
   wins[q.winner]++;for(let side=0;side<2;side++){alive[side]+=q.alive[side];hp[side]+=q.hp[side];}
  }
  console.log(JSON.stringify({name,gold,wins,meanSurvivors:alive.map(x=>+(x/(2*seeds)).toFixed(1)),meanHealth:hp.map(x=>Math.round(x/(2*seeds)))}));
 }
}
if(require.main===module)fixtures(process.argv[2]||defaultWorker,Number(process.argv[3])||8);
module.exports={suite};
