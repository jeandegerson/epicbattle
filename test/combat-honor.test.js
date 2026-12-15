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
 vm.runInContext(read('server.js')+'\ncriticalRoll=takeRoll;damageVariationRoll=()=>.5;globalThis.api={players,commanders,wounds,spawn,woundedRankOrder,recoverFighters,applyDamage,resolveBracedCharges,recruit,floorAt,setTick:n=>battleTick=n,weaponDamage,awardDefeat,resolveArrowImpact,wirePlayer,resetConquest,outposts};',ctx);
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
 const ctx=vm.createContext({mobileRender:true,folioHash:()=>.5,tones:[],sound:(kind)=>ctx.tones.push(kind)});
 const draw=vm.runInContext(source.slice(source.indexOf('const redInk='),source.indexOf('function drawWoundInk'))+
 '\n({recordWounds,redInk})',ctx);
 const hit={id:1,x:20,y:60,lost:3,dir:1};
 draw.recordWounds([hit]);
 const n=draw.redInk.length;
 draw.recordWounds([{...hit,id:2,critical:true},{...hit,id:2,critical:true}]);
 assert.ok(draw.redInk.length-n>n*2);
 assert.deepEqual(ctx.tones,['critical']);
});
test('Conquest pays thirty gold plus ten per defeated enemy star, once to the right side',()=>{
 const a=game(),red={team:0,gold:0},blue={team:1,gold:0};
 a.commanders.set('red',red);a.commanders.set('blue',blue);
 for(const [honor,expected] of [[undefined,30],[1,40],[2,50],[3,60]]){
  const unit={team:1,honor},start=red.gold;
  a.awardDefeat(unit,{team:0},0);
  a.awardDefeat(unit,{team:0},0);
  assert.equal(red.gold-start,expected);
  assert.equal(blue.gold,0);
 }
 a.awardDefeat({honor:3},{},undefined);
 assert.equal(red.gold,180);
 assert.equal(blue.gold,0);
});
test('gilt honor marks keep the same horizontal center as new stars stack upward',()=>{
 const html=read('index.html'),centers=[];
 const paint=vm.runInNewContext(html.slice(html.indexOf('function drawHonorStars'),html.indexOf('function folioGarrison'))+'\ndrawHonorStars',{
  g:{save(){},restore(){},translate(){},scale(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},stroke(){},
   fillRect(x,y,w,h){centers.push([x+w/2,y+h/2])}}
 });
 for(let n=1;n<=3;n++){
  centers.length=0;paint(n,100,200);
  assert.deepEqual(centers,[[0,0],[0,-13],[0,-26]].slice(0,n));
 }
});

function soldier(id,role,team=0){
 return {id,role,team,chosen:true,hp:100,vx:0,vy:0,knock:0,st:100};
}
test('Conquest: melee assists win a close award race without adding kills or duplicate gold',()=>{
 const a=game(),red={team:0,gold:0};a.commanders.set('r',red);
 const melee=soldier('front','knight'),ranged=soldier('bow','archer'),finisher=soldier('finish','archer');
 for(let i=0;i<4;i++){
  const victim=soldier('enemy'+i,'knight',1);
  a.applyDamage(victim,23,0,0,1,false,false,melee);
  a.applyDamage(victim,39,0,0,1,false,false,ranged);
  a.applyDamage(victim,45,0,0,1,false,false,finisher);
  a.awardDefeat(victim,finisher,0);
  a.awardDefeat(victim,finisher,0);
 }
 assert.equal(melee.honorAssists,4);assert.equal(melee.honor,1);
 assert.equal(melee.kills,undefined);
 assert.equal(ranged.honorAssists,undefined);
 assert.equal(finisher.kills,4);assert.equal(finisher.honor,2);
 assert.equal(finisher.honorAssists,undefined);
 assert.equal(red.gold,120);
});
test('honor excludes stale damage, chip damage, dead allies and opponents; meaningful ranged help can still qualify',()=>{
 const a=game(),stale=soldier('stale','knight'),chip=soldier('chip','knight'),dead=soldier('dead','knight');
 const passer=soldier('shot','archer'),finisher=soldier('finish','knight'),enemy=soldier('enemy','knight',1);
 const victim={...soldier('victim','knight',1),hp:180};
 a.applyDamage(victim,29,0,0,1,false,false,stale);a.setTick(300);
 a.applyDamage(victim,4,0,0,1,false,false,stale);
 a.applyDamage(victim,32,0,0,1,true,false,chip);
 a.applyDamage(victim,24,0,0,1,false,false,dead);dead.dead=3;
 a.applyDamage(victim,27,0,0,1,false,false,enemy);
 a.applyDamage(victim,25,0,0,1,false,false,passer);
 a.awardDefeat(victim,finisher,0);
 assert.equal(passer.honorAssists,1);
 for(const unit of [stale,chip,dead,enemy,finisher])assert.equal(unit.honorAssists,undefined);
 const arena={id:'arena',hp:100};
 a.applyDamage(arena,60,0,0,1,false,false,passer);a.awardDefeat(arena,finisher,undefined);
 assert.equal(passer.honorAssists,1);
});
test('stopping a real mounted charge can earn a half-point even without hurting the rider',()=>{
 const a=game(),red={team:0,gold:400},blue={team:1,gold:400};
 a.commanders.set('r',red);a.commanders.set('b',blue);
 a.recruit(red,'spearman');a.recruit(blue,'cavalry');
 const [spear,lancer]=[...a.players.values()];
 Object.assign(spear,{x:1450,y:a.floorAt(1450),inv:0,face:1,input:{brace:true},grounded:true,honorKills:1,honorAssists:1});
 Object.assign(lancer,{x:1510,y:a.floorAt(1510),inv:0,face:-1,vx:-330});
 a.resolveBracedCharges();
 assert.equal(lancer.horse.hp,70);
 assert.equal(lancer.hp,100);
 a.awardDefeat(lancer,soldier('finish','archer'),0);
 assert.equal(spear.honorAssists,2);
 assert.equal(spear.honor,1);
 assert.equal(spear.kills,0);
});

test('a wounded foot fighter yields to a healthy ally, rather than abandoning an uncovered duel',()=>{
 const a=game(),p={...soldier('front','knight'),unit:'knight',x:1200,hp:35,face:1};
 const cover={...soldier('cover','spearman'),unit:'spearman',x:1110},healthy={...soldier('healthy','knight'),unit:'knight',x:1230};
 const dragon={...soldier('dragon','dragon',1),unit:'dragon',x:1410};
 const enemy={...soldier('foe','knight',1),x:1275};
 const m={},all=[p,cover,healthy];
 assert.equal(a.woundedRankOrder(p,[p,healthy],enemy,null,{}),null);
 assert.equal(a.woundedRankOrder(healthy,all,enemy,dragon,{}),null);
 const fall=a.woundedRankOrder(p,all,enemy,null,m);
 assert.ok(fall.axis<0&&fall.aimY<0&&fall.block);
 assert.equal(a.woundedRankOrder({...p,id:'other'},all,enemy,dragon,{}),null,'the whole rank does not retreat together');
 a.setTick(135);
 assert.ok(a.woundedRankOrder(p,all,enemy,null,m),'stays away long enough to begin actual recovery');
 p.hp=49;
 assert.equal(a.woundedRankOrder(p,all,enemy,dragon,m),null,'returns once it regains some health');
});

test('engagement interrupts the recovery clock; outside combat front-line infantry mend faster than archers',()=>{
 const a=game(),front={...soldier('front','knight'),unit:'knight',hp:70,x:1200,grounded:true};
 const bow={...soldier('bow','archer'),unit:'archer',hp:50,x:1180,grounded:true};
 const close=(x,y)=>assert.ok(Math.abs(x-y)<.00001,JSON.stringify({x,y}));
 a.setTick(119);a.recoverFighters([front,bow]);assert.equal(front.hp,70);
 for(let t=120;t<150;t++){a.setTick(t);a.recoverFighters([front,bow]);}
 close(front.hp,73.2);assert.equal(bow.hp,50);
 for(let t=180;t<210;t++){a.setTick(t);a.recoverFighters([bow]);}
 close(bow.hp,51.2);
 a.setTick(240);a.applyDamage(front,10,1200,30,-1);
 a.setTick(359);a.recoverFighters([front]);close(front.hp,63.2);
 a.setTick(360);a.recoverFighters([front]);assert.ok(front.hp>63.2);
 const foe={...soldier('foe','knight',1),x:1250,y:front.y=50};
 const recovered=front.hp;
 a.setTick(400);a.recoverFighters([front,foe]);close(front.hp,recovered);
 front.burn=1;a.setTick(450);a.recoverFighters([front]);close(front.hp,recovered);
 assert.equal(front.lastCombatTick,450);
});

test('resting dragons can heal after disengaging but not in flight; no recovery exceeds max health',()=>{
 const a=game(),d={...soldier('dragon','dragon'),unit:'dragon',dragonMode:'travel',hp:240,grounded:false};
 a.setTick(400);a.recoverFighters([d]);assert.equal(d.hp,240);
 d.grounded=true;d.dragonMode='walk';a.recoverFighters([d]);assert.ok(d.hp>240);
 d.hp=284.999;a.recoverFighters([d]);assert.equal(d.hp,285);
});
