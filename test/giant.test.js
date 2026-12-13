'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const vm=require('node:vm');
const {EventEmitter}=require('node:events');
const root=resolve(__dirname,'..'),source=readFileSync(resolve(root,'server.js'),'utf8');
function fixture(){
 let id=0,step,now=0;
 const math=Object.create(Math);math.random=()=>.2;
 const ctx=vm.createContext({Math:math,Date:{now:()=>now},process:{env:{}},__dirname:root,
  setInterval(fn){step=fn},require(mod){
   if(mod==='node:http')return {createServer:()=>({listen(){}})};
   if(mod==='ws')return {WebSocketServer:EventEmitter};
   if(mod==='node:crypto')return {randomUUID:()=>String(++id)};
   return require(mod.startsWith('./')?resolve(root,mod):mod);
  }});
 vm.runInContext(source+'\nglobalThis.api={commanders,players,castles,outposts,spawn,recruit,floorAt,wirePlayer,resolveArrowImpact,awardDefeat};',ctx);
 const a=ctx.api,red={gold:550,team:0},blue={gold:550,team:1};
 a.commanders.set({},red);a.commanders.set({},blue);
 for(const t of a.outposts)t.hp=0;
 for(const c of a.castles)c.towers=[];
 a.recruit(red,'giant');
 const giant=[...a.players.values()][0];
 function place(p,x,face=1){
  Object.assign(p,{x,y:a.floorAt(x),face,inv:0});
  return p;
 }
 function unit(x,team,role='knight'){
  const p={id:'dummy'+(++id),role,unit:role,team,chosen:true};
  a.spawn(p);a.players.set(p,p);return place(p,x,team===1?-1:1);
 }
 return {...a,red,blue,giant,place,unit,tick(n=1){while(n--){now+=1000/30;step()}}};
}
test('giants cost 180, have 360 health, move slowly, and are limited to one living giant per army',()=>{
 const a=fixture(),p=a.giant;
 assert.equal(a.red.gold,370);assert.equal(p.hp,360);
 a.recruit(a.red,'giant');assert.equal(a.players.size,1);assert.equal(a.red.gold,370);
 a.recruit(a.blue,'giant');assert.equal(a.players.size,2);assert.equal(a.blue.gold,370);
 const x=p.x;a.tick(39);
 assert.ok(p.x-x>=92&&p.x-x<=110,`moved ${p.x-x}`);
 assert.equal(p.vx,84);
});
test('one planted stomp hits a group of enemies, leaves allies untouched, and broadcasts its tremor once',()=>{
 const a=fixture(),p=a.place(a.giant,680);
 const foes=[a.unit(729,1),a.unit(760,1),a.unit(790,1)],friend=a.unit(705,0),away=a.unit(879,1);
 a.tick(14);assert.equal(p.giantPhase,'stomp');assert.equal(p.giantThump,undefined);
 assert.ok(foes.every(q=>q.hp===112));a.tick(6);
 const stamp=a.wirePlayer(p);assert.ok(stamp.giantThump&&stamp.stompX===733);
 assert.ok(foes.every(q=>q.hp<=82));assert.equal(friend.hp,112);assert.equal(away.hp,112);
 const hit=foes[0].hp;a.tick(18);assert.equal(foes[0].hp,hit);assert.equal(p.giantThump,stamp.giantThump);
});
for(const facing of [1,-1])test('a grab lifts a fighter and throws them clear before they can move again, facing '+facing,()=>{
 const a=fixture(),p=a.place(a.giant,2200,facing),q=a.unit(p.x+facing*64,1);
 a.tick(16);assert.equal(p.giantPhase,'grab');assert.equal(a.wirePlayer(q).grabbedBy,p.id);
 const xv=q.x;a.tick(12);
 assert.ok(q.y>a.floorAt(q.x)+60);assert.equal(q.hp,112);
 a.tick(5);assert.ok(q.hurled);assert.equal(q.grabbedBy,undefined);assert.equal(q.hp,80);
 a.tick(20);assert.ok((q.x-xv)*facing>300);a.tick(15);assert.ok(!q.hurled);
});
test('a precise shot can hit the giant high on the body, stick, and does not knock him up',()=>{
 const a=fixture(),p=a.place(a.giant,240);
 const shot={team:1,owner:'archer',x:230,y:p.y+150,vx:-1100,vy:0,damage:29};
 assert.ok(a.resolveArrowImpact(shot,305,shot.y));
 assert.equal(p.hp,331);assert.ok(p.grounded);assert.equal(p.vy,0);
 assert.ok(a.wirePlayer(p).bodyArrows[0][1]>=140);
});
test('a giant who dies while carrying a fighter releases them',()=>{
 const a=fixture(),p=a.place(a.giant,660),q=a.unit(714,1);
 a.tick(18);assert.equal(q.grabbedBy,p.id);a.awardDefeat(p,null,1);a.tick(2);
 assert.ok(!q.grabbedBy);assert.ok(q.hurled||q.grounded);assert.equal(q.hp,112);
});
test('a giant can damage enemy masonry but still cannot walk through a closed gate',()=>{
 const a=fixture(),p=a.place(a.giant,4405);
 a.tick(24);assert.equal(a.castles[1].gate,331);
 assert.ok(p.x<=4422);assert.equal(a.castles[0].gate,360);
});
test('a lethal toss still carries the victim through the air before they land',()=>{
 const a=fixture(),p=a.place(a.giant,2120),q=a.unit(2174,1);
 q.hp=20;a.tick(36);
 assert.ok(q.dead&&q.hurled);
 const x=q.x;a.tick(15);assert.ok(q.x-x>200);
 a.tick(20);assert.ok(q.dead&&!q.hurled);
});
