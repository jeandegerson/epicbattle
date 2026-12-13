const fs=require('node:fs'),vm=require('node:vm'),{EventEmitter}=require('node:events');
const path=require('node:path'),{test}=require('node:test'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
function game(src=root+'/server.js'){
 let step,clock=100000,id=0,seed=91;
 const M=Object.create(Math);M.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const ctx=vm.createContext({Date:{now:()=>clock},Math:M,process:{env:{}},__dirname:root,
  setInterval:f=>{step=f},require:mod=>{
   if(mod==='node:http')return {createServer:()=>({listen(){}})};
   if(mod==='ws')return {WebSocketServer:EventEmitter};
   if(mod==='node:crypto')return {randomUUID:()=>String(++id)};
   return require(mod.startsWith('./')?root+'/'+mod:mod);
  }});
 vm.runInContext(fs.readFileSync(src,'utf8')+'\n globalThis.api={players,castles,outposts,commanders,recruit,arrows,minds,armyDecision,archerMarchAxis,floorAt,fireTower};',ctx);
 const a=ctx.api,command=[{team:0,gold:900},{team:1,gold:900}];
 command.forEach(c=>a.commanders.set({},c));
 return {...a,tick(n=1){while(n--){clock+=1000/30;step()}},deploy(t,role,x,face){
  a.recruit(command[t],role);const p=[...a.players.values()].at(-1);p.x=x;p.y=a.floorAt(x);p.inv=0;p.face=face??(t===0?1:-1);return p;
 }};
}

test('archers on either side backstep from a hostile watchtower, then shoot without flipping',()=>{
 for(const team of [0,1]){
  const a=game(),dir=team===0?1:-1,tower=a.outposts[1-team];
  const archer=a.deploy(team,'archer',tower.x-dir*90);
  const shotIds=new Set();let backed=0,flips=0,face=archer.face;
  for(let i=0;i<131;i++){
   a.tick();
   if(archer.face!==face){flips++;face=archer.face;}
   if(archer.input.axis*dir<-.2&&archer.input.aimY<-.3&&archer.face===dir)backed++;
   for(const q of a.arrows)if(q.owner===archer.id)shotIds.add(q.id);
  }
  assert.equal(flips,0);
  assert.ok(backed>8&&Math.abs(archer.x-tower.x)>153);
  assert.ok(shotIds.size>=1,'archer must resume firing');
  assert.ok(tower.hp<tower.max,'the shot can damage the tower');
 }
});
test('archer following a shifting formation brakes before taking a sustained new heading',()=>{
 const a=game(),p={x:1100,vx:40},m={};
 assert.ok(a.archerMarchAxis(p,m,1174,.60)>0);
 for(let i=0;i<15;i++){
  assert.equal(a.archerMarchAxis(p,m,1036,.60),0);
  assert.ok(a.archerMarchAxis(p,m,1174,.60)>0);
 }
 for(let i=0;i<5;i++)assert.equal(a.archerMarchAxis(p,m,1036,.60),0);
 assert.ok(a.archerMarchAxis(p,m,1036,.60)<0);
 assert.equal(a.archerMarchAxis(p,m,1105,.60),0);
 assert.equal(a.archerMarchAxis(p,m,1128,.60),0);
});

test('opposite one-tick walking corrections do not spin AI archers around',()=>{
 for(const team of [0,1]){
  const a=game(),dir=team===0?1:-1,p=a.deploy(team,'archer',2400);
  a.minds.clear();p.last=1e8;
  let flips=0,face=p.face;
  for(let tick=0;tick<48;tick++){
   p.input={axis:(tick%2?dir:-dir)*.45};a.tick();
   if(p.face!==face){face=p.face;flips++}
  }
  assert.equal(flips,0);
  for(let tick=0;tick<9;tick++){p.input={axis:-dir*.55};a.tick()}
  assert.equal(p.face,-dir,'an actual change of direction is still possible');
 }
});
test('a real target on the other side still triggers a turn and a shot',()=>{
 for(const team of [0,1]){
  const a=game(),dir=team===0?1:-1,tower=a.outposts[1-team];
  const p=a.deploy(team,'archer',tower.x-dir*205,-dir);
  let rightShot=false;
  for(let i=0;i<145;i++){
   a.tick();
   rightShot||=a.arrows.some(b=>b.owner===p.id&&Math.sign(b.vx)===dir);
  }
  assert(rightShot);
 }
});
test('human archers still turn immediately when the movement input reverses',()=>{
 const a=game(),p=a.deploy(0,'archer',2400);
 a.minds.clear();p.bot=false;p.last=1e8;
 p.input={axis:-.7};a.tick();assert.equal(p.face,-1);
 p.input={axis:.7};a.tick();assert.equal(p.face,1);
});
test('a tower archer does not twitch between threats on either side of it',()=>{
 const a=game(),x=2400,y=a.floorAt(x),archer={x,team:0,face:1,perch:100,offset:1000};
 const left={x:x-105,y,vx:0},right={x:x+105,y,vx:0};
 let flips=0,face=archer.face;
 for(let i=0;i<40;i++){
  left.x=x-(i%2?102:108);right.x=x+(i%2?108:102);
  a.tick();a.fireTower(archer,[left,right],{range:420,damage:10,delay:90});
  if(archer.face!==face){face=archer.face;flips++}
 }
 assert.equal(flips,0);
 for(let i=0;i<10;i++){a.tick();a.fireTower(archer,[left],{range:420,damage:10,delay:90});}
 assert.equal(archer.face,-1,'a genuine rear target is not ignored');
});
