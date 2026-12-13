'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path'),read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const client=read('index.html'),server=read('server.js');
test('the compact axe keeps both hands on the haft and its active edge follows the existing cut',()=>{
 const start=client.indexOf('function drawAxeman'),end=client.indexOf('function spearReach',start);
 const engine=server.slice(server.indexOf('function swordPose('),server.indexOf('function weaponContacts('));
 const hands=[];
 const ctx=vm.createContext({line(){},limb(x,y,hx,hy){hands.push([hx,hy]);},g:new Proxy({},{
   get:()=>()=>{},set:()=>true,
 })});
 const {axe,arc}=vm.runInContext(engine+'\n'+client.slice(start,end)+'\n({axe:drawAxeman,arc:swordPose})',ctx);
 for(let power=0;power<3;power++){
  const p={power,windup:.1,swing:.2,attackTotal:.66};
  axe(p,.016,0,0,0);
  assert.equal(p.axeLast.length+9,48);
  p.attack=1;p.attackClock=.2;
  axe(p,.016,0,0,0);
  const expected=arc(power,.5);
  assert.ok(Math.abs(p.axeLast.length+9-expected.length*1.18)<1e-8);
  assert.ok(Math.abs(p.axeLast.a-expected.a)<1e-8);
  p.attackClock=.655;axe(p,.016,0,0,0);
  assert.ok(Math.abs(p.axeLast.a-.82)<.05);
  p.attack=0;p.charging=true;p.charge=.6;
  for(let f=0;f<40;f++)axe(p,.016,0,0,0);
  assert.ok(p.axeLast.a<-2);
 }
 for(let i=0;i<hands.length;i+=2)assert.ok(Math.abs(Math.hypot(hands[i][0]-hands[i+1][0],hands[i][1]-hands[i+1][1])-16)<1e-8);
});
