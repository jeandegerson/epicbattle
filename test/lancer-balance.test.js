'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {EventEmitter}=require('node:events');
const root=path.join(__dirname,'..');
const script=fs.readFileSync(path.join(root,'server.js'),'utf8');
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
 vm.runInContext(script+'\ndamageVariationRoll=()=>.5; globalThis.api={players,castles,outposts,commanders,recruit,arrows,resetConquest,floorAt,fireTower,watchHit,resolveWatchStrikes,arrowWatchHit,ARMY_CAP,costs,mountedStrikeBonus,resolveBracedCharges,spearHitsHorse,armyDecision,minds};',ctx);
 const a=ctx.api,command=[{team:0,gold:900},{team:1,gold:900}];
 command.forEach(c=>a.commanders.set({},c));
 return {...a,command,tick(n=1){while(n--){clock+=1000/30;step()}},deploy(t,role,x){
  a.recruit(command[t],role);const p=[...a.players.values()].at(-1);p.x=x;p.y=a.floorAt(x);p.inv=0;return p;
 }};
}

test('only a moving, forward lance hit gets momentum damage, and a shield absorbs most of it',()=>{
 const {mountedStrikeBonus:bonus}=game();
 const ride={unit:'cavalry',mounted:true,face:1,vx:0};
 assert.equal(bonus(ride,false),0);
 assert.equal(bonus({...ride,vx:-480},false),0);
 assert.equal(bonus({...ride,vx:140},false),0);
 assert.ok(bonus({...ride,vx:425},false)>=16);
 assert.equal(bonus({...ride,vx:620},false),22);
 assert.equal(bonus({...ride,vx:620},true),4);
 assert.equal(bonus({...ride,vx:620,mounted:false},false),0);
});
function ready(a,front=true,speed=345){
 const p=a.deploy(0,'spearman',2460),r=a.deploy(1,'cavalry',front?2555:2365);
 Object.assign(p,{input:{brace:true,block:true},grounded:true,face:1});
 Object.assign(r,{face:front?-1:1,vx:front?-speed:speed,attack:.31,charge:.45,charging:true});
 Object.assign(r.horse,{x:r.x,y:r.y});
 return {p,r};
}
test('a planted spear cancels a head-on charge, wounds the horse and pays stamina only once',()=>{
 const a=game(),{p,r}=ready(a);
 a.resolveBracedCharges();
 assert.equal(r.horse.hp,70);
 assert.ok(Math.abs(r.vx)<90);
 assert.equal(r.attack,0);
 assert.equal(r.charging,false);
 assert.equal(p.st,84);
 const mount=r.horse;
 r.vx=-345;
 a.resolveBracedCharges();
 assert.equal(mount.hp,70,'one spear cannot hit repeatedly without recovering');
});
test('slow riders and a charge from the rear bypass the brace',()=>{
 for(const [front,speed] of [[false,350],[true,145]]){
  const a=game(),{r}=ready(a,front,speed);
  a.resolveBracedCharges();
  assert.equal(r.horse.hp,100);
  assert.ok(r.attack>0);
 }
});
test('Conquest spearmen brace when they see a frontal mounted charge approaching',()=>{
 const a=game(),{p,r}=ready(a);
 r.x=p.x+190;r.y=p.y;
 const aim=a.armyDecision(p,[p],[r],[],a.minds.get(p.id));
 assert.equal(aim.brace,true);
 assert.equal(aim.block,true);
 assert.equal(aim.axis,0);
 r.vx=-10;
 assert.notEqual(a.armyDecision(p,[p],[r],[],a.minds.get(p.id)).brace,true);
});

test('a spear must be in its active stroke to nick a horse, and the same brace never double-hits',()=>{
 const a=game(),{p,r}=ready(a),h=r.horse;
 a.resolveBracedCharges();
 assert.equal(h.hp,70);
 const other=a.deploy(0,'spearman',2470);
 Object.assign(other,{attackTotal:.62,windup:.12,swing:.18,attack:.57});
 assert.equal(a.spearHitsHorse(h,other,1),false,'no contact damage during windup');
 other.attack=.1;
 assert.equal(a.spearHitsHorse(h,other,1),false,'no contact damage during recovery');
 other.attack=.41;
 Object.assign(p,{attackTotal:.62,windup:.12,swing:.18,attack:.41});
 assert.equal(a.spearHitsHorse(h,p,1),false,'the brace already counted as this spear hit');
 assert.equal(a.spearHitsHorse(h,other,1),true,'a second spear can still wound the horse');
 assert.equal(h.hp,60);
});
test('mounted lancers can survive three separated spear stops but not unlimited direct charges',()=>{
 const a=game(),{p,r}=ready(a),h=r.horse;
 for(let i=0;i<3;i++)assert.equal(a.spearHitsHorse(h,p,1,true),true);
 assert.equal(h.hp,10);assert.equal(r.mounted,true);
 a.spearHitsHorse(h,p,1,true);assert.equal(h.hp,0);assert.equal(r.mounted,false);
});
