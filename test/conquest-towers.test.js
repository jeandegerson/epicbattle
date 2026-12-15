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
 // Use the nominal midpoint for the exact-damage assertions in this fixture.
 vm.runInContext(script+'\ndamageVariationRoll=()=>.5; globalThis.api={players,castles,outposts,commanders,recruit,arrows,resetConquest,floorAt,fireTower,watchHit,nearestEnemyWatch,resolveWatchStrikes,arrowWatchHit};',ctx);
 const a=ctx.api,command=[{team:0,gold:900},{team:1,gold:900}];
 command.forEach(c=>a.commanders.set({},c));
 return {...a,tick(n=1){while(n--){clock+=1000/30;step()}},deploy(t,role,x){
  a.recruit(command[t],role);const p=[...a.players.values()].at(-1);p.x=x;p.y=a.floorAt(x);p.inv=0;return p;
 }};
}
test('castle towers have three distinct archers and watches have two, not recruited units',()=>{
 const a=game();
 assert.deepEqual(Array.from(a.outposts,t=>t.team),[0,1,0,1]);
 assert.deepEqual(Array.from(a.outposts,t=>t.x),[1850,2950,1155,3645]);
 const ids=new Set();
 for(const [t,c] of a.castles.entries()){
  assert.equal(c.towers.length,2);
  assert.ok(c.towers[0].x<c.door&&c.towers[1].x>c.door);
  for(const tower of [...c.towers,...a.outposts.filter(q=>q.team===t)]){
   assert.equal(tower.archers.length,c.towers.includes(tower)?3:2);
   assert.ok(tower.archers[0].x!==tower.archers[1].x);
   for(const archer of tower.archers){assert.equal(archer.team,t);ids.add(archer.id);}
  }
 }
 assert.equal(ids.size,20);
 assert.equal(a.players.size,0);
});
test('all six castle archers actually shoot, with staggered timing',()=>{
 const a=game();
 const intruder=a.deploy(1,'spearman',573),shots=new Map();
 intruder.bot=false;intruder.last=1e8;
 for(let tick=0;tick<70;tick++){
  a.tick();
  for(const arrow of a.arrows)if(arrow.owner.startsWith('castle-0-')&&!shots.has(arrow.owner))shots.set(arrow.owner,tick);
 }
 assert.equal(shots.size,6);
 for(const tower of a.castles[0].towers){
  const [rear,front,center]=tower.archers;assert.ok(shots.get(front.id)<shots.get(center.id)&&shots.get(center.id)<shots.get(rear.id));
  assert.ok(shots.get(rear.id)-shots.get(front.id)>=20);
 }
 assert.ok(intruder.hp<90);
});
test('both watchtower archers stop shooting on collapse and return on rematch',()=>{
 const a=game(),t=a.outposts[0];
 let intruder=a.deploy(1,'knight',t.x+202),origins=new Set();
 intruder.bot=false;intruder.last=1e8;
 for(let i=0;i<55;i++){a.tick();for(const q of a.arrows)if(q.owner.startsWith('watch-0-'))origins.add(q.owner);}
 assert.equal(origins.size,2);
 a.watchHit(t,999);a.arrows.length=0;
 a.tick(140);
 assert.equal(t.hp,0);assert.ok(!a.arrows.some(q=>q.owner.startsWith('watch-0-')));
 a.resetConquest();assert.equal(t.hp,t.max);
 for(const archer of t.archers){assert.equal(archer.nextShot,0);assert.equal(archer.shot,0);}
 intruder=a.deploy(1,'knight',t.x+202);intruder.bot=false;intruder.last=1e8;
 origins.clear();
 for(let i=0;i<55;i++){a.tick();for(const q of a.arrows)if(q.owner.startsWith('watch-0-'))origins.add(q.owner);}
 assert.equal(origins.size,2);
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
 for(const [x,radius] of [...a.outposts.map(t=>[t.x,65]),[360,100],[4440,100]])
  for(let v=x-radius;v<=x+radius;v+=10)assert.equal(a.floorAt(v),a.floorAt(x),'level at '+v);
});

test('a fortified checkpoint survives sixteen heavy blows',()=>{
 const a=game(),t=a.outposts[0],p=a.deploy(1,'knight',t.x+53);
 assert.equal(t.max,280);
 p.face=-1;p.attack=1;p.attackTotal=1.27;p.windup=.24;p.swing=.2;p.power=2;
 for(let i=0;i<16;i++){p.watchHit=false;a.resolveWatchStrikes(t,[p]);}
 assert.equal(t.hp,8);
 p.watchHit=false;a.resolveWatchStrikes(t,[p]);
 assert.equal(t.hp,0);
});
test('arrows chip a stone checkpoint rather than doing full impact',()=>{
 const a=game(),t=a.outposts[1];
 const shot={team:0,x:t.x,y:a.floorAt(t.x)+100,damage:29};
 assert.ok(a.arrowWatchHit(shot,t.x-48,shot.y));
 assert.equal(t.hp,t.max-3);
});

test('both teams get two gold a second without needing combat',()=>{
 const a=game(),gold=()=>[...a.commanders.values()].map(c=>c.gold);
 const before=gold();a.tick(90);
 for(const [i,value] of gold().entries())assert.ok(Math.abs(value-before[i]-6)<1e-8);
});
test('each hostile watchtower is worth exactly 150 once, including a finishing arrow',()=>{
 const a=game(),bank=t=>[...a.commanders.values()].find(c=>c.team===t);
 for(const tower of a.outposts){
  const enemy=1-tower.team,before=bank(enemy).gold,defender=bank(tower.team).gold;
  assert.equal(a.watchHit(tower,999,tower.team),false);
  a.watchHit(tower,279,enemy);assert.equal(tower.hp,1);assert.equal(bank(enemy).gold,before);
  const y=a.floorAt(tower.x)+105,dir=enemy===0?1:-1;
  assert.ok(a.arrowWatchHit({team:enemy,x:tower.x,y,damage:29},tower.x-dir*65,y));
  assert.equal(tower.hp,0);assert.equal(bank(enemy).gold,before+150);
  assert.equal(a.watchHit(tower,999,enemy),false);assert.equal(bank(enemy).gold,before+150);
  assert.equal(bank(tower.team).gold,defender);
 }
});
test('armies switch to the second checkpoint after the first falls, on both sides',()=>{
 const a=game();
 for(const team of [0,1]){
  const front=a.outposts[1-team],rear=a.outposts[3-team];
  const p={x:team===0?2480:2320,team};
  assert.equal(a.nearestEnemyWatch(p,a.outposts),front);
  a.watchHit(front,999,team);
  assert.equal(a.nearestEnemyWatch(p,a.outposts),rear);
 }
});
