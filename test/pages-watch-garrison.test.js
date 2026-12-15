'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=readFileSync(path.join(__dirname,'../pages-battle-worker.js'),'utf8');
function game(seed=71){
 let run,id=0,tick=1;
 const math=Object.create(Math);
 math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const frames=new Map();
 const self={setInterval:f=>run=f,postMessage(x){
  if(x.type==='frame'){const frame=JSON.parse(x.data);if(frame.war)frames.set(x.seat,frame);}
 }};
 const ctx=vm.createContext({self,crypto:{randomUUID:()=>String(++id)},Math:math,Date:{now:()=>tick*1000/30}});
 // Use the nominal midpoint for the exact-damage assertions in this fixture.
 vm.runInContext(source+'\ndamageVariationRoll=()=>.5;globalThis.engine={players,outposts,castles,recruit,commanders,watchRecruits,armySize,watchHit,hitGarrison,nextEnemyWatch,floorAt,resetConquest};',ctx);
 const a=ctx.engine;
 const message=(seat,type,body)=>self.onmessage({data:{seat,type,data:JSON.stringify(body)}});
 for(const [i,seat] of ['local','guest'].entries()){
  message(seat,'open',{});
  message(seat,'input',{mode:'conquest',name:i?'Blue':'Red'});
 }
 const teams=[...a.commanders.values()];
 return {...a,frames,tick(n=1){while(n--){tick++;run()}},deploy(team,role){
  a.recruit(teams[team],role);return [...a.players.values()].at(-1);
 },fund(team){teams[team].gold=10000;}};
}
function watch(a,team){
 return [...a.outposts].filter(t=>t.team===team).sort((x,y)=>(x.x-y.x)*(team===0?1:-1));
}
for(const team of [0,1])test('recruited field archers fill open watches in order and keep army slots, team '+team,()=>{
 const a=game(54000+team);
 const archers=Array.from({length:4},()=>a.deploy(team,'archer'));
 const [near,far]=watch(a,team);
 for(let i=0;i<1000&&a.watchRecruits.size<2;i++)a.tick();
 assert.equal(a.watchRecruits.size,2);
 assert.equal(a.armySize(team),4);
 assert.equal(near.archers.filter(q=>!q.dead).length,3);
 assert.equal(far.archers.filter(q=>!q.dead).length,3);
 assert.notEqual(near.archers[2].id,far.archers[2].id);
 assert.ok(archers.some(p=>p.id===near.archers[2].id));
 assert.ok([...a.players.values()].some(p=>p.unit==='archer'));
 assert.ok(a.castles.every(c=>c.towers.every(t=>t.archers.length===2)));
 const h=a.frames.get('local'),g=a.frames.get('guest');
 assert.deepEqual(h.war.outposts,g.war.outposts);
 assert.equal(team===0?h.war.count:g.war.count,4);
 assert.ok(h.war.outposts.some(t=>t.archers.some(x=>x.id===near.archers[2].id&&x.recruited)));
 assert.ok(!h.players.some(p=>p.id===near.archers[2].id),'no duplicate standing on the ground');
 const threat=a.deploy(1-team,'knight');threat.bot=false;threat.last=1e8;
 threat.x=far.x+(team===0?1:-1)*280;threat.y=a.floorAt(threat.x);threat.inv=0;
 let fired=false;
 for(let j=0;j<150&&!fired;j++){a.tick();fired=a.frames.get('local').arrows.some(x=>x.owner===far.archers[2].id);}
 assert.ok(fired,'the recruit actually fires from the watch');
});
test('a fallen recruit frees a perch and resetting restores the original garrison',()=>{
 const a=game(),tower=watch(a,0)[0];
 const originals=Array.from(tower.archers,x=>x.id);
 const p=a.deploy(0,'archer');p.x=tower.x;p.y=a.floorAt(p.x);a.tick();
 assert.equal(a.armySize(0),1);
 const q=tower.archers.find(q=>q.id===p.id);
 const foe=a.deploy(1,'wizard');
 assert.ok(a.hitGarrison(foe,q,999));assert.ok(q.dead);assert.equal(a.armySize(0),0);
 const r=a.deploy(0,'archer');r.x=tower.x;r.y=a.floorAt(r.x);a.tick();
 assert.equal(tower.archers.filter(q=>!q.dead).length,3);
 assert.ok(tower.archers.some(q=>q.id===r.id));
 a.resetConquest();assert.deepEqual(Array.from(tower.archers,q=>q.id),originals);
 assert.equal(a.armySize(0),0);
});
test('collapse unseats a surviving archer, accounts for injuries and never duplicates the unit',()=>{
 const a=game(),enemy=1,tower=a.nextEnemyWatch(enemy);
 const p=a.deploy(0,'archer');p.x=tower.x;p.y=a.floorAt(p.x);a.tick();
 assert.equal(a.watchRecruits.size,1);
 const hp=p.hp;
 assert.ok(a.watchHit(tower,999,enemy));assert.equal(a.watchRecruits.size,0);
 assert.equal(a.armySize(0),1);assert.equal(p.hp,hp-24);
 assert.equal(a.players.get(p),p);assert.ok(!p.grounded);
 a.tick(70);
 assert.equal(a.players.get(p),p);assert.ok(!a.watchRecruits.has(p.id));
});
test('a crossbowman fills the lower gallery, launches bolts and takes exactly one army slot',()=>{
 const a=game(),tower=watch(a,0)[0];
 const crossbow=a.deploy(0,'crossbowman');crossbow.x=tower.x;crossbow.y=a.floorAt(crossbow.x);a.tick();
 const seated=tower.archers.find(x=>x.id===crossbow.id);
 assert.equal(seated.unit,'crossbowman');assert.equal(tower.archers.length,3);
 assert.equal(tower.renderHeight,246);assert.equal(tower.renderWidth,146);
 assert.ok(tower.archers.every(x=>x.perch>=110&&x.perch<=122));
 const positions=Array.from(tower.archers,a=>a.x).sort((a,b)=>a-b);
 assert.ok(positions.slice(1).every((x,i)=>x-positions[i]>=36));
 assert.ok(a.castles.flatMap(c=>c.towers).every(t=>t.archers.every(x=>x.perch>=122&&x.perch<=138)));
 assert.equal(a.armySize(0),1);
 const intruder=a.deploy(1,'giant');intruder.bot=false;intruder.last=1e8;
 intruder.x=tower.x+300;intruder.y=a.floorAt(intruder.x);
 let fired=false;
 for(let i=0;i<130&&!fired;i++){
  a.tick();
  const q=a.frames.get('local').arrows.find(x=>x.owner===crossbow.id);
  if(q){assert.ok(q.bolt);assert.equal(q.damage,16);
   assert.ok(Math.abs(q.y-a.floorAt(seated.x)-seated.perch)<13);
   assert.ok(seated.nextShot-seated.shot>=152);fired=true;}
 }
 assert.ok(fired);
 a.fund(0);
 for(let i=0;i<30;i++)a.deploy(0,'knight');
 assert.equal(a.armySize(0),25);
 assert.equal([...a.players.values()].filter(q=>q.team===0).length,24);
});
