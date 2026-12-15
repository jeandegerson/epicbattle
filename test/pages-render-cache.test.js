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
test('a growing command panel invalidates the cached background without resizing the full canvas',()=>{
 const f=fixture();
 for(let i=0;i<5;i++)f.view(673,1455,1048,1540,i*16,1.16,1150);
 const before=f.calls.scene;
 f.view(673,1455,1048,1540,85,1.16,1000);
 assert.equal(f.calls.scene,before+1);
 assert.equal(f.calls.created,1);
});
test('Conquest reserves the full measured HUD and keeps even the lowest nearby terrain in frame',()=>{
 const terrain=[[0,60],[200,133],[330,45],[700,75],[1100,120]];
 const floorAt=x=>{
  for(let i=1;i<terrain.length;i++){
   const [a,y]=terrain[i-1],[b,z]=terrain[i];
   if(x<=b)return y+(z-y)*(x-a)/(b-a);
  }
  return 120;
 };
 const ctx=vm.createContext({terrain,floorAt});
 const a=vm.runInContext(block('function conquestFrameBottom','const androidRender=')+'\n({base:conquestFrameBottom,line:conquestGroundLine})',ctx);
 for(const [height,top,zoom] of [[695,483,.58],[844,590,.58],[380,218,1.05]]){
  const base=a.base(height/zoom,zoom,top),span=base-83;
  assert.ok(base*zoom<=top-11.9);
  assert.ok(a.line(base,0,700)-45<=83+span*.86+1e-9);
  assert.ok(a.line(base,0,700)-75>83);
 }
 assert.match(html,/observe\(warPanel\)/);
 assert.match(html,/folioPanelPath\(25,83,w-25,base\);g.clip\(\)/);
});
