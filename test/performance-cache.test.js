'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const source=html.slice(html.indexOf('const restingScene='),html.indexOf('function folioPennon('));

function fixture(){
 let paints=0,presents=0,localDraws=0;
 const screen={drawImage(){presents++}},other={setTransform(){localDraws++}};
 const ctx=vm.createContext({g:screen,c:{width:780,height:1688},document:{createElement:()=>({getContext:()=>other})},
    artRevision:0,conquest:true,folioField(){paints++}});
 const draw=vm.runInContext(source+'\ndrawBattlefield',ctx);
 return {ctx,draw(t,x=2000,y=300){draw(675,1455,y,x,t,1.16)},stats:()=>({paints,presents,localDraws})};
}
test('stationary native-resolution background is painted at low cadence while fighters can still render every frame',()=>{
 const p=fixture();
 for(let i=0;i<60;i++)p.draw(i*1000/60);
 const {paints,presents,localDraws}=p.stats();
 assert.ok(paints<=10,{paints,presents,localDraws});
 assert.equal(presents,58);assert.ok(localDraws>=5);
 assert.equal(vm.runInContext('restingScene.canvas.width',p.ctx),780);
 assert.equal(vm.runInContext('restingScene.canvas.height',p.ctx),1688);
});
test('camera, height, loaded art and a resize all invalidate cached composition',()=>{
 const p=fixture();[0,17,34,51].forEach(t=>p.draw(t));
 const n=p.stats().paints;
 p.draw(65);assert.equal(p.stats().paints,n);
 p.ctx.artRevision++;p.draw(81);assert.equal(p.stats().paints,n+1);
 p.ctx.c.width=782;p.draw(99);assert.equal(p.stats().paints,n+2);
 p.draw(120,2033);p.draw(130,2070);p.draw(143,2070,320);
 assert.equal(p.stats().paints,n+5,'moving scenery should never be frozen');
});
test('victory music is not shipped or loaded, while normal sound controls and results remain',()=>{
 const server=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');
 assert.doesNotMatch(html,/lhomme-arme|victoryAudio|decodeAudioData/);
 assert.doesNotMatch(server,/lhomme-arme/);
 assert.match(html,/m\.war\.victory|war\.victory/);
 assert.match(html,/function soundSnapshot/);
 assert.match(html,/getElementById\('musicToggle'\)\.onclick/);
});
