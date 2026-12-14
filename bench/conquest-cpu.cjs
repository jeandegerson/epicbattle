'use strict';
// Exercises the shipped Worker with real income, towers, morale and combat.
// Usage: node bench/conquest-cpu.cjs [worker path] [opponent roles] [seeds] [both] [ticks]
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function trial(source,seed,side,strategy,duration=3600){
 let step,id=0,t=1,state=seed;const math=Object.create(Math);
 math.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
 const self={setInterval:f=>step=f,postMessage(){}};
 const ctx=vm.createContext({self,Math:math,Date:{now:()=>t*1000/30},crypto:{randomUUID:()=>String(++id)}});
 vm.runInContext(source+'\n globalThis.api={players,commanders,castles,outposts,recruit,costs,cpuKey,won:()=>victory};',ctx);
 const a=ctx.api, commands=[{team:0,gold:240},{team:1,gold:240}];const c=commands[1-side];
 a.commanders.set(a.cpuKey,commands[side]);a.commanders.set({},c);
 const made={},human={};
 for(;t<duration&&a.won()===null;t++){
  if(t%10===1){
   const roster=t>=900&&strategy.after?strategy.after:strategy;
   const type=roster[Object.values(human).reduce((a,b)=>a+b,0)%roster.length];
   while(c.gold>=a.costs[type]&&(!['dragon','giant','wizard'].includes(type)||![...a.players.values()].some(p=>p.unit===type&&p.team===1-side&&!p.dead))&&[...a.players.values()].filter(p=>p.team===1-side&&!p.dead).length<25){
    a.recruit(c,type);human[type]=(human[type]||0)+1;if(roster.length>1)break;
   }
  }
  step();
  for(const u of a.players.values())if(u.team===side&&u.deployedAt===t)made[u.unit]=(made[u.unit]||0)+1;
 }
 return {seed,side,won:a.won()===null?'none':a.won()===side?'CPU':'human',sec:Math.round(t/30),gate:[a.castles[side].gate,a.castles[1-side].gate],watch:[...a.outposts].filter(x=>x.hp).map(x=>x.team),made,human,hp:[...a.players.values()].filter(p=>!p.dead).reduce((v,p)=>(v[p.team===side?0:1]+=Math.floor(p.hp),v),[0,0])};
}
if(require.main===module){const s=fs.readFileSync(process.argv[2]||path.resolve(__dirname,'../pages-battle-worker.js'),'utf8'),[open,after]=(process.argv[3]||'archer').split('/'),str=open.split(',');if(after)str.after=after.split(','); for(let i=1;i<=Number(process.argv[4]||2);i++){for(const side of (process.argv[5]==='both'?[1,0]:[1]))console.log(JSON.stringify(trial(s,i*87,side,str,Number(process.argv[6]||4200))));}}
module.exports={trial};
