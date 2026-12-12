'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const walkSource=script.slice(script.indexOf('function previewWalk('),script.indexOf('function drawPlayers('));

function setup(){
 const context=vm.createContext({
  keys:{right:true}, joy:{axis:0}, lastFeedAt:100,
  ps:[], floorAt:()=>55,
 });
 const preview=vm.runInContext(walkSource+'\npreviewWalk',context);
 const p={id:'me',x:120,y:55,vx:0,grounded:true,role:'knight',st:100};
 const v={serverX:120,previewX:120,previewVX:0};
 return {p,v,context,step(t=101){return preview(p,v,1/60,t)}};
}

test('movement is previewed immediately without modifying server coordinates',()=>{
 const f=setup();
 assert(f.step()>f.p.x);
 for(let i=0;i<30;i++)f.step();
 assert(f.v.previewX-f.p.x<=43);
 assert.equal(f.p.x,120);
});

test('walking preview respects obstacles, stale state, and combat reactions',()=>{
 const blocked=setup();
 blocked.context.ps=[{id:'other',x:151,y:55}];
 assert.equal(blocked.step(),120);
 blocked.context.ps=[];blocked.context.floorAt=()=>105;
 assert.equal(blocked.step(),120);
 const stale=setup();
 assert.equal(stale.step(450),120);
 const hit=setup();hit.p.stagger=.2;
 assert.equal(hit.step(),120);
});
