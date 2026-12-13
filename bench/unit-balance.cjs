'use strict';
// Run with node bench/unit-balance.cjs [seeds-per-scenario]. Uses the real Conquest
// simulator at 30Hz. No new recruits, income spending, or tower fire during bouts.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {EventEmitter}=require('node:events');
const root=path.resolve(process.env.BALANCE_ROOT||path.join(__dirname,'..'));
const source=fs.readFileSync(path.join(root,'server.js'),'utf8');
const {RECRUIT_COSTS:prices}=require(path.join(root,'squad-ai'));
const units={K:'knight',S:'spearman',A:'archer',L:'cavalry',B:'standard',D:'dragon'};
function bout(l,r,seed,mirror,gap=390){
 let step,clock=100000,id=0,state=seed;
 const math=Object.create(Math);
 math.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/0x100000000);
 const cache=new Map();
 function gameRequire(mod){
  if(mod==='node:http')return {createServer:()=>({listen(){}})};
  if(mod==='ws')return {WebSocketServer:EventEmitter};
  if(mod==='node:crypto')return {randomUUID:()=>String(++id).padStart(5,'0')};
  if(!mod.startsWith('./'))return require(mod);
  if(!cache.has(mod)){
   const module={exports:{}};cache.set(mod,module);
   const text=fs.readFileSync(path.join(root,mod+'.js'),'utf8');
   vm.runInContext('(function(require,module,exports){'+text+'\n})',ctx)(gameRequire,module,module.exports);
  }
  return cache.get(mod).exports;
 }
 const ctx=vm.createContext({Date:{now:()=>clock},Math:math,process:{env:{}},__dirname:root,setInterval:f=>{step=f},require:gameRequire});
 vm.runInContext(source+'\n globalThis.api={players,commanders,castles,outposts,horses,recruit,floorAt,arrows};',ctx);
 const a=ctx.api;
 const command=[0,1].map(team=>({team,gold:2000,order:'advance',next:0}));
 command.forEach(c=>a.commanders.set({readyState:0},c));
 a.outposts.forEach(t=>t.hp=0);a.castles.forEach(c=>{c.towers=[]});
 const center=[2320,2400,2480][seed%3],front=[gap,gap-65,gap+70][seed%3]/2;
 const lines=mirror?[r,l]:[l,r];
 const roster=lines.map((line,team)=>[...line].map((unit,i)=>{
  a.recruit(command[team],units[unit]);const p=[...a.players.values()].at(-1);
  const dir=team===0?1:-1;
  const cover=unit==='A'?28:unit==='B'?14:0;
  Object.assign(p,{x:center-dir*(front+35*i+cover),face:dir,grounded:true,inv:0});
  p.y=a.floorAt(p.x);if(p.horse)Object.assign(p.horse,{x:p.x,y:p.y});
  return p;
 }));
 const maxTicks=780;
 let ticks=0,live;
 for(;ticks<maxTicks;ticks++){
  clock+=1000/30;step();
  live=roster.map(a=>a.filter(p=>!p.dead));
  if(!live[0].length||!live[1].length)break;
 }
 const alive=mirror?[live[1],live[0]]:live;
 const outcome=alive[0].length===0&&alive[1].length>0?1:alive[1].length===0&&alive[0].length>0?0:2;
 return {outcome,live:alive.map(a=>a.length),hp:alive.map(a=>Math.round(a.reduce((sum,p)=>sum+p.hp,0))),ticks};
}
const cases=[
 ['1 lancer / 1 knight','L','K'],
 ['1 lancer / 1 spear','L','S'],
 ['1 lancer / 1 archer','L','A'],
 ['2 lancers / 6 spears','LL','SSSSSS'],
 ['2 lancers / 4 knights','LL','KKKK'],
 ['2 lancers / 8 archers','LL','AAAAAAAA'],
 ['Mixed cavalry / spear screen','LSKA','SSKAA'],
 ['Knights / spears','KKK','SSSS'],
 ['Knight screen / archers','KKKA','AAAAAA'],
 ['Banner / extra knight','KKSB','KKKK'],
 ['1 dragon / 2 archers','D','AA'],
 ['1 dragon / 4 archers','D','AAAA'],
 ['Dragon / mixed army','D','KKSSAAAAA'],
 ['Cost-matched knights / spears','KKK','SSS'],
 ['Cost-matched knights / archers','KKK','AAAA'],
 ['Near-price mixed / cavalry','KKKSSAA','LLA'],
 ['Cost-matched supported dragon / mixed','DA','KKSSAAAA'],
 ['Banner substitution in a spear line','KSSB','KSSK'],
 ['Knights and bows / spears and bows','KKKAA','SSSAA'],
];
const cost=unit=>[...unit].reduce((total,k)=>total+prices[units[k]],0);
function run(seeds=6,pattern=null){
 for(const [name,l,r] of cases){
  if(pattern&&!pattern.test(name))continue;
  const wins=[0,0,0],left=[0,0],right=[0,0];
  for(let i=1;i<=seeds;i++)for(const mirror of [false,true]){
   const q=bout(l,r,102*i+3+i,mirror);
   wins[q.outcome]++;left[0]+=q.live[0];right[0]+=q.live[1];left[1]+=q.hp[0];right[1]+=q.hp[1];
  }
  console.log(JSON.stringify({name,units:[l,r],gold:[cost(l),cost(r)],wins,alive:[left[0],right[0]],hp:[left[1],right[1]]}));
 }
}
if(require.main===module)run(Number(process.argv[2])||6,process.argv[3]?new RegExp(process.argv[3],'i'):null);
module.exports={bout,cost,cases};
