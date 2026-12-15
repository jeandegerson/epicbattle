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
 vm.runInContext(source+'\ndamageVariationRoll=()=>.5;globalThis.engine={players,outposts,castles,recruit,commanders,watchRecruits,armySize,watchHit,hitGarrison,nextEnemyWatch,floorAt,resetConquest,castleRangedNeed};',ctx);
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
 assert.ok(a.castles.every(c=>c.towers.every(t=>t.archers.length===3)));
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
 assert.equal(tower.renderHeight,290);assert.equal(tower.renderWidth,146);
 assert.ok(tower.archers.every(x=>x.perch>=130&&x.perch<=142));
 const positions=Array.from(tower.archers,a=>a.x).sort((a,b)=>a-b);
 assert.ok(positions.slice(1).every((x,i)=>x-positions[i]>=36));
 assert.ok(a.castles.flatMap(c=>c.towers).every(t=>t.archers.every(x=>x.perch>=138&&x.perch<=155)));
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

for(const team of [0,1])test('castle starts with six and the nearest threatened vacancy takes a paid replacement, team '+team,()=>{
 const a=game(1620+team),dir=team===0?1:-1,c=a.castles[team];
 const tower=c.towers.reduce((x,y)=>x.x*dir>y.x*dir?x:y);
 assert.deepEqual(Array.from(c.towers,t=>t.archers.length),[3,3]);
 assert.equal(new Set(c.towers.flatMap(t=>t.archers.map(q=>q.id))).size,6);
 assert.equal(a.armySize(team),0,'original defenders do not spend deployment slots');
 const old=tower.archers[2],foe=a.deploy(1-team,'wizard');foe.bot=false;foe.last=1e8;
 foe.x=c.door+dir*190;foe.y=a.floorAt(foe.x);
 assert.ok(a.hitGarrison(foe,old,1000));assert.ok(old.dead);
 const p=a.deploy(team,team?'archer':'crossbowman');p.x=tower.x;p.y=a.floorAt(p.x);p.grounded=true;p.inv=0;
 a.tick();
 const entry=a.watchRecruits.get(p.id);
 assert.ok(entry);assert.equal(entry.post,tower);assert.equal(entry.archer.x,old.x);
 assert.equal(entry.archer.unit,p.unit);assert.equal(a.armySize(team),1);
 assert.equal(tower.archers.filter(q=>!q.dead).length,3);
 assert.ok(!a.players.has(p));
 const h=a.frames.get('local'),g=a.frames.get('guest');
 assert.deepEqual(h.war.castles,g.war.castles);
 assert.ok(!h.players.some(q=>q.id===p.id));
 assert.equal(h.war.castles[team].towers.flatMap(t=>t.archers).find(q=>q.id===p.id).unit,p.unit);
 assert.ok(!Object.hasOwn(h.war.castles[team].towers[0],'castlePerches'));
 a.resetConquest();
 assert.equal(a.armySize(team),0);assert.ok(tower.archers.includes(old)&&!old.dead);
});

test('safe vacancies never absorb an archer heading out; the only ranged support does not abandon an advance for a mild threat',()=>{
 const a=game(4411),c=a.castles[0],tower=c.towers[1];
 const p=a.deploy(0,'archer');tower.archers[2].dead=true;
 p.x=tower.x;p.y=a.floorAt(p.x);p.grounded=true;
 a.tick(65);assert.equal(a.watchRecruits.size,0);assert.ok(p.x>tower.x);
 for(const t of c.towers)for(const q of t.archers)q.dead=true;
 const near={x:c.door+350,vx:-40},front={x:c.door+690,unit:'knight'};
 assert.equal(a.castleRangedNeed(0,[front],[near]).desired,0);
 assert.equal(a.castleRangedNeed(0,[front],[{...near,x:c.door+180}]).desired,6);
});

test('a paid reserve returns to the field after the danger has been gone for ten seconds',()=>{
 const a=game(589),c=a.castles[0],t=c.towers[1],foe=a.deploy(1,'wizard'),p=a.deploy(0,'crossbowman');
 foe.bot=false;foe.last=1e8;foe.x=c.door+196;foe.y=a.floorAt(foe.x);
 a.hitGarrison(foe,t.archers[2],1000);
 p.x=t.x;p.y=a.floorAt(p.x);p.grounded=true;a.tick();
 assert.ok(a.watchRecruits.has(p.id));
 a.players.delete(foe);a.tick(299);
 assert.ok(a.watchRecruits.has(p.id),'brief lulls should not trigger an exit');
 a.tick(3);
 assert.ok(a.players.has(p));assert.ok(!a.watchRecruits.has(p.id));assert.equal(a.armySize(0),1);
 assert.equal(t.archers.filter(q=>!q.dead).length,2);
 assert.ok(p.castlePerchRestUntil>0);
});

test('a fresh field archer walks from the spawn to the stairs during a siege',()=>{
 const a=game(765),t=a.castles[0].towers[1],foe=a.deploy(1,'knight');
 foe.bot=false;foe.last=1e8;foe.x=t.x+70;foe.y=a.floorAt(foe.x);foe.inv=500;
 a.hitGarrison({...foe,unit:'wizard'},t.archers[2],1000);
 const p=a.deploy(0,'archer');const spawn=p.x;
 assert.ok(Math.abs(spawn-t.x)>17);
 for(let i=0;i<120&&!a.watchRecruits.has(p.id);i++)a.tick();
 assert.ok(a.watchRecruits.has(p.id));
 assert.ok(p.x>spawn+50);
});
