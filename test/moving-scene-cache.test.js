'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const source=html.slice(html.indexOf('const groundStrip='),html.indexOf('function folioField('));
function fixture(){
 let paints=0,blits=0;
 const screen={drawImage(image,x,y,w,h){assert.ok(w>0&&h>0);assert.ok(Number.isFinite(x+y));blits++},getTransform:()=>({a:1.16})};
 const local={setTransform(){},clearRect(){}};
 const ctx=vm.createContext({g:screen,artRevision:0,document:{createElement:()=>({getContext:()=>local})},
   paintGroundScenery(){paints++}});
 const draw=vm.runInContext(source+'\ndrawGroundScenery',ctx);
 return {ctx,draw(camera,ground=1047){draw(672,1455,ground,camera,1425)},stats:()=>({paints,blits})};
}
test('typical portrait phone panning paints one overscanned strip instead of 60 terrain passes',()=>{
 const a=fixture();
 for(let f=0;f<60;f++)a.draw(1610+f*4,1047+f*.2);
 assert.deepEqual(a.stats(),{paints:1,blits:60});
 assert.equal(a.ctx.g.getTransform().a,1.16);
 const width=vm.runInContext('groundStrip.canvas.width',a.ctx);
 assert.ok(width>672*1.16);
});
test('big pan and artwork updates rebuild the strip safely',()=>{
 const a=fixture();a.draw(0);
 a.draw(3500);a.draw(3530);assert.deepEqual(a.stats(),{paints:2,blits:3});
 a.ctx.artRevision++;
 a.draw(3530);assert.deepEqual(a.stats(),{paints:3,blits:4});
});
test('grain is a noninteractive compositor layer, not a blend pass in the battle canvas',()=>{
 assert.match(html,/#paperGrain\{[^}]+pointer-events:none[^}]+background:url\(\/art\/pigment-grain\.webp\)/);
 assert.doesNotMatch(html,/#paperGrain\{[^}]+mix-blend-mode/);
 assert.doesNotMatch(html,/globalCompositeOperation='soft-light'/);
 const grain=fs.readFileSync(path.join(__dirname,'../art/pigment-grain.webp'));
 assert.equal(grain.toString('ascii',8,12),'WEBP');
});
