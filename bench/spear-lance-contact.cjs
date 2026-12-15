'use strict';
// Uses the Pages Worker, not the legacy Node server. Counts the first brace
// or clean lance hit; guarded chip does not end a test.
const fs=require('node:fs'),vm=require('node:vm');
const worker=fs.readFileSync(process.argv[2]||require('node:path').join(__dirname,'../pages-battle-worker.js'),'utf8');
const probe=new vm.Script(worker+`\n
 const hitLog=[];
 const oldSpearHit=spearHitsHorse,oldDamage=applyDamage;
 spearHitsHorse=(h,p,dir,braced)=>{
  const before=h.hp,ok=oldSpearHit(h,p,dir,braced);
  if(ok&&braced)hitLog.push({kind:'brace',tick:battleTick,hp:before-h.hp});
  return ok;
 };
 applyDamage=(p,d,x,y,dir,chip,crit,owner)=>{
  const before=p.hp;oldDamage(p,d,x,y,dir,chip,crit,owner);
  if(p.hp<before&&p.role==='spearman'&&owner?.unit==='cavalry')hitLog.push({kind:'lance',tick:battleTick,hp:before-p.hp,gap:Math.round(Math.abs(p.x-owner.x)),blocked:!!chip,planted:!!p.input.brace,ready:p.st>16&&p.grounded&&!p.attack});
 };
 damageVariationRoll=()=>.5;criticalRoll=()=>.5;
 globalThis.engine={commanders,players,castles,outposts,recruit,hitLog,resolveBracedCharges,setFloor(f){floorAt=f;}};
`);
function contact(team,ix,kind,live){
 const rng=Object.create(Math);let seed=719+83*ix,n=0,t=0,step;
 rng.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 const ctx=vm.createContext({self:{setInterval:fn=>step=fn,postMessage(){}},Math:rng,Date:{now:()=>40000+1000*t/30},crypto:{randomUUID:()=>String(++n)}});
 probe.runInContext(ctx);const a=ctx.engine;
 const own={team,gold:90},foe={team:1-team,gold:90};a.commanders.set({},own);a.commanders.set({},foe);
 for(const post of a.outposts)post.hp=0;
 for(const c of a.castles)c.towers=[];
 a.recruit(own,'spearman');a.recruit(foe,'cavalry');
 const [p,r]=[...a.players.values()],dir=team===0?1:-1,flank=kind==='rear'?-1:1,d=dir*flank;
 const distance=live?[245,290,340,385][ix%4]:94,speed=[245,320,395,465][Math.floor(ix/4)%4];
 const slope=live?[-.16,0,.16][ix%3]:0, floor=x=>55+Math.max(-60,Math.min(60,(x-2400)*dir*slope));
 a.setFloor(floor);
 Object.assign(p,{face:dir,x:2400,y:floor(2400),grounded:true,inv:0,bot:live,st:kind==='tired'?10:100,input:{brace:true}});
 Object.assign(r,{face:-d,x:2400+d*distance,y:floor(2400+d*distance),grounded:true,inv:0,bot:false,charging:true,charge:live?.34:.5,vx:-d*speed,input:{axis:-d,hit:true},last:1e9});
 Object.assign(r.horse,{x:r.x,y:r.y,hp:160});
 if(!live)a.resolveBracedCharges();
 else for(t=1;t<=35;t++){
  if(kind==='tired')p.st=10;
  if(kind==='rear'&&t<12)p.face=dir;
  const press=r.charging&&r.charge<.61;
  r.input={axis:-d,hit:press};r.last=1e9;
  step();
  if(a.hitLog.some(e=>!e.blocked)||Math.abs(r.x-p.x)>500)break;
 }
 return {outcome:a.hitLog.find(e=>!e.blocked)?.kind||'none',first:a.hitLog.find(e=>!e.blocked)||null,horse:r.horse.hp,velocity:r.vx,hp:p.hp,charge:r.charging};
}
if(require.main===module)for(const live of [false,true])for(const kind of ['front','rear','tired']){
 const cases=[];
 for(const team of [0,1])for(let i=0;i<(live?24:4);i++)cases.push(contact(team,i,kind,live));
 const by=Object.groupBy(cases,c=>c.outcome);
 console.log(JSON.stringify({live,kind,total:cases.length,outcomes:Object.fromEntries(Object.entries(by).map(([k,a])=>[k,a.length])),
  samples:Object.fromEntries(Object.entries(by).map(([k,a])=>[k,a[0]])),
  lanceBeyondBrace:by.lance?.filter(c=>c.first.gap>104).length,lanceAgainstPlanted:by.lance?.filter(c=>c.first.planted).length,averageLanceGap:by.lance?by.lance.reduce((n,c)=>n+c.first.gap,0)/by.lance.length:0}));
}

module.exports={contact};
