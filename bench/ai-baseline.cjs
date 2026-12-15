'use strict';
// Deterministic off-line Conquest scenarios use the deployed Worker engine.
// Run: node bench/ai-baseline.cjs [worker] [seeds per side] [ticks] [case filter]
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {performance}=require('node:perf_hooks');
const TICKS_PER_SECOND=30,SAMPLE=3;
const CASES=Object.freeze({
 bows:['archer'],
 cavalry:['cavalry'],
 shieldLine:['knight','axeman','knight','spearman'],
 mixed:['knight','spearman','archer','axeman','cavalry'],
 giant:['giant','knight','archer','axeman'],
 dragon:['dragon','archer','spearman','knight'],
 wizard:['wizard','knight','spearman','archer'],
 pivot:['archer','archer','knight','/','spearman','cavalry','axeman'],
 pivot70:['archer','archer','knight','/','spearman','cavalry','axeman'],
 screenedCrossbows:['knight','crossbowman','spearman','crossbowman'],
});
const inc=(map,key,by=1)=>{map[key]=(map[key]||0)+by;};
const label=p=>p.role==='standard'?'banner':p.unit;
const mobile=p=>!p.dead&&!p.down&&!p.hurled&&!p.grabbedBy&&!p.wizardCaught;
const count=a=>a.filter(p=>!p.dead).length;
const max=(a,b)=>Math.max(a,b);
function createBattle(source,seed){
 let tic,id=0,t=0,random=seed>>>0;const MathSeed=Object.create(Math);
 MathSeed.random=()=>((random=(Math.imul(1664525,random)+1013904223)>>>0)/4294967296);
 const self={setInterval:f=>{tic=f;},postMessage(){}};
 const ctx=vm.createContext({self,Math:MathSeed,Date:{now:()=>1000000+t*1000/30},
  crypto:{randomUUID:()=>String(++id).padStart(7,'0')}});
 vm.runInContext(source+'\nglobalThis.api={players,commanders,castles,outposts,minds,costs,ARMY_CAP,cpuKey,recruit,won:()=>victory,floorAt};',ctx);
 const a=ctx.api;
 return {...a,step(){t++;tic();},get tick(){return t;}};
}
function scenario(source,name,seed,cpuSide,maxTicks=3900,{trace=false}={}){
 if(!Object.hasOwn(CASES,name))throw new Error('Unknown case: '+name);
 if(![0,1].includes(cpuSide)||!Number.isInteger(maxTicks)||maxTicks<1||!Number.isInteger(seed))
  throw new Error('Expected an integer seed, army side and positive tick limit');
 const start=performance.now(),a=createBattle(source,seed);
 const armies=[0,1].map(team=>({team,gold:240}));
 const player=1-cpuSide,user=armies[player],cpu=armies[cpuSide];
 a.commanders.set(a.cpuKey,cpu);a.commanders.set({},user);
 const plan=CASES[name],pivot=plan.indexOf('/');
 const open=pivot<0?plan:plan.slice(0,pivot),late=pivot<0?plan:plan.slice(pivot+1);
 const was=new Map(),roster=[{},{}],intents=[{},{}],roles=[{},{}];
 const formations=[[],[]],armySamples=[0,0],shots=[0,0],bolts=[0,0],previousAttack=new Map(),previousReload=new Map(),timeline=[];
 const switchTick=name==='pivot70'?2100:900;
 let recruitIndex=0,peak=0,tickWorst=0,wallMeasured=0,violations=0;
 while(a.tick<maxTicks&&a.won()===null){
  if(a.tick%10===0){
   const queue=a.tick>=switchTick?late:open;
   // A dead or unaffordable special stays next in queue, but a unique
   // champion already on the field must not block the rest of its army.
   for(let purchased=0;purchased<(queue.length===1?a.ARMY_CAP:1);purchased++){
    const own=[...a.players.values()].filter(p=>p.team===player&&!p.dead);
    if(own.length>=a.ARMY_CAP)break;
    let role,tries=0;
    do{role=queue[recruitIndex%queue.length];if(!['dragon','giant','wizard'].includes(role)||!own.some(p=>p.unit===role))break;recruitIndex++;}
    while(++tries<queue.length);
    if(tries===queue.length||user.gold<a.costs[role])break;
    a.recruit(user,role);recruitIndex++;
   }
  }
  const before=performance.now();a.step();const elapsed=performance.now()-before;
  wallMeasured+=elapsed;tickWorst=max(tickWorst,elapsed);
  const units=[...a.players.values()].filter(p=>p.team===0||p.team===1);
  const active=[units.filter(p=>p.team===0&&!p.dead),units.filter(p=>p.team===1&&!p.dead)];
  for(const p of units){
   const own=roster[p.team];
   if(!(p.id in own)&&trace)timeline.push({tick:a.tick,event:'recruit',team:p.team,role:label(p),gold:Math.floor(armies[p.team].gold)});
   own[p.id]??=label(p);
   if(p.team===undefined||p.dead)continue;
   // Archer attack starts measure released arrows from fighters, not tower shots.
   if(p.role==='archer'&&p.unit!=='crossbowman'&&p.attack>0&&!(previousAttack.get(p.id)>0))shots[p.team]++;
   previousAttack.set(p.id,p.attack);
   if(p.unit==='crossbowman'){
    const reload=p.crossbowReloadUntil||0;
    if(reload>a.tick&&reload!==(previousReload.get(p.id)||0))bolts[p.team]++;
    previousReload.set(p.id,reload);
   }
  }
  for(const c of armies)if(c.gold < -.0001||!Number.isFinite(c.gold)||active[c.team].length>a.ARMY_CAP)violations++;
  for(const p of active.flat())if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.hp))violations++;
  if(trace&&a.tick%30===0)timeline.push({tick:a.tick,event:'scan',cpuGold:Math.floor(cpu.gold),order:cpu.order,
   alliedSpears:active[cpuSide].filter(p=>p.unit==='spearman').map(p=>Math.round(p.x)),
   alliedCover:active[cpuSide].filter(p=>['knight','axeman','archer','crossbowman'].includes(p.unit)&&!p.moraleRetreat&&!p.down)
    .map(p=>[label(p),Math.round(p.x)]),
   enemyHorses:active[player].filter(p=>p.mounted).map(p=>Math.round(p.x)),
   enemyBows:active[player].filter(p=>p.role==='archer').length});
  if(a.tick%SAMPLE!==0)continue;
  peak=max(peak,active[0].length+active[1].length);
  for(const team of [0,1]){
   const foes=active[1-team],ready=active[team].filter(mobile);
   if(ready.length){armySamples[team]++;formations[team].push(new Set(ready.map(label)).size);}
   for(const p of ready){
    const m=a.minds.get(p.id),r=label(p),prev=was.get(p.id);
    const stats=roles[team][r]??={samples:0,combatIdle:0,longestIdleTicks:0,blocked:0,overlap:0,retreat:0,softShotWindow:0,softShotAttempt:0,rapidTurns:0};
    stats.samples++;
    const aware=foes.some(q=>Math.abs(p.x-q.x)<440);
    const still=prev&&prev.t===a.tick-SAMPLE&&Math.abs(p.x-prev.x)<2&&Math.abs(p.y-prev.y)<3;
    const working=p.attack>0||p.charging||p.block||p.wizardCast||
     p.giantPhase&&p.giantPhase!=='walk'||p.dragonMode&&['breath','gather'].includes(p.dragonMode);
    const idle=aware&&still&&!working&&!p.moraleRetreat&&p.stagger<.17&&(prev?.idle||0)+SAMPLE||0;
    if(idle>=45)stats.combatIdle++;
    stats.longestIdleTicks=max(stats.longestIdleTicks,idle);
    // These are diagnostic candidates, not judgments: holding a choke,
    // regrouping, or depth staggering can make a reported event intentional.
    if(still&&!working&&Math.abs(p.input?.axis||0)>.28&&p.stagger<.17)stats.blocked++;
    if(ready.some(q=>q!==p&&label(q)===r&&!!q.mounted===!!p.mounted&&Math.abs(q.x-p.x)<8&&Math.abs(q.y-p.y)<8))stats.overlap++;
    if(p.moraleRetreat)stats.retreat++;
    const safeWindow=p.role==='archer'&&p.unit!=='crossbowman'&&p.moraleRetreat&&foes.some(q=>{
     const delta=q.x-p.x,d=Math.abs(delta);
     return d>=170&&d<=365&&(q.attack||q.charging)&&a.outposts.some(w=>w.team===team&&w.hp&&
      Math.abs(w.x-q.x)<100&&(w.x-p.x)*delta>0);
    })&&!foes.some(q=>Math.abs(q.x-p.x)<150||(q.mounted&&(q.x-p.x)*(q.vx||0)<0&&Math.abs(q.x-p.x)<280));
    if(safeWindow){stats.softShotWindow++;if(p.input?.hit||p.charging||p.attack>0)stats.softShotAttempt++;}
    let turn=prev?.turn??-100;
    if(prev&&p.face!==prev.face){if(a.tick-turn<13)stats.rapidTurns++;turn=a.tick;}
    if(m?.intent)inc(intents[team],m.intent.kind);
    was.set(p.id,{x:p.x,y:p.y,t:a.tick,idle,face:p.face,turn});
   }
  }
 }
 const bySide=order=>[order[cpuSide],order[player]];
 const recruited=roster.map(people=>Object.values(people).reduce((out,r)=>(inc(out,r),out),{}));
 const winner=a.won();
 const result={name,seed,cpuSide,maxTicks,ticks:a.tick,winner:winner===null?'timeout':winner===cpuSide?'CPU':'script',
  gate:bySide(a.castles.map(c=>Math.round(c.gate))),watch:bySide(armies.map(({team})=>a.outposts.filter(t=>t.team===team&&t.hp>0).length)),
  recruited:bySide(recruited),shots:bySide(shots),bolts:bySide(bolts),roles:bySide(roles),intents:bySide(intents),
  diversity:bySide(formations.map((a,i)=>armySamples[i]?Number((a.reduce((l,r)=>l+r,0)/armySamples[i]).toFixed(2)):0)),peak,violations};
 return {result,...(trace?{timeline}:{}),compute:{wallMs:Math.round(performance.now()-start),tickMeanMs:+(wallMeasured/max(a.tick,1)).toFixed(3),tickWorstMs:+tickWorst.toFixed(3)}};
}
if(require.main===module){
 const filename=process.argv[2]||path.resolve(__dirname,'../pages-battle-worker.js');
 const seeds=Number(process.argv[3]??2),ticks=Number(process.argv[4]??3900),filter=new RegExp(process.argv[5]||'.','i');
 if(!Number.isInteger(seeds)||seeds<1||!Number.isInteger(ticks)||ticks<1)throw new Error('Positive integer seed count and tick cap required');
 const source=fs.readFileSync(filename,'utf8');
 for(const name of Object.keys(CASES).filter(n=>filter.test(n)))for(let i=1;i<=seeds;i++)
  for(const side of [0,1])console.log(JSON.stringify(scenario(source,name,Math.imul(i,8701),side,ticks,{trace:process.env.AI_TRACE==='1'})));
}
module.exports={CASES,createBattle,scenario};
