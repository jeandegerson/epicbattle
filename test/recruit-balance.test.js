'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {EventEmitter}=require('node:events');
const root=path.join(__dirname,'..');
const script=fs.readFileSync(path.join(root,'server.js'),'utf8');
function game(){
 let step,clock=100000,id=0;
 const ctx=vm.createContext({Date:{now:()=>clock},Math,process:{env:{}},__dirname:root,
  setInterval:f=>{step=f},require:mod=>{
   if(mod==='node:http')return {createServer:()=>({listen(){}})};
   if(mod==='ws')return {WebSocketServer:EventEmitter};
   if(mod==='node:crypto')return {randomUUID:()=>String(++id)};
   return require(mod.startsWith('./')?path.join(root,mod):mod);
  }});
 vm.runInContext(script+'\n globalThis.api={players,castles,outposts,commanders,recruit,arrows,resetConquest,floorAt,fireTower,watchHit,resolveWatchStrikes,arrowWatchHit,ARMY_CAP,costs,spawn,maxFighterHealth};',ctx);
 const a=ctx.api,command=[{team:0,gold:900},{team:1,gold:900}];
 command.forEach(c=>a.commanders.set({},c));
 return {...a,command,tick(n=1){while(n--){clock+=1000/30;step()}},deploy(t,role,x){
  a.recruit(command[t],role);const p=[...a.players.values()].at(-1);p.x=x;p.y=a.floorAt(x);p.inv=0;return p;
 }};
}

test('the listed market prices are enforced for every unit tier',()=>{
 const a=game(),wanted={knight:30,archer:25,spearman:30,standard:40,cavalry:90,dragon:200,axeman:45,giant:180,wizard:150};
 assert.deepEqual({...a.costs},wanted);
 for(const [unit,cost] of Object.entries(wanted)){
  const c=a.command[0],n=a.players.size;
  c.gold=cost-1;a.recruit(c,unit);assert.equal(a.players.size,n);
  c.gold=cost;a.recruit(c,unit);assert.equal(a.players.size,n+1);assert.equal(c.gold,0);
 }
});
test('each army can fill twenty-five live slots, but not exceed them, and a fallen unit frees a slot',()=>{
 const a=game();
 assert.equal(a.ARMY_CAP,25);
 for(const c of a.command){
  c.gold=2000;
  for(let i=0;i<30;i++)a.recruit(c,i%2?'knight':'spearman');
 }
 assert.equal(a.players.size,50);
 const c=a.command[0],p=[...a.players.values()].find(u=>u.team===0);
 const before=c.gold;a.recruit(c,'archer');assert.equal(c.gold,before);
 p.dead=2;a.recruit(c,'archer');
 assert.equal([...a.players.values()].filter(u=>u.team===0&&!u.dead).length,25);
 assert.equal([...a.players.values()].filter(u=>u.team===1&&!u.dead).length,25);
 assert.equal(c.gold,before-a.costs.archer);
});
test('eighteen cheap arrows cannot take a fortified watchtower without a siege',()=>{
 const a=game(),t=a.outposts[1],p=a.deploy(0,'archer',t.x-90);
 const arrow={id:'flight',owner:p.id,team:0,x:t.x,y:a.floorAt(t.x)+100,damage:29};
 for(let i=0;i<18;i++)assert.ok(a.arrowWatchHit(arrow,t.x-55,arrow.y));
 assert.ok(t.hp>=220);
});

test('Conquest front-line infantry gain twelve HP; ranged, mounted, support and Arena do not',()=>{
 const a=game(),wanted={knight:112,spearman:102,axeman:122,archer:75,standard:100,cavalry:100,dragon:285};
 for(const [unit,hp] of Object.entries(wanted)){
  const p=a.deploy(0,unit,1200);
  assert.equal(p.hp,hp,unit);
  assert.equal(a.maxFighterHealth(p),hp,unit);
  if(unit==='cavalry'){
   assert.equal(p.horse.hp,100);
   p.mounted=false;assert.equal(a.maxFighterHealth(p),100);
  }
 }
 for(const [role,hp] of Object.entries({knight:100,spearman:90,archer:75})){
  const p={role};a.spawn(p);assert.equal(p.hp,hp);
 }
});

test('the infantry health cap remains above the old maximum after idle recovery begins',()=>{
 const a=game();
 a.outposts.forEach(t=>t.hp=0);a.castles.forEach(c=>{c.towers=[];});
 const p=a.deploy(0,'knight',1200);
 Object.assign(p,{hp:111,bot:false,lastCombatTick:0});
 a.tick(170);
 assert.equal(p.hp,112);
});
