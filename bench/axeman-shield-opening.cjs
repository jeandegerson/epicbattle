'use strict';
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync((require.main===module&&process.argv[2])||require('node:path').join(__dirname,'../pages-battle-worker.js'),'utf8');
const compiled=new vm.Script(source+`\n
 let events=[],defender=null,axeman=null;
 const batter=axeBatterShield,dam=applyDamage;
 axeBatterShield=(p,q,guard)=>{const r=batter(p,q,guard);if(p===axeman&&q===defender&&guard)events.push({kind:'guard',tick:battleTick,tier:p.power});return r;};
 applyDamage=(q,d,x,y,dir,chip,crit,owner)=>{const hp=q.hp;dam(q,d,x,y,dir,chip,crit,owner);
  if(q===defender&&owner===axeman&&q.hp<hp)events.push({kind:'hit',tick:battleTick,chip:!!chip,loss:hp-q.hp});
 };
 damageVariationRoll=()=>.5;criticalRoll=()=>.5;
 globalThis.fixture={players,recruit,commanders,castles,outposts,floorAt,events,setActors(p,q){axeman=p;defender=q;},setFloor(){floorAt=()=>55}};
`);
function scenario(team,dist,tier,open=true){
 let run,t=0,id=0,seed=217;
 const M=Object.create(Math);M.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 const ctx=vm.createContext({self:{setInterval:f=>run=f,postMessage(){}},Math:M,Date:{now:()=>50000+1000*t/30},crypto:{randomUUID:()=>String(++id)}});
 compiled.runInContext(ctx);
 const a=ctx.fixture,d=team===0?1:-1,own={team,gold:1000},opp={team:1-team,gold:1000};a.commanders.set({},own);a.commanders.set({},opp);
 for(const c of a.castles)c.towers=[];
 for(const x of a.outposts)x.hp=0;
 a.setFloor();
 a.recruit(own,'axeman');a.recruit(opp,'knight');
 const [p,q]=a.players.values();
 const wind=[.13,.20,.28][tier],swing=[.19,.25,.32][tier],recovery=[.23,.37,.57][tier];
 Object.assign(p,{x:2100,y:55,face:d,grounded:true,inv:0,power:tier,windup:wind,swing,attack:wind+swing+recovery,attackTotal:wind+swing+recovery,hitIds:[],struck:false});
 Object.assign(q,{role:'knight',unit:'knight',x:2100+dist*d,y:55,face:-d,grounded:true,inv:0,bot:false,shieldHealth:100});
 a.setActors(p,q);
 let start=null,second=null,advance=0;
 for(t=1;t<85;t++){
  q.input={block:!open||!start||t-start.tick>=25};q.last=1e9;
  run();
  if(!start){
   const e=a.events.find(x=>x.kind==='guard');if(e)start={tick:e.tick,x:p.x};
  }else{
   advance=Math.max(advance,(p.x-start.x)*d);
   const h=a.events.find(x=>x.kind==='hit'&&x.tick>start.tick);
   if(h){second=h;break;}
  }
  if(!p.hp||!q.hp)break;
 }
 return {team,dist,tier,first:start?.tick??null,second:second?{after:second.tick-start.tick,chip:second.chip}:null,advance:Math.round(advance)};
}
if(require.main===module)for(const tier of [1,2]){
 const bouts=[0,1].flatMap(team=>[44,49,54,59,64,69,74,79,84,89].map(d=>scenario(team,d,tier))).filter(x=>x.first!==null);
 console.log(JSON.stringify({tier,bouts,timedSecond:bouts.filter(x=>x.second&&!x.second.chip&&x.second.after<25).length}));
}

module.exports={scenario};
