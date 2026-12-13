'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const part=name=>html.split('// BEGIN '+name)[1].split('// END '+name)[0];
const effects=vm.runInNewContext(part('SIEGE PRESENTATION')+'\n({createGatePresentation,besiegedMessage})');
const castle=(gate,door=360)=>({gate,door});
test('only the hit gate shakes and sounds; repeated network frames do not replay it',()=>{
 const hits=[],p=effects.createGatePresentation((...e)=>hits.push(e));
 const before=[castle(360),castle(360,4440)],after=[castle(340),before[1]];
 p.update(undefined,before,0);p.update(before,after,1000);p.update(after,after,1020);
 assert.equal(hits.length,1);assert.deepEqual(hits[0],['gateHit',360,1]);
 assert(Math.abs(p.pose(0,1040).dx)>1);
 assert.equal(p.pose(1,1040).dx,0);
 assert.equal(p.pose(0,1440).dx,0);
});
test('one collapse cue and continuous fall timing, with a clean reset on rematch',()=>{
 const hits=[],p=effects.createGatePresentation((...e)=>hits.push(e));
 const before=[castle(5)],after=[castle(0)],restored=[castle(360)];
 p.update(before,after,1100);p.update(after,after,1230);
 assert.deepEqual(hits,[['gateFall',360]]);
 assert.equal(p.pose(0,1300).age,.2);
 p.update(after,restored,1400);
 assert.equal(p.pose(0,1400).age,Infinity);
 p.update(restored,after,1450);
 assert.equal(p.pose(0,1500).age,.05);
 p.clear();assert.equal(p.pose(0,1500).age,Infinity);
});
test('both sides get the actual defeated commander; the banner is cleared between matches',()=>{
 const {besiegedMessage:m}=effects;
 const names=['Arthur','João'];
 assert.equal(m({victory:0,team:0,names}),'João’s castle was besieged!');
 assert.equal(m({victory:0,team:1,names}),'João’s castle was besieged!');
 assert.equal(m({victory:1,team:0,names}),'Arthur’s castle was besieged!');
 assert.equal(m({victory:null,names}),'');
 assert.equal(m({victory:1}),'The red castle was besieged!');
});
test('the destroyed gate draws original image fragments in moving and then settled poses',()=>{
 const draws=[];
 const g=new Proxy({}, {get(_,k){return (...args)=>{if(k==='translate'||k==='rotate'||k==='drawImage')draws.push([k,...args])}}});
 const gate=vm.runInNewContext(part('GATE PAINT')+'\noriginalGate',{
  g,folioArt:{gatehouse:{naturalWidth:300,naturalHeight:255}},cutting(){},line(){}
 });
 const moves=fx=>{draws.length=0;gate(10,20,1,0,{age:fx});return draws.slice()};
 const start=moves(.2),middle=moves(.7),end=moves(1.3),settled=moves(4);
 assert.equal(start.filter(v=>v[0]==='drawImage').length,7);
 assert.notDeepEqual(start,middle);
 assert.notDeepEqual(middle,end);
 assert.deepEqual(end,settled);
});
