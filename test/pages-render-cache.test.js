'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const block=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function fixture(mobileRender=false){
 const calls={terrain:0,scene:0,blit:0,created:0,clip:[],copy:[],frame:[],ground:[]};
 const tile={setTransform(){},clearRect(){}},screen={drawImage(...args){calls.blit++;calls.copy.push(args.slice(1));},getTransform(){return {a:1.16}},save(){},restore(){},clip(){},fillRect(){}};
 const ctx=vm.createContext({zoomInMotion:false,mobileRender,performance:{now:()=>0},outdoorAtlas:{naturalWidth:1024},artRevision:0,conquest:true,c:{width:780,height:1688},g:screen,
   document:{createElement(){calls.created++;return {getContext:()=>tile}}},
   paintGroundScenery(){calls.terrain++},folioField(w,h,ground,view,now,base,bleed){calls.scene++;calls.ground.push([ground,bleed]);},
   folioPattern(){return 'paper';},folioPanelPath(...box){calls.clip.push(box);},folioInkFrame(...box){calls.frame.push(box);}});
 vm.runInContext(block('const folioSkyStart=','const folioSkyPalettes=')+block('function visibleFolioClouds(','function paintedOutdoors('),ctx);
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

test('mobile Conquest repaints its resting backdrop only for visible cloud motion',()=>{
 const run=(mobile,w,view)=>{
  const f=fixture(mobile);
  for(let i=0;i<60;i++)f.view(w,1455,1048,view,i*1000/60,.725);
  return f;
 };
 const live=run(false,673,300),candidate=run(true,673,300);
 assert.ok(candidate.calls.scene<live.calls.scene);
 assert.ok(candidate.calls.scene>3,'visible clouds still move');
 const empty=run(true,360,1550);
 assert.equal(empty.calls.scene,3,'two settling frames and one cache raster');
 assert.equal(empty.calls.created,1);
 for(let i=0;i<180;i++)empty.view(360,1455,1048,1550,1000+i*1000/60,.725);
 assert.equal(empty.calls.scene,3);
 empty.ctx.artRevision++;
 empty.view(360,1455,1048,1550,5000,.725);
 assert.equal(empty.calls.scene,4,'loaded art or an uprooted tree refreshes immediately');
});
test('the visible-cloud cache detects entry, exit and changes at backing-pixel scale',()=>{
 const f=fixture(true);
 assert.equal(vm.runInContext('cloudPoseChanged([0,20,30],[0,20.6,30],1)',f.ctx),false);
 assert.equal(vm.runInContext('cloudPoseChanged([0,20,30],[0,20.7,30],1)',f.ctx),true);
 assert.equal(vm.runInContext('cloudPoseChanged([0,20,30],[],1)',f.ctx),true);
 assert.equal(vm.runInContext('cloudPoseChanged([],[2,100,30],1)',f.ctx),true);
});

test('footfalls and stomps shift only the sampled battlefield, not the fixed frame or the cache key',()=>{
 const f=fixture(true);
 const w=360,h=780,base=580;
 for(let i=0;i<4;i++)f.view(w,h,450,1550,i*17,1.16,base,0);
 const before=f.calls.scene,view=f.calls.copy.at(-1);
 for(let i=0;i<120;i++)f.view(w,h,450,1550,68+i*17,1.16,base,i%2?-7.33:7.33);
 assert.equal(f.calls.scene,before,'tremors do not rasterize the unshaken backdrop');
 const shifted=f.calls.copy.at(-1);
 assert.ok(Math.abs(shifted[1]-view[1]-7.33*(1688/h))<1e-9);
 assert.deepEqual(shifted.slice(4),view.slice(4));
 assert.deepEqual(f.calls.clip.at(-1),[25,83,335,base]);
 assert.deepEqual(f.calls.frame.at(-1),[w,h,25,83,335,base]);
 assert.deepEqual(f.calls.ground.at(-1),[450,10]);
 f.view(w,h,451,1570,2140,1.16,base,2);
 assert.deepEqual(f.calls.ground.at(-1),[453,undefined],'panning still uses the original live painter');
});

test('sharper overview ink keeps the same small scenery tile when resting or panning',()=>{
 const f=fixture(true);
 f.ctx.c.width=690;f.ctx.c.height=1404;
 const w=680,h=1400,d=.66,b=1100;
 for(let i=0;i<5;i++)f.view(w,h,900,1550,i*16,d,b,0,true);
 const tile=()=>Array.from(vm.runInContext('[restingScene.canvas.width,restingScene.canvas.height]',f.ctx));
 assert.deepEqual(tile(),[449,924]);
 assert.equal(f.calls.created,1);
 const unchanged=f.calls.scene;
 f.view(w,h,900,1570,96,d,b,0,true);
 assert.equal(f.calls.scene,unchanged+1,'panning does one scenery paint');
 assert.equal(f.calls.created,1);
 assert.deepEqual(tile(),[449,924]);
});
