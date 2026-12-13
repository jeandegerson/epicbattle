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
 vm.runInContext(fs.readFileSync(src,'utf8')+'\n globalThis.api={players,castles,outposts,commanders,recruit,arrows,minds,armyDecision,archerMarchAxis,floorAt};',ctx);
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
