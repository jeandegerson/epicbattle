'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const block=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function fixture(){
 const calls={terrain:0,scene:0,blit:0,created:0};
 const tile={setTransform(){},clearRect(){}},screen={drawImage(){calls.blit++},getTransform(){return {a:1.16}}};
 const ctx=vm.createContext({zoomInMotion:false,artRevision:0,conquest:true,c:{width:780,height:1688},g:screen,
   document:{createElement(){calls.created++;return {getContext:()=>tile}}},
   paintGroundScenery(){calls.terrain++},folioField(){calls.scene++}});
 vm.runInContext(block('const restingScene=','function folioPennon('),ctx);
 return {calls,ctx,view:vm.runInContext('drawBattlefield',ctx)};
}
test('continuous panning uses the original painter without large intermediate blits',()=>{
 const f=fixture();
 for(let i=0;i<60;i++)f.view(673,1455,1048,1500+i*7,i*17,1.16);
 assert.equal(f.calls.scene,60);assert.equal(f.calls.blit,0);assert.equal(f.calls.created,0);
});
test('a resting camera avoids repeated full redraws without changing the canvas dimensions',()=>{
 const f=fixture();
 for(let i=0;i<60;i++)f.view(673,1455,1048,1500,i*1000/60,1.16);
 assert(f.calls.scene<=10);assert(f.calls.blit>=56);
 assert.deepEqual(Array.from(vm.runInContext('[restingScene.canvas.width,restingScene.canvas.height]',f.ctx)),[780,1688]);
});
test('live zoom does not allocate new backing rasters every frame',()=>{
 const f=fixture();f.ctx.zoomInMotion=true;
 for(let i=0;i<30;i++){f.view(620,1300,950,1500,i*17,1+i*.02);}
 assert.equal(f.calls.created,0);assert.equal(f.calls.scene,30);
});
test('gate art and collapse remain, but no floating gate-health text is painted',()=>{
 assert.match(html,/originalGate\(x,y,team,castle.gate,gatePresentation.pose/);
 assert.doesNotMatch(html,/paintGateHealth|Gate 360 \/ 360/);
});
