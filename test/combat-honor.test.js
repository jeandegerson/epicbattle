'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{EventEmitter}=require('node:events');
const {createMind,decide}=require('../bot-ai');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
function game(){
 let id=0,roll=.04,rolls=0;
 const ctx=vm.createContext({Date:{now:()=>100000},Math,process:{env:{}},__dirname:root,
  setInterval:()=>{},takeRoll:()=>{rolls++;return roll;},require:mod=>{
   if(mod==='node:http')return {createServer:()=>({listen(){}})};
   if(mod==='ws')return {WebSocketServer:EventEmitter};
   if(mod==='node:crypto')return {randomUUID:()=>String(++id)};
   return require(mod.startsWith('./')?path.join(root,mod):mod);
  }});
 vm.runInContext(read('server.js')+'\ncriticalRoll=takeRoll;globalThis.api={players,wounds,spawn,weaponDamage,awardDefeat,resolveArrowImpact,wirePlayer,resetConquest,outposts};',ctx);
 return {...ctx.api,setRoll(v){roll=v},rollCount:()=>rolls};
}
test('only clean contacts may crit, with six percent odds and a capped damage bonus',()=>{
 const a=game();
 assert.deepEqual({...a.weaponDamage(25,0,true)},{damage:35,critical:true});
 assert.deepEqual({...a.weaponDamage(60,3,true)},{damage:89,critical:true});
 assert.deepEqual({...a.weaponDamage(9,3,false)},{damage:9,critical:false});
 assert.equal(a.rollCount(),2);
 a.setRoll(.06);
 assert.deepEqual({...a.weaponDamage(25,3,true)},{damage:30,critical:false});
});
test('critical arrow writes one authoritative wound and a shield prevents the roll',()=>{
 const a=game(),p={id:'p',x:100,y:60,hp:100,st:100,face:1,chosen:true,role:'knight',vy:0,knock:0,block:true};
 const shot={owner:'archer',x:60,y:99,vx:-1000,vy:0,damage:24,honor:0};
 a.players.set('p',p);
 a.resolveArrowImpact(shot,160,99);
 assert.equal(p.hp,100);assert.equal(a.wounds.length,0);assert.equal(a.rollCount(),0);
 p.block=false;
 a.resolveArrowImpact(shot,160,99);
 assert.equal(p.hp,66);
 assert.equal(a.wounds.length,1);
 assert.equal(a.wounds[0].critical,true);
 assert.equal(p.criticalSeq,p.impactSeq);
});
test('honor progresses at two, four and seven defeats and the score survives an Arena respawn',()=>{
 const a=game(),owner={role:'knight',kills:0};
 const levels=[];
 for(let i=0;i<10;i++){
  const victim={hp:0};a.awardDefeat(victim,owner);a.awardDefeat(victim,owner);levels.push(a.wirePlayer(owner).honor||0);
 }
 assert.deepEqual(levels,[0,1,1,2,2,2,3,3,3,3]);
 assert.equal(owner.kills,10);
 a.spawn(owner);
 assert.equal(a.wirePlayer(owner).honor,undefined);assert.equal(owner.kills,10);
});
test('a garrison can earn honor by landing killing blows and loses it on rematch',()=>{
 const a=game(),g=a.outposts[0].archers[0];
 for(let i=0;i<2;i++){
  const victim={id:'victim-'+i,team:1,x:100,y:60,hp:8,st:100,face:1,chosen:true,role:'knight',vy:0,knock:0};
  a.players.set(victim.id,victim);
  a.resolveArrowImpact({owner:g.id,team:0,x:60,y:99,vx:-1000,vy:0,damage:10,honor:0},160,99);
 }
 assert.equal(g.honor,1);
 a.resetConquest();assert.equal(g.honor,undefined);
});
test('a veteran drawing a weapon makes the same AI bot act more cautiously',()=>{
 function response(honor){
  const mind=createMind(()=>.80,1);
  const p={id:'bot',x:300,y:0,chosen:true,bot:true,role:'knight',vx:0,face:1,st:100,grounded:true};
  const q={id:'foe',x:385,y:0,honor,chosen:true,role:'knight',vx:0,vy:0,face:-1,charging:true};
  const action=decide(p,[q],[],mind,1/30,()=>0,900);
  return {action,mode:mind.mode};
 }
 const wary=response(3),normal=response(0);
 assert.equal(wary.mode,'give ground');
 assert.notEqual(normal.mode,'give ground');
 assert.ok(wary.action.axis<0);
});
test('a critical wound paints more ink even on a nearly dead target and plays one distinct sound',()=>{
 const source=read('index.html');
 const ctx=vm.createContext({folioHash:()=>.5,tones:[],sound:(kind)=>ctx.tones.push(kind)});
 const draw=vm.runInContext(source.slice(source.indexOf('const redInk='),source.indexOf('function drawWoundInk'))+
 '\n({recordWounds,redInk})',ctx);
 const hit={id:1,x:20,y:60,lost:3,dir:1};
 draw.recordWounds([hit]);
 const n=draw.redInk.length;
 draw.recordWounds([{...hit,id:2,critical:true},{...hit,id:2,critical:true}]);
 assert.ok(draw.redInk.length-n>n*2);
 assert.deepEqual(ctx.tones,['critical']);
});
