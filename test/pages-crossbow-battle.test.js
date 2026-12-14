'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../pages-battle-worker.js'),'utf8');
function game(initialSeed=87){
 let step,id=0,tick=1,seed=initialSeed;
 const M=Object.create(Math);
 M.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const ctx=vm.createContext({self:{setInterval:f=>step=f,postMessage(){}},crypto:{randomUUID:()=>String(++id)},Math:M,Date:{now:()=>tick*1000/30}});
 vm.runInContext(source+'\nglobalThis.engine={players,commanders,castles,outposts,recruit,cpuKey,marchLimit,nextEnemyWatch,watchHit,resolveGateStrikes,resolveArrowImpact,conquestTick,resetConquest,floorAt,won:()=>victory};',ctx);
 const a=ctx.engine,teams=[{team:0,gold:3000},{team:1,gold:3000}];
 for(const c of teams)a.commanders.set({},c);
 return {...a,teams,step(){tick++;step()},add(team,role,x){a.recruit(teams[team],role);const q=[...a.players.values()].at(-1);q.x=x;q.y=a.floorAt(x);q.inv=0;return q}};
}
for(const seed of [87,321,2026])for(const team of [0,1])test('mixed crossbow battle seed '+seed+' team '+team,()=>{
 const a=game(seed),dir=team===0?1:-1,watch=a.nextEnemyWatch(team),x=watch.x-dir*350;
 const bows=[a.add(team,'crossbowman',x),a.add(team,'crossbowman',x-dir*50)];
 const allies=[a.add(team,'knight',x+dir*80),a.add(team,'spearman',x+dir*120)];
 const foes=[a.add(1-team,'knight',x+dir*260),a.add(1-team,'archer',x+dir*310)];
 let fired=false;
 for(let i=0;i<900;i++){
  a.step();
  for(const p of bows){assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.hp));if(p.crossbowReloadUntil>0)fired=true;}
 }
 assert.ok(fired,'crossbowmen never fired');
 assert.ok(bows.some(p=>p.dead||Math.abs(p.x-x)>30||p.crossbowReloadUntil>0));
});

for(const enemyRole of ['cavalry','archer','spearman','axeman','giant','wizard','dragon'])test('crossbow encounter against '+enemyRole,()=>{
 const a=game(321),team=0,watch=a.nextEnemyWatch(team),x=watch.x-480;
 const p=a.add(team,'crossbowman',x);
 a.add(team,'spearman',x+65);
 const enemy=a.add(1,enemyRole,x+300);
 let shots=0,last=0;
 for(let i=0;i<1200;i++){
  a.step();
  assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.hp));
  if(p.crossbowReloadUntil>last){
   if(last)assert.ok(p.crossbowReloadUntil-last>=90,'reload was bypassed');
   last=p.crossbowReloadUntil;shots++;
  }
 }
 console.log(JSON.stringify({enemyRole,shots,crossbowHP:p.hp,enemyHP:enemy.hp,crossbowDead:!!p.dead,enemyDead:!!enemy.dead}));
 assert.ok(shots>0||p.dead,'surviving crossbowman never fired');
});
