const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const worker=fs.readFileSync(path.join(__dirname,'../pages-battle-worker.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
test('worker parses',()=>assert.doesNotThrow(()=>new Function(worker)));
test('crossbow recruitment and ranged role agree',()=>{
 assert.match(worker,/crossbowman:40/);
 assert.match(worker,/role==='crossbowman'\?'archer'/);
 assert.match(html,/data-recruit="crossbowman"/);
});
test('crossbow reload persists independently of attack animation',()=>{
 assert.match(worker,/crossbowReloadUntil=battleTick\+CROSSBOW_RELOAD_TICKS/);
 assert.match(worker,/battleTick<\(p.crossbowReloadUntil\|\|0\)/);
});
test('ordinary arrow damage and reload remain unchanged',()=>{
 assert.match(worker,/crossbowman'\?42:9\+Math.round\(power\*17\)/);
 assert.match(worker,/crossbowman'\?CROSSBOW_RELOAD_TICKS\*dt:\.80/);
});
test('infantry renderer recognizes crossbowman',()=>{
 assert.match(html,/const bolt=p.unit==='crossbowman',charge=/);
 assert.match(html,/paintRangedMotion\(bolt,p.attack\?p.attackClock/);
 assert.match(html,/g.drawImage\(crossbowCut,-5,-25,57,50\)/);
});

test('crossbow tactical AI prioritizes heavy targets and retreats from close threats',()=>{
 const start=worker.indexOf(" if(p.unit==='crossbowman'&&!p.down");
 const end=worker.indexOf(" if(p.role==='standard')",start);
 assert.ok(start>=0&&end>start);
 const decide=new Function('p','enemies','m','dir','battleTick','const melee=[];'+worker.slice(start,end));
 const p={x:0,y:0,face:1,unit:'crossbowman'};
 const light={id:'light',x:200,y:0,role:'archer'};
 const heavy={id:'heavy',x:350,y:0,unit:'giant'};
 const m={};
 assert.equal(decide(p,[light,heavy],m,1,100).hit,true);
 assert.equal(m.crossbowTarget,'heavy');
 assert.ok(decide(p,[{...light,x:80}],m,1,101).axis<0);
 assert.equal(decide({...p,attack:2,crossbowReloadUntil:190},[heavy],m,1,102).axis,0);
});

test('crossbow aim leads moving targets and retains a charging target',()=>{
 const start=worker.indexOf(" if(p.unit==='crossbowman'&&!p.down");
 const end=worker.indexOf(" if(p.role==='standard')",start);
 const decide=new Function('p','enemies','m','dir','battleTick','const melee=[];'+worker.slice(start,end));
 const p={x:0,y:0,face:1,unit:'crossbowman',charging:true,charge:.2};
 const light={id:'light',x:200,y:0,role:'archer',vy:100};
 const heavy={id:'heavy',x:350,y:0,unit:'giant'};
 const m={crossbowTarget:'light'};
 const result=decide(p,[light,heavy],m,1,100);
 assert.equal(m.crossbowTarget,'light');
 assert.ok(result.aimY>0);
 assert.equal(decide({...p,charge:.5},[light,heavy],m,1,101).hit,false);
});

test('crossbow reload seeks shelter behind infantry rather than standing exposed',()=>{
 const start=worker.indexOf(" if(p.unit==='crossbowman'&&!p.down");
 const end=worker.indexOf(" if(p.role==='standard')",start);
 const decide=new Function('p','enemies','m','dir','battleTick','melee',worker.slice(start,end));
 for(const dir of [1,-1]){
  const p={x:0,y:0,face:dir,unit:'crossbowman',attack:2,crossbowReloadUntil:190};
  const screen={x:50*dir,y:0,role:'spearman'};
  const threat={x:300*dir,y:0,role:'knight'};
  const result=decide(p,[threat],{},dir,100,[screen]);
  assert.ok(result.axis*dir<0);
  assert.equal(result.pass,true);
 }
});
