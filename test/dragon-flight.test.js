'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const server=read('server.js');
const client=read('index.html');
const flight=server.slice(server.indexOf('function nearestEnemyWatch('),server.indexOf('for(let t=0;t<castles.length;t++){'))+server.slice(server.indexOf('const dragonClamp='),server.indexOf('function tickBots('));
function arena({gate=0,enemy=null}={}){
 const p={id:'dragon',team:0,x:1000,y:206,vx:160,vy:0,hp:220,face:1,deployedAt:60};
 const castles=[{door:360,gate:360},{door:4440,gate}];
 const c={dt:1/30,W:4800,battleTick:85,castles,arrows:[],players:new Map(enemy?[[enemy.id,enemy]]:[]),
  floorAt:()=>60,gateLimit:(p,x)=>castles[1].gate?Math.min(x,4422):x,
  applyDamage:(foe,damage)=>{foe.hp-=damage},hurtGate:(c,damage)=>{c.gate=Math.max(0,c.gate-damage)},honoredDamage:(n,rank=0)=>Math.round(n*(1+.06*rank)),awardDefeat:foe=>{foe.dead=3}};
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
function visualRig(){
 const source=client.slice(client.indexOf('const dragonLinks='),client.indexOf('function paintIlluminatedDragon'));
 return vm.runInNewContext(source+'\n({pose:dragonPose,turn:dragonTurn,project:dragonProject,rig:dragonLivingRig})',{floorAt:()=>0});
}
test('flight never advances the walking cycle, even at full horizontal speed',()=>{
 const {pose}=visualRig();
 const d={x:0,y:115,vx:250,vy:0,grounded:false,dragonGait:.4};
 let min=Infinity,max=-Infinity;
 for(let f=0;f<180;f++){d.x+=d.vx/60;const a=pose(d,1/60,f/60);min=Math.min(min,a[13][1]-a[0][1]);max=Math.max(max,a[13][1]-a[0][1]);}
 assert.equal(d.dragonGait,.4);
 assert.ok(max-min<3);
});
test('airborne turn leads with the head while the hips and tail follow, with a broad wing fan through the turn',()=>{
 const {pose,turn,project}=visualRig();
 const d={x:0,y:120,vx:120,vy:0,face:1},base=pose(d,0,0);
 const before=project(base,turn(d,1/60,1));d.face=-1;
 const first=project(base,turn(d,1/60,1));
 assert.ok(Math.abs(before[16][0]-first[16][0])<12);
 for(let i=0;i<15;i++)turn(d,1/60,1);
 const v=turn(d,1/60,1),a=project(base,v);
 assert.ok(v.head<0&&v.body>v.head+.35&&v.tail>v.hips);
 assert.ok(Math.abs(a[16][0]-a[22][0])>140);
 assert.ok(Math.abs(a[16][1]-a[22][1])>20);
 for(let i=0;i<200;i++)turn(d,1/60,1);
 assert.ok(d.dragonTailYaw<-.99&&d.dragonBodyYaw<-.99);
});
test('landing extends the feet before contact and delays walking until the dragon settles',()=>{
 const {pose}=visualRig();
 const d={x:0,y:98,vx:60,vy:-50,dragonMode:'land',dragonGait:.17};
 const high=pose(d,1/60,0);
 for(let i=1;i<=56;i++){d.y=98-i*1.6;d.x++;pose(d,1/60,i/60)}
 const low=pose(d,1/60,1);
 assert.ok(low[13][1]>high[13][1]+13);
 assert.equal(d.dragonGait,.17);
 d.y=0;d.grounded=true;d.vy=0;
 for(let i=0;i<8;i++){d.x++;pose(d,1/60,1+i/60)}
 assert.equal(d.dragonGait,.17);
 for(let i=0;i<24;i++){d.x++;pose(d,1/60,1.15+i/60)}
 assert.ok(d.dragonGait>.17);
});
test('landing bleeds downward speed before contact without hovering above the ground',()=>{
 const a=arena();
 Object.assign(a.p,{x:4565,y:160,vx:0,vy:-100,dragonMode:'land'});
 let speed;
 for(let i=0;i<165;i++){
  a.step();
  if(a.p.y<69&&speed===undefined)speed=a.p.vy;
 }
 assert.ok(speed<0&&speed>-40);
 assert.ok(a.p.grounded);
});
test('dragon picks a vulnerable cluster ahead of an isolated closer target',()=>{
 const solitary={id:'near',team:1,x:1190,y:60,vx:0,hp:100};
 const a=arena({enemy:solitary});
 for(const [id,x,role] of [['one',1340,'archer'],['two',1360,'knight'],['three',1380,'knight']]){
  a.c.players.set(id,{id,team:1,x,y:60,vx:0,hp:100,role});
 }
 a.step();
 assert.equal(a.p.dragonTarget,'one');
});
test('an approaching enemy arrow triggers a bank but no immunity',()=>{
 const a=arena();
 a.c.arrows.push({team:1,x:1210,vx:-540,y:268,vy:0});
 a.step();
 assert.equal(a.p.dragonMode,'evade');
 assert.equal(a.p.inv,0);
 assert.ok(a.p.vy>0);
 assert.ok(a.p.dragonEvasionAt>a.c.battleTick+30);
 a.c.arrows.length=0;
 for(let i=0;i<20;i++)a.step();
 assert.notEqual(a.p.dragonMode,'evade');
});
test('living rag joints retain and dissipate momentum after a sudden pose change',()=>{
 const {pose,rig}=visualRig();
 const d={x:20,y:140,face:1,dragonBeat:1.6,dragonOpen:1,vy:0};
 const first=pose(d,0,0);
 rig(d,first,1/60);
 const target=first.map(([x,y],i)=>[x+(i>=14?22:0),y+(i>=14?35:0)]);
 const near=rig(d,target,1/60);
 assert.ok(near[16][1]>first[16][1]&&near[16][1]<target[16][1]-12);
 assert.ok(d.dragonRig.nodes[16].vy>0);
 for(let i=0;i<200;i++)rig(d,target,1/60);
 assert.ok(Math.abs(d.dragonRig.nodes[16].y-target[16][1])<.01);
 assert.ok(Math.abs(d.dragonRig.nodes[16].vy)<.01);
});
test('exposed infantry at an outpost takes priority over its nearby masonry',()=>{
 const defender={id:'guard',team:1,x:1192,y:60,vx:0,hp:100,knock:0,role:'knight'};
 const a=arena({enemy:defender});
 a.c.outposts=[{hp:0,team:0},{id:'watch-blue',x:1150,hp:110,team:1}];a.c.watchHit=(tower,n)=>tower.hp-=n;
 Object.assign(a.p,{y:105,vx:25,dragonBeat:.4});
 a.step();
 assert.equal(a.p.dragonMode,'gather');assert.equal(a.p.dragonFireTarget,defender.id);
 for(let i=0;i<30&&!defender.burn;i++)a.step();
 assert.equal(defender.hp,84);assert.ok(defender.burn>0);
});
test('wind-up can shift to an exposed runner ahead if the chosen enemy moves behind',()=>{
 const first={id:'runner',team:1,x:1160,y:60,vx:0,hp:100,knock:0,role:'knight'};
 const a=arena({enemy:first});
 Object.assign(a.p,{y:110,vx:0});
 a.step();assert.equal(a.p.dragonFireTarget,first.id);
 first.x=965;
 const fresh={id:'fresh',team:1,x:1194,y:60,vx:0,hp:100,knock:0,role:'knight'};
 a.c.players.set(fresh.id,fresh);
 a.step();assert.equal(a.p.dragonFireTarget,fresh.id);
 assert.equal(a.p.face,1);
 for(let i=0;i<32&&!fresh.burn;i++)a.step();
 assert.ok(fresh.burn>0);assert.equal(first.hp,100);
});
test('a closed gate keeps targeting priority over screened troops',()=>{
 const defender={id:'hidden',team:1,x:4510,y:60,vx:0,hp:100,knock:0,role:'knight'};
 const a=arena({gate:360,enemy:defender});
 Object.assign(a.p,{x:4270,y:106,vx:0});
 a.step();assert.equal(a.p.dragonMode,'gather');assert.equal(a.p.dragonFireTarget,null);
 for(let i=0;i<26;i++)a.step();
 assert.equal(a.c.castles[1].gate,326);
});
test('a grounded dragon stalks and breathes from its feet, including downhill terrain',()=>{
 const foe={id:'guard',team:1,x:1320,y:60,vx:0,hp:100,knock:0,role:'knight'};
 const a=arena({enemy:foe});
 a.c.floorAt=x=>60+Math.max(0,1230-x)*.16;
 Object.assign(a.p,{y:a.c.floorAt(1000),vx:0,grounded:true,dragonMode:'walk',dragonBeat:.6});
 let walked=0,hit=false;
 for(let i=0;i<145;i++){
  a.step();
  assert.equal(a.p.y,a.c.floorAt(a.p.x));
  assert.equal(a.p.dragonBeat,.6);
  if(a.p.dragonMode==='walk')walked++;
  if(foe.burn){hit=true;assert.equal(a.p.dragonMode,'breath');assert.ok(a.p.dragonLandedAttack);break;}
 }
 assert.ok(walked>=15&&a.p.x>1075&&hit);
});
test('a low-risk approach leads to a deliberate landing and ground breath',()=>{
 const foe={id:'guard',team:1,x:1370,y:60,vx:0,hp:100,knock:0,role:'knight'};
 const a=arena({enemy:foe});
 a.step();assert.equal(a.p.dragonMode,'land');
 for(let i=0;i<185&&!foe.burn;i++)a.step();
 assert.ok(foe.burn>0);
 assert.ok(a.p.grounded&&a.p.dragonLandedAttack);
});
test('a lance charging in interrupts a grounded wind-up; no immediate re-landing',()=>{
 const foe={id:'rider',team:1,x:1180,y:60,vx:0,hp:100,knock:0,role:'knight',unit:'cavalry'};
 const a=arena({enemy:foe});
 Object.assign(a.p,{y:60,vx:0,grounded:true,dragonMode:'walk'});
 a.step();assert.equal(a.p.dragonMode,'gather');
 foe.mounted=true;foe.vx=-450;
 a.step();assert.equal(a.p.dragonMode,'peel');assert.ok(a.p.dragonEscape<0);
 foe.vx=0;
 for(let i=0;i<55;i++){a.step();assert.notEqual(a.p.dragonMode,'land');}
 assert.ok(a.p.y>100&&foe.hp===100);
});
test('a single nearby archer prompts a ground backstep, not a panic takeoff',()=>{
 const foe={id:'archer',team:1,x:1070,y:60,vx:0,hp:75,knock:0,role:'archer'};
 const a=arena({enemy:foe});
 Object.assign(a.p,{y:60,vx:0,grounded:true,dragonMode:'walk'});
 for(let i=0;i<23;i++){a.step();assert.ok(a.p.grounded);assert.ok(['walk','gather'].includes(a.p.dragonMode));}
 assert.ok(a.p.x<980);
});

for(const face of [1,-1])test('an exposed giant is attacked rather than passed over, facing '+face,()=>{
 const a=arena(),p=a.p;
 Object.assign(p,{x:2300,y:188,vx:face*110,vy:0,face,dragonMode:'travel'});
 const giant={id:'giant',team:1,unit:'giant',role:'giant',hp:430,x:2300+face*260,y:60,vx:-face*79,grounded:true,giantPhase:'walk'};
 const archer={id:'archer',team:1,unit:'archer',role:'archer',hp:75,x:2300+face*293,y:60,vx:0};
 a.c.players.set(giant.id,giant);a.c.players.set(archer.id,archer);
 a.step();
 assert.equal(p.dragonTarget,giant.id);
 const phases=new Set([p.dragonMode]);
 for(let i=0;i<190&&giant.hp===430;i++){
  giant.x-=face*79/30;a.step();phases.add(p.dragonMode);
 }
 assert.ok(phases.has('gather')&&phases.has('breath'),JSON.stringify([...phases]));
 assert.ok(giant.hp<430&&giant.burn>0,'the breath actually connects with the moving giant');
});
test('a dragon lifts out of a giant’s impending stomp and circles back',()=>{
 const a=arena(),p=a.p;
 Object.assign(p,{x:2200,y:60,vx:30,vy:0,face:1,dragonMode:'walk'});
 const giant={id:'giant',team:1,unit:'giant',role:'giant',hp:430,x:2328,y:60,vx:0,grounded:true,giantPhase:'stomp',giantAge:.38};
 a.c.players.set(giant.id,giant);
 a.step();assert.equal(p.dragonMode,'peel');
 assert.equal(p.dragonEscape,-1);
 let rose=false; const phases=new Set();
 for(let i=0;i<220&&giant.hp===430;i++){a.step();if(p.y>130)rose=true;phases.add(p.dragonMode);}
 assert.ok(rose&&phases.has('breath'));
 assert.ok(giant.hp<430,'taking flight does not abandon the matchup');
});
test('an enemy giant outside a castle gate is a priority, but a closed gate protects one inside',()=>{
 const atGate=(x)=>{
  const a=arena({gate:360});
  Object.assign(a.p,{x:4216,y:119,vx:20,vy:0,face:1,dragonMode:'swoop'});
  const giant={id:'giant',team:1,unit:'giant',role:'giant',hp:430,x,y:60,vx:0,grounded:true,giantPhase:'walk'};
  a.c.players.set(giant.id,giant);
  return {a,giant};
 };
 const exposed=atGate(4390);
 for(let i=0;i<95&&exposed.giant.hp===430;i++)exposed.a.step();
 assert.ok(exposed.giant.hp<430);
 const screened=atGate(4491);
 for(let i=0;i<102;i++)screened.a.step();
 assert.equal(screened.giant.hp,430);
 assert.ok(screened.a.c.castles[1].gate<360);
});
