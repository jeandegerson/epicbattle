'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const server=read('server.js');
const client=read('index.html');
const flight=server.slice(server.indexOf('const dragonClamp='),server.indexOf('function tickBots('));
function arena({gate=0,enemy=null}={}){
 const p={id:'dragon',team:0,x:1000,y:206,vx:160,vy:0,hp:220,face:1,deployedAt:60};
 const castles=[{door:360,gate:360},{door:4440,gate}];
 const c={dt:1/30,W:4800,battleTick:85,castles,players:new Map(enemy?[[enemy.id,enemy]]:[]),
  floorAt:()=>60,gateLimit:(p,x)=>castles[1].gate?Math.min(x,4422):x,
  applyDamage:(foe,damage)=>{foe.hp-=damage},reward:()=>{}};
 vm.createContext(c);
 const run=vm.runInContext(flight+'\ndragonTick',c);
 return {p,c,step(actor=p){run(actor);c.battleTick++;return actor}};
}
test('downstroke, not upstroke, gives the dragon lift and forward thrust',()=>{
 const a=arena(),b=arena();
 a.p.dragonBeat=Math.PI-8.45/30;
 b.p.dragonBeat=-8.45/30;
 for(let i=0;i<4;i++){a.step();b.step()}
 assert.ok(a.p.y>b.p.y+2);
 assert.ok(a.p.vy>b.p.vy+20);
 assert.ok(a.p.vx>b.p.vx+4);
});
test('a glide holds wing phase and trades altitude for distance',()=>{
 const a=arena();
 a.c.battleTick=100;
 a.p.dragonBeat=Math.PI/2;
 a.step();
 assert.equal(a.p.dragonMode,'glide');
 assert.equal(a.p.dragonBeat,Math.PI/2);
 for(let i=0;i<15;i++)a.step();
 assert.ok(a.p.y<206&&a.p.x>1050);
});
test('the dragon winds up, scorches once per pass, then climbs out and can make another pass',()=>{
 const foe={id:'defender',team:1,x:1180,y:60,vx:0,hp:100,knock:0};
 const a=arena({enemy:foe});
 Object.assign(a.p,{y:112,vx:0,dragonBeat:.4});
 const stages=new Set();
 let gatherFrames=0,previous=100,firstHit=false,climbed=false;
 for(let i=0;i<270;i++){
  a.step();stages.add(a.p.dragonMode);
  if(!firstHit&&a.p.dragonMode==='gather'){gatherFrames++;assert.equal(foe.hp,100)}
  if(foe.hp<previous){firstHit=true;assert.equal(a.p.dragonMode,'breath');assert.ok(a.p.dragonAge>=.075);assert.equal(previous-foe.hp,16);previous=foe.hp;}
  if(a.p.dragonMode==='recover'&&a.p.y>153)climbed=true;
  if(foe.hp===68)break;
 }
 assert.ok(gatherFrames>=13);
 assert.ok(stages.has('breath')&&stages.has('recover'));
 assert.ok(climbed);
 assert.equal(foe.hp,68);
});
test('the breath can damage the gate once per release, not during the tell',()=>{
 const a=arena({gate:360});
 Object.assign(a.p,{x:4275,y:108,vx:0});
 let hits=0,previous=360;
 for(let i=0;i<65;i++){
  a.step();
  if(a.c.castles[1].gate<previous){assert.equal(a.p.dragonMode,'breath');hits++;previous=a.c.castles[1].gate}
 }
 assert.equal(hits,1);assert.equal(previous,326);
});
test('client coils without flame, opens its jaw, and waits until release to paint flame',()=>{
 const piece=client.slice(client.indexOf('const dragonClip='),client.indexOf('function paintIlluminatedDragon'));
 const gesture=vm.runInNewContext(piece+'\ndragonGesture');
 const ready=gesture({dragonMode:'gather',dragonAge:.4});
 const attack=gesture({dragonMode:'breath',dragonAge:.24});
 const recover=gesture({dragonMode:'recover',dragonAge:.4});
 assert.ok(ready.coil>.9&&ready.jaw>0&&ready.fire===0);
 assert.ok(attack.strike>.9&&attack.fire>.9&&attack.jaw>ready.jaw);
 assert.equal(recover.fire,0);
});
test('a unit underneath the dragon triggers a breakaway instead of endless point-blank pursuit',()=>{
 const foe={id:'pursuer',team:1,x:1040,y:60,vx:0,hp:100,knock:0};
 const a=arena({enemy:foe});
 Object.assign(a.p,{y:109,vx:90});
 a.step();
 assert.equal(a.p.dragonMode,'peel');
 for(let i=0;i<24;i++)a.step();
 assert.ok(a.p.x>1135&&a.p.y>164);
 assert.equal(foe.hp,100);
});
