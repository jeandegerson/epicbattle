const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
const code=html.slice(html.indexOf('const outdoorAtlas='),html.indexOf('function folioField('));
const atlas=fs.readFileSync(path.resolve(__dirname,'../art/outdoors.webp'));

test('active outdoor cuttings fit in the same transparent WebP atlas',()=>{
 assert.equal(atlas.toString('ascii',8,12),'WEBP');
 assert.equal(atlas.toString('ascii',12,16),'VP8X');
 const width=atlas.readUIntLE(24,3)+1,height=atlas.readUIntLE(27,3)+1;
 const cuts=JSON.parse(html.match(/const OUTDOOR=(\{[^\n]+\});/)[1]);
 assert.equal(Object.keys(cuts).length,6);
 assert.ok(!Object.keys(cuts).some(id=>/bird|dove/.test(id)));
 for(const [id,[x,y,w,h]] of Object.entries(cuts)){
   assert.ok(x>=0&&y>=0&&x+w<=width&&y+h<=height,id);
 }
 assert.ok(atlas.length<110000);
});

test('the outdoor renderer handles camera jumps, long sessions and phone aspect ratios',()=>{
 let draws=0,cases=0,depth=0;
 const g=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createPattern:()=>null,
   save(){depth++},restore(){depth--},drawImage(image,...args){
    assert.equal(args.length,8);
    assert.ok(args.every(Number.isFinite));
    assert.ok(args[6]>0&&args[7]>0);
    draws++;
   }},{get:(o,k)=>o[k]??(()=>{})});
 const env={g,landscapeStyle:null,folioStamp:()=>true,Image:class {naturalWidth=1024},document:{createElement:()=>({getContext:()=>g})},performance:{now:()=>0},folioHash:n=>(Math.sin(n)*.5+.5)};
 const render=vm.runInNewContext(code+'\npaintedOutdoors',env);
 for(const [w,h] of [[672,1400],[1500,690],[1900,1300]]){
  for(const shift of [0,672,2400,4800])for(const time of [0,500000,6500000]){
   render(25,83,w-25,h-30,h*.72,shift,time);cases++;
   assert.equal(depth,0);
  }
 }
 assert.ok(draws>=cases*4);
});

test('orchard field atlas is compact, lazily decoded and has only visible finite draws',()=>{
 const sheet=fs.readFileSync(path.resolve(__dirname,'../art/landscapes/field-atlas.webp'));
 const width=sheet.readUIntLE(24,3)+1,height=sheet.readUIntLE(27,3)+1;
 assert.ok(sheet.length<45*1024);
 const src=html.slice(html.indexOf('const fieldAtlasCuts='),html.indexOf('const folioSkyStart='));
 let allocations=0,draws=[],state={x:0,flip:false},stack=[];
 const env={artRevision:0,Image:class {naturalWidth=width;constructor(){allocations++;}},
   g:{
    save(){stack.push({...state})},restore(){state=stack.pop()},
    translate(x){state.x=x},scale(x){state.flip=x<0},
    drawImage(_image,sx,sy,sw,sh,x,y,w,h){
     assert.ok([sx,sy,sw,sh,x,y,w,h].every(Number.isFinite));
     assert.ok(sx>=0&&sy>=0&&sx+sw<=width&&sy+sh<=height);
     const left=state.flip?state.x-w:x;
     draws.push([sx,sy,sw,sh,left,y,w,h]);
    }
   }
 };
 const render=vm.runInNewContext(src+'\norchardFields',env);
 assert.equal(allocations,0);
 const visiblePlots=new Set();
 for(const offset of [0,3175,10000])for(const camera of [0,870,2400,3600,4800]){
   draws=[];render(25,672,550,camera,offset);const first=draws;
   assert.ok(first.length>=1&&first.length<=6);
   assert.ok(first.every(d=>d[4]<=672&&d[4]+d[6]>=25&&d[7]<=94));
   for(const cut of first)visiblePlots.add(cut.slice(0,2).join(':'));
   assert.equal(stack.length,0);
   draws=[];render(25,672,550,camera,offset);
   assert.deepEqual(draws,first);
 }
 assert.equal(allocations,1);
 assert.equal(visiblePlots.size,3);
});

test('river uses only visible atlas cuts, a single stable mill and a lazily loaded sheet',()=>{
 const sheet=fs.readFileSync(path.resolve(__dirname,'../art/landscapes/river-atlas.webp'));
 const width=sheet.readUIntLE(24,3)+1,height=sheet.readUIntLE(27,3)+1;
 assert.ok(sheet.length<112*1024);
 const src=html.slice(html.indexOf('const riverAtlasCuts='),html.indexOf('const folioSkyStart='));
 let images=0,depth=0,draws=[],curves=0,clips=0;
 const g={
  save(){depth++},restore(){depth--},beginPath(){},moveTo(){},lineTo(){},closePath(){},
  bezierCurveTo(...args){assert.ok(args.every(Number.isFinite));curves++},
  clip(){clips++},
  drawImage(_image,sx,sy,sw,sh,x,y,w,h){
   assert.ok([sx,sy,sw,sh,x,y,w,h].every(Number.isFinite));
   assert.ok(sx>=0&&sy>=0&&sx+sw<=width&&sy+sh<=height);
   draws.push([sx,sy,sw,sh,x,y,w,h]);
  }
 };
 const env={g,backgroundTexture:source=>source.fullImage??=(images++,{naturalWidth:width,naturalHeight:height})};
 const render=vm.runInNewContext(src+'\nriverValley',env);
 assert.equal(images,0);
 const mills=new Set();
 for(const offset of [0,809,4213])for(const camera of [0,640,1500,2400,3850,4800]){
  draws=[];clips=0;
  render(24,730,455,camera,offset);
  assert.equal(clips,3);
  assert.equal(depth,0);
  assert.ok(draws.length>=4&&draws.length<=30);
  assert.ok(draws.every(d=>d[4]<=730&&d[4]+d[6]>=24));
  const mill=draws.find(d=>d[0]===460&&d[1]===2);
  if(mill)mills.add(offset+':'+Math.round(mill[4]+camera*.55));
  assert.ok(draws.filter(d=>d[0]===460&&d[1]===2).length<=1);
  const previous=draws;draws=[];
  render(24,730,455,camera,offset);
  assert.deepEqual(draws,previous);
 }
 assert.equal(mills.size,3);
 assert.ok(curves>0);
 assert.equal(images,1);
});

test('the upland atlas is lazy and mountain groups stay bounded while panning',()=>{
 const sheet=fs.readFileSync(path.resolve(__dirname,'../art/landscapes/upland-atlas.webp'));
 const width=sheet.readUIntLE(24,3)+1,height=sheet.readUIntLE(27,3)+1;
 assert.ok(sheet.length<52*1024);
 const layouts=new Set();
 const ledgeViews=new Set();
 let images=0,draws=[],offset=0,flipped=false,stack=[];
 const g={
  save(){stack.push([offset,flipped]);},restore(){[offset,flipped]=stack.pop();},
  translate(x){offset=x;},scale(x){flipped=x<0;},
  drawImage(_img,a,b,c,d,x,y,w,h){
   assert.ok([a,b,c,d,x,y,w,h].every(Number.isFinite));
   assert.ok(a>=0&&b>=0&&a+c<=width&&b+d<=height&&w>0&&h>0);
   draws.push([a,b,c,d,flipped?offset-w:x,y,w,h]);
  }
 };
 const src=html.slice(html.indexOf('const uplandAtlasCuts='),html.indexOf('const folioSkyStart='));
 const render=vm.runInNewContext(src+'\nmanuscriptUplands',{g,Image:class {naturalWidth=width;constructor(){images++}},artRevision:0});
 assert.equal(images,0);
 for(const seed of [0,4285,8867])for(const camera of [0,320,1250,2400,3550,4700]){
  draws=[];render(25,725,460,camera,seed);
  assert.ok(draws.length>=2&&draws.length<=9);
  if(camera===1250)layouts.add(JSON.stringify(draws.slice(0,2).map(d=>[d[0],d[6],d[7]])));
  if(draws.some(d=>d[0]===475))ledgeViews.add(seed);
  assert.ok(draws.every(d=>d[4]<=725&&d[4]+d[6]>=25));
  assert.equal(stack.length,0);
  const first=draws;draws=[];render(25,725,460,camera,seed);assert.deepEqual(draws,first);
 }
 assert.equal(images,1);
 assert.equal(layouts.size,3);
 assert.equal(ledgeViews.size,3);
});

test('woodland assets are compact transparent scans and scrub is culled by the camera',()=>{
 for(const name of ['chestnut','wind-tree','wood-scrub']){
  const art=fs.readFileSync(path.resolve(__dirname,'../art/landscapes/'+name+'.webp'));
  assert.equal(art.toString('ascii',12,16),'VP8X');
  assert.ok(art[20]&0x10);
  assert.ok(art.length<40*1024);
 }
 const src=html.slice(html.indexOf('const woodlandEdges='),html.indexOf('const folioSkyStart='));
 let draws=[],stack=[],xpos=0,flipped=false;
 const g={
  save(){stack.push([xpos,flipped]);},restore(){[xpos,flipped]=stack.pop();},
  translate(x){xpos=x;},scale(x){flipped=x<0;},
  drawImage(_img,x,y,w,h){assert.ok([x,y,w,h].every(Number.isFinite));draws.push([flipped?xpos-w:x,y,w,h]);}
 };
 const render=vm.runInNewContext(src+'\nwoodlandUnderstory',{g,floorAt:()=>120,landscapeSprite(name){assert.equal(name,'wood-scrub');return {naturalWidth:200};}});
 for(const seed of [0,7864,9914])for(const camera of [0,870,1600,2400,4200,4800]){
  draws=[];render(25,725,420,camera,seed);
  assert.ok(draws.length<=13);
  assert.ok(draws.every(d=>d[0]<=725&&d[0]+d[2]>=25&&d[3]<=31));
  assert.equal(stack.length,0);
 }
});

test('meadow leaf motifs stay small, deterministic and world-anchored',()=>{
 const names=['meadow-pigment','meadow-leaves','meadow-grasses'];
 const assets=names.map(name=>fs.readFileSync(path.resolve(__dirname,'../art/landscapes/'+name+'.webp')));
 assert.ok(assets.reduce((sum,a)=>sum+a.length,0)<32*1024);
 for(const a of assets.slice(1))assert.ok(a[20]&0x10);
 let draws=[], shift=0;
 const floorAt=x=>60+(x%30)/3;
 const src=html.slice(html.indexOf('const meadowGroves='),html.indexOf('const folioSkyStart='));
 const render=vm.runInNewContext(src+'\nmeadowPlants',{
   folioHash:n=>(Math.sin(n)*.5+.5),floorAt,
   folioStamp(...args){draws.push(args);}
 });
 for(const offset of [526,6071,9935])for(const camera of [0,640,1350,2350,3450,4150]){
  shift=camera;draws=[];render(25,725,465,camera,offset);
  assert.ok(draws.length>=2&&draws.length<=14);
  for(const [kind,x,y,h] of draws){
   assert.ok(names.includes(kind)&&x+20>=25&&x-20<=725&&h>=11&&h<=22);
   assert.equal(y,465-floorAt(x+shift)+4);
  }
  const first=draws;draws=[];render(25,725,465,camera,offset);assert.deepEqual(draws,first);
 }
});

test('village groups bake at backing density once per scene, cull, and rebuild after resize or rematch',()=>{
 const sheet=fs.readFileSync(path.resolve(__dirname,'../art/landscapes/village-atlas.webp'));
 const width=sheet.readUIntLE(24,3)+1,height=sheet.readUIntLE(27,3)+1;
 assert.ok(sheet[20]&0x10);
 assert.ok(sheet.length<70*1024);
 let images=0,tiles=[],draws=[],atlasDraws=[],density=1.25;
 const g={getTransform:()=>({a:density}),drawImage(c,x,y,w,h){draws.push([c,x,y,w,h]);}};
 const q={
  save(){},restore(){},translate(){},scale(){},setTransform(){},
  drawImage(_img,sx,sy,sw,sh,x,y,w,h){
   assert.ok([sx,sy,sw,sh,x,y,w,h].every(Number.isFinite));
   assert.ok(sx>=0&&sy>=0&&sx+sw<=width&&sy+sh<=height);
   atlasDraws.push([sx,sy]);
  }
 };
 const document={createElement(){const c={getContext:()=>q};tiles.push(c);return c;}};
 const src=html.slice(html.indexOf('const villageAtlasCuts='),html.indexOf('const folioSkyStart='));
 const render=vm.runInNewContext(src+'\nmanuscriptVillages',{g,document,Image:class {naturalWidth=width;constructor(){images++}},artRevision:0});
 for(const camera of [0,640,1300,2350,3500,4800]){
  draws=[];render(25,725,455,camera,4444);
  assert.ok(draws.length<=3);
  assert.ok(draws.every(([,x,y,w,h])=>x+w>=25&&x<=725&&h===132&&y===439));
 }
 assert.equal(tiles.length,3);
 assert.ok(tiles.every(t=>t.width>=Math.ceil(271*1.25)&&t.height>=Math.ceil(132*1.25)));
 const first=atlasDraws.length;
 render(25,725,455,1500,4444);
 assert.equal(atlasDraws.length,first);
 density=1.8;
 render(25,725,455,1500,4444);
 assert.ok(tiles.at(-1).height>=Math.ceil(132*1.8));
 const second=tiles.length;
 render(25,725,455,1500,4445);
 assert.ok(tiles.length>second);
 assert.equal(new Set(atlasDraws.map(x=>x.join(':'))).size,4);
 assert.equal(images,1);
});

test('the landscape sky caches the pigment composite without caching the moving clouds',()=>{
 let tiles=0,pattern=0,mix=0,screen=0,density=1.25;
 const fill={addColorStop(){}};
 const q={createLinearGradient:()=>fill,setTransform(){},save(){},restore(){},fillRect(){mix++}};
 const g={getTransform:()=>({a:density}),createLinearGradient:()=>fill,save(){},restore(){},fillRect(){screen++},
  createPattern(){pattern++;return {setTransform(){}};}};
 const ctx=vm.createContext({g,skyPigment:()=>({}),zoomInMotion:false,DOMMatrix:class {},
  document:{createElement(){tiles++;return {getContext:()=>q};}}});
 const src=html.slice(html.indexOf('const folioSkyPalettes='),html.indexOf('function paintedOutdoors('));
 const paint=vm.runInContext(src+'\npaintFolioSky',ctx);
 for(let i=0;i<25;i++)paint(25,83,670,900,0);
 assert.deepEqual({tiles,pattern,mix,screen},{tiles:1,pattern:1,mix:2,screen:25});
 density=2;
 paint(25,83,670,900,0);assert.equal(tiles,2);
 paint(25,83,670,900,1);assert.equal(tiles,3);
 ctx.zoomInMotion=true;
 paint(25,83,670,900,1);assert.equal(tiles,3);assert.equal(screen,29);
});

test('meadow precomposes each pigment register once rather than blending the screen every frame',()=>{
 const code=html.slice(html.indexOf('let meadowGroundPattern,'),html.indexOf('function folioPanelPath('));
 const counts={tile:0,pattern:0,paint:0,draw:0};
 const ctx={canvas:null,globalAlpha:1,fillRect(){},drawImage(){counts.draw++;}};
 const g={save(){},restore(){},translate(){},fillRect(){counts.paint++;},createPattern(){counts.pattern++;return {tag:counts.pattern};}};
 const meadow={naturalWidth:600,naturalHeight:288};
 const render=vm.runInNewContext(code+'\n({preparedMeadowPattern,folioGroundFill})',{
   g,filteredWorldPattern:(_tile,pattern)=>pattern,landscapeSprite:()=>meadow,backgroundTexture:s=>s.fullImage,swardSource:{fullImage:{naturalWidth:1272,naturalHeight:740}},
   landscapeStyle:{family:'open grassland'},folioSward(){throw Error('unexpected ground fallback');},
   document:{createElement(){counts.tile++;return {getContext:()=>ctx};}}
 });
 for(let i=0;i<40;i++){
  assert.ok(render.preparedMeadowPattern(false));
  render.folioGroundFill(750,1350,800,i*7);
 }
 assert.deepEqual(counts,{tile:2,pattern:2,paint:40,draw:8});
});
