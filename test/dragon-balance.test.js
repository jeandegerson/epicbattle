const fs=require('fs'),vm=require('vm'),{EventEmitter}=require('node:events');
const path=require('node:path'),{test}=require('node:test'),assert=require('node:assert/strict');
const repo=path.join(__dirname,'..');
function run({seed=12,x=1450,spacing=105,count=2,facing=1,src=repo+'/server.js',max=20,near=375}={}){
 let now=100000,step,id=0;
 const M=Object.create(Math);
 M.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const ctx=vm.createContext({Math:M,Date:{now:()=>now},process:{env:{}},__dirname:repo,
  setInterval:f=>{step=f},require:mod=>{
   if(mod==='node:http')return {createServer:()=>({listen(){}})};
   if(mod==='ws')return {WebSocketServer:EventEmitter};
   if(mod==='./bot-ai'){const bot=require(repo+'/bot-ai');return {...bot,createMind:()=>bot.createMind(M.random)}};
   if(mod==='node:crypto')return {randomUUID:()=>String(++id)};
   return require(mod.startsWith('./')?repo+'/'+mod:mod);
  }});
 vm.runInContext(fs.readFileSync(src,'utf8')+'\n globalThis.api={players,castles,outposts,commanders,recruit,arrows,wounds,floorAt};',ctx);
 const a=ctx.api;
 // Isolate the stated match-up; built-in garrisons would add more archers.
 for(const t of a.outposts)t.hp=0;
 for(const c of a.castles)c.towers=[];
 const team=facing===1?0:1,off={team,gold:950},def={team:1-team,gold:950};
 a.commanders.set({},off);a.commanders.set({},def);
 a.recruit(off,'dragon');const d=[...a.players.values()][0];
 for(let i=0;i<count;i++)a.recruit(def,'archer');
 const archers=[...a.players.values()].filter(p=>p!==d);
 Object.assign(d,{x,y:a.floorAt(x)+155,vx:facing*130,vy:0,face:facing,grounded:false,inv:0});
 archers.forEach((a1,i)=>{const ax=x+facing*(near+spacing*i);Object.assign(a1,{x:ax,y:a.floorAt(ax),vx:0,vy:0,inv:0,face:-facing})});
 const startHP=d.hp;
 let shots=0,damage=0,lastHp=d.hp,pass=null,death=null,arrowsById=new Set;
 for(let f=0;f<max*30;f++){
  now+=1000/30;step();
  const sec=+(f/30).toFixed(2);
  for(const a1 of a.arrows)if(archers.some(b=>b.id===a1.owner)&&!arrowsById.has(a1.id)){arrowsById.add(a1.id);shots++}
  if(d.hp<lastHp){damage++;lastHp=d.hp}
  if(archers.some(p=>p.burn>0))pass??={sec,hp:d.hp};
  if(d.dead){death=sec;break;}
  if(archers.every(p=>p.dead))break;
 }
 return {startHP,hp:d.hp,damage,shots,pass,death,archers:archers.map(p=>p.hp)};
}

test('two archers can wound a dragon but no longer kill it before an effective fire pass',()=>{
 const fields=[
  {seed:12,x:1450,spacing:105,near:375},
  {seed:42,x:2390,spacing:90,near:390},
  {seed:77,x:2850,spacing:180,near:460},
  {seed:52,x:3200,spacing:110,facing:-1,near:420},
  {seed:18,x:1940,spacing:50,near:400},
 ];
 let survivors=0;
 for(const f of fields){
  const r=run(f),msg=JSON.stringify({f,r});
  assert.ok(r.shots>=2&&r.damage>=2,msg);
  assert.ok(r.pass&&r.pass.hp>r.startHP*.30,msg);
  if(r.hp>0)survivors++;
  else assert.ok(r.death-r.pass.sec>4,msg);
  assert.ok(r.archers.some(hp=>hp===0),msg);
 }
 assert.ok(survivors>=3,'the dragon should win the majority of the two-archer trials');
});
test('four archers can still kill a dragon with concentrated fire',()=>{
 const r=run({seed:22,x:1250,spacing:120,count:4,near:500});
 assert.ok(r.pass&&r.death&&r.shots>=8,JSON.stringify(r));
 assert.equal(r.hp,0);
});
test('head, body, and wing are all hittable, with head hits more damaging',()=>{
 const script=fs.readFileSync(path.join(repo,'server.js'),'utf8');
 const start=script.indexOf('const DRAGON_ARROW_ZONES='),end=script.indexOf('function dragonTick(',start);
 const hit=vm.runInNewContext(script.slice(start,end)+'\ndragonArrowContact');
 const d={x:1000,y:100,face:1};
 const head=hit(d,1058,152,1065,152),body=hit(d,985,140,1010,143),wing=hit(d,973,185,982,185);
 assert.equal(head.zone,'head');assert.equal(body.zone,'body');assert.equal(wing.zone,'wing');
 assert.ok(head.damageScale>body.damageScale&&body.damageScale>wing.damageScale&&wing.damageScale>0);
 d.face=-1;assert.equal(hit(d,938,152,946,152).zone,'head');
 assert.equal(hit(d,800,250,1200,250),null);
});
