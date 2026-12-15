const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(process.argv[2]||'pages-battle-worker.js','utf8');
const costs={knight:30,archer:25,crossbowman:40,spearman:30,cavalry:90,dragon:200,axeman:45,giant:180,wizard:150};
const cases=[
['spears/cavalry',['spearman','spearman','spearman'],['cavalry']],
['axes/knights',Array(2).fill('axeman'),Array(3).fill('knight')],
['crossbows/knights',Array(3).fill('crossbowman'),Array(4).fill('knight')],
['crossbows/archers',Array(5).fill('crossbowman'),Array(8).fill('archer')],
['cavalry/archers',['cavalry','knight','knight'],Array(6).fill('archer')],
['archers/spears',Array(6).fill('archer'),Array(5).fill('spearman')],
['crossbows/giant',['crossbowman','crossbowman','crossbowman','knight','knight'],['giant']],
['archers/dragon',Array(8).fill('archer'),['dragon']],
['cavalry/wizard',['cavalry','knight','knight'],['wizard']],
['mixed',['cavalry','knight','spearman','knight','knight'],['knight','knight','spearman','axeman','archer','archer','archer']]
];
const cost=a=>a.reduce((s,r)=>s+costs[r],0);
function run(a,b,seed){
 let tick,serial=0,now=0;
 const math=Object.create(Math);math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const self={setInterval:f=>{tick=f},postMessage:()=>{}};
 const ctx=vm.createContext({self,Math:math,crypto:{randomUUID:()=>String(++serial)},Date:class extends Date{static now(){return now}},console});
 vm.runInContext(source+'\n;globalThis.lab={players,commanders,castles,outposts,recruit,floorAt,horses,getVictory:()=>victory};',ctx);
 const l=ctx.lab;
 for(let team=0;team<2;team++){const c={team,name:'Team '+team,gold:cost(team?b:a),order:'advance',next:0};l.commanders.set({readyState:0},c);}
 for(const t of l.outposts)t.hp=0;
 for(const c of l.castles){c.gate=0;for(const t of c.towers)t.archers.length=0;}
 for(const c of l.commanders.values())for(const role of c.team?b:a)l.recruit(c,role);
 assert.equal([...l.commanders.values()].reduce((n,c)=>n+c.gold,0),0,'actual recruitment budgets must be exhausted');
 const initial=[0,0];for(const p of l.players.values()){const n=initial[p.team]++;p.x=2400+(p.team?1:-1)*(360+n*42);p.y=l.floorAt(p.x);p.inv=0;if(p.horse){p.horse.x=p.x;p.horse.y=p.y;}}
 assert.deepEqual(initial,[a.length,b.length]);
 let count=[0,0],hp=[0,0],t=0,objective=null;const trace=[];
 for(;t<3600;t++){now+=1000/30;tick();count=[0,0];hp=[0,0];for(const p of l.players.values())if(!p.dead&&p.hp>0){count[p.team]++;hp[p.team]+=p.hp;}if(process.env.TRACE&&t%15===0)trace.push({t,units:[...l.players.values()].filter(p=>!p.dead).map(p=>({unit:p.unit,team:p.team,x:Math.round(p.x),hp:Math.round(p.hp),st:Math.round(p.st),vx:Math.round(p.vx),mode:p.dragonMode||p.giantPhase||p.wizardPose,cast:p.wizardCast?.kind,attack:p.attack,guard:p.block}))});if(l.getVictory()!==null){objective=l.getVictory();break;}if(!count[0]||!count[1])break;}
 if(process.env.TRACE)console.log(JSON.stringify({trace}));return {winner:count[0]&&!count[1]?0:count[1]&&!count[0]?1:-1,ticks:t+1,count,hp,objective};
}
for(const [name,a,b] of cases){if(process.env.MATCH&&!name.includes(process.env.MATCH))continue;assert.equal(cost(a),cost(b),name);const runs=process.env.TRACE?1:Number(process.env.RUNS||12);let wins=[0,0,0],ticks=0,survivors=[0,0],health=[0,0],objectives={};for(let i=0;i<runs;i++){const flip=i%2;const r=run(flip?b:a,flip?a:b,100+Math.floor(i/2));wins[r.winner<0?2:r.winner^flip]++;ticks+=r.ticks;if(r.objective!==null){const k=String(r.objective);objectives[k]=(objectives[k]||0)+1;}for(let j=0;j<2;j++){survivors[j]+=r.count[j^flip];health[j]+=r.hp[j^flip];}}console.log(JSON.stringify({name,gold:cost(a),winsA:wins[0],winsB:wins[1],draws:wins[2],meanSeconds:Math.round(ticks/runs/30),meanSurvivors:survivors.map(n=>n/runs),meanHealth:health.map(n=>n/runs),objectives}));}
