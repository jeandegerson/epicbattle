'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const client=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
const src=client.slice(client.indexOf('const horseRags='),client.indexOf('// INFANTRY FALL PAINT'))+'\n'+client.slice(client.indexOf('function riderHorseHead('),client.indexOf('function lancerShieldPose('));
function scene(floorAt=()=>55){
 const stamps=[],g={globalAlpha:1,save(){},restore(){},translate(){},scale(){},rotate(){},drawImage(){stamps.push(['horse-head']);}};
 const globals={floorAt,g,cutAtlas:{naturalWidth:1024},lancerAtlas:{naturalWidth:266},
  cutHinge:(id,...p)=>{stamps.push([id,...p]);return true;},
  cutSegment:(id,...p)=>{stamps.push([id,...p]);return true;},
  paintedLivery:(id,...p)=>{stamps.push([id,...p]);return true;}};
 const api=vm.runInNewContext(src+'\n({horsePose,seedHorseFall,stepHorseFall,drawHorseFalls,horseLive,horseRags})',globals);
 return {...api,stamps};
}
test('collapse starts from the live pose and carries world-space movement in either direction',()=>{
 const {horsePose,seedHorseFall,stepHorseFall}=scene();
 for(const dir of [1,-1]){
  const h={id:'h',face:dir,x:1400,y:55,fallV:390*dir,fallVy:100};
  const live={pose:horsePose(2.4,.7,-4),dir,x:1390};
  const fall=seedHorseFall(h,live),n=fall.nodes;
  assert.equal(n.length,20);
  assert.equal(n[10].x,h.x+live.pose[10][0]*dir);
  assert.equal(n[10].y,h.y-live.pose[10][1]);
  assert.ok(dir*(n[0].x-n[0].px)>5);
  assert.ok(n[0].y-n[0].py>1.2);
  for(let i=0;i<21;i++)stepHorseFall(fall,1/60);
  assert.ok(dir*(n[0].x-h.x)>35);
 }
});
test('the horse articulates during collapse without blowing up or sinking under terrain',()=>{
 const floor=x=>55+Math.max(-9,Math.min(13,(x-1400)*.14));
 const {seedHorseFall,stepHorseFall}=scene(floor);
 const h={x:1400,y:55,face:1,fallV:350,fallDir:1},r=seedHorseFall(h),n=r.nodes;
 const initial=n[5].y-n[4].y;
 for(let t=0;t<180;t++)stepHorseFall(r,1/60);
 assert.ok(Math.abs((n[5].y-n[4].y)-initial)>5);
 assert.ok(n.every(p=>Number.isFinite(p.x+p.y)&&p.y>=floor(p.x)+1.99));
 assert.ok(r.links.every(([a,b,len])=>Math.abs(Math.hypot(n[a].x-n[b].x,n[a].y-n[b].y)-len)<14));
 const settled=JSON.stringify(n);
 stepHorseFall(r,.05);
 assert.equal(JSON.stringify(n),settled);
});
test('the fall paints one original collage with the same team livery',()=>{
 const a=scene(),horse={id:'horse',face:1,team:0,hp:0,dead:12,x:1400,y:55};
 a.drawHorseFalls([horse,horse],1/60,650,1200);
 assert.deepEqual(a.stamps.filter(([id])=>id==='horse-body').map(([,team])=>team),[0]);
 assert.equal(a.stamps.filter(([id])=>id==='horse-head').length,1);
 assert.equal(a.stamps.filter(([id])=>id==='horse-tail').length,1);
 assert.equal(a.stamps.filter(([id])=>id==='horse-leg').length,8);
 assert.equal(a.horseRags.size,1);
 a.drawHorseFalls([],1/60,650,1200);
 assert.equal(a.horseRags.size,0);
});
