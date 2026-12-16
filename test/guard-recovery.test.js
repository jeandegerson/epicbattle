'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const G=require('../guard-recovery'),F=require('../field-fall');

test('a heavy block catches the foot on either slope, with no world-space skating',()=>{
 for(const dir of [-1,1]){
  const floor=x=>50+dir*(x-500)*.16;
  const p={x:500,y:50,face:-dir,impactSeq:8};
  const age=177;
  const pose=F.capture(p,1,p.face,1,1,0,0,0);
  F.point(pose,4,-7,1);F.point(pose,6,7,1);
  const q=G.seed([8,1,dir,age],p,pose,age);
  assert.ok(q);
  G.update(q,p,age+2,1/60,floor);
  const start=q.toeX;
  const ends=[];
  for(let i=0;i<5;i++){
   p.x=500+dir*(12+i*2);p.y=floor(p.x);
   assert.ok(G.update(q,p,age+5.62+i*.29,1/60,floor));
   const frame=F.capture(p,2,p.face,.83,.96,.09,-.16,2.5);
   const point=G.toe(0,0,frame,q,{});
   assert.equal(q.weight,1);
   F.point(frame,4,point.x,point.y);
   ends.push(Array.from(frame.points.slice(8,10)));
  }
  assert.ok((ends[0][0]-start)*dir>7);
  for(const [x,y] of ends){
   assert.ok(Math.abs(x-ends[0][0])<.001);
   assert.ok(Math.abs(y-floor(x)-2)<.001);
  }
  assert.equal(G.update(q,p,age+18,1/60,floor),false);
 }
});
test('the brace gives way to an airborne pose, attack, broken shield or knockdown',()=>{
 const floor=()=>60,p={x:700,y:60,face:1,impactSeq:8},mark=[8,.75,-1,60];
 const q=G.seed(mark,p,null,60);assert.ok(q);
 p.y=92;G.update(q,p,65,1/60,floor);assert.equal(q.weight,0);
 p.y=60;p.attack=.4;
 assert.equal(G.update(q,p,68,.016,floor),true);
 assert.ok(q.gain<1&&q.gain>0);
 p.down=.55;assert.equal(G.update(q,p,69,.016,floor),false);
 assert.equal(G.seed(mark,{...p,down:0,shieldBroken:true},null,60),null);
 assert.equal(G.seed(mark,{...p,down:0},null,77),null);
});

function guardContact(source,dir,tier){
 let tick=0,run,id=0,seed=12;
 const MathSeeded=Object.create(Math);
 MathSeeded.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 const ctx=vm.createContext({self:{setInterval:f=>run=f,postMessage(){}},Math:MathSeeded,Date:{now:()=>45000+tick*1000/30},crypto:{randomUUID:()=>String(++id)}});
 const api=vm.runInContext(source+'\ndamageVariationRoll=criticalRoll=()=>.5;({players,recruit,commanders,castles,outposts,wirePlayer,flat(){floorAt=()=>55;}})',ctx);
 const own={team:dir===1?0:1,gold:1000},other={team:1-own.team,gold:1000};
 api.commanders.set({},own);api.commanders.set({},other);
 for(const c of api.castles)c.towers=[];
 for(const t of api.outposts)t.hp=0;
 api.flat();api.recruit(own,'axeman');api.recruit(other,'knight');
 const [p,q]=api.players.values();
 const windup=[.13,.20,.28][tier],swing=[.19,.25,.32][tier],attackTotal=windup+swing+.50;
 Object.assign(p,{x:2100,y:55,face:dir,bot:false,grounded:true,inv:0,power:tier,windup,swing,attack:attackTotal,attackTotal,hitIds:[],struck:false});
 Object.assign(q,{role:'knight',unit:'knight',x:2100+58*dir,y:55,face:-dir,grounded:true,inv:0,bot:false,shieldHealth:100});
 for(tick=1;tick<24;tick++){
  q.input={block:true};q.last=1e8;p.last=1e8;run();
  if(q.impactGuard&&q.impactSeq){
   const frame=JSON.parse(JSON.stringify(api.wirePlayer(q)));
   const {guardRecoil,...combat}=frame;
   return {guardRecoil,combat,knock:q.knock,shield:q.shieldHealth};
  }
 }
 throw Error('fixture failed to land a shield contact');
}
test('only medium and heavy guarded melee hits advertise the pose; combat stays byte-equivalent',()=>{
 const source=fs.readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
 const unmarked=source.replace(/^.*q\.guardRecoil=\[.*\];$/m,s=>s.slice(0,s.indexOf('if(guard&&p.power>=1')));
 for(const dir of [-1,1])for(const tier of [0,1,2]){
  const live=guardContact(source,dir,tier),base=guardContact(unmarked,dir,tier);
  if(tier===0)assert.equal(live.guardRecoil,undefined);
  else assert.deepEqual(live.guardRecoil.slice(0,3),[live.combat.impactSeq,tier===1?.75:1,dir]);
  assert.equal(base.guardRecoil,undefined);
  assert.deepEqual(live.combat,base.combat);
  assert.equal(live.knock,base.knock);assert.equal(live.shield,base.shield);
 }
});
