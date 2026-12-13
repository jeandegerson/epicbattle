'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const vm=require('node:vm');
const {EventEmitter}=require('node:events');
const root=resolve(__dirname,'..'),source=readFileSync(resolve(root,'server.js'),'utf8');
function fixture(){
 let id=0,step,now=0;
 const math=Object.create(Math);math.random=()=>.2;
 const ctx=vm.createContext({Math:math,Date:{now:()=>now},process:{env:{}},__dirname:root,
  setInterval(fn){step=fn},require(mod){
   if(mod==='node:http')return {createServer:()=>({listen(){}})};
   if(mod==='ws')return {WebSocketServer:EventEmitter};
   if(mod==='node:crypto')return {randomUUID:()=>String(++id)};
   return require(mod.startsWith('./')?resolve(root,mod):mod);
  }});
 vm.runInContext(source+'\nglobalThis.api={commanders,players,castles,outposts,spawn,recruit,floorAt,wirePlayer,resolveArrowImpact,awardDefeat,giantProps,wireGiantProps,resetGiantProps,watchHit,propReady};',ctx);
 const a=ctx.api,red={gold:550,team:0},blue={gold:550,team:1};
 a.commanders.set({},red);a.commanders.set({},blue);
 for(const t of a.outposts)t.hp=0;
 for(const c of a.castles)c.towers=[];
 a.recruit(red,'giant');
 const giant=[...a.players.values()][0];
 function place(p,x,face=1){
  Object.assign(p,{x,y:a.floorAt(x),face,inv:0});
  return p;
 }
 function unit(x,team,role='knight'){
  const p={id:'dummy'+(++id),role,unit:role,team,chosen:true};
  a.spawn(p);a.players.set(p,p);return place(p,x,team===1?-1:1);
 }
 return {...a,red,blue,giant,place,unit,tick(n=1){while(n--){now+=1000/30;step()}}};
}
test('giants cost 180, have 430 health, move slowly, and are limited to one living giant per army',()=>{
 const a=fixture(),p=a.giant;
 assert.equal(a.red.gold,370);assert.equal(p.hp,430);
 a.recruit(a.red,'giant');assert.equal(a.players.size,1);assert.equal(a.red.gold,370);
 a.recruit(a.blue,'giant');assert.equal(a.players.size,2);assert.equal(a.blue.gold,370);
 const x=p.x;a.tick(39);
 assert.ok(p.x-x>=92&&p.x-x<=110,`moved ${p.x-x}`);
 assert.equal(p.vx,84);
});
test('one planted stomp hits a group of enemies, leaves allies untouched, and broadcasts its tremor once',()=>{
 const a=fixture(),p=a.place(a.giant,680);
 const foes=[a.unit(729,1),a.unit(760,1),a.unit(790,1)],friend=a.unit(705,0),away=a.unit(879,1);
 a.tick(14);assert.equal(p.giantPhase,'stomp');assert.equal(p.giantThump,undefined);
 assert.ok(foes.every(q=>q.hp===112));a.tick(6);
 const stamp=a.wirePlayer(p);assert.ok(stamp.giantThump&&stamp.stompX===733);
 assert.ok(foes.every(q=>q.hp<=82));assert.equal(friend.hp,112);assert.equal(away.hp,112);
 const hit=foes[0].hp;a.tick(18);assert.equal(foes[0].hp,hit);assert.equal(p.giantThump,stamp.giantThump);
});
for(const facing of [1,-1])test('a grab lifts a fighter and throws them clear before they can move again, facing '+facing,()=>{
 const a=fixture(),p=a.place(a.giant,2200,facing),q=a.unit(p.x+facing*64,1);
 a.tick(16);assert.equal(p.giantPhase,'grab');assert.equal(a.wirePlayer(q).grabbedBy,p.id);
 const xv=q.x;a.tick(12);
 assert.ok(q.y>a.floorAt(q.x)+60);assert.equal(q.hp,112);
 a.tick(5);assert.ok(q.hurled);assert.equal(q.grabbedBy,undefined);assert.equal(q.hp,80);
 a.tick(20);assert.ok((q.x-xv)*facing>300);a.tick(15);assert.ok(!q.hurled);
});
test('a precise shot can hit the giant high on the body, stick, and does not knock him up',()=>{
 const a=fixture(),p=a.place(a.giant,240);
 const shot={team:1,owner:'archer',x:230,y:p.y+150,vx:-1100,vy:0,damage:29};
 assert.ok(a.resolveArrowImpact(shot,305,shot.y));
 assert.equal(p.hp,401);assert.ok(p.grounded);assert.equal(p.vy,0);
 assert.ok(a.wirePlayer(p).bodyArrows[0][1]>=140);
});
test('a giant who dies while carrying a fighter releases them',()=>{
 const a=fixture(),p=a.place(a.giant,660),q=a.unit(714,1);
 a.tick(18);assert.equal(q.grabbedBy,p.id);a.awardDefeat(p,null,1);a.tick(2);
 assert.ok(!q.grabbedBy);assert.ok(q.hurled||q.grounded);assert.equal(q.hp,112);
});
test('a giant can damage enemy masonry but still cannot walk through a closed gate',()=>{
 const a=fixture(),p=a.place(a.giant,4405);
 a.tick(24);assert.equal(a.castles[1].gate,331);
 assert.ok(p.x<=4422);assert.equal(a.castles[0].gate,360);
});
test('a lethal toss still carries the victim through the air before they land',()=>{
 const a=fixture(),p=a.place(a.giant,2120),q=a.unit(2174,1);
 q.hp=20;a.tick(36);
 assert.ok(q.dead&&q.hurled);
 const x=q.x;a.tick(15);assert.ok(q.x-x>200);
 a.tick(20);assert.ok(q.dead&&!q.hurled);
});
test('a lone fighter at the old stomp threshold attracts a deliberate stepping grab',()=>{
 const a=fixture(),p=a.place(a.giant,2200),q=a.unit(2310,1);
 const start=p.x;
 a.tick();assert.equal(p.giantPhase,'grab');
 a.tick(16);assert.ok(p.x-start>=17);assert.equal(q.grabbedBy,p.id);
 a.tick(19);assert.ok(q.hurled);
});
test('a nearby fighter can evade the locked reach and a braced spear is not a grab target',()=>{
 const a=fixture(),p=a.place(a.giant,2200),q=a.unit(2278,1,'spearman');
 a.tick();assert.equal(p.giantPhase,'grab');
 a.place(q,2420,-1);a.tick(16);
 assert.equal(q.grabbedBy,undefined);assert.equal(p.giantReach,undefined);
 const b=fixture(),g=b.place(b.giant,2200),s=b.unit(2275,1,'spearman');
 s.braced=true;b.tick();assert.equal(g.giantPhase,'stomp');
});
test('the giant takes less arrow damage to his body but no protection at his head',()=>{
 const a=fixture(),p=a.place(a.giant,2200);
 const torso={team:1,owner:'archer',x:p.x,y:p.y+99,vx:-900,vy:0,damage:30};
 assert.ok(a.resolveArrowImpact(torso,p.x+65,torso.y));
 assert.equal(p.hp,405);
 const head={...torso,y:p.y+153};
 assert.ok(a.resolveArrowImpact(head,p.x+65,head.y));
 assert.equal(p.hp,375);
});
test('distance-driven stance holds a planted boot in world space',()=>{
 const html=readFileSync(resolve(root,'index.html'),'utf8');
 const foot=vm.runInNewContext(html.slice(html.indexOf('function giantBoot('),html.indexOf('function drawGiant('))+'\ngiantBoot');
 for(const side of [0,.5]){
  const start=side===0?8:55;
  const [x0,y0]=foot(start,side),[x1,y1]=foot(start+22,side);
  assert.equal(y0,0);assert.equal(y1,0);assert.ok(Math.abs(x1-x0+22)<1e-7);
 }
 assert.ok(foot(80,0)[1]<-10,'swing foot lifts instead of scraping the terrain');
});

for(const facing of [1,-1])test('a low aimed throw trips the enemy rank only, facing '+facing,()=>{
 const a=fixture(),p=a.place(a.giant,2230,facing),q=a.unit(p.x+facing*58,1);
 const friend=a.unit(p.x+facing*125,0),v=a.unit(p.x+facing*156,1),w=a.unit(p.x+facing*193,1);
 a.tick(17);
 assert.equal(q.grabbedBy,p.id);assert.equal(a.wirePlayer(p).giantLine,true);
 assert.equal(v.hp,112);assert.equal(w.hp,112);
 a.tick(27);
 assert.equal(v.hp,100);assert.equal(w.hp,100);assert.ok(v.down>0&&w.down>0);
 assert.equal(Math.sign(v.knock),facing);assert.equal(Math.sign(w.knock),facing);
 assert.equal(friend.hp,112);assert.equal(friend.down,0);
 a.tick(13);
 assert.equal(v.hp,100);assert.equal(w.hp,100);
});
test('a raised lob does not trip a soldier far below its flight',()=>{
 const a=fixture(),p=a.place(a.giant,2220),q=a.unit(2279,1),v=a.unit(2400,1);
 v.inv=1.3;
 a.tick(24);
 assert.equal(p.giantLine,false);
 v.inv=0;a.tick(18);
 assert.ok(q.hurled);assert.equal(v.hp,112);assert.equal(v.down,0);
});
test('planted feet alternate at actual distance, with no phantom footsteps at a standstill',()=>{
 const a=fixture(),p=a.giant,footfalls=[];
 let last;
 for(let i=0;i<120;i++){
  a.tick();const w=a.wirePlayer(p);
  if(w.giantFootfall&&last!==w.giantFootfall){
   last=w.giantFootfall;footfalls.push([last,w.giantFootX,w.giantStride]);
  }
 }
 assert.ok(footfalls.length>=5);
 for(let i=1;i<footfalls.length;i++){
  const steps=footfalls[i][0]-footfalls[i-1][0];
  assert.ok(steps>=17&&steps<=19,`stride cadence ${steps}`);
  assert.ok(footfalls[i][1]-footfalls[i-1][1]>33);
 }
 a.place(p,4422);
 p.giantRest=Infinity;
 a.tick(22);
 assert.equal(p.x,4422);
 assert.equal(a.wirePlayer(p).giantFootfall,last);
});
test('each networked step cues sound once and a gentler tremor than a stomp',()=>{
 const html=readFileSync(resolve(root,'index.html'),'utf8'),cues=[],dust=[];
 const reduced={matches:false};
 const ctx={war:{tick:100},steadyFolio:reduced,floorAt:()=>0,sound:(...a)=>cues.push(a),burst:(...a)=>dust.push(a)};
 const render=vm.runInNewContext(html.slice(html.indexOf('function giantTremor('),html.indexOf('// The stance phase'))+'\ngiantTremor',ctx);
 const p={unit:'giant',x:55,face:1,giantFootfall:100,giantFootX:90};
 render([p],0,400,900,1);
 const step=Math.abs(render([p],0,400,916,1));
 assert.ok(step>0&&step<1.12);assert.deepEqual(cues,[['giantStep',90]]);
 assert.equal(dust.length,1);assert.equal(dust[0][2],5);
 p.giantThump=101;p.stompX=100;ctx.war.tick=101;
 render([p],0,400,1200,1);
 const stomp=Math.abs(render([p],0,400,1216,1));
 assert.ok(stomp>step*2);
 reduced.matches=true;p.giantFootfall=102;ctx.war.tick=102;
 assert.equal(render([p],0,400,1300,1),0);
 assert.equal(render([p],0,400,1316,1),0);
 assert.deepEqual(cues,[['giantStep',90],['giantStomp',100],['giantStep',90]]);
});

for(const [kind,root,start,enemyX] of [
 ['tree',626,582,794],['stone',2390,2345,2545],['rubble',3273,3230,3450]
])test('the giant picks up and throws '+kind+' from the battlefield',()=>{
 const a=fixture(),p=a.giant;
 const prop=a.giantProps.find(q=>q.kind===kind&&q.root===root);
 assert.ok(prop);
 if(kind==='rubble'){
  assert.ok(!a.wireGiantProps().draw.some(q=>q[0]===prop.id));
  const tower=a.outposts[1];tower.hp=42;a.tick();a.watchHit(tower,42);a.tick(41);
  assert.ok(a.wireGiantProps().draw.some(q=>q[0]===prop.id));
 }
 a.place(p,start);const q=a.unit(enemyX,1),friend=a.unit(start+130,0);
 a.tick(17);assert.equal(prop.state,'held');assert.equal(a.wirePlayer(p).giantPropHeld,true);
 if(kind==='tree')assert.ok(a.wireGiantProps().cut.includes(root),'the upright source tree is removed');
 a.tick(20);assert.equal(prop.state,'air');assert.ok(prop.vx>250&&!prop.safe);
 a.tick(23);assert.ok(q.hp<112,'swept prop hits enemy in its path');assert.equal(friend.hp,112);
 assert.equal(a.wirePlayer(p).giantPropHeld,undefined);
 const hit=q.hp;assert.ok(hit>=74&&hit<=101,'one hit per prop');
 p.giantRest=Infinity;a.tick(74);assert.equal(prop.state,kind==='tree'?'fallen':'spent');
 assert.equal(q.hp,hit,'no repeat damage after the first hit');
 a.resetGiantProps();
 assert.equal(a.wireGiantProps().cut.length,0);
 assert.equal(a.giantProps.find(x=>x.id===prop.id).state,'ready');
});
test('a grabbed tree falls harmlessly if the carrier is defeated',()=>{
 const a=fixture(),p=a.place(a.giant,582),q=a.unit(794,1);
 a.tick(17);const prop=a.giantProps.find(v=>v.root===626);
 assert.equal(prop.state,'held');
 a.awardDefeat(p,null,1);a.tick(2);
 assert.ok(prop.safe);assert.equal(p.giantPropHeld,undefined);assert.equal(q.hp,112);
});
test('the giant corpse seeds from his live pose, falls on articulated limbs and settles against the terrain',()=>{
 const html=readFileSync(resolve(root,'index.html'),'utf8');
 const {newGiantFall,settleGiantFall,giantFallLinks}=vm.runInNewContext(html.slice(html.indexOf('const giantFallLinks'),html.indexOf('function drawGiantFall('))+'\n({newGiantFall,settleGiantFall,giantFallLinks})');
 for(const face of [1,-1]){
  const p={x:680,y:97,face,vx:60*face,impactDir:-face};
  const defaultRig=newGiantFall(p);
  p.giantLiveRig=defaultRig.nodes.map(n=>[(n.x-p.x)*face,p.y-n.y]);
  p.giantLiveRig[16]=[63,-105];
  const rag=newGiantFall(p);
  assert.equal(rag.nodes[16].x,p.x+face*63);
  assert.equal(rag.nodes[16].y,202);
  const floor=x=>97+(x-680)*.12;
  let impacts=0;
  for(let i=0;i<120;i++)if(settleGiantFall(rag,1/60,floor))impacts++;
  assert.ok(impacts>0);
  assert.ok(rag.nodes[1].y-floor(rag.nodes[1].x)<35);
  assert.ok(Math.abs(rag.nodes[1].x-rag.nodes[0].x)>28,'the torso tipped rather than staying vertical');
  assert.ok(rag.nodes.every(n=>Number.isFinite(n.x+n.y)&&n.y>=floor(n.x)));
  for(let i=0;i<giantFallLinks.length;i++){
   const [j,k]=giantFallLinks[i],a=rag.nodes[j],b=rag.nodes[k];
   assert.ok(Math.abs(Math.hypot(a.x-b.x,a.y-b.y)-rag.rest[i])<8);
  }
 }
});

test('the same tree remains where it lands and can be picked up and thrown again',()=>{
 const a=fixture(),p=a.place(a.giant,582),q=a.unit(794,1);
 const tree=a.giantProps.find(v=>v.root===626);
 for(const prop of a.giantProps)if(prop!==tree)prop.state='spent';
 a.tick(17);
 assert.equal(tree.state,'held');
 a.tick(20);assert.equal(tree.state,'air');
 p.giantRest=Infinity;
 for(let n=0;tree.state==='air'&&n<75;n++)a.tick();
 assert.equal(tree.state,'fallen');assert.ok(Math.abs(tree.x-tree.root)>75);
 assert.equal(a.propReady(tree),false,'a tree is not instantly thrown again as it lands');
 const site=tree.x;
 const frame=a.wireGiantProps();
 assert.ok(frame.cut.includes(tree.root));
 assert.ok(frame.draw.some(v=>v[0]===tree.id&&v[2]===Math.round(site)&&v[6]==='fallen'));
 a.tick(170);
 assert.equal(tree.x,site);assert.equal(tree.state,'fallen');assert.ok(a.propReady(tree));
 assert.equal(a.wireGiantProps().draw.find(v=>v[0]===tree.id)[6],'fallen','the tree is still visible after dust fades');
 a.place(p,site-44);a.place(q,site+164,-1);q.hp=112;
 p.giantRest=0;p.giantPropAt=0;
 a.tick(17);
 assert.equal(tree.state,'held','he grabs the object at the landing site, not its old root');
 assert.ok(tree.x>tree.root+50);assert.equal(a.wirePlayer(p).giantPropHeld,true);
 a.tick(20);assert.equal(tree.state,'air','the same tree can be thrown again');
 a.tick(74);assert.ok(q.hp<112);
 const cut=a.wireGiantProps().cut;
 assert.equal(cut.filter(x=>x===tree.root).length,1);
 a.resetGiantProps();
 assert.deepEqual(Array.from(a.wireGiantProps().cut),[],'a rematch restores the original tree, without duplicates');
});
test('stone props and small terrain stones use bitmap cutouts with no drawn fallback',()=>{
 const html=readFileSync(resolve(root,'index.html'),'utf8'),credits=readFileSync(resolve(root,'art/credits.html'),'utf8');
 const painter=html.slice(html.indexOf('function folioStone('),html.indexOf('// Project all ground-anchored art'));
 const blits=[];
 const draw=vm.runInNewContext(painter+'\nfolioStone',{
  folioArt:{'stone-cuttings':{naturalWidth:384}},manuscriptStoneTiles:[[13,32,70,46],[118,40,52,38],[218,46,43,32],[301,30,70,48]],
  g:{drawImage:(...args)=>blits.push(args)}
 });
 draw(80,25,20,1);
 assert.equal(blits.length,1);assert.deepEqual(blits[0].slice(1,5),[118,40,52,38]);
 assert.match(credits,/clevelandart\.org\/art\/1951\.446/);
 assert.ok(readFileSync(resolve(root,'art/stone-cuttings.webp')).length>2500);
});
