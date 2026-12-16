'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const block=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function fixture(){
 const calls={ground:[],river:[],blits:[],tiles:0};
 const ctx=vm.createContext({
  conquest:true,mobileRender:true,zoomInMotion:false,artRevision:0,riverAtlas:{naturalWidth:1024},
  g:{getTransform:()=>({a:.68}),drawImage(...v){calls.blits.push(v);}},
  document:{createElement(){calls.tiles++;return {getContext:()=>({setTransform(){},clearRect(){}})};}},
  folioGroundScenery(...args){calls.ground.push(args);},riverValley(...args){calls.river.push(args);}
 });
 vm.runInContext(block('const rollingGround=','function folioInkFrame(')+
  block('const rollingRiver=','// Two connected mountain registers:'),ctx);
 return {ctx,calls,ground:vm.runInContext('paintRollingGround',ctx),river:vm.runInContext('paintRollingRiver',ctx)};
}
test('long pans and reversals reuse a bounded world band, with no shift in world position',()=>{
 const {ctx,calls,ground}=fixture();
 let n=0;
 for(const dir of [1,-1])for(let i=0;i<140;i++){
  const x=dir===1?i*18:(139-i)*18,y=900+Math.sin(i/10)*100;
  assert.ok(ground(674,1400,y,x,1050,0));
  const origin=vm.runInContext('rollingGround.origin',ctx);
  const [,srcX,,srcW,srcH,dstX,dstY,dstW,dstH]=calls.blits[n++];
  assert.ok(Math.abs(srcX/.68+origin-x)<1e-7);
  assert.ok(Math.abs(srcW/.68-dstW)<1e-7&&Math.abs(srcH/.68-dstH)<1e-7);
  assert.equal(dstX,0);assert.equal(dstY,y-496);
 }
 assert.ok(calls.ground.length<18);
 assert.equal(calls.tiles,1);
 const before=calls.ground.length;ctx.artRevision++;
 ground(674,1400,900,0,1050,0);
 assert.equal(calls.ground.length,before+1,'a changed landscape or uprooted tree invalidates immediately');
 ctx.zoomInMotion=true;
 assert.equal(ground(674,1400,900,0,1050,0),false);
});
test('river, reeds and mill keep their .55 parallax through window crossings',()=>{
 const {ctx,calls,river}=fixture();
 for(let i=0;i<140;i++){
  const x=i*29,y=490+i*.2;
  assert.ok(river(25,700,y,x,15));
  const origin=vm.runInContext('rollingRiver.origin',ctx);
  const [,srcX,,,,dx,dy]=calls.blits[i];
  assert.ok(Math.abs(srcX/.68+origin-(25+x*.55))<1e-7);
  assert.equal(dx,25);assert.equal(dy,y-96);
 }
 assert.ok(calls.river.length<10);assert.equal(calls.tiles,1);
});
