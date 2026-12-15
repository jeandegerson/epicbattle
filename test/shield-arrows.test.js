'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {EventEmitter}=require('node:events');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'server.js'),'utf8');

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
 vm.runInContext(source+'\ndamageVariationRoll=()=>.5; globalThis.api={players,commanders,castles,outposts,arrows,wounds,minds,horses,spawn,floorAt,armyDecision,resolveArrowImpact,tryAxeParry,axeBatterShield,wirePlayer,reactToMissile};',ctx);
 const api=ctx.api;
 api.outposts.forEach(t=>t.hp=0);
 for(const c of api.castles)c.towers=[];
 function unit({x=2400,face=1,role='knight',team,block=true}={}){
  const p={id:'fighter-'+(++id),role,team,chosen:true,kills:0};
  api.spawn(p);
  Object.assign(p,{x,y:api.floorAt(x),face,inv:0,grounded:true,input:{block},last:1e8});
  api.players.set({readyState:0},p);
  return p;
 }
 function fire(p,{side=p.face,distance=65,height=40,speed=900,vy=0,team}={}){
  api.arrows.push({id:'arrow-'+(++id),owner:'archer',team,x:p.x+side*distance,y:p.y+height,vx:-side*speed,vy,damage:24,life:2});
 }
 return {...api,unit,fire,tick(n=1){while(n--){clock+=1000/30;step()}}};
}

for(const face of [1,-1]){
 test('a frontal arrow hits the raised shield before reaching the knight, facing '+face,()=>{
  const a=game(),p=a.unit({face});
  a.fire(p);
  a.tick();
  assert.equal(a.arrows.length,0,'interception happens out in front, not on the body');
  assert.equal(p.hp,100);
  assert.equal(p.impactGuard,true);
  assert.equal(p.hitZone,'shield');
  assert.ok(p.st<89,'blocking still costs stamina');
  assert.equal(a.wounds.length,0);
 });
}
test('raised shields cannot stop rear shots, uncovered feet or arrows below an upward guard',()=>{
 for(const fixture of [{side:-1},{height:12},{height:32,aimX:.6,aimY:.8}]){
  const a=game(),p=a.unit();
  Object.assign(p.input,{aimX:fixture.aimX,aimY:fixture.aimY||0});
  a.fire(p,fixture);a.tick(5);
  assert.equal(p.hp,76,JSON.stringify(fixture));
  assert.equal(p.impactGuard,false);
  assert.equal(a.wounds.length,1);
 }
});
test('a high tower shot can be intercepted by aiming the shield upward',()=>{
 const a=game(),p=a.unit();Object.assign(p.input,{aimX:.8,aimY:.6});
 a.fire(p,{height:85,vy:-365,speed:1000});a.tick(4);
 assert.equal(p.hp,100);
 assert.equal(p.hitZone,'shield');
 assert.equal(a.arrows.length,0);
});
test('a fast arrow still hits whichever object it crossed first, not insertion order',()=>{
 const a=game(),behind=a.unit({x:2380,team:0,block:false}),shield=a.unit({x:2420,team:0});
 a.commanders.set({},{});a.commanders.set({},{});
 a.fire(shield,{distance:60,speed:4500,team:1});a.tick();
 assert.equal(shield.hitZone,'shield');
 assert.equal(shield.hp,100);
 assert.equal(behind.hp,100);
 assert.equal(a.arrows.length,0);
});
test('dropping the shield or exhausting stamina leaves the knight exposed',()=>{
 for(const exhausted of [false,true]){
  const a=game(),p=a.unit({block:false});
  a.tick();
  if(exhausted){p.st=5;p.input.block=true;}
  a.fire(p);a.tick(4);
  assert.equal(p.hp,76);
  assert.equal(p.impactGuard,false);
 }
});
test('a mounted shield covers the rider, not the horse underneath',()=>{
 const a=game(),p=a.unit();
 const horse={id:'horse',x:p.x,y:p.y,face:p.face,hp:100,vx:0,rider:p.id};
 a.horses.push(horse);Object.assign(p,{mounted:true,horse});
 a.fire(p,{height:96});a.tick(3);
 assert.equal(p.hitZone,'shield');assert.equal(p.hp,100);
 a.fire(p,{height:44});a.tick(3);
 assert.equal(horse.hp,76);assert.equal(p.hp,100);
});
test('Conquest knights raise their shield for an imminent arrow while marching',()=>{
 const a=game(),p=a.unit({team:0,block:false});
 p.unit='knight';
 a.commanders.set({},{});a.commanders.set({},{});
 a.fire(p,{distance:142,team:1,height:52,vy:-30});
 const mind=require('../bot-ai').createMind(()=>.43,1);
 for(let i=0;i<7;i++){
  p.input=a.armyDecision(p,[p],[],a.arrows,mind);
  a.tick();
 }
 assert.equal(p.hp,100);
 assert.equal(p.hitZone,'shield');
 assert.equal(a.wounds.length,0);
});

test('blocked axe blows wear only knights’ shields, and three heavy chops can break one',()=>{
 const a=game(),knight=a.unit(),axe={role:'axeman',power:2},spear={role:'spearman',power:2};
 assert.equal(a.axeBatterShield(axe,knight,false),0);
 assert.equal(a.axeBatterShield(spear,knight,true),0);
 assert.equal(a.axeBatterShield(axe,{role:'spearman'},true),0);
 assert.equal(knight.shieldHealth,undefined);
 knight.block=true;
 for(const hp of [56,12,0]){
  assert.equal(a.axeBatterShield(axe,knight,true),2);
  assert.equal(knight.shieldHealth,hp);
 }
 assert.ok(knight.shieldBroken&&!knight.block);
 a.tick();assert.equal(knight.block,false,'holding guard cannot recreate a broken shield');
 a.fire(knight);a.tick(4);
 assert.equal(knight.hp,76,'frontal arrows pass through where the shield was');
 a.spawn(knight);assert.equal(knight.shieldBroken,undefined);
});

for(const face of [1,-1])test('an axeman can intercept one aimed arrow per brief effort, facing '+face,()=>{
 const a=game(),p=a.unit({x:2400,face,role:'axeman',block:false});
 const y=p.y+44;
 const threat={x:p.x+90*face,y,vx:-950*face,vy:0};
 assert.equal(a.tryAxeParry(p,[threat]),true);
 assert.equal(p.st,84);
 assert.ok(a.wirePlayer(p).axeParry>0);
 const shot={x:p.x+23*face,y,owner:'bow',damage:24};
 assert.ok(a.resolveArrowImpact(shot,p.x+57*face,y));
 assert.equal(p.hp,110);assert.equal(a.wounds.length,0);
 assert.equal(p.axeDeflectSeq,1);
 assert.ok(a.resolveArrowImpact({...shot,x:p.x},p.x+57*face,y));
 assert.equal(p.hp,86,'a second arrow is not covered');
 a.tick(5);assert.equal(a.wirePlayer(p).axeParry,undefined);
 assert.equal(a.tryAxeParry(p,[threat]),false,'immediate repeat is disallowed');
 a.tick(45);assert.equal(a.tryAxeParry(p,[threat]),true,'cooldown expires');
});
test('an axe cannot substitute for a held shield or protect against an off-line arrow',()=>{
 const a=game(),p=a.unit({role:'axeman'}),y=p.y+42;
 a.tick();assert.equal(p.block,false);
 assert.equal(a.tryAxeParry(p,[{x:p.x-90,y,vx:950,vy:0}]),false);
 assert.equal(a.tryAxeParry(p,[{x:p.x+90,y:y+70,vx:-950,vy:0}]),false);
 a.tryAxeParry(p,[{x:p.x+90,y,vx:-950,vy:0}]);
 assert.ok(a.resolveArrowImpact({x:p.x,y:y+19,owner:'bow',damage:24},p.x+55,y+19));
 assert.equal(p.hp,86);
});

test('a broken shield uses a shieldless torso fragment without losing the knight’s helmet or team',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const code=html.slice(html.indexOf('function paintedPerson('),html.indexOf('function paintedDragon('));
 const pieces=[];
 const paint=vm.runInNewContext(code+'\npaintedPerson',{
  cutAtlas:{naturalWidth:800},cutHinge:(...args)=>pieces.push(args)
 });
 paint({role:'knight',team:1});assert.deepEqual(pieces.map(a=>a[0]),['knight-body','knight-head']);
 pieces.length=0;
 paint({role:'knight',team:1,shieldBroken:true});assert.deepEqual(pieces.map(a=>a[0]),['archer-body','knight-head']);
 assert.equal(pieces[0].at(-1),1);
});

test('server snapshots keep the shield arrow after lowering guard and keep body arrows through death',()=>{
 const a=game(),p=a.unit();
 a.fire(p);a.tick(3);
 const shield=a.wirePlayer(p).shieldArrows;
 assert.equal(shield.length,1);assert.ok(shield[0].every(Number.isFinite));
 assert.equal(a.wirePlayer(p).bodyArrows,undefined);
 p.input.block=false;a.tick();
 assert.equal(a.wirePlayer(p).shieldArrows,shield);
 p.hp=18;a.fire(p,{side:-1});a.tick(4);
 assert.ok(p.dead);assert.equal(a.wirePlayer(p).bodyArrows.length,1);
 assert.equal(a.wirePlayer(p).shieldArrows.length,1);
 a.spawn(p);
 assert.equal(a.wirePlayer(p).shieldArrows,undefined);
 assert.equal(a.wirePlayer(p).bodyArrows,undefined);
});
test('a staggered shield holds several arrows, capped at four, and drops them when broken',()=>{
 const a=game(),p=a.unit();
 for(let i=0;i<7;i++){p.st=100;a.fire(p,{height:30+i});a.tick(3);}
 assert.equal(p.hp,100);
 assert.equal(a.wirePlayer(p).shieldArrows.length,4);
 for(let i=0;i<3;i++)a.axeBatterShield({role:'axeman',power:2},p,true);
 assert.equal(a.wirePlayer(p).shieldArrows,undefined);
});

for(const face of [1,-1])test('an alert lancer guards the rider while advancing, facing '+face,()=>{
 const a=game(),p=a.unit({team:0,block:false,face});
 p.unit='cavalry';const horse={id:'horse',team:0,x:p.x,y:p.y,face,hp:100,vx:0,rider:p.id};
 a.horses.push(horse);Object.assign(p,{mounted:true,horse,vx:face*140});
 a.commanders.set({},{});a.commanders.set({},{});
 a.fire(p,{distance:150,team:1,height:103,vy:-32});
 const mind=require('../bot-ai').createMind(()=>.18,1);
 for(let i=0;i<6;i++){
  p.input=a.armyDecision(p,[p],[],a.arrows,mind);
  if(!i)assert.ok(p.input.block&&p.input.axis*face>0);
  a.tick();
 }
 assert.equal(p.hitZone,'shield');assert.equal(p.hp,100);
 assert.equal(a.wirePlayer(p).shieldArrows.length,1);
 a.fire(p,{distance:130,team:1,height:45});
 for(let i=0;i<6;i++){p.input=a.armyDecision(p,[p],[],a.arrows,mind);a.tick();}
 assert.equal(horse.hp,76);assert.equal(horse.bodyArrows.length,1);
});

test('foot units sometimes duck an overhead arrow, but low shots still hit',()=>{
 for(const role of ['archer','spearman','axeman','standard']){
  const a=game(),p=a.unit({role,team:0,block:false});p.unit=role;
  a.commanders.set({},{});a.commanders.set({},{});
  const mind=require('../bot-ai').createMind(()=>.12,1),start=p.hp;
  a.fire(p,{side:-1,distance:145,team:1,height:70,vy:0});
  for(let i=0;i<7;i++){
   p.input=a.armyDecision(p,[p],[],a.arrows,mind);
   assert.ok(p.input.crouch,role);
   a.tick();
  }
  assert.equal(p.hp,start);
  assert.equal(p.bodyArrows,undefined);
  mind.missileReady=0;mind.missileReaction=null;
  a.arrows.length=0;p.crouch=false;
  a.fire(p,{side:-1,distance:135,team:1,height:38});
  assert.equal(a.armyDecision(p,[p],[],a.arrows,mind).crouch,undefined);
  for(let i=0;i<7;i++){p.input={};a.tick();}
  assert.equal(p.hp,start-24);assert.equal(p.bodyArrows.length,1);
 }
});
test('one missed reaction is not retried every frame and an active attack is not cancelled',()=>{
 const a=game(),p=a.unit({role:'spearman',team:0,block:false});p.unit='spearman';
 a.commanders.set({},{});a.commanders.set({},{});
 let rolls=0;const mind=require('../bot-ai').createMind(()=>{rolls++;return .99},1);
 a.fire(p,{distance:140,team:1,height:70});
 rolls=0;
 p.attack=.2;assert.ok(!a.reactToMissile(p,a.arrows,mind)?.crouch);assert.equal(rolls,0);
 p.attack=0;
 for(let i=0;i<3;i++)assert.ok(!a.reactToMissile(p,a.arrows,mind)?.crouch);
 assert.equal(rolls,1);
});
