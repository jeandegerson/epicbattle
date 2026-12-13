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
 vm.runInContext(script+'\n globalThis.api={players,castles,outposts,commanders,recruit,arrows,resetConquest,floorAt,fireTower,watchHit,resolveWatchStrikes,arrowWatchHit};',ctx);
 const a=ctx.api,command=[{team:0,gold:900},{team:1,gold:900}];
 command.forEach(c=>a.commanders.set({},c));
 return {...a,tick(n=1){while(n--){clock+=1000/30;step()}},deploy(t,role,x){
  a.recruit(command[t],role);const p=[...a.players.values()].at(-1);p.x=x;p.y=a.floorAt(x);p.inv=0;return p;
 }};
}
test('there is one checkpoint and two independent home archers per army',()=>{
 const a=game();
 assert.deepEqual(Array.from(a.outposts,t=>t.team),[0,1]);
 assert.deepEqual(Array.from(a.outposts,t=>t.x),[1490,3310]);
 for(const [t,c] of a.castles.entries()){
  assert.equal(c.towers.length,2);
  assert.ok(c.towers[0].x<c.door&&c.towers[1].x>c.door);
  assert.ok(c.towers.every(k=>k.team===t));
 }
 const intruder=a.deploy(1,'archer',508),origins=new Set();
 for(let tick=0;tick<75;tick++){a.tick();for(const arrow of a.arrows)if(arrow.owner.startsWith('castle-0-'))origins.add(arrow.owner);}
 assert.equal(origins.size,2);
 assert.ok(intruder.hp<75);
});
test('a watchtower archer stops shooting when defenders lose their tower; rematch restores it',()=>{
 const a=game(),t=a.outposts[0];
 a.deploy(1,'knight',t.x+84);
 a.tick(4);
 assert.ok(a.arrows.some(q=>q.owner==='watch-0'));
 a.watchHit(t,999);a.arrows.length=0;
 a.tick(110);
 assert.equal(t.hp,0);assert.ok(!a.arrows.some(q=>q.owner==='watch-0'));
 a.resetConquest();assert.equal(t.hp,t.max);assert.equal(t.nextShot,0);
});
test('a melee swing damages the hostile tower once, and its own archer cannot damage it',()=>{
 const a=game(),t=a.outposts[0],p=a.deploy(1,'knight',t.x+53);
 p.face=-1;p.attack=1;p.attackTotal=1.27;p.windup=.24;p.swing=.2;p.power=2;
 a.resolveWatchStrikes(t,[p]);const hp=t.hp;
 assert.ok(hp<t.max);
 a.resolveWatchStrikes(t,[p]);assert.equal(t.hp,hp);
 const arrow={team:0,x:t.x,y:a.floorAt(t.x)+100,damage:30};
 assert.equal(a.arrowWatchHit(arrow,t.x-44,arrow.y),false);
 assert.equal(t.hp,hp);
 arrow.team=1;
 assert.equal(a.arrowWatchHit(arrow,t.x-44,arrow.y),true);
 assert.ok(t.hp<hp);
});
test('deployed melee AI marches up to a hostile checkpoint and can raze it',()=>{
 const a=game(),t=a.outposts[0];a.watchHit(t,t.max-21);
 a.deploy(1,'knight',t.x+160);
 a.tick(450);
 assert.equal(t.hp,0);
});
test('tower and castle foundations are level in both views and shared simulation',()=>{
 const a=game(),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const extract=s=>JSON.parse(s.match(/const terrain=(\[\[.*?\]\]);/)[1]);
 assert.deepEqual(extract(html),extract(script));
 for(const [x,radius] of [[1490,65],[3310,65],[360,100],[4440,100]])
  for(let v=x-radius;v<=x+radius;v+=10)assert.equal(a.floorAt(v),a.floorAt(x),'level at '+v);
});

test('a full checkpoint can absorb seven heavy blows before collapsing',()=>{
 const a=game(),t=a.outposts[0],p=a.deploy(1,'knight',t.x+53);
 assert.equal(t.max,180);
 p.face=-1;p.attack=1;p.attackTotal=1.27;p.windup=.24;p.swing=.2;p.power=2;
 for(let i=0;i<7;i++){p.watchHit=false;a.resolveWatchStrikes(t,[p]);}
 assert.equal(t.hp,12);
 p.watchHit=false;a.resolveWatchStrikes(t,[p]);
 assert.equal(t.hp,0);
});
test('arrows chip a stone checkpoint rather than doing full impact',()=>{
 const a=game(),t=a.outposts[1];
 const shot={team:0,x:t.x,y:a.floorAt(t.x)+100,damage:29};
 assert.ok(a.arrowWatchHit(shot,t.x-48,shot.y));
 assert.equal(t.hp,t.max-5);
});
