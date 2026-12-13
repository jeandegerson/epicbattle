'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../pages-battle-worker.js'),'utf8');
const script=vm.createContext({self:{setInterval(){},postMessage(){}}});
vm.runInContext(source.replace('module.exports={planSquad,','module.exports={archerPressure,antiBowRecruit,planSquad,')+'\nglobalThis.engine=squadModule;',script);
const {chooseRecruit,archerPressure,antiBowRecruit,addBowOrders}=script.engine;
const home=[{door:360,gate:360},{door:4440,gate:360}];
const unit=(unit,x,id=unit+x)=>({id,role:unit==='cavalry'?'knight':unit,unit,x,y:50,hp:100,mounted:unit==='cavalry',chosen:true});
const bows=(x,n=8)=>Array.from({length:n},(_,i)=>unit('archer',x+i*26));
test('cheap shields precede horses, then reserves buy an actual fresh mount',()=>{
 const enemy=bows(2350);
 assert.equal(chooseRecruit([],enemy,home[0],90,.63,100),'knight');
 const ours=[unit('knight',1700),unit('knight',1660),{...unit('cavalry',1690),mounted:false}];
 assert.equal(chooseRecruit(ours,enemy,home[0],90,.63,100),'cavalry');
 assert.equal(chooseRecruit(ours,enemy,home[0],30,.63,100),'knight');
});
test('a spear screen cancels a bow rush, including a screen holding the other side',()=>{
 for(const team of [0,1]){
  const x=n=>team===0?n:4800-n,dir=team===0?1:-1;
  const enemy=bows(2350).map(q=>({...q,x:x(q.x)}));
  const yours=[unit('knight',x(1945)),unit('knight',x(1835)),unit('cavalry',x(1940))];
  const bare=addBowOrders({stage:'press',orders:new Map()},team,yours,enemy,home);
  assert.ok(bare.orders.get(yours[2].id).bowRush);
  const screen=[unit('spearman',x(2220)),unit('spearman',x(2250)),...enemy];
  assert.ok(archerPressure(screen,x(1910),dir).screened);
  assert.equal(antiBowRecruit(yours,screen,home[team],90),undefined);
  assert.equal(addBowOrders({stage:'press',orders:new Map()},team,yours,screen,home).orders.size,0);
 }
});
test('an unsupported rider far out waits and a closed gate rejects a rush order',()=>{
 const p=unit('cavalry',1950);
 assert.equal(addBowOrders({stage:'press',orders:new Map()},0,[p],bows(2320),home).orders.size,0);
 const k=unit('knight',4240);
 assert.equal(addBowOrders({stage:'press',orders:new Map()},0,[k],bows(4540,4),home).orders.size,0);
});
