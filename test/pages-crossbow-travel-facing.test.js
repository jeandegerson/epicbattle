'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../pages-battle-worker.js'),'utf8');
function scenario(team){
 let step,id=0,t=0;
 const a=vm.runInNewContext(source+
  '\nfloorAt=()=>55; ({players,commanders,castles,outposts,recruit,updateArcherFacing,tick:()=>battleTick})',
  {self:{setInterval:f=>step=f,postMessage(){}},crypto:{randomUUID:()=>String(++id)},Date:{now:()=>50000+t*1000/30}});
 const own={team,gold:90},foe={team:1-team,gold:90},d=team===0?1:-1;
 a.commanders.set({},own);a.commanders.set({},foe);
 for(const c of a.castles)c.towers=[];
 for(const post of a.outposts)post.hp=0;
 a.recruit(own,'crossbowman');a.recruit(foe,'knight');
 const [p,q]=a.players.values();
 Object.assign(p,{x:2400,y:55,face:d,grounded:true,inv:0,vx:0,vy:0});
 Object.assign(q,{x:2400+d*65,y:55,face:-d,grounded:true,inv:0,bot:false,last:1e9});
 function tick(){q.last=1e9;q.input={};t++;step();}
 return {p,q,a,d,tick};
}
for(const team of [0,1]){
 test('crossbow turns and walks away from danger while reloading, side '+team,()=>{
  const {p,d,tick}=scenario(team);
  Object.assign(p,{attack:1.65,attackTotal:2.4,crossbowReloadUntil:50});
  let flips=0,face=p.face;
  for(let i=0;i<23;i++){
   tick();
   if(p.face!==face){flips++;face=p.face;}
   if(p.bodyMove)assert.ok(p.bodyMove*p.face>=0);
  }
  assert.equal(flips,1);
  assert.equal(p.face,-d);
  assert.ok((p.x-2400)*d<-30);
  assert.ok(p.attack>0,'travel turned during the reload, not after it');
 });
 test('a crossbow stays aimed during the release rather than turning toward the retreat, side '+team,()=>{
  const {p,d,tick}=scenario(team);
  Object.assign(p,{attack:2.4,attackTotal:2.4,crossbowReloadUntil:72});
  for(let i=0;i<4;i++){tick();assert.equal(p.face,d);}
  assert.ok((p.x-2400)*d<0);
 });
}
