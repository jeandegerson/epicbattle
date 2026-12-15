'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const block=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)+a.length));
const person=block('function paintedPerson(','function paintedDragon(');
test('standing human crowns align after accounting for transparent pixels',()=>{
 let y,top;const atlas={naturalWidth:216};
 const ctx=vm.createContext({archerTorsoAtlas:atlas,cutAtlas:atlas,cbParts:{head:atlas,body:atlas},g:{
  drawImage(){}, save(){}, restore(){}, rotate(){},translate(_,Y){y=Y;}},
  cutHinge(id,x,Y,a,sx,sy,w,h,px,py){top=Y-h*py+h*(id==='archer-head'?1/64:1/76);},
  cbPiece(id,x,Y){if(id==='head')top=y+Y;}
 });
 const paint=vm.runInContext(person+'\npaintedPerson',ctx);
 for(const team of [0,1])for(const [unit,role] of [
  ['knight','knight'],['archer','archer'],['crossbowman','archer'],
  ['spearman','spearman'],['axeman','axeman'],['knight','standard'],['cavalry','knight']]){
   top=undefined;assert(paint({unit,role,team},0,0));
   assert.ok(Math.abs(top+80)<1e-6,unit+' crown '+top);
 }
});
test('wizard head lands on the same standing line and the staff keeps its length',()=>{
 let y=0,stack=[],top,rod;
 const g={save(){stack.push(y);},restore(){y=stack.pop();},translate(_x,dy){y+=dy;},rotate(){},scale(){}};
 const draw=vm.runInNewContext(person+block('function drawWizard(','const renderBlendKeys=')+'\ndrawWizard',{
   g,drawBurn(){},lodgedTorso(){},wizardCut(id,x,Y,w,h){if(id==='head')top=y+Y;if(id==='rod')rod=h;}
 });
 draw({x:120,y:0,vx:0,face:1,team:0},1/60,0,0,1000,400);
 assert.equal(top,-80);assert.equal(rod,85);assert.equal(y,0);
});
test('watch and castle galleries never scale down a standing archer or crossbowman',()=>{
 const calls=[];
 const draw=vm.runInNewContext(block('function folioGarrison(','// BEGIN GATE PAINT')+'\nfolioGarrison',{
   camera:0,floorAt:()=>0,folioTowerParapet(){},drawHonorStars(){},folioTowerArcher(a,x,y,t,s=1){calls.push(s);}
 });
 for(const props of [{renderWidth:146},{renderWidth:180},{}]){
  draw({...props,team:1,archers:[{x:10,perch:100},{x:20,perch:100,unit:'crossbowman'},{x:30,perch:100}]},500,{});
 }
 assert.deepEqual(calls,Array(9).fill(1));
});
